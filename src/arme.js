/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : préparer l’arme tenue à la première personne. Deux sortes : les armes avec des mains animées
 *        (tir, recharge, sortie), et les armes seules, que l’on place en bas à droite de l’écran.
 */
import * as THREE from "three";
import { lireGlb } from "./ra.js";

/** L’arme occupe la tranche de profondeur la plus proche : elle ne s’enfonce jamais dans un mur. */
function devant(objet) { objet.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.onBeforeRender = (r) => r.getContext().depthRange(0, 0.02); o.onAfterRender = (r) => r.getContext().depthRange(0, 1); } }); }
/** Cherche le bout du canon : le point du modèle le plus loin devant. */
function boutDuCanon(g) {
  let loin = -Infinity; const v = new THREE.Vector3(), liste = []; g.updateMatrixWorld(true);
  g.traverse((o) => { if (!o.isMesh) return; const n = o.geometry.attributes.position.count; for (let i = 0; i < n; i += 2) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); if (v.z > loin - 0.02 * Math.abs(loin)) { liste.push(v.clone()); loin = Math.max(loin, v.z); } } });
  const bout = liste.filter((p) => p.z > loin * 0.98), c = new THREE.Vector3(); bout.forEach((p) => c.add(p)); return c.divideScalar(bout.length);
}
/** Charge une arme. Renvoie { groupe, tenue, flamme, lueur, base, jouer(nom, durée), animer(dt) }. */
export async function chargerArme(a, matiereFlamme) {
  const gltf = await lireGlb(a.modele.fichier), g = gltf.scene, groupe = new THREE.Group(), tenue = new THREE.Group(), mains = a.modele.mains, flamme = new THREE.Sprite(matiereFlamme), lueur = new THREE.PointLight(0xffc27a, 0, 3);
  let mixeur = null; const actions = {}; groupe.add(tenue); devant(g); g.updateMatrixWorld(true);
  if (gltf.animations.length && (mains || a.modele.animation)) {
    mixeur = new THREE.AnimationMixer(g); for (const [role, nom] of Object.entries(mains || { tir: a.modele.animation })) { const clip = gltf.animations.find((x) => x.name === nom); if (!clip) continue; const x = actions[role] = mixeur.clipAction(clip); if (role !== "repos") { x.setLoop(THREE.LoopOnce, 1); x.clampWhenFinished = true; } }
  }
  if (mains) {
    // Modèle fait pour la vue à la première personne : l’œil est à l’origine, l’arme regarde vers +z. On la retourne.
    actions.repos?.play(); mixeur.update(0); const bout = boutDuCanon(g), k = 0.62 / bout.z, retourne = new THREE.Group(); retourne.rotation.y = Math.PI; retourne.scale.setScalar(k); retourne.add(g); tenue.add(retourne); flamme.position.set(-bout.x * k, bout.y * k, -bout.z * k - 0.02);
  } else {
    const b = new THREE.Box3().setFromObject(g), t = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), brut = Math.max(t.x, t.y, t.z), long = a.modele.taille, taille = new THREE.Group(), profil = new THREE.Group(), droit = new THREE.Group(), pointe = new THREE.Group();
    g.position.sub(c); taille.add(g); taille.scale.setScalar(long / brut); profil.add(taille); profil.rotation.y = t.z > t.x * 1.3 ? Math.PI / 2 : 0; droit.add(profil); droit.rotation.z = THREE.MathUtils.degToRad(a.incline || 0); pointe.add(droit); pointe.rotation.y = (a.sens * Math.PI) / 2;
    // Bas à droite de l’écran, canon légèrement tourné vers le point visé.
    tenue.add(pointe); tenue.position.set(0.085 + long * 0.02, -0.12 - long * 0.035, -(0.3 + long * 0.4)); if (a.decale) tenue.position.add(new THREE.Vector3(...a.decale)); flamme.position.set(0, (t.y / brut) * long * 0.22, -long / 2 - 0.03);
  }
  flamme.visible = false; flamme.renderOrder = 101; flamme.add(lueur); tenue.add(flamme);
  let courante = actions.repos || null;
  /** Lance un geste, accéléré pour tenir dans la durée donnée (s), puis revient au repos. */
  function jouer(role, duree) {
    const x = actions[role]; if (!x) return; const d = x.getClip().duration; x.reset(); x.timeScale = duree ? Math.max(1, d / duree) : 1; x.setEffectiveWeight(1).play(); if (courante && courante !== x) courante.stop(); courante = x;
  }
  mixeur?.addEventListener("finished", () => { if (actions.repos && courante !== actions.repos) { courante.stop(); courante = actions.repos.reset().play(); } });
  return { groupe, tenue, flamme, lueur, base: tenue.position.clone(), mains: !!mains, q: null, coup: 0, jouer, animer: (dt) => mixeur?.update(dt) };
}
