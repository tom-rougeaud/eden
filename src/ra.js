/*
 * Projet : Eden  ·  Version : 2.0.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : afficher les modèles 3D, en réalité augmentée (WebXR) ou en simple aperçu, et les piloter au doigt.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/* ===== SECTION : Constantes ===== */
const DELAI_POSE = 0.7;          // s : durée pendant laquelle la surface doit rester stable avant la pose automatique
const DELAI_EXIGENCE = 9;        // s : au-delà, un grand objet accepte aussi une surface haute (table, lit)
const DISTANCE_MAX = 8;          // m
const GRAND = 1.8;               // m : au-delà, l’objet reste au sol quand il s’approche

/* ===== SECTION : État ===== */
let rendu = null, scene, camera, soleil, reticule, zone, gestes, prevenir = () => {};
let instances = [], active = null, enAR = false, session = null, sourceSol = null, avecSurcouche = false;
let mode = "deplacer", poussee = 0, orbite = 2.5, poserVite = false, tAttente = 0, tStable = 0, ySurface = null, numero = 0, avant = 0;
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
function dimensionner() {
  if (!rendu || rendu.xr.isPresenting || !zone.clientWidth) return;
  rendu.setSize(zone.clientWidth, zone.clientHeight);
  const l = zone.clientWidth, h = zone.clientHeight, couche = h <= 480 && l > h;
  camera.aspect = l / h;
  // Décale l’image pour que l’objet reste visible à côté (écran couché) ou au-dessus du panneau.
  camera.setViewOffset(l, h, couche ? l * 0.25 : 0, couche ? 0 : h * 0.13, l, h);
}

/* ===== SECTION : Chargement d’un modèle ===== */
const chargeur = new GLTFLoader();
/** Lit un fichier .glb (adresse ou fichier rangé dans l’appareil). */
async function lireGlb(source) {
  if (typeof source === "string") return chargeur.loadAsync(source);
  return chargeur.parseAsync(await source.arrayBuffer(), "");
}
/** Mesure un modèle, en mètres, tel qu’il est écrit dans son fichier. */
export async function mesurer(source) {
  const g = await lireGlb(source), t = new THREE.Box3().setFromObject(g.scene).getSize(new THREE.Vector3());
  liberer(g.scene);
  return Math.max(t.x, t.y, t.z);
}
function liberer(objet) {
  objet.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const m of [o.material].flat()) { for (const v of Object.values(m)) if (v?.isTexture) { v.dispose(); v.source?.data?.close?.(); } m.dispose(); }
  });
}
/** Fabrique une instance : racine (position du bas) > orient (rotation autour du centre) > modèle. */
async function creerInstance(def) {
  const g = await lireGlb(def.fichier), objet = g.scene;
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
  return { def, racine, orient, ombre, anim, dims: t.multiplyScalar(k), max: brut * k, echelle: 1, lacet: 0, tangage: 0, place: false, sol: 0, repos: 0, ancre: null, posAncre: null };
}
function retirer(i) {
  scene.remove(i.racine, i.ombre); liberer(i.racine); i.ombre.geometry.dispose(); i.ombre.material.dispose();
  try { i.ancre?.delete(); } catch (e) { /* ancre déjà perdue */ }
}

/* ===== SECTION : Choix des modèles affichés ===== */
/** Affiche un modèle (ou le sélectionne s’il est déjà là). En RA, plusieurs modèles restent visibles ensemble. */
export async function afficher(def) {
  const jeton = numero;                              // évite d’ajouter un modèle après la fermeture
  let i = instances.find((x) => x.def.id === def.id);
  if (!i) {
    prevenir({ type: "charge", nom: def.nom });
    try { i = await creerInstance(def); } catch (e) { if (jeton === numero) prevenir({ type: "erreur", texte: "Le modèle « " + def.nom + " » ne s’ouvre pas. Il faut un fichier .glb non compressé." }); return; }
    if (jeton !== numero || instances.some((x) => x.def.id === def.id)) { retirer(i); return; }
    instances.push(i);
  }
  // Un modèle encore en attente de pose laisse sa place au nouveau.
  if (enAR) for (const x of instances.filter((y) => !y.place && y !== i)) { retirer(x); instances.splice(instances.indexOf(x), 1); }
  active = i;
  if (enAR) { if (!i.place) attendrePose(); } else {
    instances.forEach((x) => { x.racine.visible = x.ombre.visible = x === i; });
    if (!i.place) { i.lacet = profil(i); i.place = true; }
    recadrer();
  }
  signaler();
}
export function masquer() {
  if (!active) return;
  retirer(active); instances.splice(instances.indexOf(active), 1);
  active = instances.at(-1) || null; reticule.visible = false; signaler();
}
export function reposer() { if (active && enAR) { active.place = false; active.racine.visible = active.ombre.visible = false; active.echelle = 1; active.tangage = 0; attendrePose(); signaler(); } }
function attendrePose() { tAttente = tStable = 0; ySurface = null; poserVite = false; }
/** Envoie l’état à l’interface (modèles visibles, taille, étape). */
function signaler() {
  prevenir({ type: "etat", ar: enAR, visibles: instances.map((i) => i.def.id), actif: active?.def.id || null, place: !!active?.place, echelle: active?.echelle || 1, max: active ? active.max * active.echelle : 0, mode });
}

/* ===== SECTION : Pose dans la pièce ===== */
/** Angle qui présente le plus grand côté face à la personne. */
function profil(i) { return i.dims.z > i.dims.x * 1.3 ? Math.PI / 2 : 0; }
function rayon(i) { return (Math.hypot(i.dims.x, i.dims.z) / 2) * i.echelle; }
/** Cherche le plus petit décalage [côté, profondeur], en mètres, qui évite les objets déjà posés. */
function placeLibre(i, cam, dir, d) {
  const large = (x) => Math.max(x.dims.x, x.dims.z) * x.echelle, epais = (x) => Math.min(x.dims.x, x.dims.z) * x.echelle;
  const flotte = (x) => x.def.hauteur > 0;                   // deux objets en l’air s’empilent (voir « etage »)
  const autres = instances.filter((x) => x !== i && x.place && !(flotte(x) && flotte(i))).map((x) => {
    const dx = x.racine.position.x - cam.x, dz = x.racine.position.z - cam.z;
    return { cote: -dx * dir.z + dz * dir.x, fond: dx * dir.x + dz * dir.z - d, l: (large(x) + large(i)) / 2 + 0.1, e: (epais(x) + epais(i)) / 2 + 0.3 };
  });
  let mieux = [0, 0], cout = Infinity;
  for (let c = -2.4; c <= 2.41; c += 0.2) for (let f = 0; f <= 2.41; f += 0.2) {
    const prix = Math.abs(c) + f * 1.6;                     // on préfère « à côté » à « derrière », pour que rien ne soit caché
    if (prix < cout && !autres.some((a) => Math.abs(a.cote - c) < a.l && Math.abs(a.fond - f) < a.e)) { cout = prix; mieux = [c, f]; }
  }
  return mieux;
}
/** Présentoir : décale en hauteur un objet flottant pour qu’il n’en cache pas un autre. */
function etage(i, repos) {
  if (!(i.def.hauteur > 0)) return repos;
  const p = i.racine.position, voisins = instances.filter((x) => x !== i && x.place && x.def.hauteur > 0 && Math.hypot(x.racine.position.x - p.x, x.racine.position.z - p.z) < (x.max * x.echelle + i.max) / 2);
  for (const e of [0, 0.4, -0.4, 0.8, -0.75, 1.2]) if (!voisins.some((x) => Math.abs(x.racine.position.y - (repos + e)) < 0.36)) return repos + e;
  return repos;
}
/** Pose l’objet actif au point donné, assez loin de la personne et à côté des autres objets. */
function poser(point, surTable) {
  const i = active, cam = camera.getWorldPosition(v1);
  const dir = v2.set(point.x - cam.x, 0, point.z - cam.z);
  if (dir.length() < 0.05) camera.getWorldDirection(dir).setY(0);
  const d = Math.max(dir.length(), surTable ? 0 : rayon(i) + 0.7); dir.normalize();
  const [cote, fond] = surTable ? [0, 0] : placeLibre(i, cam, dir, d);
  i.racine.position.set(cam.x + dir.x * (d + fond) - dir.z * cote, 0, cam.z + dir.z * (d + fond) + dir.x * cote);
  i.sol = point.y;
  i.repos = point.y + (surTable ? Math.min(i.def.hauteur || 0, 0.12) : i.def.hauteur || 0);
  if (!surTable) i.repos = etage(i, i.repos);
  i.racine.position.y = i.repos;
  i.lacet = Math.atan2(-dir.x, -dir.z) + profil(i);
  i.place = i.racine.visible = i.ombre.visible = true;
  reticule.visible = false; poserVite = false;
  try { navigator.vibrate?.(30); } catch (e) { /* facultatif */ }
  signaler();
}
/** Pose de secours, sans surface : 1,5 m devant la personne, 1,3 m sous le téléphone. */
export function poserDevant() {
  if (!active || active.place) return;
  const c = camera.getWorldPosition(v3).clone(), d = camera.getWorldDirection(new THREE.Vector3()).setY(0);
  if (d.length() < 0.05) d.set(0, 0, -1);
  c.addScaledVector(d.normalize(), 1.5); c.y -= 1.3; poser(c, false);
}
/** À chaque image : cherche une surface horizontale et y pose l’objet dès qu’elle est stable. */
function chercherSurface(frame, ref, dt) {
  tAttente += dt;
  let trouve = null; const yTel = camera.getWorldPosition(v3).y;
  for (const r of frame.getHitTestResults(sourceSol)) {
    const m = r.getPose(ref)?.transform.matrix;
    if (m && m[5] > 0.85 && yTel - m[13] > 0.2) { trouve = { r, p: new THREE.Vector3(m[12], m[13], m[14]) }; break; }     // surface tournée vers le haut, et sous le téléphone
  }
  const attendait = tStable;
  if (!trouve) { reticule.visible = false; tStable = 0; ySurface = null; poserVite = false; return; }
  reticule.visible = true; reticule.position.copy(trouve.p); reticule.position.y += 0.005;
  const surTable = yTel - trouve.p.y < 0.9;
  // Un objet de plus d’un mètre attend le vrai sol plutôt qu’une table.
  const convient = active.max < 1 || !surTable || tAttente > DELAI_EXIGENCE;
  tStable = convient && ySurface !== null && Math.abs(trouve.p.y - ySurface) < 0.04 ? attendait + dt : 0;
  ySurface = trouve.p.y;
  if (tStable < DELAI_POSE && !poserVite) return;
  const i = active;
  poser(trouve.p, surTable);
  // L’ancre corrige la position quand le téléphone affine sa compréhension de la pièce.
  if (trouve.r.createAnchor) {
    try { i.ancre?.delete(); } catch (e) { /* déjà perdue */ }
    i.ancre = i.posAncre = null;
    try { trouve.r.createAnchor().then((a) => { i.ancre = a; }).catch(() => {}); } catch (e) { /* ancres non gérées */ }
  }
}
function suivreAncre(i, frame, ref) {
  if (!i.ancre || !i.place) return;
  const p = frame.getPose(i.ancre.anchorSpace, ref)?.transform.position;
  if (!p) return;
  if (i.posAncre) {
    v1.set(p.x, p.y, p.z).sub(i.posAncre);
    i.racine.position.add(v1); i.sol += v1.y; i.repos += v1.y; i.posAncre.set(p.x, p.y, p.z);
  } else i.posAncre = new THREE.Vector3(p.x, p.y, p.z);
}

/* ===== SECTION : Commandes ===== */
export function choisirMode(m) { mode = m; signaler(); }
/** Bouton maintenu : 1 = approcher, -1 = éloigner, 0 = arrêt. */
export function pousser(sens) { poussee = sens; }
export function changerTaille(k) {
  if (!active) return;
  active.echelle = k === null ? 1 : Math.min(5, Math.max(0.05, active.echelle * k));
  if (!enAR) recadrer();
  signaler();
}
function centre(i, sortie) { return sortie.copy(i.racine.position).setY(i.racine.position.y + (i.dims.y * i.echelle) / 2); }
/** Déplace l’objet vers la personne (mètres > 0) ou l’éloigne (mètres < 0). La taille ne change pas. */
function avancer(i, metres) {
  if (!enAR) { orbite = Math.min(6, Math.max(0.7, orbite - metres)); return; }
  const cam = camera.getWorldPosition(v1), dir = v2.subVectors(cam, centre(i, v3)), grand = i.max * i.echelle > GRAND;
  if (grand || metres < 0) dir.y = 0;                 // les grands objets glissent au sol ; les autres montent vers le regard
  const d = dir.length(), mini = grand ? rayon(i) + 0.3 : Math.max(0.3, i.max * i.echelle * 0.35 + 0.1);
  if (d < 0.001) return;
  const pas = metres > 0 ? Math.min(metres, Math.max(0, d - mini)) : Math.max(metres, Math.min(0, d - DISTANCE_MAX));
  i.racine.position.addScaledVector(dir.divideScalar(d), pas);
  // En s’éloignant, l’objet redescend doucement à sa hauteur de départ.
  if (metres < 0) i.racine.position.y += (i.repos - i.racine.position.y) * Math.min(1, -metres * 1.2);
}
/** Glisser d’un doigt : l’effet dépend du mode choisi. */
function glisser(dx, dy) {
  const i = active; if (!i?.place) return;
  if (!enAR || mode === "tourner") { i.lacet += dx * 0.01; i.tangage = Math.max(-1.4, Math.min(1.4, i.tangage + dy * 0.008)); return; }
  const d = camera.getWorldPosition(v1).distanceTo(centre(i, v2));
  const m = (2 * Math.max(d, 0.3)) / (camera.projectionMatrix.elements[5] * innerHeight);      // mètres par pixel à cette distance
  if (mode === "hauteur") { i.racine.position.y = Math.max(i.sol, i.racine.position.y - dy * m); return; }
  const face = camera.getWorldDirection(v1).setY(0);
  if (face.length() < 0.05) return;
  face.normalize(); v2.set(-face.z, 0, face.x);
  v3.copy(i.racine.position).addScaledVector(v2, dx * m).addScaledVector(face, -dy * m * 1.6);
  if (v3.distanceTo(camera.getWorldPosition(v1)) < DISTANCE_MAX) i.racine.position.copy(v3);
}
/** Toucher bref : pose l’objet en attente, ou sélectionne l’objet touché. */
function toucher(x, y) {
  if (!enAR || !active) return;
  if (!active.place) { poserVite = true; return; }
  const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  const h = r.intersectObjects(instances.filter((i) => i.place).map((i) => i.racine), true)[0];
  if (h) { active = instances.find((i) => { let o = h.object; while (o && o !== i.racine) o = o.parent; return o; }) || active; signaler(); }
}

/* ===== SECTION : Gestes tactiles ===== */
function brancherGestes() {
  const doigts = new Map(); let parcours = 0, multiple = false, ecart = 0, angle = 0;
  const duo = () => { const [a, b] = [...doigts.values()]; return [Math.hypot(a.x - b.x, a.y - b.y), Math.atan2(b.y - a.y, b.x - a.x)]; };
  gestes.addEventListener("pointerdown", (e) => {
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { gestes.setPointerCapture(e.pointerId); } catch (x) { /* pointeur déjà relâché */ }
    if (doigts.size === 1) { parcours = 0; multiple = false; }
    if (doigts.size === 2) { multiple = true; [ecart, angle] = duo(); }
  });
  gestes.addEventListener("pointermove", (e) => {
    const p = doigts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; parcours += Math.abs(dx) + Math.abs(dy);
    if (doigts.size === 1) { if (parcours > 6 && !multiple) glisser(dx, dy); return; }
    if (doigts.size !== 2 || !active?.place) return;
    const [d, a] = duo();
    // Écarter les doigts rapproche l’objet ; les faire pivoter le tourne.
    const loin = enAR ? camera.getWorldPosition(v1).distanceTo(centre(active, v2)) : orbite;
    avancer(active, loin * (1 - ecart / Math.max(d, 1)));
    let da = a - angle; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    active.lacet -= da; ecart = d; angle = a;
  });
  const fin = (e) => {
    if (!doigts.delete(e.pointerId)) return;
    if (e.type === "pointerup" && !doigts.size && !multiple && parcours <= 6) toucher(e.clientX, e.clientY);
  };
  gestes.addEventListener("pointerup", fin); gestes.addEventListener("pointercancel", fin);
  gestes.addEventListener("wheel", (e) => { e.preventDefault(); if (active?.place) avancer(active, -e.deltaY * 0.002); }, { passive: false });
}

/* ===== SECTION : Boucle d’affichage ===== */
function recadrer() { orbite = 2.5; }
function boucle(temps, frame) {
  const dt = Math.min(0.1, Math.max(0, (temps - avant) / 1000)); avant = temps;
  if (enAR && frame) {
    // En RA, la caméra 3D suit le téléphone : on met sa position à jour avant tout calcul.
    rendu.xr.updateCamera(camera);
    const ref = rendu.xr.getReferenceSpace();
    if (active && !active.place && sourceSol) chercherSurface(frame, ref, dt);
    for (const i of instances) suivreAncre(i, frame, ref);
  }
  if (poussee && active?.place) avancer(active, poussee * dt * (enAR ? 0.35 + camera.getWorldPosition(v1).distanceTo(centre(active, v2)) * 0.7 : 1.6));
  for (const i of instances) {
    i.racine.scale.setScalar(i.echelle); i.orient.rotation.set(i.tangage, i.lacet, 0, "XYZ"); i.anim?.update(dt);
    const cote = Math.max(1, i.max * i.echelle * 4);
    i.ombre.position.set(i.racine.position.x, i.sol + 0.002, i.racine.position.z); i.ombre.scale.set(cote, 1, cote);
  }
  if (active) {
    const t = active.max * active.echelle;
    if (!enAR) {
      // Aperçu : la caméra recule selon la taille et la forme de l’écran, pour que l’objet tienne toujours.
      const recul = (t / Math.min(1, innerHeight <= 480 ? camera.aspect * 0.4 : camera.aspect)) * 0.55 * orbite; centre(active, v1);
      camera.near = recul / 100; camera.far = recul * 10 + t * 4; camera.position.set(v1.x, v1.y + recul * 0.22, v1.z + recul); camera.lookAt(v1); camera.updateProjectionMatrix();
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
  camera.clearViewOffset(); session = s; enAR = true; mode = "deplacer"; avant = performance.now();
  avecSurcouche = !!s.domOverlayState;
  // Sans boutons à l’écran (rare), un toucher suffit pour poser l’objet.
  if (!avecSurcouche) s.addEventListener("select", () => { if (active && !active.place) poserVite = true; });
  rendu.setAnimationLoop(boucle);
}
export function ouvrirApercu() {
  creerRendu(); numero++; enAR = false; avant = performance.now(); dimensionner(); rendu.setAnimationLoop(boucle);
}
/** Ferme la vue 3D et libère la mémoire. */
export function fermer() {
  if (session) { session.end().catch(() => {}); return; }       // l’événement « end » rappelle cette fonction
  if (!rendu) return;
  numero++; poussee = 0; enAR = false; sourceSol = null; rendu.setAnimationLoop(null);
  instances.forEach(retirer); instances = []; active = null; reticule.visible = false; reticule.matrixAutoUpdate = true;
  camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
}
/** Position de l’objet actif et du téléphone : sert uniquement aux essais automatiques. */
export function diagnostic() {
  return { enAR, n: instances.length, place: !!active?.place, objet: active?.racine.position.toArray(), sol: active?.sol, echelle: active?.echelle, lacet: active?.lacet, ancre: !!active?.ancre, cam: camera?.getWorldPosition(new THREE.Vector3()).toArray() };
}
