/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : le terrain de « Taupe Gun ». Des soldats jaillissent de trous d’obus ; le général Taupe, le boss, sort en fin de partie.
 */
import * as THREE from "three";
import { lireGlb, liberer } from "./ra.js";

/* ===== SECTION : Réglages ===== */
/* Trous : écart latéral (multiplié selon la largeur de l’écran) et distance (m). Le trou 4 est celui du boss. */
const TROUS = [[-0.62, 2.9], [0.5, 2.7], [-1.12, 4.7], [0.02, 4.3], [1.12, 4.7], [-1.55, 6.9], [0, 6.6], [1.55, 6.9], [-2.6, 9.6], [-0.85, 9.9], [0.95, 9.4], [2.7, 10], [-1.9, 13], [0.1, 13.4], [2, 12.8]], TROU_BOSS = 6;
const TRANCHEE = 16.2;                         // m : tranchée du fond, où des soldats passent en courant
const CACHE = -1.95, SORTI = -0.78;            // m : hauteur des pieds quand le soldat est caché, puis sorti (buste visible)
const SOLDATS = [["masque", 1], ["fantassin", 1], ["milicien", 1], ["commando", 1.2], ["assaut", 1.4], ["tacticien", 1.4]];      // nom du fichier, coefficient de points
/* Difficulté : temps passé dehors, soldats en même temps, taille des zones de tir, vie du boss (secondes de tir), gilets, coureurs, feintes. */
export const NIVEAUX = {
  facile: { temps: 1, nombre: 2, zone: 1, boss: 3.4, gilet: false, coureur: 0, feinte: 0, loin: 0.8 },
  normal: { temps: 0.7, nombre: 3, zone: 0.8, boss: 5, gilet: true, coureur: 0.2, feinte: 0.12, loin: 1.3 },
  difficile: { temps: 0.5, nombre: 4, zone: 0.62, boss: 6.4, gilet: true, coureur: 0.32, feinte: 0.24, loin: 1.7 },
};
const GILETS = ["commando", "assaut", "tacticien"];      // un tir au corps ne suffit pas : il en faut deux, ou un tir à la tête
const m3 = (c, r = 0.95, plus = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...plus });
const hasard = (a, b) => a + Math.random() * (b - a);

/* ===== SECTION : Décor ===== */
function toile(l, h, f) { const c = document.createElement("canvas"); c.width = l; c.height = h; f(c.getContext("2d"), l, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
/** Ciel du soir et ville en ruines, peints sur un grand cylindre. */
function ciel() {
  const t = toile(2048, 768, (g, L, H) => {
    const d = g.createLinearGradient(0, 0, 0, H); [["#1b2742", 0], ["#4a4a63", 0.4], ["#b4744f", 0.72], ["#e0a267", 0.86], ["#8a6a55", 1]].forEach(([c, p]) => d.addColorStop(p, c)); g.fillStyle = d; g.fillRect(0, 0, L, H);
    for (let i = 0; i < 46; i++) { const x = Math.random() * L, y = H * hasard(0.3, 0.75), r = hasard(50, 190), n = g.createRadialGradient(x, y, 0, x, y, r); n.addColorStop(0, "rgba(52,46,58,.3)"); n.addColorStop(1, "rgba(52,46,58,0)"); g.fillStyle = n; g.fillRect(x - r, y - r, r * 2, r * 2); }
    for (const [base, coul, haut] of [[0.84, "#6d5554", 0.16], [0.92, "#3c3239", 0.2]]) { g.fillStyle = coul; let x = 0; while (x < L) { const l = hasard(40, 120), y = H * (base - hasard(0.03, haut)); g.beginPath(); g.moveTo(x, H); g.lineTo(x, y); g.lineTo(x + l * 0.3, y + hasard(-10, 24)); g.lineTo(x + l * 0.55, y + hasard(6, 60)); g.lineTo(x + l, y + hasard(0, 30)); g.lineTo(x + l, H); g.fill(); if (Math.random() < 0.7) { g.clearRect(0, 0, 0, 0); g.fillStyle = "#c98a55"; for (let k = 0; k < 3; k++) g.fillRect(x + l * hasard(0.15, 0.8), y + hasard(34, 100), 6, 10); g.fillStyle = coul; } x += l + hasard(0, 26); } }
  });
  t.wrapS = THREE.RepeatWrapping; const m = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 20, 48, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false })); m.position.y = 8.4; return m;
}
function terre() {
  const t = toile(512, 512, (g, L, H) => { g.fillStyle = "#6b5440"; g.fillRect(0, 0, L, H); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "40,28,20" : "146,116,86"},${hasard(0.05, 0.3)})`; g.beginPath(); g.ellipse(Math.random() * L, Math.random() * H, hasard(1, 11), hasard(1, 6), Math.random() * 3, 0, 7); g.fill(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); t.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: t, roughness: 1 });
}
/** Bourrelet de terre irrégulier autour d’un trou. */
function bourrelet(r) { const g = new THREE.TorusGeometry(r, r * 0.27, 9, 34).rotateX(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * Math.sin(p.getX(i) * 13 + p.getZ(i) * 9) * Math.cos(p.getY(i) * 17 + p.getX(i) * 7); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.8 * k, p.getZ(i) * k); } g.computeVertexNormals(); return g; }
function sac(g, x, y, z, a, m) { const o = new THREE.Mesh(SAC, m); o.position.set(x, y, z); o.rotation.y = a; g.add(o); }
const SAC = new THREE.SphereGeometry(0.17, 12, 8).scale(1.25, 0.55, 0.8);

/* ===== SECTION : Le général Taupe (boss, dessiné par calcul) ===== */
/** Une énorme taupe hideuse : dents de travers, verrues, œil crevé, cigare et casquette d’opérette. */
export function batirBoss() {
  const g = new THREE.Group(), tete = new THREE.Group(), poil = m3(0x3b3029, 1), rose = m3(0xb5737a, 0.55), ongle = m3(0xd9c9a4, 0.5), noir = m3(0x14110f, 0.4), or = m3(0xc79a4b, 0.35, { metalness: 0.8 }), drap = m3(0x4d5a3c, 0.9), rouge = m3(0x8f2f28, 0.8);
  const boule = (r, x, y, z, m, sx = 1, sy = 1, sz = 1, vers = g) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); vers.add(o); return o; };
  // Pelage hirsute : la surface du corps et de la tête est bosselée.
  const hirsute = (o, f) => { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + f * (Math.sin(i * 12.9898) * 43758.5453 % 1); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } o.geometry.computeVertexNormals(); };
  hirsute(boule(0.95, 0, 0.75, 0, drap, 1.08, 1.1, 0.85), 0.012); hirsute(boule(0.72, 0, 1.95, 0.02, poil, 1.08, 1, 0.98, tete), 0.05);
  boule(0.4, 0, 1.78, 0.5, poil, 1.15, 0.8, 1, tete); const museau = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.34, 0.55, 24), rose); museau.rotation.x = Math.PI / 2 - 0.12; museau.position.set(0, 1.86, 0.92); tete.add(museau);
  boule(0.21, 0, 1.92, 1.22, m3(0xd98a8c, 0.3), 1.2, 0.85, 0.7, tete); for (const s of [-1, 1]) boule(0.055, s * 0.09, 1.93, 1.36, noir, 1, 1.3, 0.5, tete);
  // Yeux dépareillés : un gros œil jaune injecté, un bandeau sur l’autre.
  boule(0.17, -0.31, 2.17, 0.55, m3(0xe6d487, 0.2), 1, 1, 0.8, tete); boule(0.06, -0.31, 2.15, 0.69, m3(0xa3352a, 0.3), 1, 1, 0.5, tete); boule(0.03, -0.31, 2.15, 0.725, noir, 1, 1, 0.5, tete); boule(0.18, 0.31, 2.17, 0.54, noir, 1.1, 1, 0.55, tete);
  const lien = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.022, 8, 60), noir); lien.rotation.set(1.25, 0.42, 0); lien.position.set(0, 2.08, 0); tete.add(lien);
  for (const [x, a] of [[-0.31, 0.5], [0.31, -0.38]]) { const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.28, 6, 12), noir); s.rotation.z = Math.PI / 2 + a; s.position.set(x, 2.39, 0.6); tete.add(s); }
  // Gueule ouverte et dents plantées n’importe comment.
  boule(0.27, 0, 1.52, 0.72, m3(0x4a1216, 0.4), 1.35, 0.62, 0.7, tete); [[-0.24, 0.13, 0.3], [-0.12, 0.27, -0.15], [0.02, 0.2, 0.1], [0.14, 0.3, 0.22], [0.27, 0.12, -0.4]].forEach(([x, h, a]) => { const d = new THREE.Mesh(new THREE.ConeGeometry(0.055, h, 7), ongle); d.rotation.set(Math.PI, 0, a); d.position.set(x, 1.62 - h / 2, 0.93); tete.add(d); }); [[-0.18, 0.13], [0.07, 0.17], [0.22, 0.1]].forEach(([x, h]) => { const d = new THREE.Mesh(new THREE.ConeGeometry(0.05, h, 7), ongle); d.position.set(x, 1.4 + h / 2, 0.92); tete.add(d); });
  [[-0.5, 1.9, 0.45, 0.06], [0.5, 1.85, 0.48, 0.075], [0.12, 2.08, 0.98, 0.045], [-0.16, 1.72, 1.03, 0.05], [0.42, 2.45, 0.42, 0.05], [-0.42, 1.68, 0.62, 0.05]].forEach(([x, y, z, r]) => boule(r, x, y, z, rose, 1, 1, 1, tete));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.003, 0.62, 4), noir); p.position.set(s * 0.42, 1.76 + i * 0.05, 1); p.rotation.z = s * (1.3 + i * 0.14); tete.add(p); }
  const cicatrice = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.42, 4, 8), rose); cicatrice.position.set(-0.42, 2.15, 0.56); cicatrice.rotation.set(0.2, 0, 0.25); tete.add(cicatrice);
  // Cigare, casquette trop petite, épaulettes et médailles.
  const cigare = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.42, 12), m3(0x5d3a20, 0.8)); cigare.rotation.set(1.35, 0, 0.35); cigare.position.set(0.33, 1.52, 1.08); tete.add(cigare); const braise = boule(0.05, 0.4, 1.56, 1.29, m3(0xff7a2e, 0.5, { emissive: 0xe0571a, emissiveIntensity: 1.6 }), 1, 1, 0.5, tete);
  const calot = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.45, 0.24, 32), drap), bande = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.47, 0.13, 32), rouge), visiere = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.52, 0.04, 32, 1, false, -1.1, 2.2), noir); calot.position.set(0.05, 2.83, 0.06); bande.position.set(0.05, 2.66, 0.06); visiere.position.set(0.05, 2.61, 0.2); for (const o of [calot, bande, visiere]) { o.rotation.z = -0.13; tete.add(o); } boule(0.09, 0.05, 2.79, 0.62, or, 1, 1.1, 0.4, tete); for (const x of [-0.07, 0, 0.07]) boule(0.03, 0.05 + x, 2.9, 0.62, or, 0.7, 1.6, 0.6, tete);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.07, 24), or); e.position.set(s * 0.8, 1.42, 0.05); e.rotation.z = -s * 0.35; g.add(e); for (let i = 0; i < 7; i++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.17, 5), or); const a = i / 6 * 2.4 - 1.2; f.position.set(s * (0.84 + Math.cos(a) * 0.22), 1.29, 0.05 + Math.sin(a) * 0.24); g.add(f); } }
  for (let i = 0; i < 5; i++) { boule(0.065, -0.52 + i * 0.13, 1.02 - (i % 2) * 0.05, 0.78, or, 1, 1, 0.35); const r = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.02), i % 2 ? rouge : m3(0x34506b)); r.position.set(-0.52 + i * 0.13, 1.14 - (i % 2) * 0.05, 0.77); g.add(r); }
  // Grosses pattes griffues posées sur le bord du trou.
  const pattes = [-1, 1].map((s) => { const p = new THREE.Group(); boule(0.27, 0, 0, 0, rose, 1.15, 0.55, 1.1, p); for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34, 8), ongle); c.rotation.x = Math.PI / 2 + 0.3; c.position.set(-0.2 + i * 0.1, -0.02, 0.33 - Math.abs(i - 2) * 0.03); p.add(c); } p.position.set(s * 1.02, 0.86, 0.62); g.add(p); return p; });
  g.add(tete); g.visible = false; return { g, tete, pattes, braise, dure: [poil, rose, drap] };
}

/* ===== SECTION : Terrain de jeu ===== */
/** Construit le terrain. « fx » apporte les effets et les sons du jeu. */
export function creerChamp(scene, camera, fx) {
  scene.background = new THREE.Color(0x1b2742); scene.fog = new THREE.Fog(0xa9785a, 11, 34); scene.add(ciel());
  const soleil = new THREE.DirectionalLight(0xffc998, 1.9); soleil.position.set(-5, 4, 3); scene.add(soleil); const contre = new THREE.DirectionalLight(0x7f9bd0, 0.9); contre.position.set(4, 3, -6); scene.add(contre);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), terre()); scene.add(sol); const noir = new THREE.MeshBasicMaterial({ color: 0x0d0a09 }), boue = m3(0x54402f, 1), toile2 = m3(0x7d6f55, 1), bois = m3(0x4c3626, 1);
  const trous = TROUS.map(([x, d], i) => {
    const g = new THREE.Group(), r = i === TROU_BOSS ? 0.74 : 0.47, fond = new THREE.Mesh(new THREE.CircleGeometry(r * 1.02, 36).rotateX(-Math.PI / 2), noir); fond.position.y = 0.006; g.add(fond, new THREE.Mesh(bourrelet(r * 1.12), boue));
    for (let k = -1; k <= 1; k++) sac(g, k * 0.34 * (r / 0.5), 0.1, r * 1.38 - Math.abs(k) * 0.07, -k * 0.35, toile2); 
    g.position.set(x, 0, -d); scene.add(g); return { g, x, d, r, perso: null, parti: 0 };
  });
  // Barbelés, poteaux, caisses et murs brisés : ils donnent la profondeur.
  for (let i = -5; i <= 5; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.25, 0.09), bois); p.position.set(i * 2.6, 0.55, -18.4 - (i % 2) * 0.3); p.rotation.z = Math.sin(i * 7) * 0.16; scene.add(p); }
  for (const y of [0.35, 0.7, 1.02]) { const pts = []; for (let i = 0; i <= 330; i++) { const a = i * 0.75; pts.push(new THREE.Vector3(-13.5 + i * 0.082, y + Math.sin(a) * 0.07, -18.4 + Math.cos(a) * 0.07)); } scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2b2524 }))); }
  for (const [x, z, l, h, a] of [[-7.6, -20, 4.4, 3.8, 0.2], [8.4, -21, 5.4, 4.6, -0.25], [1.8, -23, 4, 3.2, 0.05]]) { const s = new THREE.Shape(); s.moveTo(-l / 2, 0); s.lineTo(-l / 2, h * 0.8); s.lineTo(-l * 0.28, h); s.lineTo(-l * 0.1, h * 0.66); s.lineTo(l * 0.12, h * 0.78); s.lineTo(l * 0.24, h * 0.38); s.lineTo(l / 2, h * 0.3); s.lineTo(l / 2, 0); const t = new THREE.Path(); t.moveTo(-l * 0.32, h * 0.3); t.lineTo(-l * 0.32, h * 0.58); t.lineTo(-l * 0.17, h * 0.58); t.lineTo(-l * 0.17, h * 0.3); s.holes.push(t); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false }), m3(0x7b5b4c, 1)); m.position.set(x, 0, z); m.rotation.y = a; scene.add(m); }
  for (const [x, z, a] of [[-3.9, -7.9, 0.4], [-3.6, -8.6, -0.1], [4.6, -8.3, 0.7]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.55), m3(0x5c5a3a, 0.9)); c.position.set(x, 0.27, z); c.rotation.y = a; scene.add(c); }

  // Tranchée du fond : un long parapet de sacs qui cache les jambes des coureurs.
  { const fosse = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.5).rotateX(-Math.PI / 2), noir); fosse.position.set(0, 0.008, -TRANCHEE); scene.add(fosse); const n = 3 * 62, rang = new THREE.InstancedMesh(SAC, toile2, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const e = i % 3, k = Math.floor(i / 3); o.position.set(-12.6 + k * 0.41 + (e % 2) * 0.2, 0.1 + e * 0.17, -TRANCHEE + 0.95 + Math.sin(k * 1.7) * 0.06); o.rotation.set(0, Math.sin(k * 5.1 + e) * 0.22, 0); o.updateMatrix(); rang.setMatrixAt(i, o.matrix); } scene.add(rang); }

  /* ----- Personnages ----- */
  const persos = [], boss = batirBoss(); scene.add(boss.g); let fusil = null, ferme = false, prochaine = 0, etatBoss = null, bossVus = 0, tFumee = 0, N = NIVEAUX.normal, pvBoss = 28, dernierCoureur = 0;
  async function chargerPersos() {
    try { fusil = (await lireGlb("modeles/soldats/stg-leger.glb")).scene; const b = new THREE.Box3().setFromObject(fusil), c = b.getCenter(new THREE.Vector3()), h = b.max.y - b.min.y; fusil.position.sub(c); const k = new THREE.Group(); k.add(fusil); k.scale.setScalar(0.9 / h); fusil = k; } catch (e) { fusil = null; }
    await Promise.all(SOLDATS.map(async ([nom, coef]) => {
      try {
        const x = await lireGlb("modeles/soldats/" + nom + ".glb"); if (ferme) { liberer(x.scene); return; } const g = new THREE.Group(), corps = x.scene; g.add(corps); corps.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
        if (nom === "tacticien" && x.animations[0]) { const m = new THREE.AnimationMixer(corps); m.clipAction(x.animations[0]).play(); m.setTime(2); }
        if (fusil && nom !== "assaut" && nom !== "tacticien") { const f = fusil.clone(); f.position.set(0.02, nom === "masque" ? 1.27 : nom === "commando" ? 1.12 : 1.2, nom === "masque" ? 0.4 : 0.36); f.rotation.set(0.1, 0.15, 1.05); g.add(f); }
        g.visible = false; scene.add(g); persos.push({ g, nom, coef, trou: null, etat: "", age: 0 });
      } catch (e) { /* un personnage manquant n’empêche pas de jouer */ }
    }));
  }
  const pret = chargerPersos();
  /** Écarte les trous quand l’écran est large, et recule un peu la caméra quand il est étroit. */
  function ajuster(aspect) { const k = Math.min(2, Math.max(1, aspect * 1.35)); trous.forEach((t) => { t.g.position.x = t.x * k; }); camera.position.set(0, 2.75, aspect < 0.55 ? 1.05 : 0.9); camera.fov = aspect > 1 ? 50 : 60; }
  function surgir(avancement) {
    if (Math.random() < N.coureur && performance.now() - dernierCoureur > 2500 && courir()) return;
    const libres = trous.filter((t, i) => !t.perso && !(etatBoss && (i === TROU_BOSS || i === 3))), dispo = persos.filter((p) => !p.trou); if (!libres.length || !dispo.length) return;
    // Les trous lointains sortent plus souvent quand le niveau monte.
    let tirage = Math.random() * libres.reduce((s, t) => s + poids(t), 0); const t = libres.find((x) => (tirage -= poids(x)) < 0) || libres[0], p = dispo[Math.floor(Math.random() * dispo.length)]; Object.assign(p, { trou: t, etat: "monte", age: 0, reste: (hasard(1.5, 2) - avancement * 0.75) * N.temps + t.d * 0.02, phase: Math.random() * 6, vie: N.gilet && GILETS.includes(p.nom) ? 2 : 1, feinte: Math.random() < N.feinte }); if (p.feinte) p.reste = 0.12; t.perso = p; p.g.visible = true; p.g.rotation.set(0, Math.atan2(camera.position.x - t.g.position.x, camera.position.z - t.g.position.z) + hasard(-0.25, 0.25), 0); p.g.scale.setScalar(1);
    fx.terre(t.g.position, 5); fx.son.surgit(t.g.position);
  }
  const poids = (t) => (t.d > 8 ? N.loin : 1);
  /** Un soldat traverse la tranchée du fond en courant : seul son buste dépasse. */
  function courir() {
    const p = persos.find((x) => !x.trou && x.nom !== "tacticien"); if (!p) return false; const s = Math.random() < 0.5 ? -1 : 1; dernierCoureur = performance.now();
    Object.assign(p, { trou: { g: { position: new THREE.Vector3(-s * 5.4, 0, -TRANCHEE) }, d: TRANCHEE, perso: null }, etat: "court", age: 0, sens: s, phase: 0, vie: 1 }); p.g.visible = true; p.g.scale.setScalar(1); p.g.rotation.set(0.12, s * 1.2, 0); p.g.position.set(-s * 5.4, -0.62, -TRANCHEE); return true;
  }
  function cacher(p) { p.trou.perso = null; p.trou = null; p.g.visible = false; }
  function appelerBoss() { etatBoss = { etat: "alerte", age: 0, pv: pvBoss, choc: 0 }; bossVus++; for (const i of [3, TROU_BOSS]) if (trous[i].perso) trous[i].perso.reste = 0; fx.message("Le général Taupe !", 1400); fx.son.boss(); fx.vie(1); }
  function finirBoss(vaincu) { etatBoss = null; boss.g.visible = false; fx.vie(null); if (!vaincu) fx.bossParti(); }

  /** Fait vivre le terrain. « jeu » est vrai pendant la partie, « a » avance de 0 à 1. */
  function vivre(dt, jeu, a) {
    if (jeu) {
      prochaine -= dt; const n = persos.filter((p) => p.trou).length; if ((prochaine <= 0 && n < N.nombre + Math.floor(a * 2.6)) || (!n && prochaine < 0.4)) { surgir(a); prochaine = (hasard(0.5, 0.95) - a * 0.3) * (0.4 + N.temps * 0.6); }
      if (!etatBoss && ((bossVus === 0 && a > 0.52) || (bossVus === 1 && a > 0.88 && fx.longue()))) appelerBoss();
    }
    for (const p of persos) {
      if (!p.trou) continue; p.age += dt; const x = p.trou.g.position;
      if (p.etat === "vole") { p.v.y -= 9 * dt; p.g.position.addScaledVector(p.v, dt); p.g.rotation.x += p.tour * dt; p.g.rotation.z += p.tour * 0.6 * dt; p.g.scale.setScalar(Math.max(0.01, 1 - p.age / 0.75)); if (p.age > 0.72) cacher(p); continue; }
      if (p.etat === "court") { const q = p.g.position; q.x += p.sens * dt * 3.1; q.y = -0.62 + Math.abs(Math.sin(p.age * 9)) * 0.09; p.g.rotation.z = Math.sin(p.age * 9) * 0.05; if (Math.abs(q.x) > 5.6 || !jeu) cacher(p); continue; }
      let h; if (p.etat === "monte") { const k = Math.min(1, p.age / 0.24); h = CACHE + (SORTI - CACHE) * (1 - Math.pow(1 - k, 3) * Math.cos(k * 5)); if (k === 1) { p.etat = "dehors"; p.age = 0; } } else if (p.etat === "attend") { h = CACHE; if (p.age > 0.45) { p.etat = "monte"; p.age = 0; p.reste = 0.9 * N.temps + 0.25; fx.terre(x, 4); } } else if (p.etat === "dehors") { h = SORTI + Math.sin(p.age * 5 + p.phase) * 0.025; p.g.rotation.z = Math.sin(p.age * 3.2 + p.phase) * 0.07; if (p.age > p.reste || !jeu) { p.etat = "descend"; p.age = 0; } } else { const k = Math.min(1, p.age / 0.2); h = SORTI + (CACHE - SORTI) * k * k; if (k === 1) { p.trou.parti = performance.now(); const feinte = p.feinte, t = p.trou; if (jeu && !feinte) fx.filou(); if (feinte && jeu) { Object.assign(p, { etat: "attend", age: 0, feinte: false }); continue; } cacher(p); continue; } }
      p.g.position.set(x.x, h, x.z);
    }
    if (etatBoss) {
      const b = etatBoss, x = trous[TROU_BOSS].g.position; b.age += dt; b.choc *= Math.exp(-dt * 9);
      if (b.etat === "alerte") { fx.secouer(0.9); if (Math.random() < dt * 14) fx.terre(x, 3); if (b.age > 1.2) { b.etat = "monte"; b.age = 0; boss.g.visible = true; fx.terre(x, 26); } }
      const bas = -3.3, haut = -0.62, k = Math.min(1, b.age / 0.5); let h = haut; if (b.etat === "monte") { h = bas + (haut - bas) * (1 - Math.pow(1 - k, 3) * Math.cos(k * 4)); if (k === 1) { b.etat = "dehors"; b.age = 0; } } else if (b.etat === "dehors") { if (b.age > 6.5 || !jeu) { b.etat = "descend"; b.age = 0; } } else if (b.etat === "descend") { h = haut + (bas - haut) * k * k; if (k === 1) { finirBoss(false); return; } } else if (b.etat === "alerte") h = bas;
      const t = b.age; boss.g.position.set(x.x, h + Math.sin(t * 4) * 0.03, x.z - 0.1); boss.g.rotation.set(-b.choc * 0.25, Math.sin(t * 1.7) * 0.18, Math.sin(t * 2.3) * 0.05); boss.tete.rotation.set(Math.sin(t * 6) * 0.03 - b.choc * 0.2, Math.sin(t * 2.6) * 0.12, Math.sin(t * 9) * 0.025); boss.pattes.forEach((p, i) => { p.position.y = 0.86 + Math.max(0, Math.sin(t * 5 + i * 3)) * 0.1; });
      for (const m of boss.dure) m.emissive.setRGB(b.choc * 0.5, b.choc * 0.12, b.choc * 0.05); if (boss.g.visible && (tFumee += dt) > 0.25) { tFumee = 0; fx.fumer(boss.braise.getWorldPosition(new THREE.Vector3()), 0.14); }
    }
  }
  /** Distance entre le rayon de tir et un point ; renvoie aussi la distance parcourue. */
  const v = new THREE.Vector3(); function proche(o, dir, x, y, z, r) { v.set(x, y, z).sub(o); const d = v.dot(dir); return d > 0 && v.addScaledVector(dir, -d).length() < r ? d : 0; }
  /** Trouve ce qui est touché. Les zones sont un peu plus larges que le corps : on joue au doigt. */
  function chercher(o, dir) {
    let choix = null; const garder = (x) => { if (x.d && (!choix || x.d < choix.d)) choix = x; };
    if (etatBoss && boss.g.visible && etatBoss.etat !== "descend") { const p = boss.g.position; garder({ boss: true, tete: true, d: proche(o, dir, p.x, p.y + 2.1, p.z + 0.4, 0.85) }); garder({ boss: true, d: proche(o, dir, p.x, p.y + 1, p.z, 1) }); }
    for (const p of persos) { if (!p.trou || p.etat === "vole" || p.g.position.y < CACHE + 0.35) continue; const q = p.g.position, d = proche(o, dir, q.x, q.y + 1.63, q.z, (0.2 + q.z * -0.004) * N.zone); if (d) garder({ p, tete: true, d }); else for (const y of [1.36, 1.1]) if (q.y + y > 0.02) garder({ p, d: proche(o, dir, q.x, q.y + y, q.z, (0.36 + q.z * -0.004) * N.zone) }); }
    if (choix) return choix;
    if (dir.y < -0.01) { const d = -o.y / dir.y; if (d < 30) return { d, n: new THREE.Vector3(0, 1, 0), parti: trous.some((t) => performance.now() - t.parti < 550 && v.copy(o).addScaledVector(dir, d).distanceTo(t.g.position) < 1.6) }; } return { d: 30 };
  }
  /** Applique un tir réussi. Renvoie les points de base, ou 0 si le boss a encore de la vie. */
  function toucher(vu, degats, dir) {
    if (vu.boss) { const b = etatBoss; b.pv -= degats * (vu.tete ? 1.3 : 1); b.choc = 1; fx.vie(Math.max(0, b.pv / pvBoss)); fx.son.grogne(); if (b.pv > 0) return { points: 15, centre: boss.g.position.clone().setY(1.6) }; const c = boss.g.position.clone().setY(1.2); finirBoss(true); fx.boum(c, 2.6); setTimeout(() => fx.boum(c.clone().add(new THREE.Vector3(0.6, 0.6, 0.3)), 1.8), 160); setTimeout(() => fx.boum(c.clone().add(new THREE.Vector3(-0.7, 0.2, 0.2)), 1.8), 320); return { points: Math.round(170 * N.boss), centre: c, fin: true }; }
    const p = vu.p, c = p.g.position.clone(); c.y += 1.2; if (!vu.tete && p.vie > 1) { p.vie--; p.phase += 2; fx.son.gilet(c); return { points: 5, centre: c, gilet: true }; } p.etat = "vole"; p.age = 0; p.v = new THREE.Vector3(dir.x * 2 + hasard(-1, 1), 5.6, dir.z * 2.5); p.tour = hasard(7, 12) * (Math.random() < 0.5 ? -1 : 1); fx.boum(c, 1); return { points: (vu.tete ? 60 : 30) * p.coef * (1 + p.trou.d / 9), tete: vu.tete, centre: c };
  }
  function vider(niveau, puissance) { if (niveau) { N = NIVEAUX[niveau]; pvBoss = N.boss * puissance; } persos.forEach((p) => { if (p.trou) cacher(p); }); trous.forEach((t) => { t.parti = 0; }); etatBoss = null; bossVus = 0; prochaine = 0.2; boss.g.visible = false; fx.vie(null); }
  function fermer() { ferme = true; persos.forEach((p) => liberer(p.g)); boss.g.traverse((o) => o.geometry?.dispose()); sol.material.map.dispose(); }
  return { niveau: () => N, pvBoss: () => pvBoss, ajuster, vivre, chercher, toucher, vider, fermer, pret, nombre: () => persos.length, appelerBoss, etat: () => ({ boss: etatBoss && { etat: etatBoss.etat, pv: etatBoss.pv }, persos: persos.map((p) => [p.nom, p.etat]), cibles: persos.filter((p) => p.trou && (p.etat === "dehors" || p.etat === "court")).map((p) => p.g.position.toArray()), bossPos: boss.g.visible ? boss.g.position.toArray() : null }) };
}
