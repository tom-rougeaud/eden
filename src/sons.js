/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.1  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : jouer les sons du jeu et la musique, et les placer dans l’espace. Les tirs, le bois et la musique sont de vrais
 * enregistrements libres (CC0). Les petits signaux sont fabriqués par calcul ; ils remplacent aussi un fichier absent.
 */
let ctx = null, sortie = null, echo = null, bruit = null, muet = false;

/** À appeler depuis un toucher : les navigateurs refusent le son sans geste. */
export function reveillerSons() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ctx = new C(); sortie = ctx.createGain(); sortie.gain.value = muet ? 0 : 0.8;
    const limite = ctx.createDynamicsCompressor(); limite.threshold.value = -14; limite.ratio.value = 8; sortie.connect(limite).connect(ctx.destination);
    // Une seconde de bruit blanc : la matière première des tirs et des impacts.
    bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const b = bruit.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
    // Écho d’une pièce : du bruit qui s’éteint en 0,9 s.
    const n = Math.floor(ctx.sampleRate * 0.9), piece = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = piece.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
    echo = ctx.createConvolver(); echo.buffer = piece; const retour = ctx.createGain(); retour.gain.value = 0.22; echo.connect(retour).connect(sortie);
  }
  ctx.resume?.();
}
export function pauser(oui) { if (ctx) (oui ? ctx.suspend() : ctx.resume()).catch(() => {}); }

/* ===== SECTION : Enregistrements ===== */
const DOSSIER = "histoires/edens-war/sons/", banque = new Map();
const NOMS = ["9mm1", "9mm2", "petit1", "petit2", "pm1", "pm2", "pm3", "sks1", "sks2", "ak1", "ak2", "mg1", "mg2", "mosin1", "mosin2", "arisaka1", "arisaka2", "tikka1", "tikka2", "bois1", "bois2", "bois3", "bois4", "choc1", "choc2", "recharge1", "recharge2", "recharge3", "culasse", "clic"];
let chargement = null;
/** Télécharge les sons une seule fois. Un fichier manquant n’empêche pas de jouer : le son calculé prend sa place. */
export function charger() {
  if (!ctx || chargement) return; const lire = async (nom, ext) => { try { const r = await fetch(DOSSIER + nom + ext); if (r.ok) banque.set(nom, await ctx.decodeAudioData(await r.arrayBuffer())); } catch (e) { chargement = null; } };
  chargement = Promise.all([...NOMS.map((n) => lire(n, ".flac")), lire("musique", ".mp3"), lire("tambours", ".mp3")]).then(() => { if (voulue) musique(voulue, true); });
}
export function etatSons() { return { charges: banque.size, attendus: NOMS.length + 2, contexte: ctx?.state, musique: pistes ? voulue : null }; }
/** Joue un enregistrement au hasard parmi ses variantes (« pm » : pm1, pm2, pm3). Renvoie false s’il manque. */
function jouer(nom, { vol = 1, vitesse = 1, vers = sortie, retard = 0, reverb = 0, duree = 0 } = {}) {
  const choix = [nom, nom + "1", nom + "2", nom + "3", nom + "4"].filter((n) => banque.has(n)); if (!choix.length) return false;
  const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + retard; s.buffer = banque.get(choix[Math.floor(Math.random() * choix.length)]); s.playbackRate.value = vitesse; g.gain.setValueAtTime(vol, t);
  if (duree) g.gain.setTargetAtTime(0, t + duree, 0.05);
  s.connect(g).connect(vers); if (reverb) { const e = ctx.createGain(); e.gain.value = reverb; g.connect(e).connect(echo); } s.start(t); if (duree) s.stop(t + duree + 0.3); return true;
}

/* ===== SECTION : Musique =====
 * Deux pistes au même tempo (130) partent ensemble : une marche militaire et des tambours de guerre.
 * Au calme, la marche est étouffée. En jeu, elle s’ouvre, et les tambours montent avec le combo. */
let pistes = null, voulue = null, sansMusique = false, force = 0;
export function musique(mode, relance) {
  if (mode === voulue && !relance) return; voulue = mode; if (!ctx) return;
  if (!mode) { if (pistes) { const p = pistes; pistes = null; p.volume.gain.setTargetAtTime(0, ctx.currentTime, 0.15); p.sources.forEach((s) => s.stop(ctx.currentTime + 1)); } return; }
  if (!banque.has("musique")) return;
  if (!pistes) {
    const volume = ctx.createGain(), filtre = ctx.createBiquadFilter(), tambours = ctx.createGain(); volume.gain.value = 0; tambours.gain.value = 0; filtre.type = "lowpass"; filtre.frequency.value = 700; filtre.connect(volume); tambours.connect(volume); volume.connect(sortie);
    // Le fichier déborde de 0,25 s de chaque côté : la boucle tombe toujours sur du son, sans trou.
    const lancer = (nom, vers, duree) => { if (!banque.has(nom)) return null; const s = ctx.createBufferSource(); s.buffer = banque.get(nom); s.loop = true; s.loopStart = 0.25; s.loopEnd = 0.25 + duree; s.connect(vers); s.start(ctx.currentTime + 0.05, 0.25); return s; }, MESURE = 240 / 130;
    pistes = { volume, filtre, tambours, sources: [lancer("musique", filtre, 32 * MESURE), lancer("tambours", tambours, 8 * MESURE)].filter(Boolean) };
  }
  reglerMusique();
}
function reglerMusique() {
  if (!pistes) return; const t = ctx.currentTime, jeu = voulue === "jeu";
  pistes.volume.gain.setTargetAtTime(sansMusique ? 0 : jeu ? 0.5 : 0.36, t, 0.2); pistes.filtre.frequency.setTargetAtTime(jeu ? 3500 + force * 12000 : 900, t, 0.3); pistes.tambours.gain.setTargetAtTime(jeu ? 0.25 + force * 0.85 : 0, t, 0.25);
}
/** De 0 (pas de combo) à 1 (combo maximal). */
export function intensite(x) { x = Math.max(0, Math.min(1, x)); if (Math.abs(x - force) < 0.03) return; force = x; reglerMusique(); }
export function couperMusique(oui) { sansMusique = oui; reglerMusique(); }
export function couperSon(oui) { muet = oui; if (sortie) sortie.gain.setTargetAtTime(oui ? 0 : 0.8, ctx.currentTime, 0.02); }

/* ===== SECTION : Briques de base ===== */
/** Point de départ d’un son dans la pièce ; sans position, le son est au centre. */
function lieu(p) {
  if (!p) return sortie;
  const s = ctx.createPanner(); s.panningModel = "HRTF"; s.distanceModel = "inverse"; s.refDistance = 1.2; s.rolloffFactor = 0.7;
  if (s.positionX) { s.positionX.value = p.x; s.positionY.value = p.y; s.positionZ.value = p.z; } else s.setPosition(p.x, p.y, p.z);
  s.connect(sortie); return s;
}
/** Souffle filtré : { duree, freq, fin, vol, type, q } en secondes et en hertz. */
function souffle(vers, { duree, freq, fin = freq, vol, type = "lowpass", q = 0.8, retard = 0, reverb = false }) {
  const t = ctx.currentTime + retard, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = bruit; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, fin), t + duree);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree);
  s.connect(f).connect(g).connect(vers); if (reverb) g.connect(echo); s.start(t, Math.random() * 0.5, duree + 0.02);
}
/** Note simple qui glisse d’une fréquence à une autre. */
function note(vers, { freq, fin = freq, duree, vol, onde = "sine", retard = 0, reverb = false }) {
  const t = ctx.currentTime + retard, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = onde; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, fin), t + duree);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + duree);
  o.connect(g).connect(vers); if (reverb) g.connect(echo); o.start(t); o.stop(t + duree + 0.03);
}

/* ===== SECTION : Sons du jeu ===== */
const TIRS = { pistolet: [0.17, 5200, 0.62, 170], fusil: [0.34, 4200, 0.95, 120], semi: [0.26, 4600, 0.8, 135], auto: [0.12, 4800, 0.5, 160], mitrailleuse: [0.1, 3900, 0.52, 125], lunette: [0.42, 3600, 1, 105] };
/* Enregistrement de chaque arme, choisi pour son calibre, puis vitesse (plus lent = plus grave) et durée gardée en rafale. */
const VOIX = {
  "glock-mains": ["9mm", 1], g17: ["9mm", 1.03], fiveseven: ["petit", 1.12], silencieux: ["petit", 0.8, 0, 750], kriss: ["pm", 0.92, 0.18], bizon: ["pm", 1.1, 0.22], m4a4: ["ak", 1.12, 0.3], ak47: ["ak", 0.97, 0.42], famas: ["ak", 1.17, 0.24], garand: ["sks", 0.88],
  p08: ["9mm", 1.04], p38: ["9mm", 0.97], ppk: ["petit", 1.06], c96: ["9mm", 1.12], mp40: ["pm", 0.97, 0.3], mp18: ["pm", 0.9, 0.32], mp28: ["pm", 0.94, 0.3], mp3008: ["pm", 1.05, 0.28], "mp3008-bois": ["pm", 1.02, 0.28],
  stg44: ["ak", 0.96, 0.35], kar98k: ["mosin", 1], "lee-enfield": ["arisaka", 1], g43: ["sks", 0.93], mg34: ["mg", 1, 0.16], mg42: ["mg", 1.1, 0.13], mg81: ["mg", 1.2, 0.11], "fusil-lunette": ["arisaka", 1.08], "hk-g28": ["tikka", 1.06], "ksr-29": ["tikka", 0.84],
};
export function tir(arme) {
  if (!ctx) return; const genre = arme.genre, v = VOIX[arme.id], hasard = 0.97 + Math.random() * 0.06;
  // Un coup grave est ajouté sous l’enregistrement : il donne la sensation de puissance.
  if (v?.[3]) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = v[3]; f.connect(sortie); if (jouer(v[0], { vol: 1.1, vitesse: v[1] * hasard, vers: f })) { jouer("clic", { vol: 0.4, retard: 0.03 }); return; } }      // silencieux : les aigus sont étouffés
  if (v && jouer(v[0], { vol: genre === "mitrailleuse" ? 0.62 : genre === "auto" ? 0.75 : 0.95, vitesse: v[1] * hasard, duree: v[2] || 0, reverb: v[2] ? 0.35 : 0.8 })) { note(sortie, { freq: 130 * hasard, fin: 36, duree: v[2] ? 0.09 : 0.2, vol: v[2] ? 0.35 : 0.6 }); return; }
  if (genre === "roquette") { souffle(sortie, { duree: 0.5, freq: 900, fin: 3800, vol: 0.8, type: "bandpass", reverb: true }); note(sortie, { freq: 140, fin: 40, duree: 0.3, vol: 0.7 }); return; }
  if (genre === "futur") { note(sortie, { freq: 1300, fin: 90, duree: 0.3, vol: 0.34, onde: "sawtooth", reverb: true }); souffle(sortie, { duree: 0.2, freq: 7000, fin: 500, vol: 0.3, reverb: true }); return; }
  const [d, f, fort, grave] = TIRS[genre] || TIRS.pistolet, k = 0.94 + Math.random() * 0.12;       // légère variation : deux tirs ne sonnent jamais pareil
  souffle(sortie, { duree: 0.03, freq: 9000, fin: 3000, vol: fort * 0.7, type: "highpass" });
  souffle(sortie, { duree: d, freq: f * k, fin: 260, vol: fort, reverb: true });
  note(sortie, { freq: grave * k, fin: 38, duree: d * 0.9, vol: fort * 0.8 });
}
export function explosion(p) { if (!ctx) return; const l = lieu(p); jouer("mosin", { vitesse: 0.4, vol: 1.6, vers: l, reverb: 1 }); jouer("bois", { vitesse: 0.6, vol: 0.9, vers: l, retard: 0.12 }); souffle(l, { duree: 0.9, freq: 1800, fin: 60, vol: 2.2, reverb: true }); note(l, { freq: 90, fin: 24, duree: 0.8, vol: 1.8 }); for (let i = 0; i < 6; i++) souffle(l, { duree: 0.05, freq: 1200 + Math.random() * 2500, vol: 0.5, type: "bandpass", q: 3, retard: 0.2 + Math.random() * 0.6 }); }
export function vide() { if (ctx && !jouer("clic", { vol: 0.6 })) souffle(sortie, { duree: 0.035, freq: 2600, vol: 0.3, type: "bandpass", q: 4 }); }
export function recharger(duree, genre) {
  if (!ctx) return;
  if (jouer(genre === "pistolet" ? "recharge1" : genre === "fusil" || genre === "lunette" ? "recharge2" : "recharge3", { vol: 0.8, vitesse: Math.min(1.4, Math.max(0.7, 1.5 / duree)) })) return;
  const clac = (retard, freq, vol) => { souffle(sortie, { duree: 0.05, freq, vol, type: "bandpass", q: 3, retard }); note(sortie, { freq: freq / 3, fin: freq / 6, duree: 0.05, vol: vol * 0.35, onde: "triangle", retard }); };
  clac(0.05, 1700, 0.4); clac(duree * 0.55, 1200, 0.5); clac(duree * 0.86, 2300, 0.45); clac(duree * 0.93, 1500, 0.5);
}
export function culasse() { if (!ctx || jouer("culasse", { vol: 0.65, vitesse: 0.8, retard: 0.3 })) return; for (const [r, f] of [[0.28, 1900], [0.42, 1300], [0.62, 1500], [0.74, 2100]]) souffle(sortie, { duree: 0.045, freq: f, vol: 0.28, type: "bandpass", q: 3, retard: r }); }
export function cibleApparait(p, or) { if (!ctx) return; const l = lieu(p); souffle(l, { duree: 0.05, freq: 900, vol: 0.9, type: "bandpass", q: 2 }); note(l, { freq: or ? 880 : 330, fin: or ? 1320 : 250, duree: 0.13, vol: 0.5, onde: "triangle" }); }
export function cibleTouchee(p, or) {
  if (!ctx) return; const l = lieu(p);
  if (jouer("bois", { vol: 1.5, vitesse: 0.9 + Math.random() * 0.25, vers: l, reverb: 0.4 })) jouer("choc", { vol: 0.8, vitesse: 1.1, vers: l, retard: 0.02 }); else {
  souffle(l, { duree: 0.12, freq: 2400, fin: 500, vol: 1.3, type: "bandpass", q: 1.2 }); note(l, { freq: 210, fin: 90, duree: 0.12, vol: 0.9, onde: "triangle" });
  for (let i = 0; i < 7; i++) souffle(l, { duree: 0.04, freq: 700 + Math.random() * 2200, vol: 0.7, type: "bandpass", q: 5, retard: 0.03 + Math.random() * 0.3 });      // le bois craque, puis les morceaux tombent
  }
  (or ? [1047, 1319, 1568, 2093] : [784, 1175]).forEach((f, i) => note(sortie, { freq: f, duree: 0.28, vol: 0.13, retard: 0.03 + i * 0.055, reverb: true }));
}
export function impactMur(p) { if (!ctx) return; const l = lieu(p); souffle(l, { duree: 0.09, freq: 1500, fin: 300, vol: 0.8 }); if (Math.random() < 0.25) note(l, { freq: 2600, fin: 900, duree: 0.32, vol: 0.16 }); }
export function mur() { if (ctx) { note(sortie, { freq: 523, duree: 0.12, vol: 0.18 }); note(sortie, { freq: 784, duree: 0.2, vol: 0.16, retard: 0.07, reverb: true }); } }
export function bip(aigu) { if (ctx) note(sortie, { freq: aigu ? 1047 : 523, duree: aigu ? 0.45 : 0.14, vol: 0.32, onde: "triangle", reverb: aigu }); }
export function tic() { if (ctx) souffle(sortie, { duree: 0.03, freq: 3200, vol: 0.35, type: "bandpass", q: 6 }); }
export function fin(record) { if (ctx) (record ? [523, 659, 784, 1047, 1319] : [523, 440, 392]).forEach((f, i) => note(sortie, { freq: f, duree: 0.5, vol: 0.24, onde: "triangle", retard: i * 0.13, reverb: true })); }
/** Oriente l’oreille comme le téléphone : une cible à gauche s’entend à gauche. */
export function ecouter(p, avant, haut) {
  if (!ctx) return; const l = ctx.listener;
  if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = avant.x; l.forwardY.value = avant.y; l.forwardZ.value = avant.z; l.upX.value = haut.x; l.upY.value = haut.y; l.upZ.value = haut.z; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(avant.x, avant.y, avant.z, haut.x, haut.y, haut.z); }
}
/* ----- Combo ----- */
export function centre() { if (ctx) { note(sortie, { freq: 1568, duree: 0.35, vol: 0.13, reverb: true }); note(sortie, { freq: 2349, duree: 0.3, vol: 0.09, retard: 0.05, reverb: true }); } }
/** Cuivres synthétiques : l’accord monte à chaque palier. */
export function combo(n) { if (!ctx) return; const base = 196 * Math.pow(2, (n - 2) / 6); [1, 1.25, 1.5, 2].forEach((k, i) => { note(sortie, { freq: base * k, duree: 0.5, vol: 0.11, onde: "sawtooth", retard: i * 0.05, reverb: true }); }); souffle(sortie, { duree: 0.5, freq: 400, fin: 6000, vol: 0.18, type: "bandpass" }); }
export function comboPerdu() { if (ctx) note(sortie, { freq: 220, fin: 98, duree: 0.35, vol: 0.2, onde: "sawtooth" }); }
/* ----- Taupe Gun ----- */
export function boum(p, k = 1) { if (!ctx) return; const l = lieu(p); jouer("mosin", { vitesse: 0.5 / Math.sqrt(k), vol: 1.1 * k, vers: l, reverb: 0.7 }); souffle(l, { duree: 0.5 * k, freq: 2400, fin: 70, vol: 1.7, reverb: true }); note(l, { freq: 110, fin: 28, duree: 0.45 * k, vol: 1.5 }); }
export function surgit(p) { if (!ctx) return; const l = lieu(p); souffle(l, { duree: 0.16, freq: 500, fin: 1500, vol: 0.9 }); note(l, { freq: 170, fin: 520, duree: 0.13, vol: 0.4, onde: "triangle" }); }
export function perdu() { if (ctx) { note(sortie, { freq: 196, fin: 130, duree: 0.2, vol: 0.22, onde: "square" }); note(sortie, { freq: 139, fin: 92, duree: 0.26, vol: 0.2, onde: "square", retard: 0.1 }); } }
export function grogne() { if (!ctx) return; const k = 0.8 + Math.random() * 0.5; note(sortie, { freq: 150 * k, fin: 62, duree: 0.28, vol: 0.4, onde: "sawtooth" }); souffle(sortie, { duree: 0.25, freq: 700 * k, fin: 220, vol: 0.5, type: "bandpass", q: 3 }); }
/** Arrivée du boss : la terre gronde, puis il rugit. */
export function boss() { if (!ctx) return; note(sortie, { freq: 44, fin: 60, duree: 1.3, vol: 0.9 }); souffle(sortie, { duree: 1.3, freq: 160, fin: 420, vol: 1 }); for (const [r, f] of [[1.15, 98], [1.17, 104], [1.2, 146]]) note(sortie, { freq: f * 1.6, fin: f * 0.6, duree: 1, vol: 0.4, onde: "sawtooth", retard: r, reverb: true }); }
export function ping() { if (ctx) for (const f of [2637, 3951, 5274]) note(sortie, { freq: f, duree: 0.5, vol: 0.1, retard: 0.12, reverb: true }); }
/** Balle arrêtée par un gilet : un choc sourd et métallique. */
export function gilet() { if (ctx) { note(sortie, { freq: 210, fin: 90, duree: 0.12, vol: 0.4, onde: "square" }); note(sortie, { freq: 1900, fin: 1300, duree: 0.09, vol: 0.12, retard: 0.01 }); } }
/* ----- Quiz ----- */
export function quizJuste(serie) { if (ctx) [523, 659, 784, 1047].slice(0, 2 + Math.min(2, serie)).forEach((f, i) => note(sortie, { freq: f, duree: 0.3, vol: 0.2, onde: "triangle", retard: i * 0.08, reverb: true })); }
export function quizFaux() { if (ctx) note(sortie, { freq: 262, fin: 196, duree: 0.3, vol: 0.18, onde: "triangle" }); }
