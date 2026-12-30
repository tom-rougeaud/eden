/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.1  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : le quiz des deux guerres, en catégories. Sept sortes de questions, un indice à la première erreur, une synthèse après chaque réponse.
 */
import * as Son from "./sons.js";

/* ===== SECTION : Réglages ===== */
const POINTS = [10, 5, 0];                     // du premier coup, au second essai, sinon
const PRECISION = { france: [45, 110], europe: [170, 380] };      // km : bien placé, presque
const COULEURS = { d: "date", l: "lieu", p: "personne", m: "mot" };
const ORDRE_MAXI = 20;                         // questions dans une grande partie
let o = null, donnees = null, cartes = null, photos = {}, partie = null, boite = null;

/* ===== SECTION : Outils ===== */
const el = (nom, props = {}, ...enfants) => { const e = Object.assign(document.createElement(nom), props); e.append(...enfants.filter((x) => x !== null && x !== undefined)); return e; };
const svg = (nom, attributs, ...enfants) => { const e = document.createElementNS("http://www.w3.org/2000/svg", nom); for (const k in attributs) e.setAttribute(k, attributs[k]); e.append(...enfants); return e; };
const icone = (d) => svg("svg", { viewBox: "0 0 24 24" }, svg("path", { d }));
const melanger = (t) => { const r = [...t]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
/** Mélange, mais jamais dans le bon ordre de départ. */
const derange = (t) => { let r; do r = melanger(t); while (t.length > 2 && r.every((x, i) => x === t[i])); return r; };
/** Transforme « [l:Verdun] » en mot-clé gras et coloré. Le texte passe toujours par des nœuds, jamais par du HTML. */
function riche(texte) {
  const p = el("p", { className: "synthese" }); let fin = 0;
  for (const m of texte.matchAll(/\[([dlpm]):([^\]]+)\]/g)) { p.append(texte.slice(fin, m.index), el("b", { className: "cle " + COULEURS[m[1]], textContent: m[2] })); fin = m.index + m[0].length; }
  p.append(texte.slice(fin)); return p;
}
const brut = (t) => t.replace(/\[[dlpm]:([^\]]+)\]/g, "$1");
function photo(q) {
  if (q.objet) return el("figure", { className: "q-photo rendu" }, el("img", { src: "modeles/vignettes/" + q.objet + ".webp", alt: "Une arme ancienne, en 3D" }));
  const cle = q.img; if (miennes[cle]) return el("figure", { className: "q-photo" }, el("img", { src: miennes[cle], alt: "Image ajoutée sur cet appareil" }));
  const x = photos[cle]; if (!x) return null;
  const f = el("figure", { className: "q-photo" }, el("img", { src: "histoires/quiz/photos/" + cle + ".jpg", alt: x.alt }), el("figcaption", { textContent: x.credit })); f.firstChild.addEventListener("error", () => f.remove()); return f;
}
/** Progression : meilleurs résultats par thème, rangés sur l’appareil. */
function lireProgres() { try { const p = JSON.parse(o.lire("quiz") || "{}"); return p && typeof p === "object" ? p : {}; } catch (e) { return {}; } }
function noter(theme, part, revoir) { const p = lireProgres(); p.etoiles = { ...p.etoiles, [theme]: Math.max(p.etoiles?.[theme] || 0, part >= 0.9 ? 3 : part >= 0.65 ? 2 : part >= 0.35 ? 1 : 0) }; p.revoir = [...new Set([...(p.revoir || []).filter((i) => !partie.vues.includes(i)), ...revoir])].slice(-60); p.vues = [...new Set([...(p.vues || []), ...partie.vues])]; o.ecrire("quiz", JSON.stringify(p)); }

/* ===== SECTION : Images ajoutées par la personne ===== */
/* Elles restent sur cet appareil, dans une base à part : elles ne sont ni publiées ni envoyées. */
let miennes = {};
const COTE = 1200;                             // px : côté maximal d’une image gardée
/** Lance une opération sur la base ; en cas de refus du navigateur, renvoie « null » sans bloquer le quiz. */
function base(mode, action) {
  return new Promise((ok) => {
    try {
      const d = indexedDB.open("eden-quiz", 1); d.onupgradeneeded = () => d.result.createObjectStore("images"); d.onerror = () => ok(null);
      d.onsuccess = () => { try { const t = d.result.transaction("images", mode), r = action(t.objectStore("images")); t.oncomplete = () => { d.result.close(); ok(r.result ?? true); }; t.onabort = t.onerror = () => { d.result.close(); ok(null); }; } catch (e) { ok(null); } };
    } catch (e) { ok(null); }
  });
}
async function lireImages() {
  const cles = await base("readonly", (s) => s.getAllKeys()), blobs = await base("readonly", (s) => s.getAll()); Object.values(miennes).forEach((u) => URL.revokeObjectURL(u)); miennes = {};
  if (Array.isArray(cles) && Array.isArray(blobs)) cles.forEach((c, i) => { if (blobs[i] instanceof Blob) miennes[c] = URL.createObjectURL(blobs[i]); });
}
export async function effacerImages() { await base("readwrite", (s) => s.clear()); miennes = {}; }
/** Réduit l’image choisie, puis la range sur l’appareil. */
async function garder(cle, fichier) {
  const i = await createImageBitmap(fichier, { imageOrientation: "from-image" }), k = Math.min(1, COTE / Math.max(i.width, i.height)), c = el("canvas", { width: Math.round(i.width * k), height: Math.round(i.height * k) }); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
  const b = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.86)); if (!b || !(await base("readwrite", (s) => s.put(b, cle)))) throw new Error("stockage"); await lireImages();
}
const jouable = (q) => !q.besoin || miennes[q.img] || photos[q.img];
const simplifier = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Retrouve l’image attendue d’après le nom du fichier : code court, nom complet, ou nom de famille pour un portrait. */
export function reconnaitre(fichier) {
  const n = simplifier(fichier.replace(/\.[a-z0-9]+$/i, "")); let choix = null, taille = 0;
  donnees.images.forEach(([, , liste], g) => liste.forEach(([cle, nom]) => {
    const complet = simplifier(nom.replace(/\(\d{4}\)/, "")), famille = complet.split(" ").at(-1), code = simplifier(cle), noms = [code, simplifier(nom), complet, complet.replace(/^call of duty /, ""), code.replace(/^(map|arme|scene) /, "")]; if (!g && famille.length > 3) noms.push(famille);
    // « Call of Duty » figure dans presque tous les titres : le premier jeu demande donc le nom exact.
    for (const x of noms) if (x.length > 2 && x.length > taille && (x === "call of duty" ? n === x : (" " + n + " ").includes(" " + x + " "))) { choix = cle; taille = x.length; }
  }));
  return choix;
}
/** Ajoute plusieurs images d’un coup. */
async function garderPlusieurs(fichiers) {
  let bons = 0; const rates = [];
  for (const f of fichiers) { const cle = reconnaitre(f.name); try { if (!cle) throw new Error("nom"); await garder(cle, f); bons++; } catch (e) { rates.push(f.name); } }
  mesImages(); boite.querySelector(".q-lot").textContent = bons + (bons > 1 ? " images ajoutées." : " image ajoutée.") + (rates.length ? " Non reconnues : " + rates.join(", ") + "." : "");
}
/** Liste des images à ajouter, avec un bouton par image. */
function mesImages(ouverte) {
  partie = null; const groupes = donnees.images.map(([titre, note, liste], n) => {
    const libre = !titre.includes("Call of Duty");
    const faites = liste.filter(([c]) => miennes[c]).length, d = el("details", { open: ouverte === n }, el("summary", { textContent: titre + " (" + faites + " sur " + liste.length + ")" }), el("p", { className: "q-aide", textContent: note }), el("div", { className: "q-images" }, ...liste.map(([cle, nom]) => {
      const choix = el("input", { type: "file", accept: "image/*", hidden: true, onchange: async () => { const f = choix.files[0]; if (!f) return; try { await garder(cle, f); mesImages(n); } catch (e) { info.textContent = "Cette image ne s’ouvre pas. Choisis une photo JPG ou PNG."; } } }), info = el("small", { textContent: miennes[cle] ? "Image ajoutée" : "Aucune image" });
      const chercher = libre && !miennes[cle] ? el("a", { className: "q-chercher", target: "_blank", rel: "noopener", href: "https://commons.wikimedia.org/w/index.php?ns6=1&search=" + encodeURIComponent(nom), textContent: "Chercher" }) : null;
      return el("div", { className: "q-mienne" }, miennes[cle] ? el("img", { src: miennes[cle], alt: "" }) : el("span", { className: "vide" }), el("span", {}, el("b", { textContent: nom }), info), choix, chercher ?? "", el("button", { textContent: miennes[cle] ? "Changer" : "Choisir", onclick: () => choix.click() }), miennes[cle] ? el("button", { textContent: "Retirer", onclick: async () => { await base("readwrite", (s) => s.delete(cle)); await lireImages(); mesImages(n); } }) : null);
    }))); return d; });
  const lot = el("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: () => { if (lot.files.length) garderPlusieurs([...lot.files]); } });
  boite.replaceChildren(tete(el("h2", { textContent: "Mes images" }), accueil), el("div", { className: "q-corps" }, el("p", { className: "q-intro", textContent: "Pour un(e) adulte. Les images choisies ici restent sur cet appareil. Elles ne sont ni publiées, ni envoyées." }), lot, el("button", { className: "primaire q-large", textContent: "Ajouter plusieurs images", onclick: () => lot.click() }), el("p", { className: "q-aide q-lot", textContent: "Le nom du fichier doit contenir le nom attendu, par exemple « clemenceau.jpg » ou « nuketown.png »." }), ...groupes)); boite.scrollTop = 0;
}

/* ===== SECTION : Accueil du quiz ===== */
/** Ouvre le quiz. « options » apporte le stockage, la lecture à voix haute et la fermeture. */
export function ouvrirQuiz(options) {
  o = options; donnees = o.donnees; cartes = o.cartes; photos = o.photos; boite = document.getElementById("quiz"); boite.hidden = false; Son.reveillerSons(); accueil(); lireImages().then(() => { if (!partie && Object.keys(miennes).length) accueil(); });
}
export const enQuiz = () => !!boite && !boite.hidden;
export function fermerQuiz() { if (!enQuiz()) return; o.taire(); boite.hidden = true; boite.replaceChildren(); partie = null; o.surFin(); }
function tete(titre, retour) { const b = el("button", { className: "rond", onclick: retour }, icone(partie ? "M6 6l12 12M18 6L6 18" : "M15 5l-7 7 7 7")); b.setAttribute("aria-label", partie ? "Arrêter la partie" : "Retour"); return el("header", { className: "q-tete" }, b, titre); }
function accueil() {
  o.taire(); partie = null; const p = lireProgres(), revoir = (p.revoir || []).filter((i) => donnees.questions.some((q) => q.id === i));
  const etoiles = (n) => { const s = el("span", { className: "etoiles" }, ...[1, 2, 3].map((i) => { const e = icone("M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.2-5.6 3.2 1.3-6.2L3 9.5l6.3-.7z"); if (i <= n) e.setAttribute("class", "pleine"); return e; })); s.setAttribute("aria-label", n + (n > 1 ? " étoiles" : " étoile") + " sur 3"); return s; };
  const grille = (cod) => el("div", { className: "q-themes" }, ...donnees.categories.filter((t) => t.id.startsWith("cod") === cod).map((t) => { const q = donnees.questions.filter((x) => x.c.includes(t.id)); return el("button", { className: "q-theme t-" + t.id, onclick: () => { if (q.some(jouable)) lancer(t.id, q, 10); else mesImages(donnees.images.findIndex(([x]) => x.startsWith(t.nom))); } }, el("b", { textContent: t.nom }), el("small", { textContent: q.some(jouable) ? t.sous + " · " + q.filter(jouable).length + " questions" : "Ajoute tes images pour jouer (" + q.length + " questions)" }), etoiles(p.etoiles?.[t.id] || 0)); }));
  boite.replaceChildren(tete(el("h2", { textContent: "Le grand quiz" }), fermerQuiz), el("div", { className: "q-corps" },
    el("p", { className: "q-intro", textContent: "Choisis une catégorie. Une courte explication suit chaque réponse." }),
    el("button", { className: "primaire q-large", onclick: () => lancer("tout", donnees.questions.filter((q) => !q.c[0].startsWith("cod")), ORDRE_MAXI) }, "Mélanger l’Histoire : 20 questions"),
    revoir.length ? el("button", { className: "q-large", onclick: () => lancer("revoir", donnees.questions.filter((q) => revoir.includes(q.id)), 10) }, "Revoir mes erreurs (" + revoir.length + ")") : null,
    el("h3", { className: "q-groupe", textContent: "Les deux guerres mondiales" }), grille(false),
    el("h3", { className: "q-groupe", textContent: "Call of Duty" }), el("button", { className: "q-large", onclick: () => lancer("cod-tout", donnees.questions.filter((q) => q.c[0].startsWith("cod")), ORDRE_MAXI) }, "Mélanger Call of Duty : 20 questions"), grille(true),
    legende(), el("button", { className: "q-large", textContent: "Mes images", onclick: () => mesImages() }),
    el("details", { className: "q-credits" }, el("summary", { textContent: "Crédits des photos" }), ...Object.values(photos).map((x) => el("p", {}, el("a", { href: x.page, target: "_blank", rel: "noopener", textContent: x.titre }), " — " + x.credit)))));
  boite.scrollTop = 0;
}
/** Explique les couleurs des mots-clés. La couleur ne porte jamais l’information toute seule : le mot est aussi en gras. */
function legende() { return el("p", { className: "q-legende" }, "Couleurs des mots-clés : ", el("b", { className: "cle date", textContent: "une date" }), " ", el("b", { className: "cle lieu", textContent: "un lieu" }), " ", el("b", { className: "cle personne", textContent: "une personne" }), " ", el("b", { className: "cle mot", textContent: "un mot important" })); }

/* ===== SECTION : Déroulement ===== */
/** Choisit les questions : d’abord celles jamais vues, en variant les sortes. */
function lancer(theme, liste, maxi) {
  const vues = lireProgres().vues || [], tri = melanger(liste.filter(jouable)).sort((a, b) => vues.includes(a.id) - vues.includes(b.id)).slice(0, maxi), file = []; let reste = melanger(tri);
  while (reste.length) { const i = Math.max(0, reste.findIndex((q) => q.t !== file.at(-1)?.t)); file.push(...reste.splice(i, 1)); }
  partie = { theme, liste, maxi, file, n: 0, points: 0, serie: 0, bonnes: 0, vues: [], revoir: [] }; poser();
}
function poser() {
  o.taire(); let q = partie.file[partie.n]; partie.essai = 0;
  if (q.c[0] === "por" && (miennes[q.img] || photos[q.img])) q = { ...q, q: "Qui est-ce ?", ind: q.q.replace("Qui est-ce ? ", "") };      // avec le portrait, le rôle devient l’indice
  partie.vues.push(q.id);
  const barre = el("div", { className: "q-barre" }, el("i")); barre.firstChild.style.width = (partie.n / partie.file.length) * 100 + "%";
  const zone = el("div", { className: "q-zone z-" + q.t }), retour = el("div", { className: "q-retour" }); retour.setAttribute("aria-live", "polite");
  const enonce = el("h3", { className: "q-question", textContent: q.q }), ecouter = el("button", { className: "rond q-ecouter", onclick: () => o.lireTexte(ecouter, q.q + ". " + (q.t === "qcm" ? partie.ordre.join(" ? ") + " ?" : "")) }, icone("M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11")); ecouter.setAttribute("aria-label", "Écouter la question");
  boite.replaceChildren(tete(el("div", { className: "q-avance" }, el("span", { textContent: "Question " + (partie.n + 1) + " sur " + partie.file.length }), barre), accueil), el("div", { className: "q-corps" }, ...[q.t !== "carte" ? photo(q) : null, el("div", { className: "q-ligne" }, enonce, ecouter), zone, q.t === "ww" ? el("details", { className: "q-aider" }, el("summary", { textContent: "Un indice ?" }), el("p", { className: "q-indice", textContent: q.ind })) : null, retour].filter(Boolean))); boite.scrollTop = 0;
  SORTES[q.t](q, zone, (juste, detail) => juger(q, zone, retour, juste, detail));
  enonce.tabIndex = -1; enonce.focus({ preventScroll: true });
}
/** Première erreur : un indice et un second essai. Ensuite : la correction expliquée. Renvoie vrai si la question est finie. */
function juger(q, zone, retour, juste, detail = "") {
  if (!juste && !partie.essai && q.ind && q.t !== "ww") { partie.essai = 1; Son.quizFaux(); retour.replaceChildren(el("p", { className: "q-indice" }, el("b", { textContent: "Indice. " }), q.ind)); retour.scrollIntoView({ behavior: "smooth", block: "nearest" }); return false; }
  const gain = juste ? POINTS[partie.essai] : POINTS[2]; partie.points += gain; partie.serie = juste && !partie.essai ? partie.serie + 1 : 0; if (juste) partie.bonnes++; if (!juste || partie.essai) partie.revoir.push(q.id);
  zone.classList.add("finie"); zone.querySelectorAll("button,input").forEach((b) => { b.disabled = true; }); if (juste) Son.quizJuste(partie.serie); else Son.quizFaux();
  const verdict = juste ? (partie.essai ? "Oui, au second essai !" : ["Bravo !", "Exact !", "Bien joué !", "Parfait !"][partie.n % 4]) : "Mauvaise réponse.", lire = el("button", { className: "voix", onclick: () => o.lireTexte(lire, verdict + " " + detail + ". " + brut(q.syn)) }, icone("M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"), "Lire à voix haute");
  const suite = el("button", { className: "primaire q-large", textContent: partie.n + 1 < partie.file.length ? "Question suivante" : "Voir mon résultat", onclick: () => { partie.n++; if (partie.n < partie.file.length) poser(); else bilan(); } });
  retour.replaceChildren(el("section", { className: "q-carte " + (juste ? "juste" : "faux") }, el("div", { className: "q-verdict" }, icone(juste ? "M5 13l4.5 4.5L19 7" : "M12 7v6M12 17h.01"), el("b", { textContent: verdict }), gain ? el("span", { textContent: "+" + gain }) : null, partie.serie > 2 ? el("span", { className: "serie", textContent: partie.serie + " d’affilée" }) : null), detail ? el("p", { className: "q-detail", textContent: detail }) : null, riche(q.syn), q.t === "carte" ? photo(q) : null, lire), suite);
  setTimeout(() => retour.scrollIntoView({ behavior: "smooth", block: "start" }), 250); return true;
}
function bilan() {
  const n = partie.file.length, part = partie.points / (n * 10); noter(partie.theme, part, partie.revoir); Son.fin(part >= 0.65); const { theme, liste, maxi, points, bonnes, revoir } = partie, fautes = donnees.questions.filter((q) => revoir.includes(q.id));
  partie = null; boite.replaceChildren(tete(el("h2", { textContent: "Quiz terminé" }), accueil), el("div", { className: "q-corps q-bilan" },
    el("p", { className: "q-score" }, el("b", { textContent: points }), " points sur " + n * 10), el("p", { className: "q-intro", textContent: bonnes + (bonnes > 1 ? " bonnes réponses" : " bonne réponse") + " sur " + n + ". " + (part >= 0.9 ? "Excellent niveau." : part >= 0.65 ? "Bon résultat." : part >= 0.35 ? "Résultat moyen. Relis les explications ci-dessous." : "Relis les explications ci-dessous, puis rejoue.") }),
    fautes.length ? el("section", { className: "q-revoir" }, el("h3", { textContent: "À retenir" }), ...fautes.map((q) => el("details", {}, ...[el("summary", { textContent: q.q }), photo(q), riche(q.syn)].filter(Boolean)))) : null,
    el("button", { className: "primaire q-large", textContent: "Rejouer", onclick: () => lancer(theme, liste, maxi) }), el("button", { className: "q-large", textContent: "Choisir une autre catégorie", onclick: accueil }))); boite.scrollTop = 0;
}

/* ===== SECTION : Sortes de questions ===== */
const valider = (action) => el("button", { className: "primaire q-large", textContent: "Valider", onclick: action });
const SORTES = {
  /** Quatre réponses A, B, C, D. */
  qcm(q, zone, finir) {
    const ordre = partie.ordre = melanger(q.rep), boutons = ordre.map((r, i) => el("button", { className: "q-choix", onclick: (e) => { const b = e.currentTarget, juste = r === q.rep[0]; b.classList.add(juste ? "juste" : "faux"); b.disabled = true; if (finir(juste, juste ? "" : "La bonne réponse : " + q.rep[0] + ".")) boutons[ordre.indexOf(q.rep[0])].classList.add("juste"); } }, el("i", { textContent: "ABCD"[i] }), el("span", { textContent: r }))); zone.append(...boutons);
  },
  /** Deux gros boutons : première ou seconde guerre. */
  ww(q, zone, finir) { for (const n of [1, 2]) { const b = el("button", { className: "q-choix q-guerre g" + n, onclick: () => { const juste = n === q.rep; b.classList.add(juste ? "juste" : "faux"); if (!finir(juste, juste ? "" : "C’était la guerre de " + (q.rep === 1 ? "1914-1918." : "1939-1945."))) b.disabled = true; } }, el("b", { textContent: "WW" + n }), el("span", { textContent: n === 1 ? "Première Guerre mondiale" : "Deuxième Guerre mondiale" }), el("small", { textContent: n === 1 ? "1914 – 1918" : "1939 – 1945" })); zone.append(b); } },
  vf(q, zone, finir) { for (const v of [true, false]) zone.append(el("button", { className: "q-choix", onclick: (e) => { const juste = v === q.vrai; e.currentTarget.classList.add(juste ? "juste" : "faux"); finir(juste); } }, icone(v ? "M5 13l4.5 4.5L19 7" : "M6 6l12 12M18 6L6 18"), el("span", { textContent: v ? "Vrai" : "Faux" }))); },
  /** Un curseur que l’on glisse jusqu’à l’année. */
  annee(q, zone, finir) {
    const depart = q.min + Math.floor((q.max - q.min) * (Math.random() < 0.5 ? 0.15 : 0.9)), v = el("output", { className: "q-an", textContent: depart }), c = el("input", { type: "range", min: q.min, max: q.max, value: depart, autocomplete: "off", oninput: () => { v.textContent = c.value; } }), pas = (d, nom) => { const b = el("button", { className: "rond", textContent: d > 0 ? "+" : "−", onclick: () => { c.value = +c.value + d; v.textContent = c.value; } }); b.setAttribute("aria-label", nom); return b; }; c.setAttribute("aria-label", "Année");
    zone.append(v, el("div", { className: "q-curseur" }, pas(-1, "Une année de moins"), c, pas(1, "Une année de plus")), el("div", { className: "q-bornes" }, el("span", { textContent: q.min }), el("span", { textContent: q.max })), valider(() => { const e = Math.abs(c.value - q.annee); finir(!e, e ? "Tu as choisi " + c.value + ". La réponse est " + q.annee + "." : ""); }));
  },
  /** Des étiquettes à remettre dans l’ordre : on les glisse, ou on utilise les flèches. */
  ordre(q, zone, finir) {
    let liste = derange(q.items); const ol = el("ol", { className: "q-ordre" }), noms = q.items.map((x) => x[0]);
    const dessiner = () => ol.replaceChildren(...liste.map((x, i) => { const f = (d, nom, dis) => { const b = el("button", { className: "rond", disabled: dis, onclick: () => { [liste[i], liste[i + d]] = [liste[i + d], liste[i]]; dessiner(); ol.children[i + d].querySelectorAll("button")[d > 0 ? 1 : 0].focus(); } }, icone(d > 0 ? "M6 9l6 6 6-6" : "M6 15l6-6 6 6")); b.setAttribute("aria-label", nom + " : " + x[0]); return b; }, li = el("li", {}, el("i", { textContent: i + 1 }), el("span", { textContent: x[0] }), f(-1, "Monter", !i), f(1, "Descendre", i === liste.length - 1)); li.dataset.nom = x[0]; return li; }));
    // Glisser une étiquette : elle prend la place de celle qu’elle survole.
    let tenu = null; ol.addEventListener("pointerdown", (e) => { const li = e.target.closest("li"); if (!li || e.target.closest("button") || zone.classList.contains("finie")) return; tenu = li.dataset.nom; try { ol.setPointerCapture(e.pointerId); } catch (x) { /* pointeur relâché */ } li.classList.add("tenu"); });
    ol.addEventListener("pointermove", (e) => { if (!tenu) return; const i = liste.findIndex((x) => x[0] === tenu), j = [...ol.children].findIndex((li) => { const r = li.getBoundingClientRect(); return e.clientY > r.top && e.clientY < r.bottom; }); if (j < 0 || j === i) return; const [x] = liste.splice(i, 1); liste.splice(j, 0, x); dessiner(); ol.children[j].classList.add("tenu"); });
    for (const n of ["pointerup", "pointercancel"]) ol.addEventListener(n, () => { tenu = null; ol.querySelector(".tenu")?.classList.remove("tenu"); });
    dessiner(); zone.append(el("p", { className: "q-aide", textContent: "Le plus ancien en haut. Glisse les étiquettes ou touche les flèches." }), ol, valider(() => { const juste = liste.every((x, i) => x[0] === noms[i]); [...ol.children].forEach((li, i) => li.classList.toggle("juste", liste[i][0] === noms[i])); if (finir(juste, juste ? "" : "Voici le bon ordre.")) { liste = [...q.items]; dessiner(); ol.querySelectorAll("button").forEach((b) => b.remove()); [...ol.children].forEach((li, i) => { li.classList.add("juste"); li.append(el("small", { textContent: q.items[i][1] })); }); } }));
  },
  /** On touche un mot, puis sa définition. */
  paires(q, zone, finir) {
    const g = el("div", { className: "q-col" }), d = el("div", { className: "q-col" }), liens = new Map(); let choisi = null; const droite = derange(q.paires.map((p) => p[1])), nomme = (b, n) => { b.querySelector("i").textContent = n || ""; b.dataset.n = n || ""; };
    const maj = () => { [...g.children].forEach((b, i) => { b.classList.toggle("choisi", choisi === i); nomme(b, liens.has(i) ? i + 1 : ""); }); [...d.children].forEach((b) => { const i = [...liens].find(([, t]) => t === b.dataset.t); nomme(b, i ? i[0] + 1 : ""); }); ok.disabled = liens.size < q.paires.length; };
    q.paires.forEach((p, i) => g.append(el("button", { className: "q-paire", onclick: () => { choisi = i; maj(); } }, el("i"), el("span", { textContent: p[0] }))));
    droite.forEach((t) => { const b = el("button", { className: "q-paire", onclick: () => { if (choisi === null) choisi = [...q.paires.keys()].find((i) => !liens.has(i)) ?? 0; for (const [i, x] of liens) if (x === t) liens.delete(i); liens.set(choisi, t); choisi = [...q.paires.keys()].find((i) => !liens.has(i)) ?? null; maj(); } }, el("i"), el("span", { textContent: t })); b.dataset.t = t; d.append(b); });
    const ok = valider(() => { const juste = q.paires.every((p, i) => liens.get(i) === p[1]); if (finir(juste, juste ? "" : "Voici les bonnes paires.")) { q.paires.forEach((p, i) => liens.set(i, p[1])); maj(); zone.querySelectorAll(".q-paire").forEach((b) => b.classList.add("juste")); } ok.disabled = zone.classList.contains("finie"); });
    zone.append(el("p", { className: "q-aide", textContent: "Touche un mot à gauche, puis sa réponse à droite." }), el("div", { className: "q-paires" }, g, d), ok); choisi = 0; maj();
  },
  /** Un repère à déplacer sur la carte. */
  carte(q, zone, finir) {
    const c = cartes[q.fond], x = (lon) => (lon - c.lon) * c.k, y = (lat) => (c.haut - (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI) * c.k, T = q.fond === "france" ? 1 : 0.94, eloigne = (v) => Math.hypot(x(v[2]) - x(q.lon), y(v[1]) - y(q.lat)) > 62;
    const villes = c.villes.filter((v) => v[0] !== q.nom && eloigne(v)).map(([n, la, lo]) => { const bord = x(lo) > c.L - 150, t = svg("text", { x: x(lo) + (bord ? -13 : 13), y: y(la) + 10, "text-anchor": bord ? "end" : "start" }); t.textContent = n; return svg("g", { class: "ville" }, svg("circle", { cx: x(lo), cy: y(la), r: 6.5 }), t); });
    const epingle = svg("g", { class: "epingle" }, svg("path", { d: "M0 0C-7 -22 -31 -38 -31 -63A31 31 0 0 1 31 -63C31 -38 7 -22 0 0z" }), svg("circle", { cy: -63, r: 11 })), dessus = svg("g", {}), s = svg("svg", { viewBox: `0 0 ${c.L} ${c.H}`, class: "q-fond", role: "application", tabindex: 0, "aria-label": "Carte. Déplace le repère avec les flèches du clavier." }, svg("path", { d: c.autres, class: "autres" }), svg("path", { d: c.coeur, class: "coeur" }), svg("path", { d: c.eaux, class: "eaux" }), ...villes, dessus, epingle);
    let P = { x: c.L * 0.5, y: c.H * 0.52 }; const placer = () => { P.x = Math.min(c.L - 6, Math.max(6, P.x)); P.y = Math.min(c.H - 4, Math.max(20, P.y)); epingle.setAttribute("transform", `translate(${P.x} ${P.y}) scale(${T})`); }; placer();
    // La pointe se place un peu au-dessus du doigt, pour rester visible pendant le déplacement.
    let tient = false; const suivre = (e) => { const r = s.getBoundingClientRect(), k = c.L / r.width; P = { x: (e.clientX - r.left) * k, y: (e.clientY - r.top - (e.pointerType === "touch" ? 26 : 0)) * k }; placer(); };
    s.addEventListener("pointerdown", (e) => { if (zone.classList.contains("finie")) return; tient = true; try { s.setPointerCapture(e.pointerId); } catch (x) { /* pointeur relâché */ } suivre(e); }); s.addEventListener("pointermove", (e) => { if (tient) suivre(e); }); for (const n of ["pointerup", "pointercancel"]) s.addEventListener(n, () => { tient = false; });
    s.addEventListener("keydown", (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || zone.classList.contains("finie")) return; e.preventDefault(); P.x += d[0] * 10; P.y += d[1] * 10; placer(); });
    // Deux noms de villes ne se chevauchent jamais : le moins important s’efface.
    requestAnimationFrame(() => { const garde = []; for (const v of villes) { const b = v.lastChild.getBBox(), c0 = v.firstChild.getBBox(); if (garde.some((r) => [b, c0].some((z) => z.x < r.x + r.width && r.x < z.x + z.width && z.y < r.y + r.height && r.y < z.y + z.height))) v.remove(); else garde.push(b, c0); } });
    zone.append(s, valider(() => {
      const lon = P.x / c.k + c.lon, lat = (Math.atan(Math.exp(((c.haut - P.y / c.k) * Math.PI) / 180)) * 360) / Math.PI - 90, r = Math.PI / 180, km = Math.round(12742 * Math.asin(Math.sqrt(Math.sin(((lat - q.lat) * r) / 2) ** 2 + Math.cos(lat * r) * Math.cos(q.lat * r) * Math.sin(((lon - q.lon) * r) / 2) ** 2))), [bien, presque] = PRECISION[q.fond];
      if (!finir(km <= bien, km <= bien ? "Tu es à " + Math.max(1, km) + " km du bon endroit." : (km <= presque ? "Presque ! " : "") + "Tu étais à " + km.toLocaleString("fr-FR") + " km du bon endroit.")) return;
      const t = svg("text", { x: x(q.lon), y: y(q.lat) + (y(q.lat) < 90 ? 66 : -30), class: "reponse", "text-anchor": "middle" }); t.textContent = q.nom; if (km > bien) dessus.append(svg("path", { d: `M${P.x} ${P.y}L${x(q.lon)} ${y(q.lat)}`, class: "ecart" })); dessus.append(svg("circle", { cx: x(q.lon), cy: y(q.lat), r: 14, class: "cible-ville" }), t); s.append(dessus); { const b = t.getBBox(), dx = b.x < 8 ? 8 - b.x : b.x + b.width > c.L - 8 ? c.L - 8 - b.x - b.width : 0; t.setAttribute("x", x(q.lon) + dx); }      // le nom reste dans la carte
     
      villes.forEach((v) => { const a = v.lastChild.getBBox(), b = t.getBBox(); if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) v.remove(); });      // aucun nom ne se superpose à la réponse
    }));
  },
};
/** Sert uniquement aux essais automatiques. */
export const toutesQuestions = () => donnees.questions.map((q) => q.id);
export function diagnosticQuiz() { return partie && { n: partie.n, total: partie.file.length, q: partie.file[partie.n], points: partie.points, essai: partie.essai }; }
export function essayer(id) { partie = { theme: "essai", liste: donnees.questions, maxi: 1, file: donnees.questions.filter((q) => q.id === id), n: 0, points: 0, serie: 0, bonnes: 0, vues: [], revoir: [] }; poser(); }
