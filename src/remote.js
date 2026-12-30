// remote.js — la télécommande (sur le téléphone) : change de modèle, fait tourner, zoome, place le modèle.
// Conçu par Tom Rougeaud ; code écrit avec Claude (Sonnet 5.5).
import { ouvrirCanal, codeValide } from './canal.js';

const $ = (id) => document.getElementById(id);
const lire = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* tant pis : il faudra ressaisir le code */ } };
let canal = null, vivant = 0, modeleActif = null, auto = true;

// Envoie une commande ; les gestes continus sont limités à 20 messages par seconde.
let dernierEnvoi = 0;
function cmd(c, limiter) {
  if (!canal) return;
  const t = performance.now(); if (limiter && t - dernierEnvoi < 50) return; dernierEnvoi = t;
  canal.envoyer('cmd', c);
}

function connecter(code) {
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!codeValide(code)) { $('erreur-code').textContent = 'Le code a 5 caractères (lettres et chiffres, sans O, I, L, 0, 1).'; return; }
  $('erreur-code').textContent = ''; ecrire('histoires-ar.v1.codeTel', code);
  if (canal) canal.fermer();
  $('code-actif').textContent = code; $('ecran-code').hidden = true; $('ecran-pilote').hidden = false;
  canal = ouvrirCanal(code, (ev, m) => {
    if (ev !== 'etat') return;
    vivant = Date.now(); modeleActif = m.modele; auto = !!m.auto; majEtat(m);
  });
  setTimeout(() => cmd({ t: 'ping' }), 800);
  clearInterval(connecter.timer); connecter.timer = setInterval(() => { cmd({ t: 'ping' }); majLien(); }, 3000);
}
function majLien() { const ok = Date.now() - vivant < 7000; $('lien').textContent = ok ? 'Scène connectée ✔' : 'En attente de la scène…'; $('lien').className = 'puce ' + (ok ? 'ok' : ''); }
function majEtat(m) {
  majLien();
  document.querySelectorAll('[data-modele]').forEach((b) => b.classList.toggle('actif', b.dataset.modele === m.modele));
  $('btn-auto').classList.toggle('actif', !!m.auto); $('btn-auto').textContent = m.auto ? '⏸ Auto' : '▶ Auto';
  $('mode').textContent = m.ar ? (m.place ? 'Réalité augmentée · modèle posé' : 'Réalité augmentée · touche l’écran pour poser') : 'Aperçu 3D';
}

// ---------- Liste des modèles ----------
fetch('modeles.json').then((r) => r.json()).then((l) => {
  $('liste-modeles').innerHTML = l.map((m) => '<button class="gros" data-modele="' + m.id + '"></button>').join('');
  l.forEach((m) => { document.querySelector('[data-modele="' + m.id + '"]').textContent = m.nom; });
}).catch(() => { $('liste-modeles').textContent = 'Liste des modèles indisponible.'; });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-modele]'); if (b) cmd({ t: 'modele', id: b.dataset.modele }); });

// ---------- Boutons ----------
$('btn-connexion').addEventListener('click', () => connecter($('saisie-code').value));
$('saisie-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') connecter($('saisie-code').value); });
$('saisie-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase(); });
$('btn-changer').addEventListener('click', () => { $('ecran-pilote').hidden = true; $('ecran-code').hidden = false; });
$('btn-auto').addEventListener('click', () => { auto = !auto; cmd({ t: 'auto', on: auto }); });
$('btn-plus').addEventListener('click', () => cmd({ t: 'zoom', k: 1.2 }));
$('btn-moins').addEventListener('click', () => cmd({ t: 'zoom', k: 1 / 1.2 }));
$('btn-reset').addEventListener('click', () => cmd({ t: 'reset' }));
$('btn-placer').addEventListener('click', () => cmd({ t: 'placer' }));
// Flèches : appui maintenu = rotation continue
const fleches = { 'btn-gauche': { dy: -0.12 }, 'btn-droite': { dy: 0.12 }, 'btn-haut': { dx: -0.1 }, 'btn-bas': { dx: 0.1 } };
Object.keys(fleches).forEach((id) => {
  let r = null; const stop = () => { clearInterval(r); r = null; };
  $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); cmd({ t: 'auto', on: false }); auto = false; cmd({ t: 'tourner', ...fleches[id] }); r = setInterval(() => cmd({ t: 'tourner', ...fleches[id] }), 60); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => $(id).addEventListener(ev, stop));
});
// Pavé tactile : glisser le doigt fait tourner le modèle
let dep = null; const pave = $('pave');
pave.addEventListener('pointerdown', (e) => { dep = { x: e.clientX, y: e.clientY }; pave.setPointerCapture(e.pointerId); cmd({ t: 'auto', on: false }); auto = false; });
pave.addEventListener('pointermove', (e) => { if (!dep) return; const dx = e.clientX - dep.x, dy = e.clientY - dep.y; dep = { x: e.clientX, y: e.clientY }; cmd({ t: 'tourner', dy: dx * 0.012, dx: dy * 0.012 }, true); });
['pointerup', 'pointercancel'].forEach((ev) => pave.addEventListener(ev, () => { dep = null; }));

// ---------- Démarrage + installation sur l’écran d’accueil ----------
const memo = lire('histoires-ar.v1.codeTel'); if (memo) $('saisie-code').value = memo;
let invite = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invite = e; $('btn-installer').hidden = false; });
$('btn-installer').addEventListener('click', async () => { if (!invite) return; invite.prompt(); await invite.userChoice; invite = null; $('btn-installer').hidden = true; });
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone) $('aide-ios').hidden = false;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
