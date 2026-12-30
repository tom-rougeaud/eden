/*
 * Projet : Le QG d’Eden  ·  Version : 2.5.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : fabriquer tous les sons du jeu par calcul (aucun fichier audio) et les placer dans l’espace.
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
export function tir(genre) {
  if (!ctx) return;
  if (genre === "roquette") { souffle(sortie, { duree: 0.5, freq: 900, fin: 3800, vol: 0.8, type: "bandpass", reverb: true }); note(sortie, { freq: 140, fin: 40, duree: 0.3, vol: 0.7 }); return; }
  if (genre === "futur") { note(sortie, { freq: 1300, fin: 90, duree: 0.3, vol: 0.34, onde: "sawtooth", reverb: true }); souffle(sortie, { duree: 0.2, freq: 7000, fin: 500, vol: 0.3, reverb: true }); return; }
  const [d, f, v, grave] = TIRS[genre] || TIRS.pistolet, k = 0.94 + Math.random() * 0.12;       // légère variation : deux tirs ne sonnent jamais pareil
  souffle(sortie, { duree: 0.03, freq: 9000, fin: 3000, vol: v * 0.7, type: "highpass" });
  souffle(sortie, { duree: d, freq: f * k, fin: 260, vol: v, reverb: true });
  note(sortie, { freq: grave * k, fin: 38, duree: d * 0.9, vol: v * 0.8 });
}
export function explosion(p) { if (!ctx) return; const l = lieu(p); souffle(l, { duree: 0.9, freq: 1800, fin: 60, vol: 2.2, reverb: true }); note(l, { freq: 90, fin: 24, duree: 0.8, vol: 1.8 }); for (let i = 0; i < 6; i++) souffle(l, { duree: 0.05, freq: 1200 + Math.random() * 2500, vol: 0.5, type: "bandpass", q: 3, retard: 0.2 + Math.random() * 0.6 }); }
export function vide() { if (ctx) souffle(sortie, { duree: 0.035, freq: 2600, vol: 0.3, type: "bandpass", q: 4 }); }
export function recharger(duree) {
  if (!ctx) return;
  const clac = (retard, freq, vol) => { souffle(sortie, { duree: 0.05, freq, vol, type: "bandpass", q: 3, retard }); note(sortie, { freq: freq / 3, fin: freq / 6, duree: 0.05, vol: vol * 0.35, onde: "triangle", retard }); };
  clac(0.05, 1700, 0.4); clac(duree * 0.55, 1200, 0.5); clac(duree * 0.86, 2300, 0.45); clac(duree * 0.93, 1500, 0.5);
}
export function culasse() { if (!ctx) return; for (const [r, f] of [[0.28, 1900], [0.42, 1300], [0.62, 1500], [0.74, 2100]]) souffle(sortie, { duree: 0.045, freq: f, vol: 0.28, type: "bandpass", q: 3, retard: r }); }
export function cibleApparait(p, or) { if (!ctx) return; const l = lieu(p); souffle(l, { duree: 0.05, freq: 900, vol: 0.9, type: "bandpass", q: 2 }); note(l, { freq: or ? 880 : 330, fin: or ? 1320 : 250, duree: 0.13, vol: 0.5, onde: "triangle" }); }
export function cibleTouchee(p, or) {
  if (!ctx) return; const l = lieu(p);
  souffle(l, { duree: 0.12, freq: 2400, fin: 500, vol: 1.3, type: "bandpass", q: 1.2 }); note(l, { freq: 210, fin: 90, duree: 0.12, vol: 0.9, onde: "triangle" });
  for (let i = 0; i < 7; i++) souffle(l, { duree: 0.04, freq: 700 + Math.random() * 2200, vol: 0.7, type: "bandpass", q: 5, retard: 0.03 + Math.random() * 0.3 });      // le bois craque, puis les morceaux tombent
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
