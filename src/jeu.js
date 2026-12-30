/*
 * Projet : Le QG d’Eden  ·  Version : 2.7.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : le moteur commun aux deux jeux de tir. « Taupe Gun » : on tire au doigt sur des soldats qui jaillissent de trous.
 *        « Eden’s War » : Il repère les murs (ou joue dehors, sans mur), place des cibles en bois, et compte les points.
 * Étapes : reperage des murs -> choix de l’arme -> compte à rebours -> partie -> résultat.
 */
import * as THREE from "three";
import { moteur, liberer } from "./ra.js";
import { chargerArme } from "./arme.js";
import { creerChamp } from "./taupe.js";
import { dessinerMire, LUNETTES } from "./mires.js";
import * as Son from "./sons.js";
import { construirePiece } from "./piece.js";

/* ===== SECTION : Réglages du jeu ===== */
const MURS_MINI = 4, MURS_MAXI = 26;          // emplacements repérés
const ECART_MURS = 0.45;                      // m entre deux emplacements
const PRES = 0.7, LOIN = 7;                   // m : distances acceptées pour un mur
const BAS = 0.75, HAUTE = 1.85;               // m au-dessus du sol : ni trop bas, ni trop haut
const OEIL = 1.45;                            // m : hauteur supposée du téléphone quand le sol n’est pas encore trouvé
/* Tailles des cibles : rayon (m), coefficient de points, fréquence. Plus c’est petit, plus ça rapporte. */
const TAILLES = [{ rayon: 0.22, points: 1, part: 0.3 }, { rayon: 0.15, points: 1.5, part: 0.36 }, { rayon: 0.095, points: 2.5, part: 0.2 }, { rayon: 0.11, points: 4, part: 0.14, or: true }];
/* Combo : la jauge monte à chaque cible, descend avec le temps et à chaque tir raté. Pleine, elle multiplie les points. */
const COMBO = { maxi: 5, touche: 0.3, centre: 0.45, rate: 0.22, chute: 0.055 };
const calme = matchMedia("(prefers-reduced-motion: reduce)");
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
let combo = 1, jauge = 0, comboMax = 1, secousse = 0, decor = null, pans = [], plans = new Map(), tPlans = 0;
let sol = null, dehors = false, tPortee = 0;
let champ = null, pointe = { x: 0, y: -0.05 };      // terrain de Taupe Gun, et point visé au doigt (de -1 à 1)
let serie = 0;
let score = 0, tirs = 0, touches = 0, plusLoin = 0, stable = null, tRepere = 0, regard = { x: 0, y: 0 };
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), q4 = new THREE.Quaternion(), HAUT = new THREE.Vector3(0, 1, 0);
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
/** Quadrillage doré posé sur les murs reconnus : un carreau tous les 25 cm. */
function quadriller() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.fillStyle = "rgba(227,184,120,.28)"; g.fillRect(0, 0, 128, 128); g.strokeStyle = "rgba(255,226,170,1)"; g.lineWidth = 5; g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide });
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
    fumee: new THREE.SpriteMaterial({ map: halo([[0, "rgba(205,205,205,.5)"], [0.45, "rgba(180,180,180,.24)"], [1, "rgba(160,160,160,0)"]]), transparent: true, depthWrite: false }),
    etincelle: new THREE.SpriteMaterial({ map: halo([[0, "rgba(255,244,214,1)"], [0.35, "rgba(255,190,90,.9)"], [1, "rgba(255,120,30,0)"]]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    onde: new THREE.RingGeometry(0.82, 1, 48), balle: new THREE.CylinderGeometry(0.004, 0.004, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), trace: new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
    quadrillage: quadriller(), bord: new THREE.LineBasicMaterial({ color: 0xe3b878 }),
    douille: new THREE.CylinderGeometry(0.004, 0.004, 0.022, 10), laiton: new THREE.MeshStandardMaterial({ color: 0xb98a3c, metalness: 0.9, roughness: 0.35 }),
  };
}

/* ===== SECTION : Ouverture et fermeture ===== */
/** Prépare la scène du jeu, séparée de celle des histoires. */
function preparerScene() {
  M = moteur(); preparerFormes();
  scene = new THREE.Scene(); scene.environment = M.environnement; camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.02, 60);
  const s = new THREE.DirectionalLight(0xffffff, 1.5); s.position.set(1, 3, 2); scene.add(s);
  murs = []; cibles = []; debris = []; trous = []; arme = null; armeDef = null; sol = null; dehors = false; decor = null; pans = []; plans = new Map(); tPlans = 0; combo = comboMax = 1; jauge = secousse = 0; regard = { x: 0, y: 0 }; reculX = reculY = 0; appuie = false; stable = null; tRepere = 0;
}
/** Lance le jeu chez soi, avec la caméra. À appeler depuis un toucher. */
export async function jouerAR(o) {
  options = o; Son.reveillerSons();
  const s = await navigator.xr.requestSession("immersive-ar", { requiredFeatures: ["hit-test"], optionalFeatures: ["dom-overlay", "anchors", "depth-sensing", "plane-detection"], domOverlay: { root: $("jeu") }, depthSensing: { usagePreference: ["cpu-optimized"], dataFormatPreference: ["luminance-alpha", "unsigned-short", "float32"] } });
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
  const y0 = -1.5; decor = construirePiece(y0, (p, n) => ajouterMur(p, n, null, true)); scene.add(decor);
  sol = y0; demarrer(); allerChoix();
}
function demarrer() {
  ouvert = true; avant = performance.now(); $("jeu").hidden = false; $("jeu").classList.toggle("virtuel", virtuel); $("jeu").classList.toggle("taupe", !!champ); for (const i of document.querySelectorAll("#j-tete img,#j-fin img")) { i.src = options.logo; i.alt = options.titre; }
  if (virtuel) { M.zone.hidden = false; dimensionner(); }
  $("j-fin").hidden = $("j-choix").hidden = $("j-bas").hidden = true; $("j-tete").hidden = false; $("j-tete").classList.add("seul"); dessinerArmes(); majCombo(); Son.charger(); Son.musique("menu");
  etat = "reperage"; $("j-mire").style.visibility = ""; $("jeu").classList.remove("lunette"); dessinerMire($("j-mire"), "repere"); $("j-repere").hidden = virtuel; $("j-suite").hidden = true; majRepere();
  M.rendu.setAnimationLoop(boucle);
}
export function quitter() { if (session) session.end().catch(() => {}); else terminer(); }
/** Range tout : appelée une seule fois, quelle que soit la façon de sortir. */
function terminer() {
  if (!ouvert) return;
  ouvert = false; etat = ""; appuie = false; sourceMur = null; chargementArme++; M.rendu.setAnimationLoop(null); if (arme) liberer(arme.groupe);
  champ?.fermer(); champ = null; scene.background = null; scene.clear(); Son.musique(null); $("j-boss").hidden = true; $("j-fiche").hidden = true; options.taire?.(); $("jeu").classList.remove("feu", "presse", "perdu", "taupe"); murs = []; cibles = []; debris = []; trous = []; arme = null; M.zone.hidden = true; $("jeu").hidden = true; $("j-pops").replaceChildren(); options.surFin();
}
function dimensionner() { if (!ouvert || !virtuel) return; M.rendu.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; if (champ) champ.ajuster(camera.aspect); else camera.fov = innerWidth > innerHeight ? 50 : 68; camera.updateProjectionMatrix(); }
addEventListener("resize", dimensionner);

/* ===== SECTION : Repérage des murs ===== */
/** Ajoute un emplacement de cible : un point du mur et sa direction (la « normale », qui sort du mur). */
function ajouterMur(p, n, resultat, discret) {
  const m = { p, n, ancre: null, posAncre: null, occupe: false, repere: null };
  if (!discret) {
    poserRepere(m); Son.mur(); try { navigator.vibrate?.(20); } catch (e) { /* facultatif */ }
    // L’ancre garde l’emplacement collé au vrai mur quand la personne marche.
    if (resultat?.createAnchor) try { resultat.createAnchor().then((a) => { m.ancre = a; }).catch(() => {}); } catch (e) { /* ancres non gérées */ }
  }
  murs.push(m); if (!discret) etendrePan(m);
}
/* ----- Murs visibles ----- */
/** Range l’emplacement dans un mur déjà connu (même direction, même profondeur) ou en crée un, puis agrandit son quadrillage. */
function etendrePan(m) {
  let pan = pans.find((x) => x.n.dot(m.n) > 0.95 && Math.abs(v3.subVectors(m.p, x.p).dot(x.n)) < 0.15);
  if (!pan) { pan = { n: m.n.clone(), p: m.p.clone(), g: 0, d: 0, objet: new THREE.Group() }; pan.objet.add(new THREE.Mesh(new THREE.BufferGeometry(), formes.quadrillage), new THREE.LineSegments(new THREE.BufferGeometry(), formes.bord)); pan.objet.rotation.y = Math.atan2(pan.n.x, pan.n.z); scene.add(pan.objet); pans.push(pan); }
  const u = (m.p.x - pan.p.x) * pan.n.z - (m.p.z - pan.p.z) * pan.n.x; pan.g = Math.min(pan.g, u); pan.d = Math.max(pan.d, u);
  const l = pan.d - pan.g + 0.9, y0 = niveauSol(camera.getWorldPosition(v1)), h = HAUTE - BAS + 0.4; habiller(pan.objet, new THREE.PlaneGeometry(l, h), l, h);
  pan.objet.position.set(pan.p.x, y0 + (BAS + HAUTE) / 2, pan.p.z).addScaledVector(pan.n, 0.004); const milieu = (pan.g + pan.d) / 2; pan.objet.position.x += pan.n.z * milieu; pan.objet.position.z -= pan.n.x * milieu;
}
/** Change la forme du quadrillage ; les carreaux gardent leur taille réelle. */
function habiller(objet, geo) {
  const pos = geo.attributes.position, uv = geo.attributes.uv; for (let k = 0; k < pos.count; k++) uv.setXY(k, pos.getX(k) * 4, pos.getY(k) * 4);
  objet.children.forEach((o) => o.geometry.dispose()); objet.children[0].geometry = geo; objet.children[1].geometry = new THREE.EdgesGeometry(geo);
}
/** Vrai si le point (x, y) est dans le contour. */
function dedans(x, y, c) { let ok = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) if (c[i].z > y !== c[j].z > y && x < ((c[j].x - c[i].x) * (y - c[i].z)) / (c[j].z - c[i].z) + c[i].x) ok = !ok; return ok; }
/** Certains téléphones donnent directement le contour des murs : on le dessine et on y répartit les cibles. */
function lirePlans(frame, ref, dt) {
  const trouves = frame.detectedPlanes; if (!trouves) return;
  for (const [plan, x] of plans) if (!trouves.has(plan)) { scene.remove(x.objet); plans.delete(plan); }
  tPlans += dt; const examiner = tPlans > 0.4; if (examiner) tPlans = 0;
  for (const plan of trouves) {
    const m = frame.getPose(plan.planeSpace, ref)?.transform.matrix; if (!m) continue; const cam = camera.getWorldPosition(v1);
    if (Math.abs(m[5]) > 0.8) { if (examiner && m[13] < cam.y - 0.7) sol = sol === null ? m[13] : Math.min(sol, m[13]); continue; }
    if (Math.abs(m[5]) > 0.3) continue;
    let x = plans.get(plan); if (!x) { x = { objet: new THREE.Group(), date: -1, matrice: new THREE.Matrix4() }; x.objet.matrixAutoUpdate = false; x.objet.add(new THREE.Mesh(new THREE.BufferGeometry(), formes.quadrillage), new THREE.LineSegments(new THREE.BufferGeometry(), formes.bord)); scene.add(x.objet); plans.set(plan, x); }
    x.matrice.fromArray(m); x.objet.matrix.copy(x.matrice).multiply(PIVOT); x.objet.matrixWorldNeedsUpdate = true; if (!examiner || x.date === plan.lastChangedTime) continue;
    x.date = plan.lastChangedTime; habiller(x.objet, new THREE.ShapeGeometry(new THREE.Shape(plan.polygon.map((p) => new THREE.Vector2(p.x, p.z)))));
    const xs = plan.polygon.map((p) => p.x), zs = plan.polygon.map((p) => p.z), n = new THREE.Vector3(m[4], 0, m[6]).normalize(), y0 = niveauSol(cam);
    for (let a = Math.min(...xs) + 0.25; a < Math.max(...xs) - 0.2; a += 0.55) for (let b = Math.min(...zs) + 0.2; b < Math.max(...zs) - 0.15; b += 0.45) {
      if (murs.length >= MURS_MAXI || murs.filter((q) => q.plan === plan).length >= 7 || !dedans(a, b, plan.polygon)) continue; const local = new THREE.Vector3(a, 0, b), p = local.clone().applyMatrix4(x.matrice), h = p.y - y0, d = p.distanceTo(cam); if (h < BAS + 0.1 || h > HAUTE - 0.1 || d < PRES || d > LOIN || murs.some((q) => q.p.distanceTo(p) < 0.5)) continue;
      const sens = n.clone(); if (sens.dot(v3.subVectors(cam, p)) < 0) sens.negate(); ajouterMur(p, sens, null, true); Object.assign(murs.at(-1), { plan, local }); poserRepere(murs.at(-1)); Son.mur(); majRepere();
    }
  }
}
const PIVOT = new THREE.Matrix4().makeRotationX(Math.PI / 2);      // le contour est donné à plat : on le redresse
/** Le quadrillage calculé s’efface là où le téléphone donne déjà le vrai contour ; pendant la partie, il devient discret. */
function montrerMurs() {
  const force = etat === "reperage" ? 0.95 : etat === "choix" ? 0.5 : etat === "partie" || etat === "compte" ? 0.16 : 0; formes.quadrillage.opacity = force; formes.bord.opacity = force; formes.bord.transparent = true;
  for (const p of pans) p.objet.visible = !dehors && ![...plans.values()].some((x) => { const e = x.matrice.elements; return Math.abs(e[4] * p.n.x + e[6] * p.n.z) > 0.95 && Math.abs((p.p.x - e[12]) * p.n.x + (p.p.z - e[14]) * p.n.z) < 0.25; });
  for (const x of plans.values()) x.objet.visible = !dehors;
}
function poserRepere(m) { m.repere = new THREE.Mesh(formes.repere, formes.or); m.repere.position.copy(m.p).addScaledVector(m.n, 0.006); m.repere.rotation.y = Math.atan2(m.n.x, m.n.z); m.repere.visible = etat === "reperage"; scene.add(m.repere); }
/** Cherche une surface verticale au centre de l’écran : d’abord les plans connus, puis la carte de profondeur. */
function mesurerMur(frame, ref) {
  const cam = camera.getWorldPosition(v1); let autre = false;
  for (const r of sourceMur ? frame.getHitTestResults(sourceMur) : []) {
    const m = r.getPose(ref)?.transform.matrix; if (!m) continue;
    const n = new THREE.Vector3(m[4], m[5], m[6]); if (n.y > 0.8 && m[13] < cam.y - 0.7) sol = sol === null ? m[13] : Math.min(sol, m[13]);      // le sol est la surface plate la plus basse
    if (Math.abs(n.y) > 0.3) { autre = true; continue; }            // m[4..6] : direction perpendiculaire à la surface
    return { p: new THREE.Vector3(m[12], m[13], m[14]), n, r };
  }
  const vue = frame.getViewerPose(ref)?.views[0]; let prof = null;
  try { prof = vue && session?.depthUsage === "cpu-optimized" ? frame.getDepthInformation(vue) : null; } catch (e) { /* profondeur non disponible */ }
  if (!prof) return autre ? { autre } : null;
  const P = vue.projectionMatrix, point = (x, y) => { const d = prof.getDepthInMeters(x, y); return d > 0.2 ? new THREE.Vector3(((2 * x - 1 + P[8]) / P[0]) * d, ((1 - 2 * y + P[9]) / P[5]) * d, -d).applyMatrix4(camera.matrixWorld) : null; };
  const c = point(0.5, 0.5), g = point(0.36, 0.5), d = point(0.64, 0.5), h = point(0.5, 0.42), b = point(0.5, 0.58); if (!c || !g || !d || !h || !b) return null;
  // Surface plate : le centre doit se trouver au milieu des points voisins.
  const tolerance = 0.025 * c.distanceTo(cam) + 0.01;
  if (g.clone().add(d).multiplyScalar(0.5).distanceTo(c) > tolerance * 2 || h.clone().add(b).multiplyScalar(0.5).distanceTo(c) > tolerance * 2) return null;
  const n = d.sub(g).cross(h.sub(b)).normalize(); return Math.abs(n.y) > 0.3 ? null : { p: c, n, r: null };
}
/** Cherche un mur au centre de l’écran et explique à la personne ce que le téléphone comprend. */
function reperer(frame, ref, dt) {
  tRepere += dt; const t = mesurerMur(frame, ref), cam = camera.getWorldPosition(v2), dire = (texte, tenue = 0) => { if (etat !== "reperage") return; if ($("j-consigne").textContent !== texte) $("j-consigne").textContent = texte; $("jeu").style.setProperty("--tenue", Math.round(tenue * 100)); };
  if (!t || t.autre) {
    stable = null; $("j-distance").textContent = "– m";
    dire(t ? "C’est une surface à plat. Relève le téléphone vers un mur." : murs.length >= 9 ? "Ta pièce est prête." : tRepere > 12 && murs.length < MURS_MINI ? "Mur trop uni ? Vise un cadre, une porte ou un coin." : "Je cherche un mur. Déplace-toi d’un pas sur le côté, doucement."); return;
  }
  t.n.y = 0; t.n.normalize(); if (t.n.dot(v3.subVectors(cam, t.p)) < 0) t.n.negate();
  const d = t.p.distanceTo(cam); if (etat === "reperage") $("j-distance").textContent = metres(d);
  const hauteur = t.p.y - niveauSol(cam), connu = murs.some((m) => m.p.distanceTo(t.p) < ECART_MURS);
  // Le mur doit rester le même pendant un tiers de seconde.
  stable = stable && stable.n.dot(t.n) > 0.96 && Math.abs(v3.subVectors(t.p, stable.p).dot(t.n)) < 0.08 ? { ...t, t: stable.t + dt } : { ...t, t: 0 };
  const refus = d < PRES ? "Mur trop proche. Recule un peu." : d > LOIN ? "Mur trop loin. Avance un peu." : hauteur < BAS ? "Vise un peu plus haut." : hauteur > HAUTE ? "Vise un peu plus bas." : "";
  if (refus || connu || murs.length >= MURS_MAXI) { dire(refus || (murs.length < MURS_MINI ? "Mur reconnu. Continue juste à côté." : murs.length < 9 ? "Mur reconnu. Tourne-toi pour en trouver d’autres." : "Ta pièce est prête."), refus ? 0 : 1); return; }
  if (stable.t < 0.35) { dire("Mur trouvé. Ne bouge plus.", stable.t / 0.35); return; }
  ajouterMur(t.p, t.n, t.r, false); if (etat !== "reperage") murs.at(-1).repere.visible = false; majRepere();
}
function majRepere() {
  const n = murs.length, distincts = []; for (const m of murs) if (!distincts.some((x) => x.n.dot(m.n) > 0.95 && Math.abs(v3.subVectors(m.p, x.p).dot(x.n)) < 0.2)) distincts.push(m);
  $("j-murs").textContent = distincts.length + (distincts.length > 1 ? " murs · " : " mur · ") + n + (n > 1 ? " places" : " place"); $("j-suite").hidden = n < MURS_MINI;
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
    const x = m.plan && plans.get(m.plan), p = x ? q2.copy(m.local).applyMatrix4(x.matrice) : m.ancre && frame.getPose(m.ancre.anchorSpace, ref)?.transform.position; if (!p) continue;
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
  let x; try { x = await chargerArme(a, formes.flamme); if (champ) await champ.pret; } catch (e) { if (jeton === chargementArme) message("Cette arme ne s’ouvre pas. Vérifie ta connexion.", 4000); return; }
  if (jeton !== chargementArme || !ouvert) { liberer(x.groupe); return; }
  if (arme) { scene.remove(arme.groupe); liberer(arme.groupe); }
  arme = Object.assign(x, { genre: GENRES[a.genre] }); scene.add(arme.groupe); arme.jouer("sortie", 0.8);
  balles = a.chargeur; rechargeFin = 0; majBalles(); $("j-go").disabled = false;
}
/** L’arme suit le téléphone avec un très léger retard, borné : on ne peut pas la déplacer à la main. */
function tenirArme(dt, t) {
  if (!arme) return;
  camera.getWorldQuaternion(q1); arme.q ??= q1.clone(); arme.q.slerp(q1, 1 - Math.exp(-dt * 20)); const a = arme.q.angleTo(q1); if (a > 0.07) arme.q.slerp(q1, 1 - 0.07 / a);
  if (champ && etat !== "choix") { q3.setFromUnitVectors(v1.set(0, 0, -1), v2.set(pointe.x * camera.aspect * Math.tan(camera.fov * Math.PI / 360), pointe.y * Math.tan(camera.fov * Math.PI / 360) , -1).normalize()); q3.slerp(q4.identity(), 0.72); arme.vise ??= q3.clone(); arme.vise.slerp(q3, 1 - Math.exp(-dt * 26)); arme.q.copy(q1).multiply(arme.vise); }      // l’arme se tourne vers le doigt
  arme.groupe.quaternion.copy(arme.q); camera.getWorldPosition(arme.groupe.position); if (etat === "choix") arme.groupe.rotateX(virtuel && innerWidth > innerHeight ? 0.2 : 0.36);      // au-dessus du panneau pendant le choix
  arme.groupe.visible = etat !== "reperage" && etat !== "fin";
  arme.coup *= Math.exp(-dt * 14); arme.animer(dt); const doux = arme.mains ? 0.3 : 1, r = rechargeFin > t && !arme.mains ? Math.sin(Math.PI * Math.min(1, (rechargeFin - t) / (arme.genre.recharge * 1000))) : 0;
  arme.tenue.position.set(arme.base.x + (champ && etat !== "choix" ? (arme.mains ? 0.02 : 0.04) + (camera.aspect > 1 ? 0.13 : 0) : 0), arme.base.y - (champ && etat !== "choix" ? (arme.mains ? 0.065 : 0.07) : 0) - r * 0.12 + Math.sin(t / 900) * 0.0015, arme.base.z + arme.coup * 0.05 * doux); arme.tenue.rotation.set((arme.mains ? 0 : 0.03) + arme.coup * 0.13 * doux - r * 0.5, arme.mains ? 0 : 0.07, r * 0.25);
  if (arme.flamme.visible && t - dernierTir > 45) { arme.flamme.visible = false; arme.lueur.intensity = 0; }
}

/* ===== SECTION : Tir ===== */
/** Direction réelle du tir : le centre de l’écran, décalé par le recul. */
function viseur(ecart) {
  if (champ) return v2.set(pointe.x + (Math.random() - 0.5) * ecart * 2, pointe.y + (Math.random() - 0.5) * ecart * 2, 0.5).unproject(camera).sub(camera.getWorldPosition(v1)).normalize();
  return v2.set(reculX + (Math.random() - 0.5) * 2 * ecart, reculY + (Math.random() - 0.5) * 2 * ecart, -1).normalize().applyQuaternion(camera.getWorldQuaternion(q1));
}
function tirer(t) {
  const a = arme?.genre; if (!a || etat !== "partie" || rechargeFin > t || t - dernierTir < (armeDef.cadence || a.cadence) * 1000) return;
  if (!balles) { recharger(t); return; }
  dernierTir = t; balles--; tirs++; majBalles(); Son.tir(armeDef); if (a.culasse && balles) Son.culasse(); try { navigator.vibrate?.(a.rafale ? 12 : 28); } catch (e) { /* facultatif */ }
  arme.jouer("tir", a.rafale ? Math.max(0.16, (armeDef.cadence || a.cadence) * 2) : 0.6); if (!balles && armeDef.id === "garand") Son.ping();
  arme.coup = 1; arme.flamme.visible = true; arme.flamme.material.rotation = Math.random() * 6; arme.flamme.scale.setScalar(0.1 + Math.random() * 0.07); arme.lueur.intensity = 1.6; if (!a.souffle) ejecter(); secousse = Math.max(secousse, a.recul * 14); fumer(arme.flamme.getWorldPosition(new THREE.Vector3()), a.rafale ? 0.1 : 0.16);
  const o = camera.getWorldPosition(new THREE.Vector3()), dir = viseur(a.ecart).clone();
  reculY = Math.min(0.12, reculY + a.recul); reculX += (Math.random() - 0.5) * a.recul * 0.5;
  if (champ) { tirerTaupe(o, dir, t); return; }
  const vu = chercher(o, dir); tracer(arme.flamme.getWorldPosition(new THREE.Vector3()), o.clone().addScaledVector(dir, vu ? vu.d : 12)); if (!vu?.c && !a.souffle) rater();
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
  if (decor) { viseurDecor.set(o, dir); const x = viseurDecor.intersectObject(decor, true)[0]; return x ? { d: x.distance, n: x.face.normal.clone().transformDirection(x.object.matrixWorld) } : null; }
  for (const m of murs) { if (m.piquet) continue; const k = m.n.dot(dir); if (k > -0.05) continue; const d = v3.subVectors(m.p, o).dot(m.n) / k; if (d > 0.1 && (!choix || d < choix.d) && v1.copy(o).addScaledVector(dir, d).distanceTo(m.p) < (virtuel ? 3 : 1.2)) choix = { d, n: m.n }; }
  if (sol !== null && dir.y < -0.02) { const d = (sol - o.y) / dir.y; if (d > 0.1 && d < 15 && (!choix || d < choix.d)) choix = { d, n: HAUT }; }
  return choix;
}
const viseurDecor = new THREE.Raycaster();
/** Lance-roquettes : tout ce qui est dans le souffle est touché. */
function exploser(p, vu, rayon) {
  Son.explosion(p); eclater(p, vu.n, 22, formes.poussiere, 2);
  const boule = new THREE.Sprite(formes.flamme); boule.position.copy(p); boule.scale.setScalar(0.9); scene.add(boule); debris.push({ m: boule, v: new THREE.Vector3(), r: 0, vie: 0.22, fixe: true }); secousse = 1.6; for (let i = 0; i < 5; i++) fumer(p.clone().add(v1.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(0.5)), 0.45); etinceler(p, vu.n, 26, 3.4); let combien = 0;
  for (const c of [...cibles]) { const e = c.groupe.position.distanceTo(p); if (!c.tombe && e < rayon + c.rayon && ++combien) toucher(c, Math.min(0.95, e / rayon), vu.d, p, v2.subVectors(c.groupe.position, p).normalize().clone()); }
  if (!vu.c) percer(p, vu.n, 0.3); if (!combien) rater();
}
function recharger(t) { if (!arme || rechargeFin > t || balles === armeDef.chargeur) return; rechargeFin = t + arme.genre.recharge * 1000; Son.recharger(arme.genre.recharge, armeDef.genre); arme.jouer("recharge", arme.genre.recharge); $("j-balles").textContent = "Recharge…"; }
function majBalles() { $("j-balles").textContent = balles + " / " + armeDef.chargeur; }
function percer(p, n, taille = 0.035) {
  const m = new THREE.Mesh(formes.plan, formes.trou); m.scale.setScalar(taille); m.position.copy(p).addScaledVector(n, 0.004); m.quaternion.setFromUnitVectors(v1.set(0, 0, 1), n); scene.add(m); trous.push(m);
  if (trous.length > 40) scene.remove(trous.shift()); Son.impactMur(p); eclater(p, n, 4, formes.poussiere, 0.6); fumer(p.clone().addScaledVector(n, 0.05), 0.12); if (Math.random() < 0.5) etinceler(p, n, 5, 1.8);
}
/* ----- Taupe Gun ----- */
/** Un tir au doigt : soldat touché, boss blessé, ou raté avec perte de points. */
function tirerTaupe(o, dir, t) {
  const vu = champ.chercher(o, dir), p = o.clone().addScaledVector(dir, vu.d); tracer(arme.flamme.getWorldPosition(new THREE.Vector3()), p);
  if (vu.p || vu.boss) {
    const x = champ.toucher(vu, arme.genre.points, dir), gain = Math.max(5, Math.round((x.points * arme.genre.points * combo) / 5) * 5); touches++; serie++; plusLoin = Math.max(plusLoin, vu.d); score += gain; $("j-score").textContent = score; relancer($("j-score"), "bond"); relancer($("j-touche"), "vu"); etinceler(p, v3.copy(dir).negate().clone(), 10, 2.2);
    afficherGain(x.centre, "+" + gain, x.tete ? "En pleine tête" : x.fin ? "Général éliminé" : "", x.tete || x.fin); if (x.tete) Son.centre(); gagnerCombo(x.fin ? 1 : x.tete ? COMBO.centre : vu.boss ? 0.12 : COMBO.touche); if (x.fin) { message("Victoire !", 1500); Son.combo(5); }
  } else {
    if (vu.n) percer(p, vu.n, 0.09); const perte = Math.min(score, arme.genre.rafale ? 10 : 30); score -= perte; $("j-score").textContent = score; afficherGain(p, "−" + (arme.genre.rafale ? 10 : 30), vu.parti ? "Trop tard !" : "Raté !", false, "perte"); relancer($("jeu"), "perdu"); Son.perdu(); rater();
  }
  if (!balles) recharger(t);
}
/** Écrit un gain ou une perte à l’endroit visé. */
function afficherGain(point, texte, detail, fort, classe = "") {
  v1.copy(point).project(camera); const p = document.createElement("p"); if (classe) $("j-pops").querySelectorAll("." + classe).forEach((x) => x.remove());      // une seule perte affichée à la fois
  p.className = (fort ? "fort " : "") + classe; p.append(texte, Object.assign(document.createElement("small"), { textContent: detail })); p.style.left = Math.min(84, Math.max(16, ((v1.x + 1) / 2) * 100)) + "%"; p.style.top = Math.min(80, Math.max(24, ((1 - v1.y) / 2) * 100)) + "%"; $("j-pops").append(p); setTimeout(() => p.remove(), 950); while ($("j-pops").children.length > 8) $("j-pops").firstChild.remove();
}
/** Explosion : feu, fumée, terre, étincelles, et un casque qui s’envole. */
function boum(c, k) {
  Son.boum(c, k); secousse = Math.max(secousse, 1.1 * k); const boule = new THREE.Sprite(formes.flamme); boule.position.copy(c); boule.scale.setScalar(0.95 * k); scene.add(boule); debris.push({ m: boule, v: new THREE.Vector3(), r: 0, vie: 0.2, fixe: true });
  for (let i = 0; i < 6; i++) fumer(c.clone().add(v1.set(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).multiplyScalar(0.8 * k)), 0.5 * k); etinceler(c, HAUT, Math.round(20 * k), 3.6); eclater(c, HAUT, Math.round(14 * k), formes.poussiere, 1.7 * k); onduler(c.clone().setY(0.05), HAUT, 0.5 * k, true);
  formes.casque ??= new THREE.SphereGeometry(0.16, 18, 10, 0, 7, 0, Math.PI / 2); formes.acier ??= new THREE.MeshStandardMaterial({ color: 0x4a543d, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }); const m = new THREE.Mesh(formes.casque, formes.acier); m.position.copy(c); scene.add(m); debris.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 3, 6, (Math.random() - 0.5) * 2 + 1), r: 11, vie: 1.6, k: 1 });
}
/** Lance Taupe Gun. À appeler depuis un toucher. */
export function jouerTaupe(o) {
  options = o; Son.reveillerSons(); preparerScene(); virtuel = true; sol = 0; pointe = { x: 0, y: -0.05 };
  champ = creerChamp(scene, camera, { boum, fumer, message, son: Son, secouer: (x) => { secousse = Math.max(secousse, x); }, terre: (p, n) => eclater(p, HAUT, n, formes.poussiere, 1.3), vie: (x) => { $("j-boss").hidden = x === null; if (x !== null) $("j-pv").style.transform = "scaleX(" + x + ")"; }, filou: () => { jauge -= 0.1; baisser(); }, longue: () => dureePartie >= 60, bossParti: () => { if (etat === "partie") { message("Il s’est enfui !", 1200); rater(); } } });
  demarrer(); allerChoix();
}

/* ----- Effets ----- */
/** Nuage de fumée qui grossit et monte. */
function fumer(p, taille) { const m = new THREE.Sprite(formes.fumee.clone()); m.position.copy(p); m.scale.setScalar(taille); m.material.rotation = Math.random() * 6; scene.add(m); debris.push({ m, v: new THREE.Vector3(0, 0.25, 0), vie: 0.8, duree: 0.8, fumee: true }); }
/** Gerbe d’étincelles. */
function etinceler(p, n, nombre, force) { for (let i = 0; i < nombre; i++) { const m = new THREE.Sprite(formes.etincelle); m.position.copy(p); m.scale.setScalar(0.018 + Math.random() * 0.03); scene.add(m); debris.push({ m, v: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(force).addScaledVector(n, force * 0.5), r: 0, vie: 0.25 + Math.random() * 0.35, k: m.scale.x }); } }
/** Trait lumineux entre le canon et l’impact. */
function tracer(de, a) { const m = new THREE.Mesh(formes.balle, formes.trace), l = de.distanceTo(a), part = Math.random() * 0.3; m.position.copy(de).lerp(a, part); m.lookAt(a); m.scale.z = l * (1 - part); scene.add(m); debris.push({ m, v: null, vie: 0.05, trait: true }); }
/** Cercle doré qui s’élargit sur le mur touché. */
function onduler(p, n, rayon, or) { const m = new THREE.Mesh(formes.onde, new THREE.MeshBasicMaterial({ color: or ? 0xffd27a : 0xf3ead6, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.position.copy(p).addScaledVector(n, 0.02); m.quaternion.setFromUnitVectors(v1.set(0, 0, 1), n); m.scale.setScalar(rayon); scene.add(m); debris.push({ m, vie: 0.35, duree: 0.35, onde: rayon }); }

/* ----- Combo ----- */
function gagnerCombo(part) {
  jauge += part; if (jauge >= 1) { if (combo < COMBO.maxi) { combo++; comboMax = Math.max(comboMax, combo); jauge = 0.35; Son.combo(combo); message("Combo ×" + combo, 800); relancer($("j-tete"), "bond"); } else jauge = 1; } majCombo();
}
function rater() { serie = 0; jauge -= COMBO.rate; baisser(); }
function baisser() { if (jauge < 0) { if (combo > 1) { combo--; jauge = 0.6; Son.comboPerdu(); } else jauge = 0; } majCombo(); }
function majCombo() { $("j-jauge").style.transform = "scaleX(" + jauge.toFixed(3) + ")"; $("j-multi").textContent = "×" + combo; $("j-combo").dataset.n = combo; $("jeu").classList.toggle("feu", combo >= 4 && etat === "partie"); Son.intensite((combo - 1 + jauge) / COMBO.maxi); }
/** Rejoue une animation CSS depuis le début. */
function relancer(e, classe) { e.classList.remove(classe); void e.offsetWidth; e.classList.add(classe); }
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
  touches++; plusLoin = Math.max(plusLoin, d); const anneau = r < 0.25 ? 50 : r < 0.5 ? 30 : r < 0.75 ? 20 : 10, gain = Math.round((anneau * c.coef * arme.genre.points * (1 + d / 10) * combo) / 5) * 5; score += gain; serie++; relancer($("j-score"), "bond"); relancer($("j-touche"), "vu"); $("j-score").textContent = score;
  c.tombe = true; c.age = 0; c.mur.occupe = false; Son.cibleTouchee(c.groupe.position, c.or); briser(c, impact, dir); c.groupe.visible = false; etinceler(impact, c.mur.n, c.or ? 22 : 10, 2.4); onduler(c.groupe.position, c.mur.n, c.rayon, c.or); fumer(impact, 0.2);
  if (anneau === 50 && !arme.genre.souffle) { Son.centre(); if (combo < 2 || serie % 5) message("Plein centre !", 550); } gagnerCombo(anneau === 50 || c.or ? COMBO.centre : COMBO.touche);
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
    if (d.trait) continue;
    if (d.fumee) { d.m.position.addScaledVector(d.v, dt); d.m.scale.multiplyScalar(1 + dt * 1.8); d.m.material.opacity = d.vie / d.duree; if (d.vie < dt * 1.5) d.m.material.dispose(); continue; }
    if (d.onde) { const a = 1 - d.vie / d.duree; d.m.scale.setScalar(d.onde * (1 + a * 1.6)); d.m.material.opacity = 1 - a; continue; }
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
function message(texte, ms = 0) { clearTimeout(minuteurMessage); $("j-message").textContent = texte; $("j-message").className = ms && ms < 900 && texte !== "Feu !" ? "court" : ""; if (ms) minuteurMessage = setTimeout(() => { $("j-message").textContent = ""; }, ms); }
function allerChoix() {
  etat = "choix"; $("j-mire").style.visibility = ""; for (const m of murs) if (m.repere) m.repere.visible = false;
  $("j-repere").hidden = $("j-fin").hidden = $("j-bas").hidden = true; $("j-choix").hidden = $("j-tete").hidden = false; $("j-tete").classList.add("seul"); message(""); majDuree(); Son.musique("menu");
  if (!armeDef || !arme) prendreArme(options.armes[0]); else { dessinerMire($("j-mire"), armeDef.mire); $("jeu").classList.toggle("lunette", LUNETTES.includes(armeDef.mire)); }
}
function majDuree() { for (const b of $("j-durees").children) b.setAttribute("aria-pressed", String(+b.dataset.s === dureePartie)); }
function lancer() {
  Son.reveillerSons(); $("j-mire").style.visibility = ""; $("jeu").classList.toggle("lunette", LUNETTES.includes(armeDef.mire)); etat = "compte"; compte = 3.999; dernierTic = 4; score = tirs = touches = plusLoin = 0; restant = dureePartie; balles = armeDef.chargeur; rechargeFin = 0; dernierTir = 0; reculX = reculY = 0; appuie = false;
  [...cibles].forEach(oter); trous.forEach((m) => scene.remove(m)); champ?.vider(); cibles = []; trous = []; murs.forEach((m) => { m.occupe = false; });
  $("j-choix").hidden = $("j-fin").hidden = true; $("j-tete").hidden = false; $("j-tete").classList.remove("seul"); combo = comboMax = 1; jauge = serie = 0; secousse = 0; majCombo(); Son.musique("jeu"); $("j-bas").hidden = false; $("j-score").textContent = 0; majBalles(); majChrono();
}
function majChrono() { $("j-chrono").textContent = Math.ceil(restant); $("j-chrono").classList.toggle("urgent", restant <= 5 && etat === "partie"); $("jeu").classList.toggle("presse", restant <= 5 && restant > 0 && etat === "partie"); }
function conclure() {
  etat = "fin"; appuie = false; cibles.forEach((c) => { c.vie = c.tombe ? c.vie : Math.min(c.vie, c.age + 0.2); });
  const cle = (champ ? "record.taupe." : "record.tir2.") + dureePartie, ancien = parseInt(options.lire(cle), 10) || 0, record = score > ancien; if (record) options.ecrire(cle, score);
  Son.fin(record); Son.musique("menu"); $("jeu").classList.remove("feu", "presse"); $("j-tete").hidden = true; $("f-combo").textContent = "×" + comboMax; $("j-bas").hidden = true; $("j-fin").hidden = false; $("jeu").classList.remove("lunette"); $("j-mire").style.visibility = "hidden";
  $("f-titre").textContent = record ? "Nouveau record !" : "Temps écoulé"; $("f-score").textContent = score; $("f-touches").textContent = touches; $("f-precision").textContent = tirs ? Math.round((touches / tirs) * 100) + " %" : "–"; $("f-loin").textContent = touches ? metres(plusLoin) : "–"; $("f-record").textContent = Math.max(score, ancien);
}
function boucle(temps, frame) {
  const reel = Math.min(0.5, Math.max(0, (temps - avant) / 1000)), dt = Math.min(0.1, reel), t = performance.now(); avant = temps;
  if (champ) { const k = calme.matches ? 0 : secousse * 0.007; camera.lookAt(0, 0.72, -4.6); camera.rotateX(Math.sin(t * 0.09) * k); camera.rotateY(Math.sin(t * 0.073) * k); camera.rotateZ(Math.sin(t * 0.06) * k); camera.updateMatrixWorld(); } else if (frame && !virtuel) { M.rendu.xr.updateCamera(camera); const ref = M.rendu.xr.getReferenceSpace(); if (ref) { if (!dehors && (etat === "reperage" || etat === "choix")) lirePlans(frame, ref, dt); if (etat === "reperage" || (etat === "choix" && !dehors)) reperer(frame, ref, dt); suivreAncres(frame, ref); montrerMurs(); } } else if (virtuel) { const k = calme.matches ? 0 : secousse * 0.006; camera.rotation.set(regard.y + Math.sin(t * 0.09) * k, regard.x + Math.sin(t * 0.073) * k, Math.sin(t * 0.06) * k, "YXZ"); camera.updateMatrixWorld(); }
  if (etat === "compte") { compte -= dt; const n = Math.floor(compte); if (n < dernierTic) { dernierTic = n; if (n > 0) { message(String(n)); Son.bip(false); } else { message("Feu !", 700); Son.bip(true); etat = "partie"; prochaine = 0.1; dernierTic = 99; } } }
  if (etat === "partie") {
    if (jauge > 0 || combo > 1) { jauge -= COMBO.chute * (1 + combo * 0.45) * reel; baisser(); }      // la jauge redescend : il faut enchaîner
    restant -= reel; prochaine -= dt;      // le chrono suit le temps réel, même si l’affichage ralentit
 majChrono();
    if (restant <= 5 && Math.ceil(restant) !== dernierTic && restant > 0) { dernierTic = Math.ceil(restant); Son.tic(); }
    const avancement = 1 - restant / dureePartie, vivantes = cibles.filter((c) => !c.tombe).length;
    if (!champ && ((prochaine <= 0 && vivantes < 2 + Math.floor(avancement * 2.5)) || !vivantes)) { faireCible(); prochaine = 1.15 - avancement * 0.55; }
    if (rechargeFin && t >= rechargeFin) { rechargeFin = 0; balles = armeDef.chargeur; majBalles(); }
    if (appuie && arme?.genre.rafale) tirer(t);
    if (restant <= 0) conclure();
  }
  champ?.vivre(dt, etat === "partie", 1 - restant / dureePartie);
  secousse *= Math.exp(-dt * 9); reculY *= Math.exp(-dt * 7); reculX *= Math.exp(-dt * 7);
  // La mire suit le point réellement visé.
  v1.set(reculX, reculY, -1).multiplyScalar(5).applyMatrix4(camera.matrixWorld).project(camera); if (champ) v1.set(pointe.x, pointe.y, 0); const mx = (((etat === "choix" ? 0 : v1.x) + 1) / 2) * innerWidth, my = etat === "choix" ? innerHeight * 0.25 : ((1 - v1.y) / 2) * innerHeight;
  $("j-touche").style.transform = "translate(" + mx.toFixed(1) + "px," + my.toFixed(1) + "px) translate(-50%,-50%)"; $("j-mire").style.transform = "translate(" + mx.toFixed(1) + "px," + my.toFixed(1) + "px) translate(-50%,-50%)"; $("jeu").style.setProperty("--mx", mx + "px"); $("jeu").style.setProperty("--my", my + "px");
  Son.ecouter(camera.getWorldPosition(v1), camera.getWorldDirection(v2), v3.copy(HAUT).applyQuaternion(camera.getWorldQuaternion(q1)));
  // Distance de ce qui est visé, mise à jour dix fois par seconde.
  tPortee += dt; if (etat === "partie" && !champ && tPortee > 0.1) { tPortee = 0; const vu = chercher(camera.getWorldPosition(new THREE.Vector3()), camera.getWorldDirection(new THREE.Vector3())); $("j-portee").textContent = vu ? metres(vu.d) : ""; } else if (etat !== "partie" || champ) $("j-portee").textContent = "";
  tenirArme(dt, t); animer(dt); flecher(); M.rendu.render(scene, camera);
}

/* ===== SECTION : Commandes ===== */
/** À appeler une fois au démarrage de l’appli. */
export function brancherJeu() {
  const clic = (id, f) => $(id).addEventListener("click", f);
  clic("j-quitter", quitter); clic("f-quitter", quitter); clic("j-suite", allerChoix); clic("j-dehors", jouerDehors); clic("j-go", lancer); clic("f-rejouer", lancer); clic("f-arme", allerChoix); clic("j-recharger", () => recharger(performance.now()));
  for (const b of $("j-durees").children) b.addEventListener("click", () => { dureePartie = +b.dataset.s; majDuree(); });
  // Fiche de l’arme choisie : histoire, chiffres, sources.
  const fermerFiche = () => { $("j-fiche").hidden = true; options.taire(); }; clic("j-info", () => { if (armeDef) { options.fiche($("j-fiche"), armeDef.modele, fermerFiche); $("j-fiche").hidden = false; } });
  clic("j-son", () => { const m = $("j-son").getAttribute("aria-pressed") !== "true"; $("j-son").setAttribute("aria-pressed", String(m)); Son.couperSon(m); });
  clic("j-musique", () => { const m = $("j-musique").getAttribute("aria-pressed") !== "true"; $("j-musique").setAttribute("aria-pressed", String(m)); Son.couperMusique(m); });
  document.addEventListener("visibilitychange", () => { if (ouvert) Son.pauser(document.hidden); });
  $("jeu").addEventListener("beforexrselect", (e) => e.preventDefault());
  const presser = (e) => { e.preventDefault(); appuie = true; tirer(performance.now()); }, relacher = () => { appuie = false; };
  $("j-feu").addEventListener("pointerdown", presser); for (const f of ["pointerup", "pointercancel", "lostpointercapture"]) $("j-feu").addEventListener(f, relacher); $("j-feu").addEventListener("contextmenu", (e) => e.preventDefault());
  // Chez soi : toucher l’écran tire aussi. Sans caméra : glisser vise, toucher tire.
  const viserDoigt = (e) => { pointe = { x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }; };
  let doigt = null; const z = $("j-zone");
  z.addEventListener("pointerdown", (e) => { try { z.setPointerCapture(e.pointerId); } catch (x) { /* pointeur relâché */ } doigt = { id: e.pointerId, x: e.clientX, y: e.clientY, parcours: 0 }; if (champ) { viserDoigt(e); presser(e); } else if (!virtuel) presser(e); });
  z.addEventListener("pointermove", (e) => { if (champ && (doigt?.id === e.pointerId || e.pointerType === "mouse")) { viserDoigt(e); return; } if (!virtuel || !doigt || e.pointerId !== doigt.id) return; const dx = e.clientX - doigt.x, dy = e.clientY - doigt.y; doigt.x = e.clientX; doigt.y = e.clientY; doigt.parcours += Math.abs(dx) + Math.abs(dy); regard.x += dx * 0.0032; regard.y = Math.max(-0.9, Math.min(0.9, regard.y + dy * 0.0032)); });
  const lever = (e) => { if (!doigt || e.pointerId !== doigt.id) return; if (virtuel && !champ && e.type === "pointerup" && doigt.parcours < 8) tirer(performance.now()); doigt = null; relacher(); };
  z.addEventListener("pointerup", lever); z.addEventListener("pointercancel", lever);
  addEventListener("keydown", (e) => { if (!ouvert) return; if (e.key === "Escape") quitter(); if (e.code === "Space" && etat === "partie") { e.preventDefault(); if (!e.repeat) { appuie = true; tirer(performance.now()); } } }); addEventListener("keyup", (e) => { if (e.code === "Space") relacher(); });
}
export const enJeu = () => ouvert;
/** Sert uniquement aux essais automatiques. */
export function diagnostic() { return { etat, champ: champ?.etat(), pointe, combo, comboMax, jauge, plans: plans.size, pans: pans.length, sons: Son.etatSons(), sol, debris: debris.length, tailles: cibles.map((c) => +c.rayon.toFixed(3)), murs: murs.map((m) => [...m.p.toArray(), ...m.n.toArray()].map((x) => +x.toFixed(2))), cibles: cibles.filter((c) => !c.tombe).map((c) => c.groupe.position.toArray().map((x) => +x.toFixed(3))), score, tirs, touches, balles, restant, cam: camera.getWorldPosition(new THREE.Vector3()).toArray(), regard, arme: armeDef?.modele.id }; }
export function viserPour(p) { const o = camera.getWorldPosition(new THREE.Vector3()), d = new THREE.Vector3(...p).sub(o); regard.x = Math.atan2(-d.x, -d.z); regard.y = Math.atan2(d.y, Math.hypot(d.x, d.z)); }
/** Vise un point du terrain de Taupe Gun (essais automatiques). */
export function pointerVers(p) { const q = new THREE.Vector3(...p).project(camera); pointe = { x: q.x, y: q.y }; return [((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight]; }
export function boss() { champ?.appelerBoss(); }
