/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : afficher les modèles 3D, en réalité augmentée (WebXR) ou en simple aperçu, et les piloter au doigt.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/* ===== SECTION : Constantes ===== */
const DELAI_SECOURS = 5;         // s : sans surface trouvée, on propose de poser l’objet devant soi
const DISTANCE_MAX = 8;          // m
const GRAND = 1.8;               // m : au-delà, l’objet reste au sol quand il s’approche
const PETIT = 0.5;               // m : en dessous, l’objet vient près de la personne pour rester visible
const DUREE_ENTREE = 0.9;        // s : tour de présentation quand l’objet apparaît

/* ===== SECTION : État ===== */
let rendu = null, scene, camera, soleil, reticule, zone, gestes, prevenir = () => {};
let active = null, enAR = false, session = null, sourceSol = null, demande = 0;
let ecranVideo = null;          // rectangle de la vidéo { l, h } en mode cinéma, sinon null
let orbite = 2.5, tAttente = 0, surface = null, socle = null, veutPoser = false, elan = 0, numero = 0, avant = 0;
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();

/* ===== SECTION : Préparation du rendu (une seule fois) ===== */
export function preparer(options) {
  ({ zone, gestes, prevenir } = options);
  brancherGestes();
}
function creerRendu() {
  if (rendu) return;
  rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
  rendu.toneMapping = THREE.NeutralToneMapping;
  rendu.shadowMap.enabled = true;
  rendu.xr.enabled = true;
  // Correctif : three.js réclame par défaut le repère « local-floor », que la session n’a pas réservé.
  // « local » est toujours accordé en réalité augmentée ; le sol est trouvé par la détection de surface.
  rendu.xr.setReferenceSpaceType("local");
  zone.appendChild(rendu.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.01, 60);
  // Reflets d’une pièce neutre : sans eux, les métaux paraissent noirs.
  const pmrem = new THREE.PMREMGenerator(rendu);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  soleil = new THREE.DirectionalLight(0xffffff, 1.6);
  soleil.castShadow = true; soleil.shadow.mapSize.set(1024, 1024); soleil.shadow.radius = 6;
  scene.add(soleil, soleil.target);
  reticule = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.14, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe3b878, transparent: true, opacity: 0.9 }));
  reticule.visible = false; scene.add(reticule);
  addEventListener("resize", dimensionner);
}
/** Prête le moteur d’affichage au jeu : un seul contexte 3D pour toute l’appli. */
export function moteur() { creerRendu(); return { rendu, zone, environnement: scene.environment }; }
function dimensionner() {
  if (!rendu || rendu.xr.isPresenting || !zone.clientWidth) return;
  rendu.setSize(zone.clientWidth, zone.clientHeight);
  const l = zone.clientWidth, h = zone.clientHeight, couche = h <= 480 && l > h;
  camera.aspect = l / h;
  // Décale l’image pour que l’objet reste visible à côté (écran couché) ou au-dessus du panneau.
  if (ecranVideo) { camera.clearViewOffset(); camera.updateProjectionMatrix(); } else camera.setViewOffset(l, h, couche ? l * 0.25 : 0, couche ? 0 : h * 0.13, l, h);
}

/* ===== SECTION : Chargement d’un modèle ===== */
const chargeur = new GLTFLoader();
/** Lit un fichier .glb (adresse ou fichier rangé dans l’appareil). */
export async function lireGlb(source) {
  if (typeof source === "string") return chargeur.loadAsync(source);
  return chargeur.parseAsync(await source.arrayBuffer(), "");
}
/** Mesure un modèle (en mètres) et en tire une miniature sur fond transparent. */
export async function analyser(source, largeur = 480, hauteur = 300) {
  const g = await lireGlb(source), objet = g.scene, b = new THREE.Box3().setFromObject(objet), t = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const max = Math.max(t.x, t.y, t.z);
  creerRendu();
  // Petite scène à part : l’objet de profil, cadré au plus juste.
  const studio = new THREE.Scene(), porte = new THREE.Group(), lampe = new THREE.DirectionalLight(0xffffff, 2);
  studio.environment = scene.environment; lampe.position.set(1, 2, 3); objet.position.sub(c); porte.add(objet); studio.add(porte, lampe);
  const tourne = t.z > t.x * 1.3; if (tourne) porte.rotation.y = Math.PI / 2;
  const large = tourne ? t.z : t.x, demi = Math.max(t.y / 2, (large / 2) * (hauteur / largeur)) * 1.08;
  const oeil = new THREE.OrthographicCamera(-demi * largeur / hauteur, demi * largeur / hauteur, demi, -demi, 0.001, max * 6); oeil.position.z = max * 3;
  rendu.setPixelRatio(1); rendu.setSize(largeur, hauteur, false); rendu.render(studio, oeil);
  const vignette = await new Promise((ok) => rendu.domElement.toBlob(ok, "image/webp", 0.86));
  rendu.setPixelRatio(Math.min(devicePixelRatio, 2)); dimensionner(); liberer(objet);
  return { max, vignette };
}
export function liberer(objet) {
  objet.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const m of [o.material].flat()) { for (const v of Object.values(m)) if (v?.isTexture) { v.dispose(); v.source?.data?.close?.(); } m.dispose(); }
  });
}
/** Modèles dessinés par calcul, sans fichier : le nom remplace l’adresse. */
const FABRIQUES = new Map(); export function fabriquer(nom, f) { FABRIQUES.set(nom, f); }
/** Fabrique une instance : racine (position du bas) > orient (rotation autour du centre) > modèle. */
async function creerInstance(def) {
  const g = FABRIQUES.has(def.fichier) ? { scene: FABRIQUES.get(def.fichier)(), animations: [] } : await lireGlb(def.fichier), objet = g.scene;
  const b = new THREE.Box3().setFromObject(objet), t = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const brut = Math.max(t.x, t.y, t.z) || 1, k = (def.taille || brut) / brut;
  const cadre = new THREE.Group(); cadre.scale.setScalar(k); objet.position.sub(c); cadre.add(objet);
  objet.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const racine = new THREE.Group(), orient = new THREE.Group();
  orient.add(cadre); orient.position.y = (t.y * k) / 2; racine.add(orient); racine.visible = false;
  const ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.32 }));
  ombre.receiveShadow = true; ombre.visible = false;
  scene.add(racine, ombre);
  let anim = null;
  if (g.animations.length) { anim = new THREE.AnimationMixer(objet); g.animations.forEach((a) => anim.clipAction(a).play()); }
  return { def, racine, orient, ombre, anim, dims: t.multiplyScalar(k), max: brut * k, echelle: 1, lacet: 0, tangage: 0, place: false, sol: 0, repos: 0, entree: 0, depart: null, ancre: null, posAncre: null };
}
function retirer(i) {
  scene.remove(i.racine, i.ombre); liberer(i.racine); i.ombre.geometry.dispose(); i.ombre.material.dispose();
  try { i.ancre?.delete(); } catch (e) { /* ancre déjà perdue */ }
}

/* ===== SECTION : Choix du modèle affiché ===== */
/** Affiche un modèle. S’il y en a déjà un dans la pièce, le nouveau prend exactement sa place. */
export async function afficher(def) {
  if (active?.def.id === def.id) return;
  const jeton = numero, tour = ++demande;            // seul le dernier modèle demandé s’affiche
  prevenir({ type: "charge", def });
  let i;
  try { i = await creerInstance(def); } catch (e) { if (jeton === numero && tour === demande) prevenir({ type: "erreur", texte: "« " + def.nom + " » ne s’ouvre pas. Vérifie ta connexion." }); return; }
  if (jeton !== numero || tour !== demande) { retirer(i); return; }
  const ancien = active; active = i; elan = 0; i.entree = calme.matches ? 0 : DUREE_ENTREE;
  if (!enAR) { i.lacet = profil(i); i.place = i.racine.visible = i.ombre.visible = true; orbite = 2.5; } else if (ancien?.place) {
    // Un grand objet déplacé à la main emporte le socle ; un petit, venu près de la personne, le laisse en place.
    if (ancien.max >= PETIT) { socle.x = ancien.racine.position.x; socle.z = ancien.racine.position.z; }
    installer(i, socle);
    i.ancre = ancien.ancre; i.posAncre = ancien.posAncre; ancien.ancre = null; fixer(i);
  } else if (!ancien) { tAttente = 0; surface = null; }
  if (ancien) retirer(ancien);
  signaler();
}
/** Envoie l’état à l’interface. */
function signaler() { prevenir({ type: "etat", ar: enAR, actif: active?.def.id || null, place: !!active?.place }); }
function direTaille() { prevenir({ type: "taille", echelle: active.echelle }); }

/* ===== SECTION : Pose dans la pièce ===== */
/** Angle qui présente le plus grand côté face à la personne. */
function profil(i) { return i.dims.z > i.dims.x * 1.3 ? Math.PI / 2 : 0; }
function rayon(i) { return (Math.hypot(i.dims.x, i.dims.z) / 2) * i.echelle; }
/** Installe l’objet à son socle. Un petit objet se rapproche et monte vers le regard, sans changer de taille. */
function installer(i, s) {
  const cam = camera.getWorldPosition(v1), dir = v2.set(s.x - cam.x, 0, s.z - cam.z); let d = dir.length(); dir.normalize();
  i.surTable = s.surTable; i.sol = s.sol; i.repos = s.sol + (s.surTable ? Math.min(i.def.hauteur || 0, 0.12) : i.def.hauteur || 0);
  if (i.max < PETIT && !s.surTable && i.def.hauteur > 0) { d = Math.min(d, 0.4 + i.max * 1.4); i.repos = Math.max(i.repos, cam.y - 0.25 - i.dims.y / 2); }
  i.racine.position.set(cam.x + dir.x * d, i.repos, cam.z + dir.z * d);
  i.lacet = Math.atan2(-dir.x, -dir.z) + profil(i);
}
/** Présente l’objet au point visé, assez loin de la personne et tourné vers elle. */
function presenter(i, point, surTable) {
  const cam = camera.getWorldPosition(v1), dir = v2.set(point.x - cam.x, 0, point.z - cam.z);
  if (dir.length() < 0.05) camera.getWorldDirection(dir).setY(0);
  const d = Math.max(dir.length(), surTable ? 0 : rayon(i) + 0.7); dir.normalize();
  socle = { x: cam.x + dir.x * d, z: cam.z + dir.z * d, sol: point.y, surTable }; installer(i, socle);
  i.racine.visible = i.ombre.visible = true;
}
/** Fixe l’objet dans la pièce et retient sa position de départ (pour le double appui). */
function fixer(i) {
  i.place = i.racine.visible = i.ombre.visible = true; reticule.visible = false; veutPoser = false;
  i.depart = { x: i.racine.position.x, z: i.racine.position.z, lacet: i.lacet, repos: i.repos };
  try { navigator.vibrate?.(30); } catch (e) { /* facultatif */ }
}
/** À chaque image, avant la pose : l’objet suit le point visé au sol. */
function viser(frame, ref, dt) {
  tAttente += dt;
  let trouve = null; const yTel = camera.getWorldPosition(v3).y;
  for (const r of frame.getHitTestResults(sourceSol)) {
    const m = r.getPose(ref)?.transform.matrix;
    if (m && m[5] > 0.85 && yTel - m[13] > 0.2) { trouve = { r, p: new THREE.Vector3(m[12], m[13], m[14]) }; break; }     // surface tournée vers le haut, et sous le téléphone
  }
  const i = active;
  if (trouve) {
    // Le point visé est adouci pour que l’objet ne tremble pas.
    surface = surface ? surface.lerp(trouve.p, Math.min(1, dt * 12)) : trouve.p.clone();
    presenter(i, surface, yTel - surface.y < 0.9);
  } else if (veutPoser && tAttente > DELAI_SECOURS) {
    // Pose de secours : 1,5 m devant la personne, 1,3 m sous le téléphone.
    const p = camera.getWorldPosition(new THREE.Vector3()), d = camera.getWorldDirection(new THREE.Vector3()).setY(0);
    if (d.length() < 0.05) d.set(0, 0, -1);
    p.addScaledVector(d.normalize(), 1.5); p.y -= 1.3; presenter(i, p, false);
  } else { surface = null; veutPoser = false; i.racine.visible = i.ombre.visible = reticule.visible = false; prevenir({ type: "cible", etat: tAttente > DELAI_SECOURS ? "secours" : "cherche" }); return; }
  if (veutPoser) {
    fixer(i); i.entree = calme.matches ? 0 : DUREE_ENTREE; signaler();
    // L’ancre corrige la position quand le téléphone affine sa compréhension de la pièce.
    if (trouve?.r.createAnchor) try { trouve.r.createAnchor().then((a) => { if (i === active) i.ancre = a; }).catch(() => {}); } catch (e) { /* ancres non gérées */ }
    return;
  }
  reticule.visible = true; reticule.position.set(socle.x, i.sol + 0.005, socle.z);
  reticule.scale.setScalar(1.3 + Math.sin(tAttente * 5) * 0.15);
  // Position du rond à l’écran : la petite étiquette « Appuie » s’y accroche.
  v3.copy(reticule.position).project(camera);
  prevenir({ type: "cible", etat: "prete", x: (v3.x + 1) / 2 * innerWidth, y: (1 - v3.y) / 2 * innerHeight });
}
function suivreAncre(i, frame, ref) {
  if (!i.ancre || !i.place) return;
  const p = frame.getPose(i.ancre.anchorSpace, ref)?.transform.position;
  if (!p) return;
  if (i.posAncre) {
    v1.set(p.x, p.y, p.z).sub(i.posAncre);
    i.racine.position.add(v1); i.sol += v1.y; i.repos += v1.y; i.depart.x += v1.x; i.depart.z += v1.z; i.depart.repos += v1.y; socle.x += v1.x; socle.z += v1.z; socle.sol += v1.y; i.posAncre.set(p.x, p.y, p.z);
  } else i.posAncre = new THREE.Vector3(p.x, p.y, p.z);
}

/* ===== SECTION : Mouvements de l’objet ===== */
function centre(i, sortie) { return sortie.copy(i.racine.position).setY(i.racine.position.y + (i.dims.y * i.echelle) / 2); }
function eloignement(i) { return camera.getWorldPosition(v1).distanceTo(centre(i, v2)); }
/** Rapproche l’objet (mètres > 0) ou l’éloigne (mètres < 0), sans changer sa taille. */
function avancer(i, metres) {
  const cam = camera.getWorldPosition(v1), dir = v2.subVectors(cam, centre(i, v3)), grand = i.max * i.echelle > GRAND;
  if (grand || metres < 0) dir.y = 0;                 // les grands objets glissent au sol ; les autres montent vers le regard
  const d = dir.length(), mini = grand ? rayon(i) + 0.3 : Math.max(0.3, i.max * i.echelle * 0.35 + 0.1);
  if (d < 0.001) return;
  const pas = metres > 0 ? Math.min(metres, Math.max(0, d - mini)) : Math.max(metres, Math.min(0, d - DISTANCE_MAX));
  i.racine.position.addScaledVector(dir.divideScalar(d), pas);
  // En s’éloignant, l’objet redescend doucement à sa hauteur de départ.
  if (metres < 0) i.racine.position.y += (i.repos - i.racine.position.y) * Math.min(1, -metres * 1.2);
}
/** Pincer : l’objet vient d’abord vers la personne ; tout près, il grossit. Le geste inverse fait le chemin inverse. */
function zoomer(k) {
  const i = active; if (!i?.place || !(k > 0)) return;
  if (!enAR) { orbite = Math.min(6, Math.max(0.6, orbite / k)); return; }
  const taille = i.echelle;
  if (k < 1 && i.echelle > 1) i.echelle = Math.max(1, i.echelle * k); else {
    const d = eloignement(i); avancer(i, d - d / k);
    const reste = k / (d / Math.max(0.01, eloignement(i)));
    if (k > 1 && reste > 1.001) i.echelle = Math.min(4, i.echelle * reste);
  }
  if (i.echelle !== taille) direTaille();
}
/** Un doigt : tourner. */
function tourner(dx, dy, dt) { active.lacet += dx * 0.01; active.tangage = Math.max(-1.4, Math.min(1.4, active.tangage + dy * 0.008)); elan = Math.max(-5, Math.min(5, (dx * 0.01) / Math.max(dt, 0.012))); }
/** Deux doigts qui glissent : l’objet suit les doigts, à gauche, à droite, en haut, en bas. */
function deplacer(dx, dy) {
  const i = active; if (!enAR) return;
  const m = (2 * Math.max(eloignement(i), 0.3)) / (camera.projectionMatrix.elements[5] * innerHeight);      // mètres par pixel à cette distance
  const face = camera.getWorldDirection(v1).setY(0); if (face.length() < 0.05) return; face.normalize();
  i.racine.position.x += -face.z * dx * m; i.racine.position.z += face.x * dx * m;
  i.racine.position.y = Math.max(i.sol, i.racine.position.y - dy * m); i.repos = i.racine.position.y;
}
/** Double appui : l’objet revient à sa place, droit et en taille réelle. */
function remettre() {
  const i = active; elan = 0; i.tangage = 0; i.echelle = 1; i.entree = calme.matches ? 0 : DUREE_ENTREE;
  if (!enAR) { orbite = 2.5; i.lacet = profil(i); return; }
  i.repos = i.depart.repos;
  i.racine.position.set(i.depart.x, i.repos, i.depart.z); i.lacet = i.depart.lacet; direTaille();
}

/* ===== SECTION : Gestes tactiles ===== */
function brancherGestes() {
  const doigts = new Map(); let parcours = 0, multiple = false, ecart = 0, mx = 0, my = 0, dernierAppui = -1e4, dernierGeste = 0;
  const duo = () => { const [a, b] = [...doigts.values()]; return [Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2]; };
  gestes.addEventListener("pointerdown", (e) => {
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); elan = 0;
    try { gestes.setPointerCapture(e.pointerId); } catch (x) { /* pointeur déjà relâché */ }
    if (doigts.size === 1) { parcours = 0; multiple = false; }
    if (doigts.size === 2) { multiple = true; [ecart, mx, my] = duo(); }
  });
  gestes.addEventListener("pointermove", (e) => {
    const p = doigts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; parcours += Math.abs(dx) + Math.abs(dy);
    if (!active?.place) return;
    if (doigts.size === 1) { if (parcours > 6 && !multiple) tourner(dx, dy, (e.timeStamp - dernierGeste) / 1000); dernierGeste = e.timeStamp; return; }
    if (doigts.size !== 2) return;
    const [d, x, y] = duo();
    zoomer(d / Math.max(ecart, 1)); deplacer(x - mx, y - my); ecart = d; mx = x; my = y;
  });
  const fin = (e) => {
    if (!doigts.delete(e.pointerId)) return;
    if (multiple || e.timeStamp - dernierGeste > 80) elan = 0;          // doigt arrêté avant d’être levé : pas d’élan
    if (e.type !== "pointerup" || doigts.size || multiple || parcours > 6) return;
    elan = 0; prevenir({ type: "appui" });
    if (active && !active.place) { veutPoser = true; return; }
    const t = e.timeStamp; if (active && t - dernierAppui < 350) { dernierAppui = -1e4; remettre(); } else dernierAppui = t;
  };
  gestes.addEventListener("pointerup", fin); gestes.addEventListener("pointercancel", fin);
  gestes.addEventListener("wheel", (e) => { e.preventDefault(); zoomer(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
}

/* ===== SECTION : Boucle d’affichage ===== */
function boucle(temps, frame) {
  const dt = Math.min(0.1, Math.max(0, (temps - avant) / 1000)); avant = temps;
  if (enAR && frame) {
    // En RA, la caméra 3D suit le téléphone : on met sa position à jour avant tout calcul.
    rendu.xr.updateCamera(camera);
    const ref = rendu.xr.getReferenceSpace();
    if (active && !active.place && sourceSol) viser(frame, ref, dt);
    if (active) suivreAncre(active, frame, ref);
  }
  if (active) {
    const i = active;
    // L’objet lancé du doigt continue de tourner, puis ralentit.
    if (Math.abs(elan) > 0.02) { i.lacet += elan * dt; elan *= Math.exp(-dt * 2.6); }
    // Entrée en scène : un tour sur lui-même en grandissant.
    if (i.place && i.entree > 0) i.entree = Math.max(0, i.entree - dt);
    const e = i.place ? Math.pow(i.entree / DUREE_ENTREE, 3) : 0;
    i.racine.scale.setScalar(i.echelle * (1 - e * 0.6)); i.orient.rotation.set(i.tangage, i.lacet - e * Math.PI * 2, 0, "XYZ"); i.anim?.update(dt);
    const cote = Math.max(1, i.max * i.echelle * 4);
    i.ombre.position.set(i.racine.position.x, i.sol + 0.002, i.racine.position.z); i.ombre.scale.set(cote, 1, cote);
  }
  if (active) {
    const t = active.max * active.echelle;
    if (!enAR) {
      // Aperçu : la caméra recule selon la taille et la forme de l’écran, pour que l’objet tienne toujours.
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2, haut = zone.clientHeight, large = Math.max(active.dims.x, active.dims.z) * active.echelle;
      // Cinéma : l’objet occupe les trois quarts de la vidéo, comme l’image qu’il remplace.
      const recul = ecranVideo ? Math.max((large * haut) / (0.96 * ecranVideo.l * tan), (active.dims.y * active.echelle * haut) / (0.82 * ecranVideo.h * tan)) * (orbite / 2.5) + active.max / 2 : (t / Math.min(1, innerHeight <= 480 ? camera.aspect * 0.4 : camera.aspect)) * 0.55 * orbite; centre(active, v1);
      camera.near = recul / 100; camera.far = recul * 10 + t * 4; camera.position.set(v1.x, v1.y + recul * (ecranVideo ? 0.06 : 0.22), v1.z + recul); camera.lookAt(v1); camera.updateProjectionMatrix();
    }
    const portee = Math.max(0.6, t * 1.2);
    soleil.target.position.copy(active.racine.position); soleil.position.copy(active.racine.position).add(v2.set(0.5, 2.4, 0.7).multiplyScalar(portee));
    const c = soleil.shadow.camera; c.left = c.bottom = -portee; c.right = c.top = portee; c.near = 0.01; c.far = portee * 3 + 4; c.updateProjectionMatrix();
  }
  rendu.render(scene, camera);
}

/* ===== SECTION : Ouverture et fermeture ===== */
export async function arDisponible() { try { return !!(await navigator.xr?.isSessionSupported("immersive-ar")); } catch (e) { return false; } }
/** Lance la réalité augmentée. À appeler directement depuis un toucher (exigence du navigateur). */
export async function ouvrirAR(racineInterface) {
  const s = await navigator.xr.requestSession("immersive-ar", { requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay", "anchors"], domOverlay: { root: racineInterface } });
  try {
    creerRendu(); numero++;
    s.addEventListener("end", () => { session = null; fermer(); prevenir({ type: "fin" }); });
    await rendu.xr.setSession(s);
    const vue = await s.requestReferenceSpace("viewer");
    sourceSol = await s.requestHitTestSource({ space: vue });
  } catch (e) {
    // Sans cette fermeture, un échec laisserait un écran noir.
    try { await s.end(); } catch (x) { /* déjà fermée */ }
    throw e;
  }
  camera.clearViewOffset(); session = s; enAR = true; avant = performance.now();
  // Sans boutons à l’écran (rare), un toucher suffit pour poser l’objet.
  if (!s.domOverlayState) s.addEventListener("select", () => { if (active && !active.place) veutPoser = true; });
  rendu.setAnimationLoop(boucle);
}
/** Affiche ou cache l’objet en cours (cinéma : la vidéo parle d’autre chose). */
export function montrer(oui) { if (active) active.racine.visible = active.ombre.visible = oui && active.place; }
/** Indique la taille de la vidéo à l’écran, ou null hors du cinéma. */
export function cadrerVideo(rect) { ecranVideo = rect; dimensionner(); }
export function ouvrirApercu() {
  creerRendu(); numero++; enAR = false; avant = performance.now(); dimensionner(); rendu.setAnimationLoop(boucle);
}
/** Ferme la vue 3D et libère la mémoire. */
export function fermer() {
  if (session) { session.end().catch(() => {}); return; }       // l’événement « end » rappelle cette fonction
  if (!rendu) return;
  numero++; elan = 0; veutPoser = false; surface = null; enAR = false; sourceSol = null; rendu.setAnimationLoop(null);
  if (active) retirer(active); active = null; reticule.visible = false;
  camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
}
/** Position de l’objet actif et du téléphone : sert uniquement aux essais automatiques. */
export function diagnostic() {
  return { enAR, id: active?.def.id, visible: active?.racine.visible, place: !!active?.place, objet: active?.racine.position.toArray(), sol: active?.sol, echelle: active?.echelle, lacet: active?.lacet, ancre: !!active?.ancre, cam: camera?.getWorldPosition(new THREE.Vector3()).toArray() };
}
