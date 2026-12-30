/*
 * Projet : Le QG d’Eden  ·  Version : 2.11.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : dessiner la mire de chaque arme. Le point visé est toujours le centre (0,0) du dessin.
 */
const S = "#12182a", C = "#f3ead6", R = "#c8553f";      // sombre, clair, rouge doux
const plein = (d) => ["path", { d, fill: S, "fill-opacity": 0.76, stroke: C, "stroke-width": 1.6, "stroke-linejoin": "round" }];
const trait = (d, l = 2, c = S) => ["path", { d, fill: "none", stroke: c, "stroke-width": l, "stroke-linecap": "round" }];
/** Trait sombre bordé de clair : lisible sur un mur blanc comme sur un mur noir. */
const double = (d, l = 2) => [trait(d, l + 2.4, C), trait(d, l)];
const cercle = (r, l = 2) => double(`M${-r} 0A${r} ${r} 0 1 1 ${r} 0A${r} ${r} 0 1 1 ${-r} 0`, l);
const point = (r, c = R) => ["circle", { r, fill: c, stroke: C, "stroke-width": 0.8 }];
const CRAN_V = plein("M-66 82V42H-17L0 62L17 42H66V82z"), CRAN_U = plein("M-66 82V42H-15V50A15 15 0 0 0 15 50V42H66V82z");
const DESSINS = {
  // Guidon en triangle et cran en V : Luger, Mauser.
  triangle: [plein("M0 0L10 74H-10z"), CRAN_V],
  // Guidon droit et cran en U : Walther.
  droit: [plein("M-6 0H6V74H-6z"), CRAN_U],
  // Guidon protégé par un anneau : MP 40, Sturmgewehr.
  capuchon: [...double("M-22 76V8A22 22 0 0 1 22 8V76", 5), plein("M-4 0H4V74H-4z"), CRAN_V],
  // Guidon entre deux « oreilles » : Lee-Enfield.
  oreilles: [...double("M-30 -16C-24 8 -24 34 -26 76M30 -16C24 8 24 34 26 76", 6), plein("M-5 0H5V74H-5z"), CRAN_U],
  // Grille ronde contre les avions : mitrailleuses.
  grille: [...cercle(88, 3), ...cercle(56), ...cercle(24), ...double("M0 -88V-24M0 24V88M-88 0H-24M24 0H88"), point(3)],
  // Lunette à trois gros traits.
  poteaux: [...cercle(97, 5), ...double("M-96 0H-34M34 0H96M0 96V26", 7), ...double("M-34 0H34M0 26V-96", 1), point(1.8)],
  // Lunette ancienne à croix fine.
  croix: [...cercle(97, 5), ...double("M-96 0H-5M5 0H96M0 -96V-5M0 5V96", 1.2), point(1.6)],
  // Lunette moderne à repères réguliers, qui aident à estimer la distance.
  reperes: [...cercle(97, 4), ...double("M-96 0H-58M58 0H96M0 96V58M0 -96V-58", 5), ...double("M-58 0H58M0 -58V58", 1), ...[-48, -36, -24, -12, 12, 24, 36, 48].flatMap((x) => [["circle", { cx: x, r: 2.3, fill: S, stroke: C, "stroke-width": 0.7 }], ["circle", { cy: x, r: 2.3, fill: S, stroke: C, "stroke-width": 0.7 }]]), point(1.5)],
  // Point rouge dans un cercle : viseurs électroniques modernes.
  rouge: [...double("M-62 -50H62V44H-62z", 5), ["circle", { r: 26, fill: "none", stroke: R, "stroke-width": 2.4 }], ...[0, 90, 180, 270].map((a) => ["path", { d: "M0 -26V-33", stroke: R, "stroke-width": 3, transform: "rotate(" + a + ")" }]), point(2.8)],
  // Trois points blancs : pistolets modernes.
  points: [plein("M-7 0H7V60H-7z"), plein("M-66 78V20H-17V62H17V20H66V78z"), ["circle", { cy: 9, r: 4.2, fill: C }], ["circle", { cx: -34, cy: 34, r: 5, fill: C }], ["circle", { cx: 34, cy: 34, r: 5, fill: C }]],
  // Œilleton rond et guidon protégé : Garand, FAMAS.
  oeilleton: [...cercle(50, 9), ...double("M-27 -8C-24 8 -24 22 -25 43M27 -8C24 8 24 22 25 43", 4), plein("M-4 0H4V44H-4z")],
  // Viseur de science-fiction.
  futur: [...double("M-52 -30A60 60 0 0 1 -30 -52M30 -52A60 60 0 0 1 52 -30M52 30A60 60 0 0 1 30 52M-30 52A60 60 0 0 1 -52 30", 4), ...double("M-86 0H-66M66 0H86M0 66V86", 3), ...double("M-9 14L0 4L9 14", 2), point(2.6)],
  // Taupe Gun : une petite croix rouge, rien d’autre.
  croixRouge: [["path", { d: "M-60 0H60M0 -60V60", stroke: "#12182a", "stroke-opacity": 0.55, "stroke-width": 24, "stroke-linecap": "round" }], ["path", { d: "M-60 0H60M0 -60V60", stroke: "#e2452f", "stroke-width": 13, "stroke-linecap": "round" }]],
  // Repérage des murs.
  repere: [...double("M-40 -24V-40H-24M24 -40H40V-24M40 24V40H24M-24 40H-40V24", 4), ["circle", { r: 58, fill: "none", stroke: S, "stroke-opacity": 0.35, "stroke-width": 7 }], ["circle", { r: 58, fill: "none", stroke: "#e3b878", "stroke-width": 7, pathLength: 100, class: "progres" }], point(4, "#e3b878")],
};
export const LUNETTES = ["poteaux", "croix", "reperes"];
export function dessinerMire(svg, nom) {
  svg.replaceChildren(...(DESSINS[nom] || DESSINS.droit).map(([t, a]) => { const e = document.createElementNS("http://www.w3.org/2000/svg", t); for (const k in a) e.setAttribute(k, a[k]); return e; }));
}
