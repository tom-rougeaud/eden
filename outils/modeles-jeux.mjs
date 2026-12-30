/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.1  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : préparer les modèles reçus : effacer les insignes, replier les bras, retirer les pièces en trop.
 */
import { NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS } from "@gltf-transform/extensions"; import { flatten, clearNodeParent, transformMesh, prune, dedup, metalRough, weld, unpartition } from "@gltf-transform/functions";
import * as THREE from "three"; import sharp from "sharp"; import { mkdirSync } from "node:fs";
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), D = "taupe/", S = "taupe/pret/"; mkdirSync(S, { recursive: true });
const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Recopie une zone voisine sur une zone à effacer, dans une texture carrée ; coordonnées en fraction du côté. */
async function effacer(tex, zones, plat) {
  let img = sharp(tex.getImage()); const { width: W, height: H } = await img.metadata(), couches = [];
  for (const [x, y, l, h, dx, dy] of zones) {
    const r = { left: Math.round(x * W), top: Math.round(y * H), width: Math.round(l * W), height: Math.round(h * H) };
    const morceau = plat ? await sharp({ create: { width: r.width, height: r.height, channels: 3, background: plat } }).png().toBuffer() : await sharp(tex.getImage()).extract({ ...r, left: Math.round((x + dx) * W), top: Math.round((y + dy) * H) }).png().toBuffer();
    couches.push({ input: morceau, left: r.left, top: r.top });
  }
  tex.setImage(new Uint8Array(await img.composite(couches).png().toBuffer())).setMimeType("image/png");
}
/** Place toutes les formes dans le repère du monde, debout, pieds à zéro, à la hauteur voulue. */
async function poser(doc, hauteur, filtre = () => true) {
  await doc.transform(flatten()); const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0], b = new THREE.Box3(), v = new THREE.Vector3(); let noeuds = [];
  scene.traverse((n) => { if (n.getMesh()) noeuds.push(n); });
  for (const n of noeuds) { clearNodeParent(n); if (!filtre(n)) { n.dispose(); continue; } }
  noeuds = noeuds.filter((n) => !n.isDisposed()); for (const n of noeuds) { const m = n.getWorldMatrix(), mesh = n.getMesh(); if (mesh.listParents().filter((p) => p.propertyType === "Node").length > 1) n.setMesh(mesh.clone()); transformMesh(n.getMesh(), m); n.setMatrix([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]); }
  const prims = noeuds.flatMap((n) => n.getMesh().listPrimitives().map((p) => ({ n, p })));
  for (const { p } of prims) { const a = p.getAttribute("POSITION"); for (let i = 0; i < a.getCount(); i++) b.expandByPoint(v.fromArray(a.getElement(i, []))); }
  return { noeuds, prims, b, k: hauteur / (b.max.y - b.min.y) };
}
/** Replie les bras tendus : épaule vers le bas, avant-bras vers l’avant. */
function plier(prims, P) {
  const v = new THREE.Vector3(), nn = new THREE.Vector3(), q = new THREE.Quaternion(), id = new THREE.Quaternion(), cote = {};
  for (const s of [-1, 1]) { const dir = new THREE.Vector3(s * Math.cos(P.angle), -Math.sin(P.angle), P.z || 0).normalize(), E = new THREE.Vector3(s * P.epaule[0], P.epaule[1], P.epaule[2]), haut = new THREE.Vector3(...P.haut).normalize(), avant = new THREE.Vector3(...(s > 0 ? P.gauche : P.droite)).normalize(); haut.x *= s; avant.x *= s; cote[s] = { dir, E, q1: new THREE.Quaternion().setFromUnitVectors(dir, haut), q2: new THREE.Quaternion().setFromUnitVectors(dir, avant) }; cote[s].coude = dir.clone().multiplyScalar(P.bras); cote[s].coude2 = cote[s].coude.clone().applyQuaternion(cote[s].q1); }
  const vus = new Set();
  for (const p of prims) {
    if (vus.has(p.getAttribute("POSITION"))) continue; vus.add(p.getAttribute("POSITION"));
    const a = p.getAttribute("POSITION"), n = p.getAttribute("NORMAL");
    for (let i = 0; i < a.getCount(); i++) {
      v.fromArray(a.getElement(i, [])); const c = cote[v.x < 0 ? -1 : 1], d = v.clone().sub(c.E), u = d.dot(c.dir), ecart = d.clone().addScaledVector(c.dir, -u).length();
      const w = lisse(-0.05, 0.08, u) * (1 - (u > 0.24 ? lisse(0.2, 0.26, ecart) * (1 - lisse(0.88, 0.98, v.y)) : lisse(P.rayon, P.rayon + 0.05, ecart))); if (w <= 0) continue;
      const w2 = lisse(P.bras - 0.05, P.bras + 0.05, u); q.copy(id).slerp(c.q1, w); let r;
      if (w2 > 0) { const h = d.clone().applyQuaternion(q), f = d.clone().sub(c.coude).applyQuaternion(c.q2).add(c.coude2); r = h.lerp(f, w2); q.slerp(c.q2, w2); } else r = d.applyQuaternion(q);
      a.setElement(i, r.add(c.E).toArray()); if (n) n.setElement(i, nn.fromArray(n.getElement(i, [])).applyQuaternion(q).normalize().toArray());
    }
  }
}
function echelle(prims, b, k) { const v = new THREE.Vector3(), cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2; for (const a of new Set(prims.map((p) => p.getAttribute("POSITION")))) for (let i = 0; i < a.getCount(); i++) { v.fromArray(a.getElement(i, [])); a.setElement(i, [(v.x - cx) * k, (v.y - b.min.y) * k, (v.z - cz) * k]); } }
const nettoyer = (doc) => { for (const a of doc.getRoot().listAnimations()) a.dispose(); };
const alleger = (doc) => { for (const m of doc.getRoot().listMaterials()) m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(0).setRoughnessFactor(0.8); };
async function soldat(f, nom, o) {
  const doc = await io.read(D + f + ".glb"); nettoyer(doc); if (o.leger) alleger(doc); if (o.avant) await o.avant(doc);
  // La boîte de mesure ignore les armes posées à côté du personnage.
  const { prims, noeuds } = await poser(doc, 1.8, o.filtre), corps = prims.filter(({ n, p }) => !o.arme?.(n, p)).map((x) => x.p), b = new THREE.Box3(), v = new THREE.Vector3(); for (const p of corps) { const a = p.getAttribute("POSITION"); for (let i = 0; i < a.getCount(); i++) b.expandByPoint(v.fromArray(a.getElement(i, []))); }
  echelle(prims.map((x) => x.p), b, 1.8 / (b.max.y - b.min.y)); if (o.plier) plier([...new Set(corps)], o.plier);
  if (o.arme) for (const { n, p } of prims) if (o.arme(n, p)) n.dispose();
  await doc.transform(prune(), dedup(), unpartition()); await io.write(S + nom + ".glb", doc); console.log(nom, "ok");
}
async function arme(f, nom, garder, anims, leger) {
  const doc = await io.read(D + f + ".glb"); if (leger) alleger(doc); for (const a of doc.getRoot().listAnimations()) if (!anims?.includes(a.getName())) a.dispose();
  if (garder) for (const n of doc.getRoot().listNodes()) if (n.getMesh() && !garder(n.getName())) n.dispose();
  await doc.transform(prune({ keepLeaves: !!anims }), dedup()); await io.write(S + nom + ".glb", doc); console.log(nom, "ok");
}
const tex = (doc, mat) => { const m = doc.getRoot().listMaterials().find((x) => x.getName() === mat); return { c: m.getBaseColorTexture(), n: m.getNormalTexture(), r: m.getMetallicRoughnessTexture() }; };
const K = 1 / 700, z = (x, y, l, h, dx = 0, dy = 0) => [x * K, y * K, l * K, h * K, dx * K, dy * K];
const POSE = { haut: [0.3, -0.92, 0.25], droite: [-0.28, 0.12, 0.95], gauche: [-0.42, 0.22, 0.88], bras: 0.28, rayon: 0.11 };
await soldat("ww2_german_wehrmacht_soldier", "fantassin", { plier: { ...POSE, angle: 0.62, epaule: [0.17, 1.44, -0.03] }, async avant(doc) {
  const u = tex(doc, "Wermarcht"), g = tex(doc, "Gear"); for (const t of [u.c, u.n, u.r]) if (t) await effacer(t, [z(308, 198, 46, 30, 0, 32)]);
  for (const t of [g.c, g.n, g.r]) if (t) await effacer(t, [z(754, 432, 34, 38, 44, 0), z(754, 556, 34, 38, 44, 0)].map((q) => [q[0] - 1, ...q.slice(1)])); if (g.n) await effacer(g.n, [z(500, 308, 58, 48)], { r: 128, g: 128, b: 255 }); } });
await soldat("ww2_-soldier", "milicien", { leger: 1, plier: { ...POSE, angle: 0.5, epaule: [0.17, 1.46, -0.02] }, async avant(doc) {
  const v = tex(doc, "Bunda"), c = tex(doc, "Ciapka"); for (const t of [v.c, v.n, v.r]) if (t) await effacer(t, [z(300, 540, 42, 46, 0, -58)]); await effacer(c.c, [z(484, 128, 216, 222)], { r: 150, g: 118, b: 76 }); for (const t of [c.n]) if (t) await effacer(t, [z(484, 128, 216, 222)], { r: 128, g: 128, b: 255 }); } });
const estStg = (n, p) => p.getMaterial()?.getName() === "stg44";
await soldat("a.b.c._soldier_low_poly", "masque", { arme: estStg, plier: { ...POSE, angle: 1.0, z: 0.42, epaule: [0.2, 1.42, -0.05], rayon: 0.12, bras: 0.27 }, async avant(doc) { for (const m of doc.getRoot().listMaterials()) if (m.getName() !== "stg44") m.setMetallicFactor(0).setRoughnessFactor(0.75); } });
await soldat("realistic_swat_police_officer_3d_model", "commando", { plier: { ...POSE, angle: 0.24, z: -0.05, epaule: [0.2, 1.41, -0.06], rayon: 0.17 }, async avant(doc) { await doc.transform(metalRough()); } });
await soldat("swat_with_m4", "assaut", { leger: 1 });
{ const doc = await io.read(D + "a.b.c._soldier_low_poly.glb"); const { prims } = await poser(doc, 1); for (const { n, p } of prims) if (!estStg(n, p)) n.dispose(); await doc.transform(prune(), unpartition()); await io.write(S + "stg-leger.glb", doc); }
await arme("soldier_full_tactical_gear", "tacticien", null, ["Mark_Idle_Pose"], 1);
await arme("glock__scp_containment_breach_2", "glock-mains", null, ["Draw", "Idle", "Reload", "Shoot"]); await arme("fiveseven_from_scp_containment_breach_2", "fiveseven", null, ["Draw", "Idle", "Reload", "Shoot1"]);
await arme("kriss_vector_from_scp_containment_breach_2", "kriss", null, ["Draw", "Idle", "Reload", "Shoot"]); await arme("m4a4_from_scp_containment_breach_2", "m4a4", null, ["Draw", "Idle", "Reload", "Shoot"]);
await arme("ak_47", "ak47", null, ["ak47|shooting"]); await arme("realistic_m1_garand", "garand", (n) => !/^(Clip|Bullet|Casing)/.test(n)); await arme("g17_gen_5_handgun__olight_-_nsw_police_force_1", "g17", (n) => !/^mag_(full\.001|empty)/.test(n));
await arme("realistic_4k_pistol__weapon_with_attachments", "silencieux", (n) => !/(Bulets_In_Magazine|Pistol_Magazine)/.test(n)); await arme("pp-19_bizon", "bizon"); await arme("famas", "famas");
