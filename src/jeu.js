/*
 * Projet : Le QG d’Eden  ·  Version : 2.5.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : le jeu « Eden’s War ». Il repère les murs (ou joue dehors, sans mur), place des cibles en bois, et compte les points.
 * Étapes : reperage des murs -> choix de l’arme -> compte à rebours -> partie -> résultat.
 */
import * as THREE from "three";
import { moteur, lireGlb, liberer } from "./ra.js";
import { dessinerMire, LUNETTES } from "./mires.js";
import * as Son from "./sons.js";

/* ===== SECTION : Réglages du jeu ===== */
const MURS_MINI = 4, MURS_MAXI = 18;          // emplacements repérés
const ECART_MURS = 0.45;                      // m entre deux emplacements
const PRES = 0.7, LOIN = 7;                   // m : distances acceptées pour un mur
const BAS = 0.75, HAUTE = 1.85;               // m au-dessus du sol : ni trop bas, ni trop haut
const OEIL = 1.45;                            // m : hauteur supposée du téléphone quand le sol n’est pas encore trouvé
/* Tailles des cibles : rayon (m), coefficient de points, fréquence. Plus c’est petit, plus ça rapporte. */
const TAILLES = [{ rayon: 0.22, points: 1, part: 0.3 }, { rayon: 0.15, points: 1.5, part: 0.36 }, { rayon: 0.095, points: 2.5, part: 0.2 }, { rayon: 0.11, points: 4, part: 0.14, or: true }];
/* Caractère de chaque famille : cadence (s), rafale, points, dispersion (radians), recul (radians), rechargement (s). */
const GENRES = {
  pistolet: { cadence: 0.2, points: 1.3, ecart: 0.006, recul: 0.03, recharge: 1.3 },
  fusil: { cadence: 0.95, points: 2.2, ecart: 0.002, recul: 0.055, recharge: 1.9, culasse: true },
  semi: { cadence: 0.33, points: 1.5, ecart: 0.003, recul: 0.04, recharge: 1.6 },
  auto: { cadence: 0.105, rafale: true, points: 0.8, ecart: 0.013, recul: 0.012, recharge: 1.7 },
  mitrailleuse: { cadence: 0.066, rafale: true, points: 0.6, ecart: 0.02, recul: 0.011, recharge: 2.6 },
  lunette: { cadence: 1.05, points: 2.6, ecart: 0.0008, recul: 0.06, recharge: 2, culasse: true },
  roquette: { cadence: 1.2, points: 1, ecart: 0.002, recul: 0.08, recharge: 1.8, souffle: 0.75 },      // souffle : rayon de l’explosion (m)
  futur: { cadence: 0.6, points: 1.9, ecart: 0.001, recul: 0.045, recharge: 1.5 },
};

/* ===== SECTION : État ===== */
const $ = (id) => document.getElementById(id);
let M = null, scene = null, camera, options = null, session = null, sourceMur = null, virtuel = false, ouvert = false;
let etat = "", murs = [], cibles = [], debris = [], trous = [], arme = null, armeDef = null, chargementArme = 0, avant = 0;
let restant = 0, dureePartie = 30, prochaine = 0, dernierTir = 0, appuie = false, balles = 0, rechargeFin = 0, reculY = 0, reculX = 0, compte = 0, dernierTic = 0;
let sol = null, dehors = false, tPortee = 0;
let score = 0, tirs = 0, touches = 0, plusLoin = 0, stable = null, tRepere = 0, regard = { x: 0, y: 0 };
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), HAUT = new THREE.Vector3(0, 1, 0);
const metres = (d) => d.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " m";

/* ===== SECTION : Matières et formes partagées ===== */
let formes = null;
/** Dessine la face d’une cible : anneaux clairs et foncés, centre rouge ou doré. */
function face(or) {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
  const anneaux = or ? ["#b98a3c", "#e8c67c", "#b98a3c", "#fff1c9"] : ["#efe4cb", "#2b3a5e", "#efe4cb", "#b84a38"];
  anneaux.forEach((coul, i) => { g.fillStyle = coul; g.beginPath(); g.arc(128, 128, 128 * (1 - i / 4), 0, 7); g.fill(); });
  // Veines du bois, très légères.
  g.globalAlpha = 0.1; g.strokeStyle = "#3a2412"; for (let y = 6; y < 256; y += 9) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 6 * Math.sin(y), 170, y - 5 * Math.cos(y), 256, y + 3); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function halo(couleurs) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), d = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  couleurs.forEach(([p, coul]) => d.addColorStop(p, coul)); g.fillStyle = d; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
/** Découpe un disque en morceaux irréguliers : ce sont eux qui volent quand la cible se casse. */
function decouper() {
  const parts = [], N = 8, angles = Array.from({ length: N }, (_, i) => (i + (Math.random() - 0.5) * 0.5) * (2 * Math.PI) / N), milieux = angles.map(() => 0.38 + Math.random() * 0.24), pt = (a, r) => new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  for (let i = 0; i < N; i++) {
    const a = angles[i], j = (i + 1) % N, b = angles[j] + (j ? 0 : 2 * Math.PI), arc = [0, 0.25, 0.5, 0.75, 1].map((t) => pt(a + (b - a) * t, 1));
    for (const contour of [[pt(0, 0), pt(a, milieux[i]), pt(b, milieux[j])], [pt(a, milieux[i]), ...arc, pt(b, milieux[j])]]) {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(contour), { depth: 0.14, bevelEnabled: false }), pos = g.attributes.position, uv = g.attributes.uv;
      for (let k = 0; k < pos.count; k++) uv.setXY(k, (pos.getX(k) + 1) / 2, (pos.getY(k) + 1) / 2);
      g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); parts.push({ g, c });
    }
  }
  return parts;
}
function preparerFormes() {
  if (formes) return;
  const bois = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.8 });
  formes = {
    disque: new THREE.CylinderGeometry(1, 1, 0.14, 48).rotateX(Math.PI / 2), bois,
    faces: [face(false), face(true)].map((map) => [bois, new THREE.MeshStandardMaterial({ map, roughness: 0.7 }), bois]),
    plan: new THREE.PlaneGeometry(1, 1), ombre: new THREE.MeshBasicMaterial({ map: halo([[0, "rgba(0,0,0,.55)"], [0.72, "rgba(0,0,0,.38)"], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false }),
    eclat: new THREE.BoxGeometry(0.03, 0.008, 0.012), morceaux: decouper(), pied: new THREE.CylinderGeometry(0.016, 0.02, 1, 12).translate(0, -0.5, 0), poussiere: new THREE.MeshStandardMaterial({ color: 0x9a8f7c, roughness: 1 }), trou: new THREE.MeshBasicMaterial({ map: halo([[0, "rgba(10,10,14,1)"], [0.3, "rgba(20,18,20,.95)"], [0.42, "rgba(190,180,165,.6)"], [1, "rgba(190,180,165,0)"]]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    repere: new THREE.RingGeometry(0.045, 0.06, 40), or: new THREE.MeshBasicMaterial({ color: 0xe3b878, transparent: true, opacity: 0.95 }),
    flamme: new THREE.SpriteMaterial({ map: halo([[0, "rgba(255,250,225,1)"], [0.3, "rgba(255,205,120,.9)"], [1, "rgba(255,140,50,0)"]]), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }),
    douille: new THREE.CylinderGeometry(0.004, 0.004, 0.022, 10), laiton: new THREE.MeshStandardMaterial({ color: 0xb98a3c, metalness: 0.9, roughness: 0.35 }),
  };
}

/* ===== SECTION : Ouverture et fermeture ===== */
/** Prépare la scène du jeu, séparée de celle des histoires. */
function preparerScene() {
  M = moteur(); preparerFormes();
  scene = new THREE.Scene(); scene.environment = M.environnement; camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.02, 60);
  const s = new THREE.DirectionalLight(0xffffff, 1.5); s.position.set(1, 3, 2); scene.add(s);
  murs = []; cibles = []; debris = []; trous = []; arme = null; armeDef = null; sol = null; dehors = false; regard = { x: 0, y: 0 }; reculX = reculY = 0; appuie = false; stable = null; tRepere = 0;
}
/** Lance le jeu chez soi, avec la caméra. À appeler depuis un toucher. */
export async function jouerAR(o) {
  options = o; Son.reveillerSons();
  const s = await navigator.xr.requestSession("immersive-ar", { requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay", "anchors", "depth-sensing"], domOverlay: { root: $("jeu") }, depthSensing: { usagePreference: ["cpu-optimized"], dataFormatPreference: ["luminance-alpha", "unsigned-short", "float32"] } });
  try {
    preparerScene(); virtuel = false;
    s.addEventListener("end", () => { session = null; terminer(); });
    await M.rendu.xr.setSession(s);
    const vue = await s.requestReferenceSpace("viewer");
    // On demande aussi les plans : les murs unis n’ont pas assez de détails pour les simples points.
    try { sourceMur = await s.requestHitTestSource({ space: vue, entityTypes: ["plane", "point"] }); } catch (e) { sourceMur = await s.requestHitTestSource({ space: vue }); }
  } catch (e) { try { await s.end(); } catch (x) { /* déjà fermée */ } throw e; }
  session = s; demarrer();
}
/** Version sans caméra : une salle en 3D, on vise en glissant le doigt. */
export function jouerVirtuel(o) {
  options = o; Son.reveillerSons(); preparerScene(); virtuel = true;
  const L = 6, H = 2.8, y0 = -1.5, mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });
  const plancher = new THREE.Mesh(new THREE.PlaneGeometry(L, L).rotateX(-Math.PI / 2), mat(0x6b4a33)); plancher.position.y = y0;
  const plafond = new THREE.Mesh(new THREE.PlaneGeometry(L, L).rotateX(Math.PI / 2), mat(0xd8d2c4)); plafond.position.y = y0 + H; scene.add(plancher, plafond);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2, n = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), m = new THREE.Mesh(new THREE.PlaneGeometry(L, H), mat(k % 2 ? 0x8d97ad : 0xa3a9b5));
    m.position.copy(n).multiplyScalar(-L / 2).setY(y0 + H / 2); m.rotation.y = a; scene.add(m);
    const plinthe = new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, 0.03), mat(0xe9e2d2)); plinthe.position.copy(m.position).setY(y0 + 0.06).addScaledVector(n, 0.015); plinthe.rotation.y = a; scene.add(plinthe);
    if (k !== 2) for (const [x, y] of [[-1.9, 0.35], [-0.7, -0.35], [0.5, 0.5], [1.7, -0.1]]) ajouterMur(new THREE.Vector3(n.z * x, y, -n.x * x).addScaledVector(n, -L / 2 + 0.002), n.clone(), null, true);
  }
  sol = y0; demarrer(); allerChoix();
}
function demarrer() {
  ouvert = true; avant = performance.now(); $("jeu").hidden = false; $("jeu").classList.toggle("virtuel", virtuel);
  if (virtuel) { M.zone.hidden = false; dimensionner(); }
  $("j-fin").hidden = $("j-choix").hidden = $("j-tableau").hidden = $("j-bas").hidden = true; dessinerArmes();
  etat = "reperage"; $("j-mire").style.visibility = ""; $("jeu").classList.remove("lunette"); dessinerMire($("j-mire"), "repere"); $("j-repere").hidden = virtuel; $("j-suite").hidden = true; majRepere();
  M.rendu.setAnimationLoop(boucle);
}
export function quitter() { if (session) session.end().catch(() => {}); else terminer(); }
/** Range tout : appelée une seule fois, quelle que soit la façon de sortir. */
function terminer() {
  if (!ouvert) return;
  ouvert = false; etat = ""; appuie = false; sourceMur = null; chargementArme++; M.rendu.setAnimationLoop(null); if (arme) liberer(arme.groupe);
  scene.clear(); murs = []; cibles = []; debris = []; trous = []; arme = null; M.zone.hidden = true; $("jeu").hidden = true; $("j-pops").replaceChildren(); options.surFin();
}
function dimensionner() { if (!ouvert || !virtuel) return; M.rendu.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth > innerHeight ? 50 : 68; camera.updateProjectionMatrix(); }
addEventListener("resize", dimensionner);

/* ===== SECTION : Repérage des murs ===== */
/** Ajoute un emplacement de cible : un point du mur et sa direction (la « normale », qui sort du mur). */
function ajouterMur(p, n, resultat, discret) {
  const m = { p, n, ancre: null, posAncre: null, occupe: false, repere: null };
  if (!discret) {
    m.repere = new THREE.Mesh(formes.repere, formes.or); m.repere.position.copy(p).addScaledVector(n, 0.006); m.repere.rotation.y = Math.atan2(n.x, n.z); scene.add(m.repere);
    Son.mur(); try { navigator.vibrate?.(20); } catch (e) { /* facultatif */ }
    // L’ancre garde l’emplacement collé au vrai mur quand la personne marche.
    if (resultat?.createAnchor) try { resultat.createAnchor().then((a) => { m.ancre = a; }).catch(() => {}); } catch (e) { /* ancres non gérées */ }
  }
  murs.push(m);
}
/** Cherche une surface verticale au centre de l’écran : d’abord les plans connus, puis la carte de profondeur. */
function mesurerMur(frame, ref) {
  const cam = camera.getWorldPosition(v1);
  for (const r of sourceMur ? frame.getHitTestResults(sourceMur) : []) {
    const m = r.getPose(ref)?.transform.matrix; if (!m) continue;
    const n = new THREE.Vector3(m[4], m[5], m[6]); if (n.y > 0.8 && m[13] < cam.y - 0.7) sol = sol === null ? m[13] : Math.min(sol, m[13]);      // le sol est la surface plate la plus basse
    if (Math.abs(n.y) > 0.3) continue;            // m[4..6] : direction perpendiculaire à la surface
    return { p: new THREE.Vector3(m[12], m[13], m[14]), n, r };
  }
  const vue = frame.getViewerPose(ref)?.views[0]; let prof = null;
  try { prof = vue && session?.depthUsage === "cpu-optimized" ? frame.getDepthInformation(vue) : null; } catch (e) { /* profondeur non disponible */ }
  if (!prof) return null;
  const P = vue.projectionMatrix, point = (x, y) => { const d = prof.getDepthInMeters(x, y); return d > 0.2 ? new THREE.Vector3(((2 * x - 1 + P[8]) / P[0]) * d, ((1 - 2 * y + P[9]) / P[5]) * d, -d).applyMatrix4(camera.matrixWorld) : null; };
  const c = point(0.5, 0.5), g = point(0.36, 0.5), d = point(0.64, 0.5), h = point(0.5, 0.42), b = point(0.5, 0.58); if (!c || !g || !d || !h || !b) return null;
  // Surface plate : le centre doit se trouver au milieu des points voisins.
  const tolerance = 0.025 * c.distanceTo(cam) + 0.01;
  if (g.clone().add(d).multiplyScalar(0.5).distanceTo(c) > tolerance * 2 || h.clone().add(b).multiplyScalar(0.5).distanceTo(c) > tolerance * 2) return null;
  const n = d.sub(g).cross(h.sub(b)).normalize(); return Math.abs(n.y) > 0.3 ? null : { p: c, n, r: null };
}
function reperer(frame, ref, dt) {
  tRepere += dt; const t = mesurerMur(frame, ref), cam = camera.getWorldPosition(v2);
  if (!t) { stable = null; $("j-distance").textContent = "– m"; if (etat === "reperage" && tRepere > 12 && murs.length < MURS_MINI) $("j-consigne").textContent = "Mur uni ? Vise un cadre, une porte ou un coin. Ou joue sans mur."; return; }
  t.n.y = 0; t.n.normalize(); if (t.n.dot(v3.subVectors(cam, t.p)) < 0) t.n.negate();
  const d = t.p.distanceTo(cam); if (etat === "reperage") $("j-distance").textContent = metres(d);
  const hauteur = t.p.y - niveauSol(cam);
  // Le mur doit rester le même pendant un quart de seconde.
  stable = stable && stable.n.dot(t.n) > 0.96 && Math.abs(v3.subVectors(t.p, stable.p).dot(t.n)) < 0.08 ? { ...t, t: stable.t + dt } : { ...t, t: 0 };
  if (stable.t < 0.25 || d < PRES || d > LOIN || murs.length >= MURS_MAXI || hauteur < BAS || hauteur > HAUTE || murs.some((m) => m.p.distanceTo(t.p) < ECART_MURS)) return;
  ajouterMur(t.p, t.n, t.r, false); if (etat !== "reperage") murs.at(-1).repere.visible = false; majRepere();
}
function majRepere() {
  const n = murs.length; $("j-murs").textContent = n + (n > 1 ? " emplacements" : " emplacement"); $("j-suite").hidden = n < MURS_MINI;
  $("j-consigne").textContent = n < MURS_MINI ? "Vise tes murs, lentement. Une porte ou une armoire marche aussi." : n < 9 ? "Bravo ! Continue pour avoir des cibles partout." : "Parfait, ta pièce est prête.";
}
const niveauSol = (cam) => sol ?? cam.y - OEIL;
/** Dehors, ou sans mur : les cibles montent sur des piquets plantés autour de la personne, de 3 à 7 m. */
function jouerDehors() {
  const cam = camera.getWorldPosition(new THREE.Vector3()), face = camera.getWorldDirection(new THREE.Vector3()), a0 = Math.atan2(-face.x, -face.z); sol = niveauSol(cam); dehors = true;
  murs.forEach((m) => { if (m.repere) scene.remove(m.repere); }); murs = [];
  for (let k = -5; k <= 5; k++) { const i = k + 5, a = a0 + k * 0.3, n = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); ajouterMur(cam.clone().addScaledVector(n, -[4, 6, 3, 5, 7][i % 5]).setY(sol + [1.35, 1, 1.6, 1.2][i % 4]), n, null, true); murs.at(-1).piquet = true; }
  allerChoix();
}
function suivreAncres(frame, ref) {
  for (const m of murs) {
    if (!m.ancre) continue; const p = frame.getPose(m.ancre.anchorSpace, ref)?.transform.position; if (!p) continue;
    if (m.posAncre) { v1.set(p.x, p.y, p.z).sub(m.posAncre); m.p.add(v1); m.repere?.position.add(v1); for (const c of cibles) if (c.mur === m && !c.tombe) c.base.add(v1); m.posAncre.set(p.x, p.y, p.z); } else m.posAncre = new THREE.Vector3(p.x, p.y, p.z);
  }
}

/* ===== SECTION : Arme tenue en main ===== */
function dessinerArmes() {
  $("j-armes").replaceChildren(...options.armes.map((a) => options.carte(a.modele, () => prendreArme(a))));
}
/** Charge l’arme et la tourne pour que le canon pointe droit devant. */
async function prendreArme(a) {
  const jeton = ++chargementArme; armeDef = a; for (const b of $("j-armes").children) b.setAttribute("aria-pressed", String(b.dataset.id === a.modele.id));
  $("j-nom").textContent = a.modele.nom; dessinerMire($("j-mire"), a.mire); $("jeu").classList.toggle("lunette", LUNETTES.includes(a.mire)); $("j-go").disabled = true;
  let g; try { g = (await lireGlb(a.modele.fichier)).scene; } catch (e) { if (jeton === chargementArme) message("Cette arme ne s’ouvre pas. Vérifie ta connexion.", 4000); return; }
  if (jeton !== chargementArme || !ouvert) { liberer(g); return; }
  const b = new THREE.Box3().setFromObject(g), t = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), brut = Math.max(t.x, t.y, t.z), long = a.modele.taille;
  g.position.sub(c); // L’arme occupe la tranche de profondeur la plus proche : elle ne s’enfonce jamais dans un mur.
  g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.onBeforeRender = (r) => r.getContext().depthRange(0, 0.02); o.onAfterRender = (r) => r.getContext().depthRange(0, 1); } });
  const taille = new THREE.Group(), profil = new THREE.Group(), droit = new THREE.Group(), pointe = new THREE.Group(), tenue = new THREE.Group(), groupe = new THREE.Group();
  taille.add(g); taille.scale.setScalar(long / brut); profil.add(taille); profil.rotation.y = t.z > t.x * 1.3 ? Math.PI / 2 : 0; droit.add(profil); droit.rotation.z = THREE.MathUtils.degToRad(a.incline || 0); pointe.add(droit); pointe.rotation.y = (a.sens * Math.PI) / 2;
  // Bas à droite de l’écran, canon légèrement tourné vers le point visé.
  tenue.add(pointe); tenue.position.set(0.085 + long * 0.02, -0.12 - long * 0.035, -(0.3 + long * 0.4)); tenue.rotation.set(0.03, 0.07, 0); groupe.add(tenue);
  if (a.decale) tenue.position.add(v1.fromArray(a.decale));      // arme encombrante : un peu plus loin du regard
  const flamme = new THREE.Sprite(formes.flamme); flamme.position.set(0, (t.y / brut) * long * 0.22, -long / 2 - 0.03); flamme.visible = false; flamme.renderOrder = 101; tenue.add(flamme);
  const lueur = new THREE.PointLight(0xffc27a, 0, 3); flamme.add(lueur);
  if (arme) { scene.remove(arme.groupe); liberer(arme.groupe); }
  arme = { groupe, tenue, flamme, lueur, base: tenue.position.clone(), genre: GENRES[a.genre], q: null, coup: 0 }; scene.add(groupe);
  balles = a.chargeur; rechargeFin = 0; majBalles(); $("j-go").disabled = false;
}
/** L’arme suit le téléphone avec un très léger retard, borné : on ne peut pas la déplacer à la main. */
function tenirArme(dt, t) {
  if (!arme) return;
  camera.getWorldQuaternion(q1); arme.q ??= q1.clone(); arme.q.slerp(q1, 1 - Math.exp(-dt * 20)); const a = arme.q.angleTo(q1); if (a > 0.07) arme.q.slerp(q1, 1 - 0.07 / a);
  arme.groupe.quaternion.copy(arme.q); camera.getWorldPosition(arme.groupe.position); if (etat === "choix") arme.groupe.rotateX(virtuel && innerWidth > innerHeight ? 0.2 : 0.36);      // au-dessus du panneau pendant le choix
  arme.groupe.visible = etat !== "reperage" && etat !== "fin";
  arme.coup *= Math.exp(-dt * 14); const r = rechargeFin > t ? Math.sin(Math.PI * Math.min(1, (rechargeFin - t) / (arme.genre.recharge * 1000))) : 0;
  arme.tenue.position.set(arme.base.x, arme.base.y - r * 0.12 + Math.sin(t / 900) * 0.0015, arme.base.z + arme.coup * 0.05); arme.tenue.rotation.set(0.03 + arme.coup * 0.13 - r * 0.5, 0.07, r * 0.25);
  if (arme.flamme.visible && t - dernierTir > 45) { arme.flamme.visible = false; arme.lueur.intensity = 0; }
}

/* ===== SECTION : Tir ===== */
/** Direction réelle du tir : le centre de l’écran, décalé par le recul. */
function viseur(ecart) { return v2.set(reculX + (Math.random() - 0.5) * 2 * ecart, reculY + (Math.random() - 0.5) * 2 * ecart, -1).normalize().applyQuaternion(camera.getWorldQuaternion(q1)); }
function tirer(t) {
  const a = arme?.genre; if (!a || etat !== "partie" || rechargeFin > t || t - dernierTir < a.cadence * 1000) return;
  if (!balles) { recharger(t); return; }
  dernierTir = t; balles--; tirs++; majBalles(); Son.tir(armeDef.genre); if (a.culasse && balles) Son.culasse(); try { navigator.vibrate?.(a.rafale ? 12 : 28); } catch (e) { /* facultatif */ }
  arme.coup = 1; arme.flamme.visible = true; arme.flamme.material.rotation = Math.random() * 6; arme.flamme.scale.setScalar(0.1 + Math.random() * 0.07); arme.lueur.intensity = 1.6; ejecter();
  const o = camera.getWorldPosition(new THREE.Vector3()), dir = viseur(a.ecart).clone();
  reculY = Math.min(0.12, reculY + a.recul); reculX += (Math.random() - 0.5) * a.recul * 0.5;
  const vu = chercher(o, dir);
  if (vu && a.souffle) exploser(o.clone().addScaledVector(dir, vu.d), vu, a.souffle);
  else if (vu?.c) toucher(vu.c, vu.r, vu.d, o.clone().addScaledVector(dir, vu.d), dir);
  else if (vu) percer(o.addScaledVector(dir, vu.d), vu.n);
  if (!balles) recharger(t);
}
/** Trouve ce qui est visé : une cible d’abord, sinon un mur, sinon le sol. Donne aussi la distance. */
function chercher(o, dir) {
  let choix = null;
  for (const c of cibles) { if (c.tombe || c.age < 0.08) continue; const k = c.mur.n.dot(dir); if (k > -0.05) continue; const d = v3.subVectors(c.groupe.position, o).dot(c.mur.n) / k; if (d < 0.1) continue; const r = v1.copy(o).addScaledVector(dir, d).distanceTo(c.groupe.position) / c.rayon; if (r <= 1.06 && (!choix || d < choix.d)) choix = { c, d, r, n: c.mur.n }; }
  if (choix) return choix;
  for (const m of murs) { if (m.piquet) continue; const k = m.n.dot(dir); if (k > -0.05) continue; const d = v3.subVectors(m.p, o).dot(m.n) / k; if (d > 0.1 && (!choix || d < choix.d) && v1.copy(o).addScaledVector(dir, d).distanceTo(m.p) < (virtuel ? 3 : 1.2)) choix = { d, n: m.n }; }
  if (sol !== null && dir.y < -0.02) { const d = (sol - o.y) / dir.y; if (d > 0.1 && d < 15 && (!choix || d < choix.d)) choix = { d, n: HAUT }; }
  return choix;
}
/** Lance-roquettes : tout ce qui est dans le souffle est touché. */
function exploser(p, vu, rayon) {
  Son.explosion(p); eclater(p, vu.n, 22, formes.poussiere, 2);
  const boule = new THREE.Sprite(formes.flamme); boule.position.copy(p); boule.scale.setScalar(0.9); scene.add(boule); debris.push({ m: boule, v: new THREE.Vector3(), r: 0, vie: 0.22, fixe: true });
  for (const c of [...cibles]) { const e = c.groupe.position.distanceTo(p); if (!c.tombe && e < rayon + c.rayon) toucher(c, Math.min(0.95, e / rayon), vu.d, p, v2.subVectors(c.groupe.position, p).normalize().clone()); }
  if (!vu.c) percer(p, vu.n, 0.3);
}
function recharger(t) { if (!arme || rechargeFin > t || balles === armeDef.chargeur) return; rechargeFin = t + arme.genre.recharge * 1000; Son.recharger(arme.genre.recharge); $("j-balles").textContent = "Recharge…"; }
function majBalles() { $("j-balles").textContent = balles + " / " + armeDef.chargeur; }
function percer(p, n, taille = 0.035) {
  const m = new THREE.Mesh(formes.plan, formes.trou); m.scale.setScalar(taille); m.position.copy(p).addScaledVector(n, 0.004); m.quaternion.setFromUnitVectors(v1.set(0, 0, 1), n); scene.add(m); trous.push(m);
  if (trous.length > 40) scene.remove(trous.shift()); Son.impactMur(p); eclater(p, n, 4, formes.poussiere, 0.6);
}
function ejecter() { const m = new THREE.Mesh(formes.douille, formes.laiton), c = camera.getWorldQuaternion(new THREE.Quaternion()); m.position.copy(new THREE.Vector3(0.1, -0.09, -0.38).applyQuaternion(c)).add(camera.getWorldPosition(v1)); scene.add(m); debris.push({ m, v: new THREE.Vector3(1.1 + Math.random() * 0.5, 1.3, 0.2).applyQuaternion(c), r: 14, vie: 0.7 }); }
function eclater(p, n, nombre, matiere, force) { for (let i = 0; i < nombre; i++) { const m = new THREE.Mesh(formes.eclat, matiere); m.position.copy(p); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); m.scale.setScalar(0.4 + Math.random()); scene.add(m); debris.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.8, (Math.random() - 0.5) * 2).multiplyScalar(force).addScaledVector(n, 1.3 * force), r: 9, vie: 0.8 }); } }

/* ===== SECTION : Cibles ===== */
function faireCible() {
  const libres = murs.filter((m) => !m.occupe); if (!libres.length) return;
  // Trois fois sur quatre, la cible apparaît du côté où la personne regarde.
  const face = camera.getWorldDirection(new THREE.Vector3()), cam = camera.getWorldPosition(new THREE.Vector3()), devant = libres.filter((m) => v1.subVectors(m.p, cam).normalize().dot(face) > 0.45);
  const choix = devant.length && Math.random() < 0.75 ? devant : libres, mur = choix[Math.floor(Math.random() * choix.length)], d = mur.p.distanceTo(cam);
  let tirage = Math.random(); const taille = TAILLES.find((x) => (tirage -= x.part) < 0) || TAILLES[1], or = !!taille.or, rayon = taille.rayon * (1 + Math.max(0, d - 3) * 0.12);      // un peu plus grande au loin, pour rester visible
  const groupe = new THREE.Group(), disque = new THREE.Mesh(formes.disque, formes.faces[or ? 1 : 0]), ombre = new THREE.Mesh(formes.plan, formes.ombre);
  disque.scale.set(rayon, rayon, rayon * 0.9); disque.position.z = rayon * 0.1; ombre.scale.setScalar(rayon * 2.5); ombre.position.set(rayon * 0.1, -rayon * 0.16, 0.003); groupe.add(ombre, disque);
  // Hauteur variée, mais toujours entre BAS et HAUTE.
  const y0 = niveauSol(cam), base = mur.p.clone(); base.y = Math.min(y0 + HAUTE, Math.max(y0 + BAS, base.y + (Math.random() - 0.5) * 0.4));
  let pied = null; if (mur.piquet) { ombre.visible = false; pied = new THREE.Mesh(formes.pied, formes.bois); scene.add(pied); }
  groupe.position.copy(base); groupe.rotation.y = Math.atan2(mur.n.x, mur.n.z); groupe.scale.setScalar(0.001); scene.add(groupe); mur.occupe = true;
  const avancement = 1 - restant / dureePartie; cibles.push({ groupe, disque, ombre, pied, base, mur, or, rayon, coef: taille.points, age: 0, vie: (or ? 2.6 : 4.2) - avancement * 1.1, tombe: false, mobile: Math.random() < 0.2 + avancement * 0.35, phase: Math.random() * 6 }); Son.cibleApparait(base, or);
}
function toucher(c, r, d, impact, dir) {
  touches++; plusLoin = Math.max(plusLoin, d); const anneau = r < 0.25 ? 50 : r < 0.5 ? 30 : r < 0.75 ? 20 : 10, gain = Math.round((anneau * c.coef * arme.genre.points * (1 + d / 10)) / 5) * 5; score += gain; $("j-score").textContent = score;
  c.tombe = true; c.age = 0; c.mur.occupe = false; Son.cibleTouchee(c.groupe.position, c.or); briser(c, impact, dir); c.groupe.visible = false;
  // Le gain s’affiche à l’endroit touché, avec la distance mesurée.
  v1.copy(c.groupe.position).project(camera); const p = document.createElement("p"); p.className = anneau === 50 || c.or ? "fort" : ""; p.append("+" + gain, Object.assign(document.createElement("small"), { textContent: metres(d) }));
  p.style.left = ((v1.x + 1) / 2) * 100 + "%"; p.style.top = ((1 - v1.y) / 2) * 100 + "%"; $("j-pops").append(p); setTimeout(() => p.remove(), 950);
}
/** Casse la cible : chaque morceau garde son bout de dessin et part loin du point d’impact. */
function briser(c, impact, dir) {
  const matieres = [formes.faces[c.or ? 1 : 0][1], formes.bois]; c.groupe.updateMatrixWorld(true);
  for (const { g, c: centre } of formes.morceaux) {
    const m = new THREE.Mesh(g, matieres); m.scale.setScalar(c.rayon * c.groupe.scale.x); m.position.copy(centre).multiplyScalar(c.rayon).applyMatrix4(c.groupe.matrixWorld); m.quaternion.copy(c.groupe.quaternion); scene.add(m);
    const v = new THREE.Vector3().subVectors(m.position, impact), l = v.length(); v.multiplyScalar(1 / Math.max(0.03, l)).multiplyScalar(0.7 + 1.2 * Math.random() * (1 - Math.min(0.7, l / (c.rayon * 2)))).addScaledVector(c.mur.n, c.mur.piquet ? -0.2 : 0.7 + Math.random() * 0.7).addScaledVector(dir, c.mur.piquet ? 1.2 : 0); v.y += 0.9;
    debris.push({ m, v, r: (Math.random() - 0.5) * 16, vie: 1.3 + Math.random() * 0.4, k: m.scale.x });
  }
  eclater(impact, c.mur.n, 10, c.or ? formes.laiton : formes.bois, 1);
}
function animer(dt) {
  for (const c of [...cibles]) {
    c.age += dt;
    const y0 = c.pied ? sol : 0;
    if (c.tombe) { if (c.pied) c.pied.scale.y = Math.max(0.001, c.pied.scale.y * Math.exp(-dt * 12)); if (c.pied) c.pied.position.y = sol + c.pied.scale.y; if (!c.pied || c.age > 0.4) oter(c); continue; }
    // Ouverture en ressort, balancement pendant la vie, puis fermeture.
    const a = Math.min(1, c.age / 0.24), o = a < 1 ? 1 - Math.pow(1 - a, 3) * Math.cos(a * 7) : 1, f = Math.min(1, Math.max(0, (c.vie - c.age) / 0.2)), e = Math.max(0.001, o * f); c.groupe.scale.setScalar(e);
    c.disque.rotation.z = Math.sin(c.age * 3 + c.phase) * 0.16; c.groupe.position.copy(c.base);
    if (c.mobile) { const g = Math.sin(c.age * 2.2) * 0.2; c.groupe.position.x += c.mur.n.z * g; c.groupe.position.z -= c.mur.n.x * g; }      // glisse le long du mur, sans s’en décoller
    if (c.pied) { const h = Math.max(0.01, (c.base.y - y0) * Math.min(1, e)); c.groupe.position.y = y0 + h; c.pied.position.copy(c.groupe.position).addScaledVector(c.mur.n, -0.03); c.pied.scale.y = h; }
    if (c.age > c.vie) { c.mur.occupe = false; oter(c); }
  }
  const y0 = sol ?? -OEIL;
  for (const d of [...debris]) {
    d.vie -= dt; if (d.vie < 0) { scene.remove(d.m); debris.splice(debris.indexOf(d), 1); continue; }
    if (d.fixe) { d.m.scale.multiplyScalar(1 + dt * 4); continue; }
    d.v.y -= 9.8 * dt; d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += d.r * dt; d.m.rotation.z += d.r * 0.7 * dt;
    if (d.m.position.y < y0 + 0.01) { d.m.position.y = y0 + 0.01; d.v.set(d.v.x * 0.5, Math.abs(d.v.y) * 0.3, d.v.z * 0.5); d.r *= 0.4; }      // rebond sur le sol
    if (d.k && d.vie < 0.3) d.m.scale.setScalar(d.k * d.vie / 0.3);
  }
}
function oter(c) { scene.remove(c.groupe); if (c.pied) scene.remove(c.pied); cibles.splice(cibles.indexOf(c), 1); }
/** Flèche sur le bord : elle indique le côté d’une cible hors de l’écran. */
function flecher() {
  let cote = 0; const vues = cibles.filter((c) => !c.tombe);
  if (etat === "partie" && vues.length && !vues.some((c) => { v1.copy(c.groupe.position).project(camera); return v1.z < 1 && Math.abs(v1.x) < 1 && Math.abs(v1.y) < 1; })) { v1.copy(vues[0].groupe.position).applyMatrix4(camera.matrixWorldInverse); cote = v1.x < 0 ? -1 : 1; }
  $("j-gauche").hidden = cote !== -1; $("j-droite").hidden = cote !== 1;
}

/* ===== SECTION : Déroulement ===== */
let minuteurMessage = 0;
function message(texte, ms = 0) { clearTimeout(minuteurMessage); $("j-message").textContent = texte; if (ms) minuteurMessage = setTimeout(() => { $("j-message").textContent = ""; }, ms); }
function allerChoix() {
  etat = "choix"; $("j-mire").style.visibility = ""; for (const m of murs) if (m.repere) m.repere.visible = false;
  $("j-repere").hidden = $("j-fin").hidden = $("j-tableau").hidden = $("j-bas").hidden = true; $("j-choix").hidden = false; message(""); majDuree();
  if (!armeDef || !arme) prendreArme(options.armes[0]); else { dessinerMire($("j-mire"), armeDef.mire); $("jeu").classList.toggle("lunette", LUNETTES.includes(armeDef.mire)); }
}
function majDuree() { for (const b of $("j-durees").children) b.setAttribute("aria-pressed", String(+b.dataset.s === dureePartie)); }
function lancer() {
  Son.reveillerSons(); $("j-mire").style.visibility = ""; $("jeu").classList.toggle("lunette", LUNETTES.includes(armeDef.mire)); etat = "compte"; compte = 3.999; dernierTic = 4; score = tirs = touches = plusLoin = 0; restant = dureePartie; balles = armeDef.chargeur; rechargeFin = 0; dernierTir = 0; reculX = reculY = 0; appuie = false;
  [...cibles].forEach(oter); trous.forEach((m) => scene.remove(m)); cibles = []; trous = []; murs.forEach((m) => { m.occupe = false; });
  $("j-choix").hidden = $("j-fin").hidden = true; $("j-tableau").hidden = $("j-bas").hidden = false; $("j-score").textContent = 0; majBalles(); majChrono();
}
function majChrono() { $("j-chrono").textContent = Math.ceil(restant); $("j-chrono").classList.toggle("urgent", restant <= 5 && etat === "partie"); }
function conclure() {
  etat = "fin"; appuie = false; cibles.forEach((c) => { c.vie = c.tombe ? c.vie : Math.min(c.vie, c.age + 0.2); });
  const cle = "record.tir." + dureePartie, ancien = parseInt(options.lire(cle), 10) || 0, record = score > ancien; if (record) options.ecrire(cle, score);
  Son.fin(record); $("j-bas").hidden = $("j-tableau").hidden = true; $("j-fin").hidden = false; $("jeu").classList.remove("lunette"); $("j-mire").style.visibility = "hidden";
  $("f-titre").textContent = record ? "Nouveau record !" : "Temps écoulé"; $("f-score").textContent = score; $("f-touches").textContent = touches; $("f-precision").textContent = tirs ? Math.round((touches / tirs) * 100) + " %" : "–"; $("f-loin").textContent = touches ? metres(plusLoin) : "–"; $("f-record").textContent = Math.max(score, ancien);
}
function boucle(temps, frame) {
  const reel = Math.min(0.5, Math.max(0, (temps - avant) / 1000)), dt = Math.min(0.1, reel), t = performance.now(); avant = temps;
  if (frame && !virtuel) { M.rendu.xr.updateCamera(camera); const ref = M.rendu.xr.getReferenceSpace(); if (ref) { if (etat === "reperage" || (etat === "choix" && !dehors)) reperer(frame, ref, dt); suivreAncres(frame, ref); } } else if (virtuel) { camera.rotation.set(regard.y, regard.x, 0, "YXZ"); camera.updateMatrixWorld(); }
  if (etat === "compte") { compte -= dt; const n = Math.floor(compte); if (n < dernierTic) { dernierTic = n; if (n > 0) { message(String(n)); Son.bip(false); } else { message("Feu !", 700); Son.bip(true); etat = "partie"; prochaine = 0.1; dernierTic = 99; } } }
  if (etat === "partie") {
    restant -= reel; prochaine -= dt;      // le chrono suit le temps réel, même si l’affichage ralentit
 majChrono();
    if (restant <= 5 && Math.ceil(restant) !== dernierTic && restant > 0) { dernierTic = Math.ceil(restant); Son.tic(); }
    const avancement = 1 - restant / dureePartie, vivantes = cibles.filter((c) => !c.tombe).length;
    if ((prochaine <= 0 && vivantes < 2 + Math.floor(avancement * 2.5)) || !vivantes) { faireCible(); prochaine = 1.15 - avancement * 0.55; }
    if (rechargeFin && t >= rechargeFin) { rechargeFin = 0; balles = armeDef.chargeur; majBalles(); }
    if (appuie && arme?.genre.rafale) tirer(t);
    if (restant <= 0) conclure();
  }
  reculY *= Math.exp(-dt * 7); reculX *= Math.exp(-dt * 7);
  // La mire suit le point réellement visé.
  v1.set(reculX, reculY, -1).multiplyScalar(5).applyMatrix4(camera.matrixWorld).project(camera); const mx = ((v1.x + 1) / 2) * innerWidth, my = etat === "choix" ? innerHeight * 0.25 : ((1 - v1.y) / 2) * innerHeight;
  $("j-mire").style.transform = "translate(" + mx.toFixed(1) + "px," + my.toFixed(1) + "px) translate(-50%,-50%)"; $("jeu").style.setProperty("--mx", mx + "px"); $("jeu").style.setProperty("--my", my + "px");
  Son.ecouter(camera.getWorldPosition(v1), camera.getWorldDirection(v2), v3.copy(HAUT).applyQuaternion(camera.getWorldQuaternion(q1)));
  // Distance de ce qui est visé, mise à jour dix fois par seconde.
  tPortee += dt; if (etat === "partie" && tPortee > 0.1) { tPortee = 0; const vu = chercher(camera.getWorldPosition(new THREE.Vector3()), camera.getWorldDirection(new THREE.Vector3())); $("j-portee").textContent = vu ? metres(vu.d) : ""; } else if (etat !== "partie") $("j-portee").textContent = "";
  tenirArme(dt, t); animer(dt); flecher(); M.rendu.render(scene, camera);
}

/* ===== SECTION : Commandes ===== */
/** À appeler une fois au démarrage de l’appli. */
export function brancherJeu() {
  const clic = (id, f) => $(id).addEventListener("click", f);
  clic("j-quitter", quitter); clic("f-quitter", quitter); clic("j-suite", allerChoix); clic("j-dehors", jouerDehors); clic("j-go", lancer); clic("f-rejouer", lancer); clic("f-arme", allerChoix); clic("j-recharger", () => recharger(performance.now()));
  for (const b of $("j-durees").children) b.addEventListener("click", () => { dureePartie = +b.dataset.s; majDuree(); });
  clic("j-son", () => { const m = $("j-son").getAttribute("aria-pressed") !== "true"; $("j-son").setAttribute("aria-pressed", String(m)); Son.couperSon(m); });
  $("jeu").addEventListener("beforexrselect", (e) => e.preventDefault());
  const presser = (e) => { e.preventDefault(); appuie = true; tirer(performance.now()); }, relacher = () => { appuie = false; };
  $("j-feu").addEventListener("pointerdown", presser); for (const f of ["pointerup", "pointercancel", "lostpointercapture"]) $("j-feu").addEventListener(f, relacher); $("j-feu").addEventListener("contextmenu", (e) => e.preventDefault());
  // Chez soi : toucher l’écran tire aussi. Sans caméra : glisser vise, toucher tire.
  let doigt = null; const z = $("j-zone");
  z.addEventListener("pointerdown", (e) => { try { z.setPointerCapture(e.pointerId); } catch (x) { /* pointeur relâché */ } doigt = { id: e.pointerId, x: e.clientX, y: e.clientY, parcours: 0 }; if (!virtuel) presser(e); });
  z.addEventListener("pointermove", (e) => { if (!virtuel || !doigt || e.pointerId !== doigt.id) return; const dx = e.clientX - doigt.x, dy = e.clientY - doigt.y; doigt.x = e.clientX; doigt.y = e.clientY; doigt.parcours += Math.abs(dx) + Math.abs(dy); regard.x += dx * 0.0032; regard.y = Math.max(-0.9, Math.min(0.9, regard.y + dy * 0.0032)); });
  const lever = (e) => { if (!doigt || e.pointerId !== doigt.id) return; if (virtuel && e.type === "pointerup" && doigt.parcours < 8) tirer(performance.now()); doigt = null; relacher(); };
  z.addEventListener("pointerup", lever); z.addEventListener("pointercancel", lever);
  addEventListener("keydown", (e) => { if (!ouvert) return; if (e.key === "Escape") quitter(); if (e.code === "Space" && etat === "partie") { e.preventDefault(); if (!e.repeat) { appuie = true; tirer(performance.now()); } } }); addEventListener("keyup", (e) => { if (e.code === "Space") relacher(); });
}
export const enJeu = () => ouvert;
/** Sert uniquement aux essais automatiques. */
export function diagnostic() { return { etat, sol, debris: debris.length, tailles: cibles.map((c) => +c.rayon.toFixed(3)), murs: murs.map((m) => [...m.p.toArray(), ...m.n.toArray()].map((x) => +x.toFixed(2))), cibles: cibles.filter((c) => !c.tombe).map((c) => c.groupe.position.toArray().map((x) => +x.toFixed(3))), score, tirs, touches, balles, restant, cam: camera.getWorldPosition(new THREE.Vector3()).toArray(), regard, arme: armeDef?.modele.id }; }
export function viserPour(p) { const o = camera.getWorldPosition(new THREE.Vector3()), d = new THREE.Vector3(...p).sub(o); regard.x = Math.atan2(-d.x, -d.z); regard.y = Math.atan2(d.y, Math.hypot(d.x, d.z)); }
