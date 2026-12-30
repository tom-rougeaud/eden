/*
 * Projet : Eden  ·  Version : 2.0.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : bibliothèque, lecteur audio, tags NFC, création d’histoires et commandes de la réalité augmentée.
 */
import * as D from "./donnees.js";
import * as RA from "./ra.js";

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
const decimal = (n, c = 2) => n.toLocaleString("fr-FR", { minimumFractionDigits: c, maximumFractionDigits: c });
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
const publiees = JSON.parse($("contenu").textContent).histoires;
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
    b.append(el("span", { textContent: h.titre })); return b;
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
    fermerHistoire(); dessinerGrille(); document.title = "Eden — Histoires à écouter en réalité augmentée";
    if (id) history.replaceState(null, "", "./");            // évite de revoir ce message avec le bouton « retour »
    if (id) demander("Histoire absente de cet appareil", "Ce tag ouvre une histoire rangée sur un autre appareil.\nExporte-la là-bas, puis importe-la ici avec le menu.", "J’ai compris", "");
  }
  scrollTo(0, 0);
}
addEventListener("popstate", () => { if (!$("ra").hidden) quitterVue(); else afficherPage(); });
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
  $("lecteur").hidden = $("r-son").hidden = !h.audio; $("sans-audio").hidden = !!h.audio;
  $("h-credits").textContent = h.modeles.filter((m) => m.credit).map((m) => "3D : " + m.credit).join("\n"); $("h-sources").hidden = !$("h-credits").textContent;
  $("b-ar").hidden = !(h.modeles.length && arPossible); $("b-3d").hidden = !h.modeles.length;
  $("b-3d").className = arPossible ? "" : "primaire"; $("b-3d").textContent = arPossible ? "Voir en 3D, sans caméra" : "Voir en 3D";
  $("h-note").hidden = !h.modeles.length || arPossible !== false; $("h-note").textContent = "La réalité augmentée demande Chrome sur un téléphone ou une tablette Android compatible.";
  $("o-supprimer").hidden = !locales.includes(h); document.title = h.titre + " — Eden";
  try { navigator.mediaSession.metadata = new MediaMetadata({ title: h.titre, artist: "Eden", artwork: h.couverture ? [{ src: new URL($("h-image").src, location.href).href }] : [] }); } catch (e) { /* facultatif */ }
  majAudio();
}
function fermerHistoire() { noterPosition(); audio.pause(); audio.removeAttribute("src"); audio.load(); courante = null; liberer(urlsHistoire); }
function noterPosition() { if (courante?.audio && audio.duration) D.ecrire("position." + courante.id, audio.ended ? 0 : Math.floor(audio.currentTime)); }
function basculer() { if (audio.paused) audio.play().catch(() => bulle("Ce fichier audio ne se lit pas sur cet appareil.")); else audio.pause(); }
function sauter(s) { if (audio.duration) { audio.currentTime = Math.min(audio.duration - 0.1, Math.max(0, audio.currentTime + s)); majAudio(); } }
let iconeAffichee = null;
function majAudio() {
  const t = audio.currentTime || 0, total = audio.duration || 0, part = total ? t / total : 0;
  if (!glisseBarre) { $("l-barre").value = part * 1000; $("l-ecoule").textContent = duree(t); }
  $("l-total").textContent = duree(total); $("r-temps").textContent = duree(t); $("r-fil").style.width = part * 100 + "%";
  if (iconeAffichee !== audio.paused) {
    iconeAffichee = audio.paused;
    for (const id of ["l-lire", "r-lire"]) { $(id).replaceChildren(icone(audio.paused ? LIRE : PAUSE)); $(id).setAttribute("aria-label", audio.paused ? "Écouter" : "Mettre en pause"); }
  }
}
for (const e of ["play", "pause", "timeupdate", "loadedmetadata", "ended", "emptied"]) audio.addEventListener(e, majAudio);
audio.addEventListener("pause", noterPosition); addEventListener("pagehide", noterPosition); setInterval(() => { if (!audio.paused) noterPosition(); }, 10000);
$("l-barre").addEventListener("input", () => { glisseBarre = true; $("l-ecoule").textContent = duree(($("l-barre").value / 1000) * (audio.duration || 0)); });
$("l-barre").addEventListener("change", () => { glisseBarre = false; if (audio.duration) audio.currentTime = ($("l-barre").value / 1000) * audio.duration; });
clic("l-lire", basculer); clic("r-lire", basculer);
clic("l-moins", () => sauter(-15)); clic("r-moins", () => sauter(-15)); clic("l-plus", () => sauter(15));
try {
  navigator.mediaSession.setActionHandler("play", basculer); navigator.mediaSession.setActionHandler("pause", basculer);
  navigator.mediaSession.setActionHandler("seekbackward", () => sauter(-15)); navigator.mediaSession.setActionHandler("seekforward", () => sauter(15));
} catch (e) { /* écran verrouillé non géré */ }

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
let arPossible = null, etatRA = {}, aideVue = false, minuteurAide = 0;
function aide(texte, ms = 0) { clearTimeout(minuteurAide); $("r-aide").textContent = texte; if (ms) minuteurAide = setTimeout(() => { $("r-aide").textContent = ""; }, ms); }
RA.preparer({ zone: $("zone3d"), gestes: $("gestes"), prevenir(m) {
  if (m.type === "charge") aide("Chargement : " + m.nom + "…");
  if (m.type === "erreur") aide(m.texte);
  if (m.type === "fin") fermerVue();
  if (m.type === "etat") majRA(m);
} });
let minuteurDevant = 0;
function majRA(m) {
  const passeEnAttente = m.actif && !m.place && (etatRA.place || etatRA.actif !== m.actif), vientDePoser = m.place && !etatRA.place;
  etatRA = m;
  $("ra").classList.toggle("en-attente", !m.actif || !m.place);
  for (const b of $("r-modeles").children) { b.setAttribute("aria-pressed", String(b.dataset.id === m.actif)); b.classList.toggle("visible", m.visibles.includes(b.dataset.id)); }
  for (const b of $("r-modes").children) b.setAttribute("aria-pressed", String(b.dataset.mode === m.mode));
  $("r-echelle").textContent = Math.abs(m.echelle - 1) < 0.005 ? "Taille réelle" : Math.round(m.echelle * 100) + " %"; $("r-metres").textContent = decimal(m.max) + " m";
  if (!m.actif) { aide("Choisis un modèle ci-dessous."); $("r-devant").hidden = true; return; }
  if (passeEnAttente) {
    aide("Vise le sol et bouge doucement le téléphone. L’objet se pose tout seul.");
    // Si aucune surface n’est trouvée, un bouton permet de continuer quand même.
    clearTimeout(minuteurDevant); minuteurDevant = setTimeout(() => { if (etatRA.ar && !etatRA.place) $("r-devant").hidden = false; }, 7000);
  }
  if (m.place) $("r-devant").hidden = true;
  if (vientDePoser) { aide(!m.ar ? "Glisse un doigt pour tourner l’objet." : aideVue ? "" : "Marche autour de l’objet. Écarte deux doigts pour l’approcher.", 6000); if (m.ar) aideVue = true; }
}
function montrerVue(ar) {
  etatRA = {}; $("ra").hidden = false; $("zone3d").hidden = ar; $("ra").classList.toggle("apercu", !ar); $("ra").classList.remove("sans-commandes"); $("r-cacher").setAttribute("aria-pressed", "false");
  $("r-modeles").replaceChildren(...courante.modeles.map((d) => { const b = el("button", { textContent: d.nom, onclick: () => RA.afficher(d) }); b.dataset.id = d.id; return b; }));
  history.pushState({ depuisAppli: true, vue: true }, "");                  // le bouton « retour » ferme la vue, pas l’histoire
}
function fermerVue() {
  if ($("ra").hidden) return;
  $("ra").hidden = $("zone3d").hidden = true; clearTimeout(minuteurDevant); aide("");
  if (history.state?.vue) { ignorerRetour = true; history.back(); }
}
let ignorerRetour = false;
addEventListener("popstate", (e) => { if (ignorerRetour) { ignorerRetour = false; e.stopImmediatePropagation(); } }, true);
clic("b-ar", async () => {
  $("b-ar").disabled = true;
  try {
    // La zone doit être visible avant la demande : c’est elle qui porte les boutons par-dessus la caméra.
    $("ra").hidden = false; aide("Ouverture de la caméra…");
    await RA.ouvrirAR($("ra")); montrerVue(true); RA.afficher(courante.modeles[0]);
  } catch (e) {
    $("ra").hidden = true; aide("");
    const refus = e?.name === "NotAllowedError" || e?.name === "SecurityError";
    await demander("La réalité augmentée ne s’est pas lancée", refus ? "Autorise la caméra pour ce site, puis recommence." : "Vérifie que « Services Google Play pour la RA » est installé et à jour, puis recommence.\nDétail : " + (e?.message || e), "J’ai compris", "");
  } finally { $("b-ar").disabled = false; }
});
clic("b-3d", () => { montrerVue(false); RA.ouvrirApercu(); RA.afficher(courante.modeles[0]); });
/** En RA, la fin de session du navigateur ferme l’interface ; en aperçu, on la ferme nous-mêmes. */
function quitterVue() { const ar = $("zone3d").hidden; RA.fermer(); if (!ar) fermerVue(); }
clic("r-quitter", quitterVue);
clic("r-cacher", () => $("r-cacher").setAttribute("aria-pressed", String($("ra").classList.toggle("sans-commandes"))));
clic("r-devant", RA.poserDevant); clic("r-reposer", RA.reposer); clic("r-masquer", RA.masquer);
clic("r-petit", () => RA.changerTaille(1 / 1.15)); clic("r-grand", () => RA.changerTaille(1.15)); clic("r-reel", () => RA.changerTaille(null));
for (const b of $("r-modes").children) b.addEventListener("click", () => RA.choisirMode(b.dataset.mode));
let tenu = null;
for (const [id, sens] of [["r-approcher", 1], ["r-eloigner", -1]]) {
  $(id).addEventListener("pointerdown", (e) => { try { $(id).setPointerCapture(e.pointerId); } catch (x) { /* pointeur relâché */ } tenu = id; RA.pousser(sens); });
  // Seul le bouton tenu peut arrêter le mouvement : sinon, quitter « Approcher » bloquerait « Éloigner ».
  const arreter = () => { if (tenu === id) { tenu = null; RA.pousser(0); } };
  for (const f of ["pointerup", "pointercancel", "lostpointercapture", "blur", "keyup"]) $(id).addEventListener(f, arreter);
  $(id).addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { tenu = id; RA.pousser(sens); } });
  $(id).addEventListener("contextmenu", (e) => e.preventDefault());
}
// Un toucher sur l’interface ne doit pas compter aussi comme un toucher dans la pièce.
$("ra").addEventListener("beforexrselect", (e) => e.preventDefault());
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("ra").hidden) $("r-quitter").click(); });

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
          if (id && D.RE_ID.test(id)) { if (courante?.id !== id && $("ra").hidden) aller(id); return; }
        }
        bulle("Ce tag ne contient pas d’histoire Eden.");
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
  $("e-modeles").replaceChildren(...brouillon.modeles.map((m) => {
    const champ = (nom, valeur, fait, plus = {}) => el("label", {}, nom, el("input", { value: valeur, autocomplete: "off", oninput: (e) => fait(e.target.value), ...plus }));
    const nombre = (v) => (v ? String(v).replace(".", ",") : "");
    return el("div", { className: "modele" },
      champ("Nom", m.nom, (v) => { m.nom = v; }, { maxLength: 80 }),
      el("div", { className: "paire" },
        champ("Longueur réelle (m)", nombre(m.taille), (v) => { m.taille = D.borner(v, 0.01, 100, null); }, { inputMode: "decimal" }),
        champ("Hauteur du sol (m)", nombre(m.hauteur) || "0", (v) => { m.hauteur = D.borner(v, 0, 3, 0); }, { inputMode: "decimal" })),
      champ("Auteur et licence", m.credit || "", (v) => { m.credit = v; }, { maxLength: 300 }),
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
clic("e-ajout", async () => {
  // Android ne connaît pas toujours le type « .glb » : on laisse tout choisir, puis on vérifie.
  const f = await choisirFichier(""); if (!f) return;
  $("e-erreur").textContent = "Lecture du modèle…";
  try {
    if ((await f.slice(0, 4).text()) !== "glTF") throw new Error("format");
    const max = await RA.mesurer(f);
    brouillon.modeles.push({ id: "m" + Date.now().toString(36), nom: f.name.replace(/\.glb$/i, "").replace(/[_-]+/g, " ").slice(0, 80), taille: Math.max(0.01, Math.round(max * 100) / 100), hauteur: 0, credit: "", fichier: f });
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
    const pleines = await Promise.all(histoires.map(async (h) => ({ ...h, couverture: await copie(h.couverture), audio: await copie(h.audio), modeles: await Promise.all(h.modeles.map(async (m) => ({ ...m, fichier: await copie(m.fichier) }))) })));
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
    if (!(await demander("Effacer mes données ?", "Toutes les histoires ajoutées sur cet appareil seront supprimées. Exporte-les avant si tu veux les garder.", "Tout effacer"))) return;
    for (const h of locales) await D.supprimer(h.id);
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
addEventListener("appinstalled", () => { invite = null; if ($("d-installer").open) $("d-installer").close(); bulle("Eden est installée."); });
function proposerInstallation(voulu) {
  if (installee()) { if (voulu) bulle("Eden est déjà installée."); return; }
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
if (location.hostname === "localhost") window.__ra = RA;      // accès réservé aux essais en local
