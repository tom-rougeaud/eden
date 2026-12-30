// scene.js — la « scène » : affiche le modèle 3D (aperçu ou réalité augmentée) et obéit à la télécommande.
// Conçu par Tom Rougeaud ; code écrit avec Claude (Sonnet 5.5). Aucun CDN : three.js est embarqué dans ce fichier.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { codeAuHasard, ouvrirCanal } from './canal.js';

const $ = (id) => document.getElementById(id);
const lire = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* stockage indisponible : le code change à chaque visite */ } };

// ---------- Code de session (affiché ici, saisi sur la télécommande) ----------
let code = lire('histoires-ar.v1.code') || codeAuHasard();
ecrire('histoires-ar.v1.code', code);
$('code').textContent = code;
$('lien-tel').textContent = location.href.replace(/[^/]*$/, '') + 'telecommande.html';

// ---------- Rendu three.js ----------
const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true });
rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
rendu.xr.enabled = true;
$('zone3d').appendChild(rendu.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 50);
camera.position.set(0, 0.35, 2.6);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.6));
const soleil = new THREE.DirectionalLight(0xffffff, 2.2); soleil.position.set(2, 4, 3); scene.add(soleil);

// pivot = position dans le monde ; contenu = inclinaison ; objet = modèle centré
const pivot = new THREE.Group(); const contenu = new THREE.Group(); pivot.add(contenu); scene.add(pivot);
let objet = null, defCourante = null, zoom = 1, lacet = 0, tangage = 0, auto = true, enAR = false, place = false;

function redimensionner() {
  const z = $('zone3d'); const w = z.clientWidth, h = z.clientHeight;
  if (rendu.xr.isPresenting) return;
  rendu.setSize(w, h); camera.aspect = w / h;
  // En portrait, on recule la caméra pour que le modèle (large de 1,7) tienne dans la largeur de l’écran.
  const demi = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.z = Math.max(2.6, (1.7 / 2 / (demi * camera.aspect)) * 1.12);
  camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
}
addEventListener('resize', redimensionner); redimensionner();

// ---------- Modèles ----------
let modeles = [];
const chargeur = new GLTFLoader();
function formeEssai(f) {                       // modèles d’essai fabriqués par le code (pour tester le changement de modèle)
  const mat = new THREE.MeshStandardMaterial({ color: f === 'cube' ? 0x5aa0ff : 0xe0b25a, roughness: 0.4, metalness: 0.1 });
  return new THREE.Mesh(f === 'cube' ? new THREE.BoxGeometry(1, 1, 1) : new THREE.SphereGeometry(0.6, 48, 32), mat);
}
function ajuster() {                           // centre le modèle et fixe sa taille (plus grande dimension = 1)
  if (!objet) return;
  const b = new THREE.Box3().setFromObject(objet), c = b.getCenter(new THREE.Vector3()), t = b.getSize(new THREE.Vector3());
  objet.position.sub(c); const k = 1 / Math.max(t.x, t.y, t.z); objet.scale.multiplyScalar(k); objet.position.multiplyScalar(k);
  appliquerEchelle();
}
function appliquerEchelle() {
  const base = enAR ? (defCourante?.tailleReelle || 0.5) : 1.7;   // en AR : taille réelle en mètres
  pivot.scale.setScalar(base * zoom);
}
async function afficherModele(id) {
  const def = modeles.find((m) => m.id === id); if (!def) return;
  $('chargement').hidden = false; $('nom-modele').textContent = def.nom;
  let neuf;
  if (def.forme) neuf = formeEssai(def.forme);
  else neuf = (await chargeur.loadAsync(def.fichier)).scene;
  if (objet) contenu.remove(objet);
  objet = neuf; defCourante = def; contenu.add(objet); zoom = 1; lacet = 0; tangage = 0; ajuster();
  $('chargement').hidden = true; diffuserEtat();
}

// ---------- Télécommande ----------
let canal = null;
function diffuserEtat() { if (canal) canal.envoyer('etat', { modele: defCourante?.id || null, ar: enAR, auto, place }); }
function commande(c) {
  switch (c.t) {
    case 'ping': document.body.classList.add('connecte'); diffuserEtat(); break;
    case 'modele': afficherModele(String(c.id)); break;
    case 'tourner': lacet += +c.dy || 0; tangage = Math.max(-1.2, Math.min(1.2, tangage + (+c.dx || 0))); break;
    case 'auto': auto = !!c.on; diffuserEtat(); break;
    case 'zoom': zoom = Math.max(0.2, Math.min(4, zoom * (+c.k || 1))); appliquerEchelle(); break;
    case 'reset': zoom = 1; lacet = 0; tangage = 0; appliquerEchelle(); break;
    case 'placer': placerDevantMoi(); break;
  }
}
canal = ouvrirCanal(code, (ev, m) => { if (ev === 'cmd') commande(m); }, (s) => {
  $('statut').textContent = s === 'SUBSCRIBED' ? 'Prêt : saisis le code sur ta télécommande' : 'Connexion au canal… (' + s + ')';
});

// ---------- Réalité augmentée (WebXR, Android / Chrome) ----------
let sourceTouche = null, reticule = null, hitSource = null, dernierHit = null;
reticule = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.15, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7fb2ff }));
reticule.matrixAutoUpdate = false; reticule.visible = false; scene.add(reticule);

function placerDevantMoi() {                   // place le modèle à 1,2 m devant la caméra (pratique sans toucher l’écran)
  const cam = rendu.xr.isPresenting ? rendu.xr.getCamera() : camera;
  const d = new THREE.Vector3(); cam.getWorldDirection(d); const p = new THREE.Vector3(); cam.getWorldPosition(p);
  pivot.position.copy(p).addScaledVector(d, 1.2); pivot.position.y = p.y - 0.2; pivot.visible = true; place = true; diffuserEtat();
}
async function lancerAR() {
  try {
    const session = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root: $('surcouche') } });
    enAR = true; place = false; pivot.visible = false; appliquerEchelle();
    await rendu.xr.setSession(session);
    const ref = await session.requestReferenceSpace('viewer');
    hitSource = await session.requestHitTestSource({ space: ref });
    session.addEventListener('select', () => { if (reticule.visible) { pivot.position.setFromMatrixPosition(reticule.matrix); pivot.visible = true; place = true; diffuserEtat(); } });
    session.addEventListener('end', () => { enAR = false; hitSource = null; reticule.visible = false; pivot.visible = true; pivot.position.set(0, 0, 0); appliquerEchelle(); redimensionner(); document.body.classList.remove('en-ar'); diffuserEtat(); });
    document.body.classList.add('en-ar'); diffuserEtat();
  } catch (e) { $('statut').textContent = 'Réalité augmentée impossible ici (' + (e.message || e) + '). L’aperçu 3D reste disponible.'; }
}
if (navigator.xr && navigator.xr.isSessionSupported) {
  navigator.xr.isSessionSupported('immersive-ar').then((ok) => {
    if (ok) { $('btn-ar').hidden = false; } else { $('msg-ar').hidden = false; }
  }).catch(() => { $('msg-ar').hidden = false; });
} else { $('msg-ar').hidden = false; }
$('btn-ar').addEventListener('click', lancerAR);

// ---------- Boucle ----------
let t0 = performance.now();
rendu.setAnimationLoop((temps, frame) => {
  const dt = Math.min(0.1, (performance.now() - t0) / 1000); t0 = performance.now();
  if (auto) lacet += dt * 0.6;
  contenu.rotation.set(tangage, lacet, 0);
  if (frame && hitSource) {
    const ref = rendu.xr.getReferenceSpace(), res = frame.getHitTestResults(hitSource);
    if (res.length) { const pose = res[0].getPose(ref); reticule.visible = true; reticule.matrix.fromArray(pose.transform.matrix); } else reticule.visible = false;
  }
  rendu.render(scene, camera);
});

// ---------- Démarrage ----------
fetch('modeles.json').then((r) => r.json()).then((l) => { modeles = l; return afficherModele(modeles[0].id); })
  .catch(() => { $('statut').textContent = 'Impossible de charger la liste des modèles.'; });
