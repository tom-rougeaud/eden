"""
Projet : Le QG d’Eden  ·  Version : 2.11.0  ·  Date : 30/12/2026
Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
Rôle : dessiner le logo « Eden’s War » et la couverture du jeu (SVG). Aucun insigne réel n’est repris.
Usage : python3 outils/logo-edens-war.py <police Black Ops One .woff2>
"""
import math, random, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
F = TTFont(sys.argv[1]); G = F.getGlyphSet(); C = F.getBestCmap(); U = F["head"].unitsPerEm

def texte(t, cx, y, corps, attributs, ecart=0):
    """Écrit un mot centré, transformé en tracés : la police n’est pas nécessaire pour l’afficher."""
    k = corps / U; g = [G[C[ord(c)]] for c in t]; large = sum(x.width * k + ecart for x in g) - ecart; x0 = cx - large / 2; s = ""
    for x in g:
        p = SVGPathPen(G); x.draw(p); s += f'<path transform="translate({x0:.1f} {y}) scale({k:.4f} {-k:.4f})" d="{p.getCommands()}"/>'; x0 += x.width * k + ecart
    return f"<g {attributs}>{s}</g>"

# Fusil générique, dessiné à plat puis croisé.
FUSIL = '<path d="M-330 -7H-60L-40 -16H60L78 -9L120 -4C170 4 230 12 318 44L300 92C240 84 190 60 150 34L104 30L92 52H74L78 30H-60L-66 17H-210V7H-330zM-318 -7V-24H-306V-7zM-30 30H26L20 62H-20z"/>'
def balle(x, y):
    return f'<g transform="translate({x} {y})"><path d="M-15 0V-74C-15 -108 -6 -128 0 -138C6 -128 15 -108 15 -74V0z" fill="#b9783f"/><path d="M-19 120V-34L-15 -48H15L19 -34V120z" fill="#d9ad5f"/><path d="M-8 112V-40H-2V112z" fill="#f3d79a"/><path d="M-22 120H22V134H-22z" fill="#a87b35"/></g>'
def logo():
    """Écusson : casque, fusils croisés, mire et deux cartouches."""
    s = '<g transform="translate(400 395)" fill="#c9b48a" stroke="#141d18" stroke-width="7" stroke-linejoin="round">'
    s += f'<g transform="rotate(40) scale(1.3) translate(0 -14)">{FUSIL}</g><g transform="scale(-1 1) rotate(40) scale(1.3) translate(0 -14)">{FUSIL}</g></g>'
    s += '<path d="M400 128L640 190V420C640 560 540 660 400 730C260 660 160 560 160 420V190z" fill="#141d18"/><path d="M400 146L624 203V420C624 550 530 643 400 711C270 643 176 550 176 420V203z" fill="#4d5a3c"/><path d="M400 146V711C270 643 176 550 176 420V203z" fill="#56643f"/><path d="M400 164L608 217V420C608 541 520 629 400 692C280 629 192 541 192 420V217z" fill="none" stroke="#e3c58c" stroke-width="5"/>'
    # Casque vu de face, avec sa sangle.
    s += '<path d="M292 352C300 420 340 446 400 446C460 446 500 420 508 352" fill="none" stroke="#141d18" stroke-width="17"/><path d="M292 352C300 420 340 446 400 446C460 446 500 420 508 352" fill="none" stroke="#a8763f" stroke-width="8"/>'
    s += '<path d="M262 352C258 236 322 178 400 178C478 178 542 236 538 352C500 336 450 330 400 330C350 330 300 336 262 352z" fill="#2f3a28" stroke="#141d18" stroke-width="10" stroke-linejoin="round"/><path d="M284 326C284 246 330 202 392 196C340 220 316 262 312 320z" fill="#67764c"/><path d="M246 366C250 344 320 326 400 326C480 326 550 344 554 366C500 350 450 346 400 346C350 346 300 350 246 366z" fill="#465335" stroke="#141d18" stroke-width="8" stroke-linejoin="round"/>'
    # Mire sur le casque.
    s += '<g fill="none" stroke="#e3c58c" stroke-width="6" stroke-linecap="round"><circle cx="400" cy="262" r="34"/><path d="M400 212V244M400 280V312M350 262H382M418 262H450"/></g><circle cx="400" cy="262" r="5" fill="#c8553f"/>'
    # Bandeau et nom.
    s += '<path d="M60 452L740 452L712 520L740 588H60L88 520z" fill="#141d18"/><path d="M84 466H716L693 520L716 574H84L107 520z" fill="#e8dcc0"/>'
    s += texte("EDEN’S", 400, 556, 100, 'fill="#1c261c"', 10) + texte("WAR", 400, 660, 80, 'fill="#e3c58c" stroke="#141d18" stroke-width="60" paint-order="stroke"', 8)
    # Éraflures : elles donnent l’aspect d’une peinture usée.
    r = random.Random(7); s += '<g fill="#e8dcc0">' + "".join(f'<circle cx="{r.uniform(130, 670):.0f}" cy="{r.uniform(480, 562):.0f}" r="{r.uniform(1, 3.4):.1f}"/>' for _ in range(70)) + "</g>"
    return s + balle(118, 330) + balle(682, 330)
def cible(x, y, R, casse=False):
    a = "".join(f'<circle r="{R*k:.0f}" fill="{c}"/>' for k, c in ((1, "#efe4cb"), (.75, "#2b3a5e"), (.5, "#efe4cb"), (.25, "#b84a38")))
    if not casse: return f'<g transform="translate({x} {y})"><ellipse cx="8" cy="14" rx="{R*1.05}" ry="{R*1.05}" fill="#000" opacity=".35"/>{a}</g>'
    r = random.Random(3); s = ""; n = 9
    for i in range(n):
        t0, t1 = 2*math.pi*i/n, 2*math.pi*(i+1)/n; m = (t0+t1)/2; e = R*(.22+r.random()*.45); ident = f"m{i}"
        P = [(0, 0)] + [(math.cos(t0+(t1-t0)*k/4)*R*1.02, math.sin(t0+(t1-t0)*k/4)*R*1.02) for k in range(5)]
        s += f'<clipPath id="{ident}"><path d="M' + "L".join(f"{a_:.1f} {b_:.1f}" for a_, b_ in P) + f'z"/></clipPath><g transform="translate({math.cos(m)*e:.1f} {math.sin(m)*e:.1f}) rotate({r.uniform(-24,24):.0f})"><g clip-path="url(#{ident})">{a}</g></g>'
    s += "".join(f'<rect x="{math.cos(q)*d:.0f}" y="{math.sin(q)*d:.0f}" width="{r.uniform(5,15):.0f}" height="4" fill="#c79a63" transform="rotate({r.uniform(0,180):.0f} {math.cos(q)*d:.0f} {math.sin(q)*d:.0f})"/>' for q, d in ((r.uniform(0, 6.3), R*r.uniform(1.1, 2)) for _ in range(34)))
    return f'<g transform="translate({x} {y})">{s}</g>'
def couverture():
    """Ciel de nuit, projecteurs, ville en ruines, cibles et logo."""
    r = random.Random(11); s = '<defs><linearGradient id="c" x2="0" y2="1"><stop stop-color="#16233f"/><stop offset=".55" stop-color="#5a4f4d"/><stop offset=".8" stop-color="#b9764a"/><stop offset="1" stop-color="#3a2a26"/></linearGradient><linearGradient id="p" x2="0" y1="1" y2="0"><stop stop-color="#f3dfae" stop-opacity=".5"/><stop offset="1" stop-color="#f3dfae" stop-opacity="0"/></linearGradient></defs><rect width="900" height="1200" fill="url(#c)"/>'
    s += '<path d="M150 960L-60 0H150zM760 960L640 0H900z" fill="url(#p)"/>'
    for base, coul, h in ((900, "#4a3b3c", 170), (980, "#251f28", 210)):
        x = -20; d = f"M-20 1200V{base}"
        while x < 920:
            l = r.uniform(50, 110); y = base - r.uniform(20, h); d += f"L{x:.0f} {y:.0f}L{x+l*.3:.0f} {y+r.uniform(-12,26):.0f}L{x+l*.55:.0f} {y+r.uniform(6,60):.0f}L{x+l:.0f} {y+r.uniform(0,40):.0f}V{base}"; x += l + r.uniform(4, 22)
        s += f'<path d="{d}V1200z" fill="{coul}"/>'
    s += '<rect y="975" width="900" height="225" fill="#1b1820"/>' + cible(150, 845, 74) + cible(745, 850, 92, True) + cible(455, 915, 44)
    return s + f'<g transform="translate(450 420) scale(1.04) translate(-400 -420)">{logo()}</g>'
tete = "<!-- Eden’s War — Auteur : Tom Rougeaud — Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic) — CC BY-NC 4.0 -->"
open("images/edens-war.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="20 80 760 665">{tete}{logo()}</svg>')
open("histoires/edens-war/couverture.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" width="900" height="1200">{tete}{couverture()}</svg>')
