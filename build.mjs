/*
 * Projet : Le QG d’Eden  ·  Version : 2.10.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : assembler src/ en une seule page index.html (« npm install » puis « npm run build »).
 */
import { build } from "esbuild";
import { readFileSync as lire, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const js = (await build({ entryPoints: ["src/app.js"], bundle: true, minify: true, format: "iife", target: ["chrome100", "safari16"], legalComments: "none", write: false })).outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const police = (nom, fichier, style, graisses) => `@font-face{font-family:"${nom}";font-style:${style};font-weight:${graisses};font-display:swap;src:url(data:font/woff2;base64,${lire("node_modules/@fontsource-variable/" + fichier).toString("base64")}) format("woff2")}`;
const css = police("Fraunces", "fraunces/files/fraunces-latin-wght-italic.woff2", "italic", "100 900") + police("Nunito", "nunito/files/nunito-latin-wght-normal.woff2", "normal", "200 1000") + "\n" + lire("src/style.css", "utf8");
const entete = "\n/* Le QG d’Eden 2.10.0 — Auteur : Tom Rougeaud — Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic) — code lisible et commenté dans src/ — contient three.js (licence MIT) */\n";
const contenu = JSON.stringify(JSON.parse(lire("src/contenu.json", "utf8")), null, 1).replace(/</g, "\\u003c")
  .replace(/« /g, "«\u00a0").replace(/ ([»:;?!])(?=[ ".,)]|\\n)/g, "\u00a0$1");      // espaces insécables : pas de signe seul en début de ligne
const compact = (f) => JSON.parse(lire(f, "utf8")), insecables = (t) => t.replace(/</g, "\\u003c").replace(/« /g, "«\u00a0").replace(/ ([»:;?!])(?=[ ".,)\]]|\\n)/g, "\u00a0$1");
const quiz = insecables(JSON.stringify({ questions: compact("src/quiz.json"), cartes: compact("src/cartes.json"), photos: compact("histoires/quiz/photos/credits.json") }));
// Empreinte du script : la politique de sécurité n’autorise que ce code précis.
const empreinte = (t) => `'sha256-${createHash("sha256").update(t).digest("base64")}'`;
const remplacer = (page, cle, valeur) => page.split(cle).join(valeur);
let page = lire("src/page.html", "utf8");
page = remplacer(page, "%STYLE%", css); page = remplacer(page, "%CONTENU%", contenu); page = remplacer(page, "%QUIZ%", quiz);
page = remplacer(page, "%EMPREINTES%", empreinte(entete + js)); page = remplacer(page, "%SCRIPT%", entete + js);
writeFileSync("index.html", page);
console.log("index.html :", Math.round(page.length / 1024), "Ko");
