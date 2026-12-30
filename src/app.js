/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : bibliothèque, lecteur audio, tags NFC, création d’histoires et commandes de la réalité augmentée.
 */
import * as D from "./donnees.js";
import * as RA from "./ra.js";
import * as JEU from "./jeu.js";
import * as QUIZ from "./quiz.js";
import { batirBoss } from "./taupe.js";

/* ===== SECTION : Outils ===== */
const $ = (id) => document.getElementById(id);
const clic = (id, f) => $(id).addEventListener("click", f);
/** Crée un élément ; le texte passe par textContent, jamais par innerHTML. */
function el(nom, props = {}, ...enfants) { const e = Object.assign(document.createElement(nom), props); e.append(...enfants); return e; }
function icone(chemin) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path");
  s.setAttribute("viewBox", "0 0 24 24"); p.setAttribute("d", chemin); s.append(p); return s;
}
const LIRE = "M8 5l11 7-11 7z", PAUSE = "M8 5v14M16 5v14", PLUS = "M12 5v14M5 12h14";
function duree(s) { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); }
function poids(o) { return o > 1048576 ? Math.round(o / 1048576) + " Mo" : Math.max(1, Math.round(o / 1024)) + " Ko"; }
let minuteurBulle = 0;
function bulle(texte) { $("bulle").textContent = texte; $("bulle").hidden = false; clearTimeout(minuteurBulle); minuteurBulle = setTimeout(() => { $("bulle").hidden = true; }, 4500); }
/** Pose une question ; renvoie true si la personne accepte. « non » vide = simple information. */
function demander(titre, texte, oui = "Continuer", non = "Annuler") {
  const d = $("d-message"); $("m-titre").textContent = titre; $("m-texte").textContent = texte; $("m-oui").textContent = oui; $("m-non").textContent = non; $("m-non").hidden = !non;
  d.showModal();
  return new Promise((ok) => {
    const fin = (r) => { d.onclose = null; if (d.open) d.close(); ok(r); };
    $("m-oui").onclick = () => fin(true); $("m-non").onclick = () => fin(false); d.onclose = () => fin(false);
  });
}
/** Ouvre le sélecteur de fichiers de l’appareil. */
function choisirFichier(accepte) {
  const f = $("fichier"); f.accept = accepte; f.value = "";
  return new Promise((ok) => { f.onchange = () => ok(f.files[0] || null); f.oncancel = () => ok(null); f.click(); });
}
/** Adresse affichable d’une image ou d’un son ; les adresses temporaires sont libérées par « liberer ». */
function adresse(source, liste) { if (!source || typeof source === "string") return source || ""; const u = URL.createObjectURL(source); liste.push(u); return u; }
function liberer(liste) { liste.splice(0).forEach((u) => URL.revokeObjectURL(u)); }

/* ===== SECTION : Erreur imprévue ===== */
addEventListener("error", () => bulle("Un problème est survenu. Recommence."));
addEventListener("unhandledrejection", () => bulle("Un problème est survenu. Recommence."));

/* ===== SECTION : Histoires (publiées + ajoutées sur l’appareil) ===== */
const contenu = JSON.parse($("contenu").textContent), publiees = contenu.histoires, arsenal = contenu.arsenal || [], { questions: quizDonnees, cartes: quizCartes, photos: quizPhotos } = JSON.parse($("contenu-quiz").textContent);      // arsenal : armes qui n’appartiennent qu’aux jeux
let locales = [], courante = null;
/** Une histoire modifiée sur l’appareil remplace celle du site qui porte le même identifiant. */
function liste() { return [...locales, ...publiees.filter((p) => !locales.some((l) => l.id === p.id))]; }
const trouver = (id) => liste().find((h) => h.id === id);
/** Un « complément » ne contient que l’audio : le reste suit les mises à jour du site. */
function completer(l) { if (!l.complement) return l; const p = publiees.find((x) => x.id === l.id); return p ? { ...p, ...l } : null; }
async function relire() { try { locales = (await D.toutes()).map(completer).filter(Boolean).sort((a, b) => (b.date || 0) - (a.date || 0)); } catch (e) { locales = []; } }

const urlsGrille = [];
function dessinerGrille() {
  liberer(urlsGrille);
  const livres = liste().map((h) => {
    const b = el("button", { className: "livre", onclick: () => aller(h.id) });
    if (h.couverture) b.append(el("img", { src: adresse(h.couverture, urlsGrille), alt: "" }));
    b.append(el("i", { className: "genre", textContent: h.type === "quiz" ? "Quiz" : h.type === "jeu" ? "Jeu" : "Histoire" }), el("span", { textContent: h.titre })); return b;
  });
  $("grille").replaceChildren(...livres, el("button", { className: "livre ajout", onclick: () => editer(null) }, icone(PLUS), "Ajouter une histoire"));
}

/* ===== SECTION : Navigation (l’adresse du tag est « ?h=identifiant ») ===== */
function lien(id) { return location.origin + location.pathname.replace(/index\.html$/, "") + "?h=" + id; }
function aller(id) { history.pushState({ depuisAppli: true }, "", id ? "?h=" + id : "./"); afficherPage(); }
function afficherPage() {
  const id = new URLSearchParams(location.search).get("h"), h = id && trouver(id);
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  $("bibliotheque").hidden = !!h; $("histoire").hidden = !h;
  if (h) ouvrirHistoire(h); else {
    fermerHistoire(); dessinerGrille(); document.title = "Le QG d’Eden — Histoires et jeux en réalité augmentée";
    if (id) history.replaceState(null, "", "./");            // évite de revoir ce message avec le bouton « retour »
    if (id) demander("Histoire absente de cet appareil", "Ce tag ouvre une histoire rangée sur un autre appareil.\nExporte-la là-bas, puis importe-la ici avec le menu.", "J’ai compris", "");
  }
  scrollTo(0, 0);
}
addEventListener("popstate", () => { if (JEU.enJeu()) JEU.quitter(); else if (QUIZ.enQuiz()) QUIZ.fermerQuiz(); else if (!$("ra").hidden) quitterVue(); else afficherPage(); });
clic("b-retour", () => { if (history.state?.depuisAppli) history.back(); else { history.replaceState(null, "", "./"); afficherPage(); } });

/* ===== SECTION : Lecteur audio ===== */
const audio = new Audio(); audio.preload = "metadata";
const urlsHistoire = []; let glisseBarre = false;
function ouvrirHistoire(h) {
  if (courante !== h) {
    fermerHistoire(); courante = h;
    $("h-image").src = adresse(h.couverture, urlsHistoire); $("h-image").hidden = !h.couverture;
    if (h.audio) {
      audio.src = adresse(h.audio, urlsHistoire);
      const reprise = parseFloat(D.lire("position." + h.id)) || 0;
      if (reprise > 5) audio.addEventListener("loadedmetadata", () => { if (reprise < audio.duration - 10) audio.currentTime = reprise; }, { once: true });
    }
  }
  $("h-titre").textContent = h.titre; $("h-resume").textContent = h.resume || ""; $("h-resume").hidden = !h.resume;
  const quiz = h.type === "quiz", jeu = h.type === "jeu" || quiz, chezMoi = jeu && !quiz && h.lieu !== "terrain"; $("b-jouer").hidden = !chezMoi || !arPossible; $("b-virtuel").textContent = quiz ? "Commencer le quiz" : chezMoi ? "Jouer sans caméra" : "Jouer"; $("h-regles").textContent = h.regles || ""; $("b-virtuel").hidden = $("h-regles").hidden = !jeu; $("b-virtuel").className = arPossible && chezMoi ? "" : "primaire";
  for (const b of document.querySelectorAll("[data-option=modifier],[data-option=exporter]")) b.hidden = jeu;      // un jeu ne se modifie pas dans l’appli
  $("lecteur").hidden = !h.audio; $("sans-audio").hidden = !!h.audio || jeu;
  $("h-credits").textContent = h.modeles.filter((m) => m.credit).map((m) => "3D : " + m.credit).join("\n"); $("h-sources").hidden = !$("h-credits").textContent; dessinerObjets();
  $("b-ar").hidden = !(h.modeles.length && arPossible); $("b-3d").hidden = !h.modeles.length;
  $("b-video").hidden = !h.video;
  $("b-3d").className = arPossible || jeu ? "" : "primaire"; $("b-3d").textContent = jeu ? "Voir les personnages en 3D" : arPossible ? "Voir en 3D, sans caméra" : "Voir en 3D"; $("b-ar").className = jeu ? "" : "primaire"; $("b-ar").querySelector("span").textContent = jeu ? "Personnages en réalité augmentée" : "Lancer la réalité augmentée";
  $("h-note").hidden = !(jeu ? chezMoi : h.modeles.length) || arPossible !== false; $("h-note").textContent = "La réalité augmentée demande Chrome sur un téléphone ou une tablette Android compatible.";
  $("o-supprimer").hidden = !locales.includes(h); document.title = h.titre + " — Le QG d’Eden";
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: h.titre, artist: "Le QG d’Eden", artwork: h.couverture ? [{ src: new URL($("h-image").src, location.href).href }] : [] }); } catch (e) { /* facultatif */ }
  majAudio();
}
function fermerHistoire() { noterPosition(); audio.pause(); audio.removeAttribute("src"); audio.load(); courante = null; liberer(urlsHistoire); liberer(urlsVignettes); }
function noterPosition() { if (courante?.audio && audio.duration) D.ecrire("position." + courante.id, audio.ended ? 0 : Math.floor(audio.currentTime)); }
function basculer() { if (audio.paused) audio.play().catch(() => bulle("Ce fichier audio ne se lit pas sur cet appareil.")); else audio.pause(); }
function sauter(s) { if (audio.duration) { audio.currentTime = Math.min(audio.duration - 0.1, Math.max(0, audio.currentTime + s)); majAudio(); } }
let iconeAffichee = null;
function majAudio() {
  const t = audio.currentTime || 0, total = audio.duration || 0, part = total ? t / total : 0;
  if (!glisseBarre) { $("l-barre").value = part * 1000; $("l-ecoule").textContent = duree(t); }
  $("l-total").textContent = duree(total); if (!cine) $("r-lire").style.setProperty("--part", (part * 100).toFixed(2));
  if (cine) return;
  if (iconeAffichee !== audio.paused) {
    iconeAffichee = audio.paused;
    for (const id of ["l-lire", "r-lire"]) { $(id).replaceChildren(icone(audio.paused ? LIRE : PAUSE)); $(id).setAttribute("aria-label", audio.paused ? "Écouter" : "Mettre en pause"); }
  }
}
for (const e of ["play", "pause", "timeupdate", "loadedmetadata", "ended", "emptied"]) audio.addEventListener(e, majAudio);
audio.addEventListener("pause", noterPosition); addEventListener("pagehide", noterPosition); setInterval(() => { if (!audio.paused) noterPosition(); }, 10000);
$("l-barre").addEventListener("input", () => { glisseBarre = true; $("l-ecoule").textContent = duree(($("l-barre").value / 1000) * (audio.duration || 0)); });
$("l-barre").addEventListener("change", () => { glisseBarre = false; if (audio.duration) audio.currentTime = ($("l-barre").value / 1000) * audio.duration; });
clic("l-lire", basculer); clic("r-lire", () => { if (!cine) basculer(); else if (video.paused) video.play().catch(() => {}); else video.pause(); });
clic("l-moins", () => sauter(-15)); clic("l-plus", () => sauter(15));
try {
  navigator.mediaSession.setActionHandler("play", basculer); navigator.mediaSession.setActionHandler("pause", basculer);
  navigator.mediaSession.setActionHandler("seekbackward", () => sauter(-15)); navigator.mediaSession.setActionHandler("seekforward", () => sauter(15));
} catch (e) { /* écran verrouillé non géré */ }

/* ===== SECTION : Cinéma (vidéo en plein écran, modèles 3D par-dessus) ===== */
const video = $("v-lecteur"), urlsVideo = [];
let cine = false, plein = false, en3d = true, objetCine = null, minuteurRepos = 0, glisseVideo = false;
/** La vidéo et l’audio racontent la même chose : on passe de l’un à l’autre sans perdre sa place. */
const memeDuree = () => Math.abs((video.duration || 0) - (audio.duration || -99)) < 3;
/** Demande le plein écran et l’écran couché ; l’appli reste utilisable si le téléphone refuse. */
async function pleinEcran() {
  const r = document.documentElement, f = r.requestFullscreen || r.webkitRequestFullscreen;
  try { await f?.call(r); plein = !!(document.fullscreenElement || document.webkitFullscreenElement); if (plein) await screen.orientation?.lock?.("landscape"); } catch (e) { /* plein écran ou rotation refusés */ }
}
document.addEventListener("fullscreenchange", () => { if (plein && !document.fullscreenElement) { plein = false; if (cine) quitterVue(); } });
clic("b-video", () => {
  const depart = audio.duration ? audio.currentTime : 0; audio.pause(); liberer(urlsVideo);
  cine = true; en3d = true; objetCine = null; $("r-3d").setAttribute("aria-pressed", "true");
  video.poster = $("h-image").src; video.src = adresse(courante.video, urlsVideo);
  video.addEventListener("loadedmetadata", () => { cadrerCine(); if (memeDuree() && depart > 3 && depart < video.duration - 5) video.currentTime = depart; }, { once: true });
  $("cine").hidden = false; $("zone3d").classList.add("sur-video"); $("ra").classList.add("cine"); $("ra").classList.remove("avec-3d");
  const minutes = courante.modeles.some((m) => m.debut !== undefined);
  montrerVue(false); $("r-ligne").hidden = false; $("r-3d").hidden = !minutes; $("r-lire").style.visibility = ""; $("r-choisir").style.visibility = minutes ? "" : "hidden"; $("r-info").style.visibility = minutes ? "" : "hidden";
  RA.ouvrirApercu(); cadrerCine(); video.play().catch(() => {}); pleinEcran(); reveiller();
});
/** Calcule la place exacte de la vidéo à l’écran, pour y poser le cache et l’objet. */
function cadrerCine() {
  if (!cine) return;
  const L = innerWidth, H = innerHeight, r = (video.videoWidth || 16) / (video.videoHeight || 9), l = Math.min(L, H * r), h = l / r, c = $("v-cache").style;
  c.left = (L - l) / 2 + "px"; c.top = (H - h) / 2 + "px"; c.width = l + "px"; c.height = h + "px"; c.setProperty("--l", l + "px"); RA.cadrerVideo({ l, h });
}
addEventListener("resize", cadrerCine);
const palette = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
/** Donne au cache la couleur du fond de la vidéo : la plus claire de quatre petites zones du bord. */
function teinterCache() {
  if (!video.videoWidth) return; let mieux = null;
  for (const [x, y] of [[0.12, 0.97], [0.5, 0.97], [0.02, 0.97], [0.8, 0.03]]) {
    palette.drawImage(video, x * video.videoWidth, y * video.videoHeight, 8, 8, 0, 0, 1, 1); const p = palette.getImageData(0, 0, 1, 1).data;
    if (!mieux || p[0] + p[1] + p[2] > mieux[0] + mieux[1] + mieux[2]) mieux = p;
  }
  $("v-cache").style.background = "rgb(" + mieux[0] + "," + mieux[1] + "," + mieux[2] + ")";
}
/** À chaque instant : montre le modèle dont parle la vidéo, ou laisse voir la vidéo seule. */
function suivreVideo() {
  if (!cine) return;
  const t = video.currentTime, p = en3d ? passage(t) : null;
  if (!glisseVideo) { $("v-barre").value = video.duration ? (t / video.duration) * 1000 : 0; $("v-temps").textContent = duree(t); }
  $("r-lire").style.setProperty("--part", video.duration ? ((t / video.duration) * 100).toFixed(2) : 0);
  if (p !== objetCine) { objetCine = p; RA.montrer(!!p && p.id === actif); if (p && p.id !== actif) RA.afficher(p); }
  majCache();
}
/** Le cache n’apparaît que lorsque le modèle est prêt : l’image se change alors en objet 3D. */
function majCache() {
  const pret = !!objetCine && actif === objetCine.id; $("ra").classList.toggle("avec-3d", pret); if (pret) teinterCache();
  $("v-cache").classList.toggle("visible", pret && !!courante?.remplaceImage);
}
for (const e of ["timeupdate", "seeked", "play", "pause"]) video.addEventListener(e, suivreVideo);
/** Bouton d’écoute : il montre l’état de la vidéo au cinéma, celui de l’audio ailleurs. */
function majLireVideo() { if (!cine) return; $("r-lire").replaceChildren(icone(video.paused ? LIRE : PAUSE)); $("r-lire").setAttribute("aria-label", video.paused ? "Lire la vidéo" : "Mettre en pause"); reveiller(); }
video.addEventListener("play", majLireVideo); video.addEventListener("pause", majLireVideo);
video.addEventListener("error", () => { if (cine && video.getAttribute("src")) aide("Cette vidéo ne se lit pas. Vérifie ta connexion."); });
/** Montre les commandes, puis les efface après quelques secondes de lecture. */
function reveiller() {
  $("ra").classList.remove("repos"); clearTimeout(minuteurRepos);
  minuteurRepos = setTimeout(() => { if (cine && !video.paused && $("r-carrousel").hidden && $("r-fiche").hidden) $("ra").classList.add("repos"); }, 3500);
}
$("r-bas").addEventListener("pointerdown", () => { if (cine) reveiller(); });
clic("r-3d", () => { en3d = !en3d; $("r-3d").setAttribute("aria-pressed", String(en3d)); suivreVideo(); reveiller(); });
$("v-barre").addEventListener("input", () => { glisseVideo = true; $("v-temps").textContent = duree(($("v-barre").value / 1000) * (video.duration || 0)); reveiller(); });
$("v-barre").addEventListener("change", () => { glisseVideo = false; if (video.duration) video.currentTime = ($("v-barre").value / 1000) * video.duration; });
function fermerCine() {
  if (!cine) return;
  cine = false; objetCine = null; clearTimeout(minuteurRepos); video.pause();
  if (video.currentTime > 3 && memeDuree()) { audio.currentTime = video.currentTime; noterPosition(); }
  video.removeAttribute("src"); video.load(); liberer(urlsVideo); RA.cadrerVideo(null);
  $("cine").hidden = $("r-ligne").hidden = $("r-3d").hidden = true; $("v-cache").classList.remove("visible"); $("zone3d").classList.remove("sur-video"); $("ra").classList.remove("cine", "repos", "avec-3d");
  if (plein) { plein = false; try { screen.orientation?.unlock?.(); (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {}); } catch (e) { /* déjà sorti */ } }
  $("r-info").style.visibility = ""; iconeAffichee = null; majAudio();
}

const AUDIO_ACCEPTE = "audio/*,.mp3,.m4a,.wav,.ogg";
/** Enregistre une histoire en gérant le manque de place. */
async function ranger(h) {
  try {
    const durable = await D.enregistrer({ ...h, date: h.date || Date.now() }); await relire();
    if (!durable) bulle("Navigation privée : l’histoire disparaîtra à la fermeture.");
    return true;
  } catch (e) { await demander("Enregistrement impossible", e?.name === "QuotaExceededError" ? "Il n’y a plus assez de place sur l’appareil. Libère de l’espace, puis recommence." : "L’appareil a refusé l’enregistrement. Recommence.", "J’ai compris", ""); return false; }
}
clic("b-audio", async () => {
  const f = await choisirFichier(AUDIO_ACCEPTE); if (!f || !courante) return;
  const id = courante.id;
  const duSite = courante.complement || !locales.includes(courante);
  if (await ranger(duSite ? { id, complement: true, audio: f } : { ...courante, audio: f })) { ouvrirHistoire(trouver(id)); bulle("Audio ajouté. Bonne écoute !"); }
});

/* ===== SECTION : Réalité augmentée ===== */
/** Arme dont l’histoire parle à cet instant (« debut » et « fin » de chaque modèle, en secondes). */
function passage(t = audio.currentTime) { let r = null; for (const m of courante?.modeles || []) if (m.debut !== undefined && m.debut <= t + 0.3 && t < (m.fin ?? Infinity)) r = m; return r; }
let suivre = true, dernierPassage = null;
/** Pendant l’écoute, l’objet change avec le récit. Un choix à la main suspend ce suivi ; une étiquette permet d’y revenir. */
function suivreHistoire() {
  if (cine) return;
  if ($("ra").hidden || !actif) return;
  const p = passage(), change = p !== dernierPassage; dernierPassage = p;
  if (p && change && suivre && !audio.paused && p.id !== actif) RA.afficher(p);
  const montrer = !!p && !suivre && !audio.paused && p.id !== actif && $("r-fiche").hidden; $("r-suivi").hidden = !montrer;
  if (montrer) { const t = "L’histoire parle de : " + p.nom + " · Voir"; if ($("r-suivi").textContent !== t) $("r-suivi").textContent = t; }
}
audio.addEventListener("timeupdate", suivreHistoire); audio.addEventListener("pause", suivreHistoire);
clic("r-suivi", () => { const p = passage(); suivre = true; $("r-suivi").hidden = true; ouvrirCarrousel(false); if (p) RA.afficher(p); });
let arPossible = null, enPlace = false, actif = null, astuceVue = false, minuteurAide = 0;
function aide(texte, ms = 0) { clearTimeout(minuteurAide); $("r-aide").textContent = texte; if (ms) minuteurAide = setTimeout(() => { $("r-aide").textContent = ""; }, ms); }
RA.preparer({ zone: $("zone3d"), gestes: $("gestes"), prevenir(m) {
  if (m.type === "charge") { marquer(m.def.id); if (!cine) aide("Chargement…"); }
  if (m.type === "erreur") { aide(m.texte, 6000); marquer(actif); }
  if (m.type === "appui") { const ouvert = !$("r-carrousel").hidden; ouvrirCarrousel(false); if (cine && !ouvert && !$("ra").classList.contains("repos") && !video.paused) $("ra").classList.add("repos"); else if (cine) reveiller(); }
  if (m.type === "taille") aide(Math.abs(m.echelle - 1) < 0.02 ? "Taille réelle" : "Taille × " + m.echelle.toLocaleString("fr-FR", { maximumFractionDigits: 1 }), 1200);
  if (m.type === "cible") montrerCible(m);
  if (m.type === "fin") fermerVue();
  if (m.type === "etat") majRA(m);
} });
/** Étiquette « Appuie pour poser l’arme », accrochée au rond sur le sol. */
function montrerCible(m) {
  const c = $("r-cible"); if (enPlace) return;
  c.hidden = m.etat === "cherche"; aide(m.etat === "cherche" ? "Vise le sol et bouge doucement le téléphone" : "");
  if (c.hidden) return;
  const texte = "Appuie pour poser " + (courante?.objet || "l’objet") + (m.etat === "secours" ? " devant toi" : ""); if (c.textContent !== texte) c.textContent = texte;
  const demi = c.offsetWidth / 2 + 10, x = m.etat === "secours" ? innerWidth / 2 : Math.min(innerWidth - demi, Math.max(demi, m.x)), y = m.etat === "secours" ? innerHeight / 2 : Math.min($("r-bas").offsetTop - 64, Math.max(90, m.y + 26));
  c.style.transform = "translate(" + x + "px," + y + "px) translateX(-50%)";
}
function majRA(m) {
  const vientDePoser = m.place && !enPlace; enPlace = m.place; actif = m.actif; if (m.place) precharger(); suivreHistoire(); if (cine) { RA.montrer(actif === objetCine?.id); majCache(); } marquer(actif);
  $("ra").classList.toggle("sans-place", !m.place);
  if (m.place) { $("r-cible").hidden = true; aide(""); }
  if (vientDePoser && !astuceVue && !cine) { astuceVue = true; aide("Un doigt : tourner\nTouche la main pour voir tous les gestes", 6000); }
}
/** Télécharge à l’avance les deux modèles suivants, pour qu’ils s’affichent tout de suite sans vider le forfait. */
const precharges = new Set();
async function precharger() {
  const h = courante, n = h.modeles.findIndex((m) => m.id === actif); if (navigator.connection?.saveData) return;
  for (const m of h.modeles.slice(n + 1, n + 3)) { if (typeof m.fichier !== "string" || precharges.has(m.fichier)) continue; precharges.add(m.fichier); try { await (await fetch(m.fichier)).arrayBuffer(); } catch (e) { precharges.delete(m.fichier); return; } }
}
/** Carte d’un objet, avec sa miniature. */
const urlsVignettes = [];
function carte(def, action) { const b = el("button", { className: "carte-objet", onclick: action }, el("img", { src: adresse(def.vignette || def.info?.image, urlsVignettes) || "images/icone.svg", alt: "", loading: "lazy" }), def.nom); b.dataset.id = def.id; return b; }
function marquer(id) { for (const b of $("r-carrousel").children) b.setAttribute("aria-pressed", String(b.dataset.id === id)); }
function ouvrirCarrousel(ouvert) {
  if (ouvert === !$("r-carrousel").hidden) return;
  $("r-carrousel").hidden = !ouvert; $("ra").classList.toggle("occupe", ouvert || !$("r-tuto").hidden); $("r-choisir").setAttribute("aria-expanded", String(ouvert)); $("r-choisir").textContent = ouvert ? "Fermer" : courante?.choix || "Choisir un objet";
  if (ouvert) $("r-carrousel").querySelector("[aria-pressed=true]")?.scrollIntoView({ inline: "center", block: "nearest" });
}
clic("r-choisir", () => { ouvrirTuto(false); ouvrirCarrousel($("r-carrousel").hidden); });

/* ===== SECTION : Tutoriel des gestes ===== */
/** Ouvre ou ferme le tutoriel. Il laisse la pièce visible : on peut essayer chaque geste en même temps. */
function ouvrirTuto(ouvert) {
  if (ouvert) {
    ouvrirCarrousel(false); aide("");
    const def = courante.modeles.find((m) => m.id === actif), image = def?.vignette ? adresse(def.vignette, urlsVignettes) : "images/icone.svg";
    const gestes = [["tourner", 1, "Tourner", "Glisse un doigt"], ["zoomer", 2, "Zoomer", "Écarte deux doigts"], ["deplacer", 2, "Déplacer", "Glisse deux doigts"], ["remettre", 1, "Remettre en place", "Appuie deux fois"]].filter((g) => $("zone3d").hidden || g[0] !== "deplacer");
    const croix = el("button", { className: "rond", onclick: () => ouvrirTuto(false) }, icone("M6 6l12 12M18 6L6 18")); croix.setAttribute("aria-label", "Fermer");
    $("r-tuto").replaceChildren(el("div", { className: "tuto-haut" }, el("h2", { textContent: "Les gestes" }), croix),
      el("div", { className: "gestes" }, ...gestes.map(([nom, doigts, titre, texte]) => el("div", { className: "geste " + nom }, el("div", { className: "scene-geste" }, el("img", { src: image, alt: "" }), ...Array.from({ length: doigts }, () => el("i"))), el("b", { textContent: titre }), el("small", { textContent: texte })))));
  }
  $("r-tuto").hidden = !ouvert; $("r-main").setAttribute("aria-expanded", String(ouvert)); $("ra").classList.toggle("occupe", ouvert || !$("r-carrousel").hidden);
}
clic("r-main", () => ouvrirTuto(true));

/* ===== SECTION : Fiche d’un objet (photo, histoire, sources) ===== */
const urlsFiche = [];
/** Lit un texte avec la voix française de l’appareil. Un second appui arrête la lecture. */
let voixEnCours = null;
function taire() { voixEnCours = null; try { speechSynthesis.cancel(); } catch (e) { /* voix absente */ } document.querySelectorAll(".voix").forEach((b) => { b.lastChild.textContent = "Lire à voix haute"; }); document.querySelectorAll(".q-ecouter.parle").forEach((b) => b.classList.remove("parle")); }
function lireTexte(b, texte) {
  if (voixEnCours === b) { taire(); return; } taire(); voixEnCours = b; if (b.classList.contains("voix")) b.lastChild.textContent = "Arrêter la lecture"; else b.classList.add("parle"); audio.pause();
  // Une phrase à la fois : certains téléphones coupent les longs textes.
  const v = speechSynthesis.getVoices().filter((x) => /^fr/i.test(x.lang)), voix = v.find((x) => x.localService) || v[0], phrases = texte.match(/[^.!?]+[.!?]*/g) || [];
  phrases.forEach((p, i) => { const u = new SpeechSynthesisUtterance(p.trim()); u.lang = "fr-FR"; if (voix) u.voice = voix; u.rate = 0.98; if (i === phrases.length - 1) u.onend = () => { if (voixEnCours === b) taire(); }; speechSynthesis.speak(u); });
}
/** Remplit la fiche. En RA, les sources sont en texte seul : ouvrir un lien couperait la caméra. */
function remplirFiche(boite, def, fermer, liens) {
  taire(); liberer(urlsFiche); const i = def.info || {}, photo = i.image || def.vignette;
  const f = el("figure"); if (photo) f.append(el("img", { src: adresse(photo, urlsFiche), alt: def.nom, className: i.image ? "" : "rendu" }), el("figcaption", { textContent: i.image ? [i.legende, i.credit].filter(Boolean).join(". ") : "Image du modèle en 3D" }));
  const croix = el("button", { className: "rond", onclick: () => { taire(); fermer(); } }, icone("M6 6l12 12M18 6L6 18")); croix.setAttribute("aria-label", "Fermer");
  const sources = el("p", { className: "sources" }, "Sources : ");
  (i.sources || []).forEach(([nom, url], n) => { if (n) sources.append(", "); sources.append(liens && /^https:/.test(url) ? el("a", { href: url, target: "_blank", rel: "noopener", textContent: nom }) : nom); });
  boite.replaceChildren(el("div", { className: "fiche-haut" }, el("h2", { textContent: def.nom }), croix), f,
    ...(i.sous ? [el("p", { className: "sous", textContent: i.sous })] : []),
    ...(i.faits?.length ? [el("ul", { className: "faits" }, ...i.faits.map((t) => el("li", { textContent: t })))] : []),
    ...(def.debut !== undefined && courante.audio ? [el("button", { className: "primaire passage", onclick: () => ecouterPassage(def, fermer) }, icone(LIRE), "Écouter ce passage (" + duree(def.debut) + ")")] : []),
    ...(i.texte?.length && "speechSynthesis" in window ? [el("button", { className: "voix", onclick: (e) => lireTexte(e.currentTarget, def.nom + ". " + i.texte.join(" ")) }, icone("M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"), "Lire à voix haute")] : []),
    ...(i.texte?.length ? i.texte : ["Pas encore d’histoire pour cet objet. Ajoute-la avec « Modifier l’histoire »."]).map((t) => el("p", { textContent: t })),
    ...(i.sources?.length ? [sources] : []), ...(def.credit ? [el("p", { className: "sources", textContent: "Modèle 3D : " + def.credit })] : []));
  boite.scrollTop = 0;
}
/** Va au moment où l’histoire parle de cet objet, puis lance la lecture. */
function ecouterPassage(def, fermer) {
  if (cine) { video.currentTime = def.debut; fermer(); return; }
  const aller = () => { audio.currentTime = def.debut; majAudio(); };
  if (audio.duration) aller(); else audio.addEventListener("loadedmetadata", aller, { once: true });
  suivre = true; audio.play().catch(() => bulle("Ce fichier audio ne se lit pas sur cet appareil.")); fermer();
}
let reprendre = false;                      // la vidéo se met en pause pendant la lecture d’une fiche
function fermerFiche() { $("r-fiche").hidden = true; $("r-bas").hidden = false; if (cine && reprendre) video.play().catch(() => {}); reprendre = false; }
clic("r-info", () => { const d = courante.modeles.find((m) => m.id === actif); if (!d) return; ouvrirCarrousel(false); ouvrirTuto(false); remplirFiche($("r-fiche"), d, fermerFiche, false); $("r-bas").hidden = true; aide(""); $("r-fiche").hidden = false; if (cine) { reprendre = !video.paused; video.pause(); } });
function dessinerObjets() {
  const objets = courante.type === "jeu" ? armesDe(courante).map((a) => a.modele) : courante.modeles; $("h-objets").hidden = !objets.length; $("h-objets").querySelector("h3").textContent = courante.type === "jeu" ? "Les armes du jeu" : "À découvrir";
  const persos = courante.type === "jeu" ? courante.modeles : []; $("h-persos").hidden = !persos.length; $("h-visages").replaceChildren(...persos.map((d) => carte(d, () => { remplirFiche($("d-fiche"), d, () => $("d-fiche").close(), true); $("d-fiche").showModal(); })));
  $("h-vignettes").replaceChildren(...objets.map((d) => carte(d, () => { remplirFiche($("d-fiche"), d, () => $("d-fiche").close(), true); $("d-fiche").showModal(); })));
}
function montrerVue(ar) {
  suivre = true; dernierPassage = passage(); $("r-suivi").hidden = true;
  enPlace = false; actif = null; $("ra").hidden = false; $("zone3d").hidden = ar; $("ra").classList.add("sans-place"); fermerFiche(); $("r-cible").hidden = true;
  $("r-carrousel").replaceChildren(...courante.modeles.filter((d) => !cine || d.debut !== undefined).map((d) => carte(d, () => { if (cine) { video.currentTime = d.debut; en3d = true; $("r-3d").setAttribute("aria-pressed", "true"); ouvrirCarrousel(false); reveiller(); return; } suivre = passage() === d; RA.afficher(d); suivreHistoire(); })));
  $("r-carrousel").hidden = false; ouvrirCarrousel(false); ouvrirTuto(false); $("r-choisir").style.visibility = courante.modeles.length > 1 ? "" : "hidden";
  $("r-lire").style.visibility = courante.audio ? "" : "hidden";
  history.pushState({ depuisAppli: true, vue: true }, "");                  // le bouton « retour » ferme la vue, pas l’histoire
}
function fermerVue() {
  if ($("ra").hidden) return;
  $("ra").hidden = $("zone3d").hidden = true; aide(""); fermerCine();
  if (history.state?.vue) { ignorerRetour = true; history.back(); }
}
let ignorerRetour = false;
addEventListener("popstate", (e) => { if (ignorerRetour) { ignorerRetour = false; e.stopImmediatePropagation(); } }, true);
clic("b-ar", async () => {
  let lance = false;
  $("b-ar").disabled = true;
  try {
    // La zone doit être visible avant la demande : c’est elle qui porte les boutons par-dessus la caméra.
    $("ra").hidden = false; $("r-bas").hidden = true; aide("Ouverture de la caméra…");
    const session = RA.ouvrirAR($("ra"));
    // L’histoire démarre avec la réalité augmentée ; le bouton d’écoute la met en pause.
    lance = !!courante.audio && audio.paused; if (lance) audio.play().catch(() => {});
    await session; montrerVue(true); RA.afficher(passage() || courante.modeles[0]);
  } catch (e) {
    $("ra").hidden = true; aide(""); if (lance) audio.pause();
    const refus = e?.name === "NotAllowedError" || e?.name === "SecurityError";
    await demander("La réalité augmentée ne s’est pas lancée", refus ? "Autorise la caméra pour ce site, puis recommence." : "Vérifie que « Services Google Play pour la RA » est installé et à jour, puis recommence.\nDétail : " + (e?.message || e), "J’ai compris", "");
  } finally { $("b-ar").disabled = false; }
});
RA.fabriquer("general-taupe", () => { const g = batirBoss().g; g.visible = true; return g; });
clic("b-3d", () => { montrerVue(false); RA.ouvrirApercu(); RA.afficher(passage() || courante.modeles[0]); });
/** En RA, la fin de session du navigateur ferme l’interface ; en aperçu, on la ferme nous-mêmes. */
function quitterVue() { const ar = $("zone3d").hidden; RA.fermer(); if (!ar) fermerVue(); }
clic("r-quitter", quitterVue);
// Un toucher sur l’interface ne doit pas compter aussi comme un toucher dans la pièce.
$("ra").addEventListener("beforexrselect", (e) => e.preventDefault());
addEventListener("keydown", (e) => { if (e.key === "Escape" && QUIZ.enQuiz()) QUIZ.fermerQuiz(); else if (e.key === "Escape" && !$("ra").hidden) { if ($("r-fiche").hidden) $("r-quitter").click(); else fermerFiche(); } });

$("d-fiche").addEventListener("close", taire);
/* ===== SECTION : Jeux « Eden’s War » et « Taupe Gun » ===== */
JEU.brancherJeu();
/** Réunit les réglages du jeu et les modèles déjà présents dans les histoires. */
const armesDe = (h) => { const modeles = [...arsenal, ...publiees.flatMap((x) => x.modeles)]; return h.armes.map((a) => ({ ...a, modele: modeles.find((m) => m.id === a.id) })).filter((a) => a.modele); };
function optionsJeu() {
  return { armes: armesDe(courante), titre: courante.titre, logo: courante.logo, carte, lire: D.lire, ecrire: D.ecrire, taire, personnages: courante.modeles.length ? () => setTimeout(() => $("b-3d").click(), 350) : null, fiche: (boite, def, fermer) => remplirFiche(boite, def, fermer, false), surFin() { taire(); if (history.state?.vue) { ignorerRetour = true; history.back(); } } };
}
clic("b-jouer", async () => {
  $("b-jouer").disabled = true;
  try { await JEU.jouerAR(optionsJeu()); history.pushState({ depuisAppli: true, vue: true }, ""); } catch (e) {
    const refus = e?.name === "NotAllowedError" || e?.name === "SecurityError";
    await demander("Le jeu ne s’est pas lancé", refus ? "Autorise la caméra pour ce site, puis recommence." : "Vérifie que « Services Google Play pour la RA » est installé et à jour, puis recommence.\nDétail : " + (e?.message || e), "J’ai compris", "");
  } finally { $("b-jouer").disabled = false; }
});
clic("b-virtuel", () => {
  if (courante.type === "quiz") { QUIZ.ouvrirQuiz({ donnees: quizDonnees, cartes: quizCartes, photos: quizPhotos, lire: D.lire, ecrire: D.ecrire, taire, lireTexte, surFin() { if (history.state?.vue) { ignorerRetour = true; history.back(); } } }); history.pushState({ depuisAppli: true, vue: true }, ""); return; }
  JEU[courante.lieu === "terrain" ? "jouerTaupe" : "jouerVirtuel"](optionsJeu()); history.pushState({ depuisAppli: true, vue: true }, ""); });

/* ===== SECTION : Tags NFC ===== */
const nfcPossible = "NDEFReader" in window; let ecoute = false, ecritEnCours = false;
$("b-scan").hidden = !nfcPossible;
clic("b-scan", async () => {
  try {
    if (!ecoute) {
      const lecteur = new NDEFReader(); await lecteur.scan(); ecoute = true;
      lecteur.onreading = ({ message }) => {
        if (ecritEnCours) return;
        for (const r of message.records) {
          if (r.recordType !== "url" && r.recordType !== "absolute-url") continue;
          let id = null; try { const u = new URL(new TextDecoder().decode(r.data)); if (u.origin === location.origin) id = u.searchParams.get("h"); } catch (e) { /* adresse illisible */ }
          if (id && D.RE_ID.test(id)) { if (courante?.id !== id && $("ra").hidden && !JEU.enJeu() && !QUIZ.enQuiz()) aller(id); return; }
        }
        bulle("Ce tag n’ouvre rien dans Le QG d’Eden.");
      };
    }
    bulle("Approche le téléphone du tag.");
  } catch (e) { bulle(e.name === "NotAllowedError" ? "Autorise le NFC pour ce site, puis recommence." : "Active le NFC dans les réglages du téléphone, puis recommence."); }
});
async function copierLien() {
  const u = lien(courante.id);
  try { await navigator.clipboard.writeText(u); bulle("Lien copié. Colle-le dans NFC Tools, type « URL »."); } catch (e) { await demander("Lien du tag", u, "Fermer", ""); }
}
async function ecrireTag() {
  if (!nfcPossible) { await demander("Écriture impossible ici", "Il faut Chrome sur un téléphone Android avec le NFC.\nTu peux aussi copier le lien et l’écrire avec NFC Tools.", "J’ai compris", ""); return; }
  const arret = new AbortController(); ecritEnCours = true;
  const attente = demander("Approche le tag", "Pose le dos du téléphone sur le tag et ne bouge plus.\nL’ancien contenu du tag sera remplacé.", "Annuler", "").then(() => arret.abort());
  try {
    await new NDEFReader().write({ records: [{ recordType: "url", data: lien(courante.id) }] }, { signal: arret.signal });
    $("d-message").close(); await attente; bulle("Tag écrit. Il ouvre maintenant cette histoire.");
  } catch (e) {
    if (!arret.signal.aborted) { $("d-message").close(); await attente; bulle(e.name === "NotAllowedError" ? "Autorise le NFC pour ce site, puis recommence." : "Le tag n’a pas été écrit. Vérifie que le NFC est activé, puis recommence."); }
  } finally { setTimeout(() => { ecritEnCours = false; }, 1500); }
}

/* ===== SECTION : Création et modification d’une histoire ===== */
let brouillon = null; const urlsEdition = [];
function editer(h) {
  brouillon = h ? { ...h, modeles: h.modeles.map((m) => ({ ...m })) } : { id: null, titre: "", resume: "", couverture: null, audio: null, modeles: [] };
  $("e-titre-page").textContent = h ? "Modifier l’histoire" : "Nouvelle histoire"; $("e-titre").value = brouillon.titre; $("e-resume").value = brouillon.resume || ""; $("e-erreur").textContent = "";
  majEdition(); $("d-edition").showModal();
}
function majEdition() {
  liberer(urlsEdition);
  $("e-apercu").hidden = !brouillon.couverture; if (brouillon.couverture) $("e-apercu").src = adresse(brouillon.couverture, urlsEdition);
  $("e-couv-info").textContent = brouillon.couverture ? "Image prête" : "Aucune image";
  $("e-audio-info").textContent = brouillon.audio ? (brouillon.audio.name || "Audio prêt") + (brouillon.audio.size ? " · " + poids(brouillon.audio.size) : "") : "Aucun fichier";
  $("e-video-info").textContent = brouillon.video ? (brouillon.video.name || "Vidéo prête") + (brouillon.video.size ? " · " + poids(brouillon.video.size) : "") : "Aucun fichier";
  $("e-modeles").replaceChildren(...brouillon.modeles.map((m) => {
    const champ = (nom, valeur, fait, plus = {}) => el("label", {}, nom, el("input", { value: valeur, autocomplete: "off", oninput: (e) => fait(e.target.value), ...plus }));
    const nombre = (v) => (v ? String(v).replace(".", ",") : "");
    return el("div", { className: "modele" },
      champ("Nom", m.nom, (v) => { m.nom = v; }, { maxLength: 80 }),
      el("div", { className: "paire" },
        champ("Longueur réelle (m)", nombre(m.taille), (v) => { m.taille = D.borner(v, 0.01, 100, null); }, { inputMode: "decimal" }),
        champ("Hauteur du sol (m)", nombre(m.hauteur) || "0", (v) => { m.hauteur = D.borner(v, 0, 3, 0); }, { inputMode: "decimal" })),
      el("label", {}, "Son histoire (bouton ampoule)", el("textarea", { rows: 3, maxLength: 4000, autocomplete: "off", value: (m.info?.texte || []).join("\n\n"), oninput: (e) => { m.info = { ...m.info, texte: e.target.value.split(/\n+/).map((t) => t.trim()).filter(Boolean) }; } })),
      el("button", { type: "button", textContent: m.info?.image ? "Changer la photo" : "Ajouter une photo", onclick: async () => { const f = await choisirFichier("image/*"); if (!f) return; try { m.info = { ...m.info, image: await reduire(f), legende: "", credit: "" }; majEdition(); bulle("Photo ajoutée."); } catch (e) { $("e-erreur").textContent = "Cette image ne s’ouvre pas. Choisis un JPG ou un PNG."; } } }),
      champ("Auteur et licence du modèle", m.credit || "", (v) => { m.credit = v; }, { maxLength: 300 }),
      el("button", { type: "button", textContent: "Enlever ce modèle", onclick: () => { brouillon.modeles.splice(brouillon.modeles.indexOf(m), 1); majEdition(); } }));
  }));
}
/** Réduit l’image (1 200 px au plus) pour que la bibliothèque reste rapide. */
async function reduire(f) {
  const i = await createImageBitmap(f), k = Math.min(1, 1200 / Math.max(i.width, i.height)), c = el("canvas", { width: Math.round(i.width * k), height: Math.round(i.height * k) });
  c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); i.close();
  return new Promise((ok, non) => c.toBlob((b) => (b ? ok(b) : non(new Error("image"))), "image/jpeg", 0.86));
}
clic("e-couv", async () => { const f = await choisirFichier("image/*"); if (!f) return; try { brouillon.couverture = await reduire(f); $("e-erreur").textContent = ""; majEdition(); } catch (e) { $("e-erreur").textContent = "Cette image ne s’ouvre pas. Choisis un JPG ou un PNG."; } });
clic("e-audio", async () => { const f = await choisirFichier(AUDIO_ACCEPTE); if (f) { brouillon.audio = f; majEdition(); } });
clic("e-video", async () => { const f = await choisirFichier("video/*,.mp4,.webm"); if (f) { brouillon.video = f; majEdition(); } });
clic("e-ajout", async () => {
  // Android ne connaît pas toujours le type « .glb » : on laisse tout choisir, puis on vérifie.
  const f = await choisirFichier(""); if (!f) return;
  $("e-erreur").textContent = "Lecture du modèle…";
  try {
    if ((await f.slice(0, 4).text()) !== "glTF") throw new Error("format");
    const { max, vignette } = await RA.analyser(f);
    brouillon.modeles.push({ id: "m" + Date.now().toString(36), nom: f.name.replace(/\.glb$/i, "").replace(/[_-]+/g, " ").slice(0, 80), taille: Math.max(0.01, Math.round(max * 100) / 100), hauteur: 0, credit: "", fichier: f, vignette });
    $("e-erreur").textContent = "Vérifie la longueur réelle : elle règle la taille chez toi."; majEdition();
  } catch (e) { $("e-erreur").textContent = "Ce fichier n’est pas un modèle .glb lisible. Sur Sketchfab, choisis « GLB »."; }
});
clic("e-ok", async () => {
  const titre = $("e-titre").value.trim();
  if (!titre) { $("e-erreur").textContent = "Donne un titre à l’histoire."; $("e-titre").focus(); return; }
  if (!brouillon.audio && !brouillon.modeles.length) { $("e-erreur").textContent = "Ajoute un audio ou un modèle 3D."; return; }
  $("e-ok").disabled = true;
  const h = { ...brouillon, complement: false, id: brouillon.id || D.nouvelId(titre), titre, resume: $("e-resume").value.trim() };
  h.modeles.forEach((m) => { m.nom = m.nom.trim() || "Modèle"; });
  if (await ranger(h)) { $("d-edition").close(); if (courante?.id === h.id) afficherPage(); else aller(h.id); bulle("Histoire enregistrée sur cet appareil."); }
  $("e-ok").disabled = false;
});

/* ===== SECTION : Export, import, effacement ===== */
async function telecharger(histoires, nom) {
  try {
    // Les fichiers du site sont recopiés dans la sauvegarde, pour qu’elle soit complète.
    const copie = async (s) => { if (typeof s !== "string") return s; const r = await fetch(s); if (!r.ok) throw new Error("fichier"); return r.blob(); };
    const pleines = await Promise.all(histoires.map(async (h) => ({ ...h, couverture: await copie(h.couverture), audio: await copie(h.audio), video: await copie(h.video), modeles: await Promise.all(h.modeles.map(async (m) => ({ ...m, fichier: await copie(m.fichier), vignette: await copie(m.vignette), info: m.info && { ...m.info, image: await copie(m.info.image) } }))) })));
    const u = URL.createObjectURL(D.exporter(pleines)); el("a", { href: u, download: nom + ".eden" }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
  } catch (e) { bulle("Export impossible. Vérifie ta connexion, puis recommence."); }
}
async function importer() {
  const f = await choisirFichier(""); if (!f) return;
  let recues; try { recues = await D.lireExport(f); } catch (e) { await demander("Import refusé", e.message, "J’ai compris", ""); return; }
  const doublons = recues.filter((r) => locales.some((l) => l.id === r.id)).length;
  if (doublons && !(await demander("Remplacer ?", doublons + (doublons > 1 ? " histoires existent déjà" : " histoire existe déjà") + " sur cet appareil. L’import les remplace.", "Remplacer"))) return;
  let n = 0; for (const h of recues) if (await ranger(h)) n++; else break;
  afficherPage(); bulle(n > 1 ? n + " histoires importées." : n + " histoire importée.");
}
const menus = {
  ajouter: () => editer(null), importer,
  exporter: () => (locales.length ? telecharger(locales, "mes-histoires") : bulle("Tu n’as pas encore ajouté d’histoire.")),
  async effacer() {
    if (!(await demander("Effacer mes données ?", "Toutes les histoires ajoutées, tes records, tes résultats et tes images du quiz seront supprimés de cet appareil. Exporte tes histoires avant si tu veux les garder.", "Tout effacer"))) return;
    for (const h of locales) await D.supprimer(h.id);
    await QUIZ.effacerImages();
    try { Object.keys(localStorage).filter((k) => k.startsWith("eden.")).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* stockage bloqué */ }
    await relire(); afficherPage(); bulle("Tes données sont effacées.");
  },
  installer: () => proposerInstallation(true), apropos: () => $("d-apropos").showModal(), confidentialite: () => $("d-confidentialite").showModal(),
};
const options = {
  tag: ecrireTag, lien: copierLien, modifier: () => editer(courante), exporter: () => telecharger([courante], courante.id),
  async supprimer() {
    if (!(await demander("Supprimer cette histoire ?", "Son audio, son image et ses modèles seront effacés de cet appareil.", "Supprimer"))) return;
    const id = courante.id; fermerHistoire(); await D.supprimer(id); await relire(); history.replaceState(null, "", "./"); afficherPage();
  },
};
clic("b-menu", () => $("d-menu").showModal()); clic("b-options", () => $("d-options").showModal());
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-menu],[data-option],[data-fermer]"); if (!b) return;
  b.closest("dialog").close();
  if (b.dataset.menu) menus[b.dataset.menu](); if (b.dataset.option) options[b.dataset.option]();
});

/* ===== SECTION : Installation sur l’écran d’accueil ===== */
let invite = null;
const installee = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const estIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); invite = e; });
addEventListener("appinstalled", () => { invite = null; if ($("d-installer").open) $("d-installer").close(); bulle("Le QG d’Eden est installé."); });
function proposerInstallation(voulu) {
  if (installee()) { if (voulu) bulle("Le QG d’Eden est déjà installé."); return; }
  $("i-ios").hidden = !estIos; $("i-autre").hidden = estIos || !!invite; $("i-oui").hidden = !invite; $("i-tard").textContent = voulu ? "Fermer" : "Plus tard"; $("i-jamais").hidden = voulu;
  $("d-installer").showModal();
}
clic("i-oui", async () => { const i = invite; invite = null; $("d-installer").close(); await i?.prompt(); });
clic("i-tard", () => { $("d-installer").close(); D.ecrire("installer", Date.now() + 4 * 864e5); });      // revient dans 4 jours
clic("i-jamais", () => { $("d-installer").close(); D.ecrire("installer", 9e15); });
/** Propose l’installation seulement au calme : bibliothèque affichée, aucune fenêtre, après un premier geste. */
let aAgi = false; addEventListener("pointerdown", () => { aAgi = true; }, { once: true });
const veille = setInterval(() => {
  if (!aAgi || $("bibliotheque").hidden || document.querySelector("dialog[open]") || !(invite || estIos)) return;
  clearInterval(veille); if (!installee() && Date.now() > (parseFloat(D.lire("installer")) || 0)) proposerInstallation(false);
}, 20000);

/* ===== SECTION : Démarrage ===== */
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* hors ligne indisponible */ });
RA.arDisponible().then((ok) => { arPossible = ok; if (courante) ouvrirHistoire(courante); });
relire().then(() => {
  afficherPage();
  // Après un scan, certains téléphones acceptent la lecture immédiate ; sinon la personne touche « Écouter ».
  if (courante?.audio) audio.play().catch(() => {});
});
if (location.hostname === "localhost") { window.__ra = RA; window.__jeu = JEU; window.__quiz = QUIZ; }      // accès réservé aux essais en local
