/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : le salon en 3D du mode « sans caméra ». Meubles et tableaux sont dessinés par calcul, sans fichier.
 */
import * as THREE from "three";
export const COTE = 6, HAUT = 2.8;          // m : dimensions du salon
/* Emplacements des cibles sur chaque mur [x, hauteur] : choisis pour ne jamais toucher un meuble. Le mur du fond n’en a pas. */
const CIBLES = [[[-2.35, 1.35], [-1.08, 1.5], [1.08, 1.5], [2.3, 1.35]], [[-2.5, 1.4], [-0.08, 1.35], [0.9, 1.55], [2.35, 1.3]], [], [[-0.8, 1.4], [0.45, 1.68], [1.33, 1.68], [2.4, 1.35]]];

const matieres = new Map();
function mat(couleur, plus = {}) { const c = couleur + JSON.stringify(plus); if (!matieres.has(c)) matieres.set(c, new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.85, ...plus })); return matieres.get(c); }
/** Pose une boîte : dimensions, puis position du centre de sa base. */
function boite(g, l, h, p, x, y, z, m) { const o = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), m); o.position.set(x, y + h / 2, z); g.add(o); return o; }
function tube(g, r1, r2, h, x, y, z, m) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 24), m); o.position.set(x, y + h / 2, z); g.add(o); return o; }
function image(l, h, dessin) { const c = document.createElement("canvas"); c.width = l; c.height = h; dessin(c.getContext("2d"), l, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }); }

/* ===== SECTION : Peintures inventées ===== */
/** Paysage de collines : trois couleurs de ciel, puis des plans de plus en plus sombres. */
function paysage(ciel, plans, astre) {
  return (g, L, H) => {
    const d = g.createLinearGradient(0, 0, 0, H * 0.7); ciel.forEach((c, i) => d.addColorStop(i / (ciel.length - 1), c)); g.fillStyle = d; g.fillRect(0, 0, L, H);
    g.fillStyle = astre; g.beginPath(); g.arc(L * 0.68, H * 0.34, H * 0.1, 0, 7); g.fill();
    plans.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= L; x += 4) g.lineTo(x, H * (0.5 + i * 0.15) + Math.sin(x / (L * (0.13 + i * 0.05)) + i * 2) * H * 0.07); g.lineTo(L, H); g.fill(); });
  };
}
function formes(g, L, H) { g.fillStyle = "#e6dcc6"; g.fillRect(0, 0, L, H); for (const [c, x, y, r] of [["#2f4a63", 0.36, 0.4, 0.26], ["#b8603f", 0.62, 0.58, 0.22], ["#c99b4e", 0.42, 0.72, 0.13]]) { g.fillStyle = c; g.beginPath(); g.arc(x * L, y * H, r * L, 0, 7); g.fill(); } }
/** Vieille carte : terres, relief, trajet en pointillés et croix. */
function carte(g, L, H) {
  g.fillStyle = "#d9c79c"; g.fillRect(0, 0, L, H); g.fillStyle = "#a9b89a"; g.beginPath(); g.moveTo(L * 0.1, H * 0.2); g.bezierCurveTo(L * 0.5, 0, L * 0.7, H * 0.35, L * 0.9, H * 0.25); g.bezierCurveTo(L, H * 0.7, L * 0.6, H * 0.95, L * 0.3, H * 0.85); g.bezierCurveTo(0, H * 0.75, L * 0.15, H * 0.45, L * 0.1, H * 0.2); g.fill();
  g.strokeStyle = "rgba(90,70,40,.45)"; g.lineWidth = 2; for (let r = 14; r < 80; r += 13) { g.beginPath(); g.ellipse(L * 0.45, H * 0.5, r * 1.5, r, 0.4, 0, 7); g.stroke(); }
  g.strokeStyle = "#8f3b2c"; g.lineWidth = 5; g.setLineDash([14, 10]); g.beginPath(); g.moveTo(L * 0.2, H * 0.7); g.quadraticCurveTo(L * 0.5, H * 0.3, L * 0.78, H * 0.45); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(L * 0.75, H * 0.38); g.lineTo(L * 0.83, H * 0.52); g.moveTo(L * 0.83, H * 0.38); g.lineTo(L * 0.75, H * 0.52); g.stroke();
}
function parquet(g, L, H) { for (let y = 0; y < 8; y++) for (let x = -1; x < 3; x++) { g.fillStyle = `hsl(25 ${34 + ((x * 7 + y * 5) % 9)}% ${30 + ((x * 5 + y * 3) % 7)}%)`; g.fillRect((x + (y % 2) / 2) * L / 2, y * H / 8, L / 2 - 2, H / 8 - 2); } }
function tapis(g, L, H) { g.fillStyle = "#5d2f2b"; g.fillRect(0, 0, L, H); g.strokeStyle = "#d1b27a"; g.lineWidth = 8; g.strokeRect(18, 18, L - 36, H - 36); g.lineWidth = 3; g.strokeRect(34, 34, L - 68, H - 68); g.fillStyle = "#2f4560"; for (let x = 0; x < 5; x++) for (let y = 0; y < 3; y++) { g.save(); g.translate(L * (0.2 + x * 0.15), H * (0.28 + y * 0.22)); g.rotate(Math.PI / 4); g.fillRect(-15, -15, 30, 30); g.restore(); } }
/** Accroche un cadre au mur : largeur, hauteur, centre. */
function cadre(g, l, h, x, y, dessin, bois = 0x4a3222) { boite(g, l + 0.09, h + 0.09, 0.035, x, y - h / 2 - 0.045, 0.018, mat(bois)); const p = new THREE.Mesh(new THREE.PlaneGeometry(l, h), image(512, Math.round((512 * h) / l), dessin)); p.position.set(x, y, 0.0375); g.add(p); }

/* ===== SECTION : Meubles ===== */
const NOYER = 0x5e3d27, CHENE = 0x94693f, BLANC = 0xe9e2d2, NOIR = 0x1b1e26;
function canape(g) { const t = mat(0x47617a), c = mat(0x54718c); boite(g, 1.95, 0.3, 0.8, 0, 0.12, 0.5, t); boite(g, 1.95, 0.46, 0.22, 0, 0.36, 0.2, t); for (const s of [-1, 1]) { boite(g, 0.2, 0.5, 0.82, s * 1.06, 0.12, 0.5, t); boite(g, 0.86, 0.14, 0.58, s * 0.45, 0.42, 0.6, c); } const q = boite(g, 0.38, 0.38, 0.12, -0.68, 0.52, 0.42, mat(0xb8603f)); q.rotation.set(-0.3, 0.2, 0.1); }
function lampadaire(g, x) { tube(g, 0.14, 0.15, 0.03, x, 0, 0.3, mat(NOIR)); tube(g, 0.012, 0.012, 1.45, x, 0.03, 0.3, mat(NOIR)); tube(g, 0.1, 0.16, 0.24, x, 1.45, 0.3, mat(0xf0dcae, { emissive: 0xe8b768, emissiveIntensity: 0.7 })); const l = new THREE.PointLight(0xffd9a0, 2.2, 3.5); l.position.set(x, 1.5, 0.4); g.add(l); }
function commode(g, x) { boite(g, 1.35, 0.7, 0.42, x, 0.05, 0.23, mat(CHENE)); for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { boite(g, 0.6, 0.29, 0.02, x + s * 0.32, 0.1 + i * 0.32, 0.445, mat(0xa67a4c)); boite(g, 0.12, 0.02, 0.03, x + s * 0.32, 0.24 + i * 0.32, 0.46, mat(NOIR)); } tube(g, 0.05, 0.08, 0.2, x - 0.5, 0.75, 0.22, mat(0x3f6b66, { roughness: 0.3 })); boite(g, 0.22, 0.04, 0.16, x + 0.42, 0.75, 0.22, mat(0x7a3b32)); boite(g, 0.2, 0.035, 0.15, x + 0.43, 0.79, 0.22, mat(0x34506b)); }
function bibliotheque(g, x) {
  const b = mat(NOYER), L = 1.1, H = 2.1, P = 0.3; for (const s of [-1, 1]) boite(g, 0.04, H, P, x + s * L / 2, 0, P / 2, b); boite(g, L, H, 0.02, x, 0, 0.012, mat(0x4a2f1e)); const teintes = [0x7a3b32, 0x34506b, 0x6b6a3c, 0xb99a5b, 0x4b3a55, 0x8a8f98, 0x2f5a50];
  for (let e = 0; e < 6; e++) { const y = e * 0.41; boite(g, L, 0.035, P, x, Math.min(y, H - 0.035), P / 2, b); if (e > 4) break; let u = -L / 2 + 0.05, n = e * 3; while (u < L / 2 - (e % 2 ? 0.32 : 0.1)) { const l = 0.03 + ((n * 7) % 5) * 0.007, h = 0.22 + ((n * 11) % 6) * 0.018; boite(g, l, h, 0.18, x + u + l / 2, y + 0.035, 0.13, mat(teintes[n % 7])); u += l + 0.004; n++; } }
}
function meubleTele(g, x) { boite(g, 1.5, 0.4, 0.4, x, 0.06, 0.22, mat(NOYER)); boite(g, 0.3, 0.03, 0.18, x, 0.46, 0.2, mat(NOIR)); boite(g, 1.08, 0.6, 0.04, x, 0.5, 0.2, mat(NOIR)); const e = new THREE.Mesh(new THREE.PlaneGeometry(1.03, 0.55), mat(0x1c2a3f, { roughness: 0.15, metalness: 0.4 })); e.position.set(x, 0.8, 0.222); g.add(e); }
function fenetre(g, x) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.15), image(512, 490, paysage(["#5f8fb8", "#a9c9dc", "#e9ddc0"], ["#7f9c86", "#5c7d63", "#3f5f48"], "#fff3cf"))); p.material.emissive.set(0xffffff); p.material.emissiveMap = p.material.map; p.material.emissiveIntensity = 0.45; p.position.set(x, 1.65, 0.01); g.add(p); const b = mat(BLANC); for (const s of [-1, 0, 1]) boite(g, 0.06, 1.25, 0.06, x + s * 0.61, 1.03, 0.03, b); boite(g, 1.3, 0.06, 0.06, x, 2.22, 0.03, b); boite(g, 1.4, 0.05, 0.14, x, 1.02, 0.07, b); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) tube(g, 0.035, 0.045, 1.5, x + s * (0.68 - i * 0.06), 0.82, 0.12, mat(0x8a5a4a)); const t = tube(g, 0.015, 0.015, 1.65, x, 1.5, 0.12, mat(NOIR)); t.rotation.z = Math.PI / 2; }
function porte(g, x) { const b = mat(0xd8cfba); boite(g, 1.02, 2.1, 0.05, x, 0, 0.02, mat(BLANC)); boite(g, 0.9, 2.03, 0.05, x, 0, 0.03, b); for (const y of [0.2, 1.1]) boite(g, 0.62, 0.72, 0.02, x, y, 0.055, mat(0xc7bda6)); const p = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), mat(0xb98a3c, { metalness: 0.8, roughness: 0.3 })); p.position.set(x + 0.37, 1.02, 0.09); g.add(p); }
function plante(g, x, z) { tube(g, 0.2, 0.15, 0.34, x, 0, z, mat(0xa8674a)); for (let i = 0; i < 11; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat(i % 2 ? 0x3e6646 : 0x4f7a53)), a = i * 2.4, r = 0.08 + (i % 4) * 0.05; f.scale.set(0.8, 2.6, 0.35); f.position.set(x + Math.cos(a) * r, 0.6 + i * 0.065, z + Math.sin(a) * r); f.rotation.set(Math.sin(a) * 0.6, -a, -Math.cos(a) * 0.6); g.add(f); } }

/* ===== SECTION : Assemblage ===== */
/** Construit le salon ; appelle « cible(point, direction) » pour chaque emplacement possible. Renvoie le groupe à afficher. */
let prete = null;                           // la pièce est construite une seule fois, puis réutilisée
export function construirePiece(y0, cible) { prete ??= bati(y0); for (const [p, n] of prete.places) cible(p.clone(), n.clone()); return prete.salle; }
function bati(y0) {
  const places = [];
  const salle = new THREE.Group(), sol = new THREE.Mesh(new THREE.PlaneGeometry(COTE, COTE).rotateX(-Math.PI / 2), image(512, 512, parquet)); sol.material.map.wrapS = sol.material.map.wrapT = THREE.RepeatWrapping; sol.material.map.repeat.set(4, 4); salle.add(sol);
  const plafond = new THREE.Mesh(new THREE.PlaneGeometry(COTE, COTE).rotateX(Math.PI / 2), mat(0xd8d2c4)); plafond.position.y = HAUT; salle.add(plafond);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2, n = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), g = new THREE.Group(); g.rotation.y = a; g.position.copy(n).multiplyScalar(-COTE / 2); salle.add(g);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(COTE, HAUT), mat([0x9aa79b, 0xa9a08f, 0x8e8478, 0x8d97a8][k])); m.position.y = HAUT / 2; g.add(m); boite(g, COTE, 0.11, 0.03, 0, 0, 0.015, mat(BLANC)); boite(g, COTE, 0.07, 0.05, 0, HAUT - 0.07, 0.025, mat(BLANC));
    if (k === 0) { canape(g); lampadaire(g, -1.72); cadre(g, 1.05, 0.66, 0, 1.68, paysage(["#33476b", "#b9764a", "#efc98a"], ["#6b5560", "#3f3f55", "#232a3d"], "#f8e3b0")); }
    if (k === 1) { fenetre(g, -1.28); commode(g, 0.9); cadre(g, 0.3, 0.4, 1.62, 1.55, formes, NOIR); }
    if (k === 2) { porte(g, -1.2); cadre(g, 1.25, 0.85, 0.9, 1.6, carte); plante(g, -2.5, 0.45); plante(g, 2.5, 0.45); }
    if (k === 3) { bibliotheque(g, -1.95); meubleTele(g, 0.9); }
    for (const [x, y] of CIBLES[k]) places.push([new THREE.Vector3(n.z * x, y0 + y, -n.x * x).addScaledVector(n, -COTE / 2 + 0.002), n]);
  }
  const t = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7).rotateX(-Math.PI / 2), image(512, 336, tapis)); t.position.set(0, 0.006, -1.1); salle.add(t);
  boite(salle, 1.0, 0.045, 0.55, 0, 0.36, -1.2, mat(CHENE)); for (const x of [-0.43, 0.43]) for (const z of [-0.21, 0.21]) boite(salle, 0.045, 0.36, 0.045, x, 0, -1.2 + z, mat(NOIR)); tube(salle, 0.06, 0.05, 0.07, 0.25, 0.405, -1.15, mat(BLANC)); boite(salle, 0.26, 0.025, 0.19, -0.2, 0.405, -1.25, mat(0x34506b));
  salle.position.y = y0; salle.updateMatrixWorld(true); return { salle, places };
}
