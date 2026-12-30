/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.1  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : ranger les histoires dans l’appareil (IndexedDB), les exporter et les importer.
 */

/* ===== SECTION : Petits réglages (localStorage protégé) ===== */
const PREFIXE = "eden.v2.";
const memoire = {};                       // repli si le stockage est bloqué (navigation privée)
export function lire(cle) {
  try { return localStorage.getItem(PREFIXE + cle) ?? memoire[cle] ?? null; } catch (e) { return memoire[cle] ?? null; }
}
export function ecrire(cle, valeur) {
  memoire[cle] = String(valeur);
  try { localStorage.setItem(PREFIXE + cle, String(valeur)); } catch (e) { /* on garde la copie en mémoire */ }
}

/* ===== SECTION : Base des histoires (IndexedDB) ===== */
let base = null;
const secours = new Map();                // repli en mémoire si IndexedDB est indisponible

/** Ouvre la base une seule fois ; renvoie null si l’appareil la refuse. */
function ouvrirBase() {
  if (!base) {
    base = new Promise((ok) => {
      try {
        const d = indexedDB.open("eden", 1);
        d.onupgradeneeded = () => d.result.createObjectStore("histoires", { keyPath: "id" });
        d.onsuccess = () => ok(d.result);
        d.onerror = () => ok(null);
      } catch (e) { ok(null); }
    });
  }
  return base;
}
/** Exécute une opération sur la base et attend la fin réelle de l’écriture. */
async function operation(mode, action) {
  const b = await ouvrirBase();
  if (!b) return undefined;
  return new Promise((ok, non) => {
    const t = b.transaction("histoires", mode), r = action(t.objectStore("histoires"));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => non(t.error || new Error("stockage"));
  });
}
export async function toutes() { return (await operation("readonly", (s) => s.getAll())) || [...secours.values()]; }
export async function enregistrer(h) {
  if (!(await ouvrirBase())) { secours.set(h.id, h); return false; }
  await operation("readwrite", (s) => s.put(h));
  // Demande au navigateur de ne pas effacer ces fichiers quand la place manque.
  try { await navigator.storage.persist(); } catch (e) { /* facultatif */ }
  return true;
}
export async function supprimer(id) { secours.delete(id); await operation("readwrite", (s) => s.delete(id)); }

/* ===== SECTION : Identifiant d’une histoire (dans l’adresse du tag) ===== */
export const RE_ID = /^[a-z0-9-]{1,60}$/;
export function nouvelId(titre) {
  const debut = titre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "histoire";
  const lettres = "abcdefghjkmnpqrstuvwxyz23456789";          // sans caractères ambigus
  return debut + "-" + [...crypto.getRandomValues(new Uint8Array(4))].map((n) => lettres[n % lettres.length]).join("");
}

/* ===== SECTION : Export et import (.eden) =====
 * Format : « EDEN2 » + taille de la fiche (4 octets) + fiche JSON + fichiers bout à bout. */
const MARQUE = "EDEN2";
export function exporter(histoires) {
  const fichiers = [];
  const ranger = (b) => { if (!b) return null; fichiers.push(b); return { n: fichiers.length - 1, taille: b.size, type: b.type }; };
  const fiche = histoires.map((h) => ({
    id: h.id, titre: h.titre, resume: h.resume, couverture: ranger(h.couverture), audio: ranger(h.audio), video: ranger(h.video),
    modeles: h.modeles.map((m) => ({ id: m.id, nom: m.nom, taille: m.taille, hauteur: m.hauteur, debut: m.debut, fin: m.fin, credit: m.credit, fichier: ranger(m.fichier), vignette: ranger(m.vignette), info: m.info ? { ...m.info, image: ranger(m.info.image) } : null })), choix: h.choix, objet: h.objet,
  }));
  const json = new TextEncoder().encode(JSON.stringify({ version: 2, histoires: fiche }));
  const taille = new DataView(new ArrayBuffer(4)); taille.setUint32(0, json.length);
  return new Blob([MARQUE, taille.buffer, json, ...fichiers], { type: "application/octet-stream" });
}
/** Lit un fichier .eden ; lève une erreur si quelque chose cloche, sans rien écrire. */
export async function lireExport(blob) {
  const refus = () => new Error("Ce fichier n’est pas une sauvegarde Eden valide. Rien n’a été modifié.");
  const tete = await blob.slice(0, 9).arrayBuffer();
  if (tete.byteLength < 9 || new TextDecoder().decode(tete.slice(0, 5)) !== MARQUE) throw refus();
  const n = new DataView(tete).getUint32(5);
  if (n > 5e6 || 9 + n > blob.size) throw refus();
  let fiche; try { fiche = JSON.parse(await blob.slice(9, 9 + n).text()); } catch (e) { throw refus(); }
  if (fiche?.version !== 2 || !Array.isArray(fiche.histoires)) throw refus();
  // Retrouve la position de chaque fichier à partir des tailles annoncées.
  const refs = [];
  const noter = (f) => { if (f) { if (!Number.isInteger(f.n) || !(f.taille >= 0)) throw refus(); refs[f.n] = f; } };
  for (const h of fiche.histoires) { noter(h.couverture); noter(h.audio); noter(h.video); if (!Array.isArray(h.modeles)) throw refus(); h.modeles.forEach((m) => { noter(m.fichier); noter(m.vignette); noter(m.info?.image); }); }
  let pos = 9 + n;
  for (let i = 0; i < refs.length; i++) { if (!refs[i]) throw refus(); refs[i].debut = pos; pos += refs[i].taille; }
  if (pos !== blob.size) throw refus();
  const sortir = (f) => (f ? blob.slice(f.debut, f.debut + f.taille, String(f.type || "")) : null);
  const texte = (v, max) => String(v ?? "").slice(0, max);
  const liste = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
  /** Ne garde que les champs attendus de la fiche d’un objet. */
  const fiche3d = (i) => (i && typeof i === "object" ? { sous: texte(i.sous, 120), faits: liste(i.faits, 6).map((t) => texte(t, 60)), texte: liste(i.texte, 20).map((t) => texte(t, 2000)), legende: texte(i.legende, 300), credit: texte(i.credit, 300), image: sortir(i.image), sources: liste(i.sources, 12).filter(Array.isArray).map(([n, u]) => [texte(n, 120), texte(u, 500)]) } : null);
  return fiche.histoires.map((h) => {
    if (!RE_ID.test(h.id)) throw refus();
    return {
      id: h.id, titre: texte(h.titre, 120) || "Sans titre", resume: texte(h.resume, 1000), couverture: sortir(h.couverture), audio: sortir(h.audio), video: sortir(h.video),
      modeles: h.modeles.slice(0, 30).map((m, i) => ({ id: "m" + i, nom: texte(m.nom, 80) || "Modèle", credit: texte(m.credit, 300), taille: borner(m.taille, 0.01, 100, null), hauteur: borner(m.hauteur, 0, 3, 0), ...(Number.isFinite(m.debut) ? { debut: Math.max(0, m.debut), ...(m.fin > m.debut ? { fin: m.fin } : {}) } : {}), fichier: sortir(m.fichier), vignette: sortir(m.vignette), info: fiche3d(m.info) })), choix: texte(h.choix, 40), objet: texte(h.objet, 40),
    };
  });
}
export function borner(v, min, max, defaut) {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : defaut;
}
