"""
Projet : Le QG d’Eden  ·  Version : 2.10.0  ·  Date : 30/12/2026
Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
Rôle : dessiner les fonds de carte du quiz (France et Europe) à partir de Natural Earth, données du domaine public.
Usage : python3 outils/quiz-cartes.py <pays.geojson> <fleuves.geojson>
"""
import json, math, sys
P = json.load(open(sys.argv[1]))["features"]; F = json.load(open(sys.argv[2]))["features"]
merc = lambda la: math.degrees(math.log(math.tan(math.pi / 4 + math.radians(max(-80, min(82, la))) / 2)))
def couper(c, b):
    """Garde la partie d’un contour comprise dans le cadre (algorithme de Sutherland-Hodgman)."""
    for axe, lim, s in ((0, b[0], 1), (0, b[2], -1), (1, b[1], 1), (1, b[3], -1)):
        r = []; n = len(c)
        for i in range(n):
            p, q = c[i - 1], c[i]; a, d = (p[axe] - lim) * s >= 0, (q[axe] - lim) * s >= 0
            if a != d: t = (lim - p[axe]) / (q[axe] - p[axe]); r.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
            if d: r.append(q)
        c = r
        if not c: return []
    return c
def simplifier(c, e):
    """Retire les points trop proches les uns des autres."""
    r = [c[0]]
    for p in c[1:]:
        if math.hypot(p[0] - r[-1][0], p[1] - r[-1][1]) > e: r.append(p)
    return r
def fond(lo1, la1, lo2, la2, L, e, coeur, fleuves):
    y1, y2 = merc(la1), merc(la2); k = L / (lo2 - lo1); H = round((y2 - y1) * k); b = (lo1 - 1, y1 - 1, lo2 + 1, y2 + 1)
    xy = lambda p: f"{(p[0] - lo1) * k:.1f} {(y2 - p[1]) * k:.1f}"; autres = ""; centre = ""; eaux = ""
    for f in P:
        g = f["geometry"]; polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]; d = ""
        for a in polys:
            for c in a:
                c = couper([(p[0], merc(p[1])) for p in c[:-1]], b)
                if len(c) > 2: c = simplifier(c, e)
                if len(c) > 2: d += "M" + "L".join(map(xy, c)) + "z"
        if f["properties"]["ADM0_A3"] in coeur: centre += d
        else: autres += d
    for f in F:
        if f["properties"].get("name") not in fleuves or not f["geometry"]: continue
        g = f["geometry"]
        for c in (g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]):
            c = [(p[0], merc(p[1])) for p in c if lo1 - 1 < p[0] < lo2 + 1 and la1 - 1 < p[1] < la2 + 1]
            if len(c) > 1: eaux += "M" + "L".join(map(xy, simplifier(c, e)))
    return dict(lon=lo1, haut=round(y2, 4), k=round(k, 4), L=L, H=H, autres=autres, coeur=centre, eaux=eaux)
V = {"france": [["Paris", 48.86, 2.35], ["Lille", 50.63, 3.06], ["Brest", 48.39, -4.49], ["Nantes", 47.22, -1.55], ["Bordeaux", 44.84, -.58], ["Toulouse", 43.6, 1.44], ["Marseille", 43.3, 5.37], ["Lyon", 45.76, 4.84], ["Nice", 43.7, 7.27], ["Dijon", 47.32, 5.04], ["Metz", 49.12, 6.18], ["Rennes", 48.11, -1.68], ["Limoges", 45.83, 1.26]],
     "europe": [["Paris", 48.86, 2.35], ["Madrid", 40.42, -3.7], ["Rome", 41.9, 12.5], ["Oslo", 59.91, 10.75], ["Moscou", 55.75, 37.62], ["Athènes", 37.98, 23.73], ["Vienne", 48.21, 16.37], ["Lisbonne", 38.72, -9.14], ["Dublin", 53.35, -6.26], ["Kiev", 50.45, 30.52], ["Istanbul", 41.01, 28.98]]}
R = {"france": fond(-5.6, 41.2, 9.8, 51.4, 1000, .035, {"FRA"}, {"Loire", "Seine", "Rhône", "Garonne", "Rhein", "Rhin"}), "europe": fond(-11, 35, 47.5, 62, 1000, .16, {"FRA"}, {"Rhein", "Danube", "Volga"})}
for n in R: R[n]["villes"] = V[n]
json.dump(R, open("src/cartes.json", "w"), ensure_ascii=False); print({n: (R[n]["L"], R[n]["H"], len(R[n]["autres"]), len(R[n]["coeur"])) for n in R})
