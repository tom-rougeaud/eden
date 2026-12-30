"""
Projet : Le QG d’Eden  ·  Version : 2.11.1  ·  Date : 30/12/2026
Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
Rôle : dessiner le logo « Taupe Gun » et la couverture du jeu (SVG). Dessin original : aucun élément du film n’est repris.
Usage : python3 outils/logo-taupe-gun.py <police Black Ops One .woff2>
"""
import importlib.util, os, random
s_ = importlib.util.spec_from_file_location("eden", os.path.join(os.path.dirname(__file__), "logo-edens-war.py")); E = importlib.util.module_from_spec(s_); s_.loader.exec_module(E); texte = E.texte
N = "#17120f"
PISTOLET = '<path d="M-150 -34H110L120 -26V8H104L88 14H30C22 14 18 20 20 28L44 112C46 120 40 126 32 126H-22C-30 126 -34 120 -36 112L-50 14H-150z" fill="#6f7a86"/><path d="M-150 -34H110V-12H-150z" fill="#98a3ae"/><path d="M-6 16C-6 44 -36 50 -44 40" fill="none" stroke-width="9"/><path d="M58 -30V-16M70 -30V-16M82 -30V-16" stroke-width="6"/>'
def taupe():
    """Le général Taupe : casquette, lunettes d’aviateur fêlées, dents de travers, cigare."""
    s = '<path d="M270 470C250 330 300 236 400 236C500 236 550 330 530 470z" fill="#4a3b31" stroke="#17120f" stroke-width="10"/>'
    s += "".join(f'<path d="M{x} {y}l{dx} {dy}" stroke="#17120f" stroke-width="6" stroke-linecap="round"/>' for x, y, dx, dy in ((276, 330, -16, -6), (270, 362, -18, 0), (268, 394, -18, 6), (524, 330, 16, -6), (530, 362, 18, 0), (532, 394, 18, 6)))
    # Casquette d’officier inventé, trop petite et de travers.
    s += '<g transform="rotate(-6 400 220)" stroke="#17120f" stroke-width="9" stroke-linejoin="round"><path d="M286 214C270 150 330 122 400 122C470 122 530 150 514 214C480 196 320 196 286 214z" fill="#5d6b46"/><path d="M296 212C330 196 470 196 504 212L500 246C460 232 340 232 300 246z" fill="#8f2f28"/><path d="M296 244C340 226 460 226 504 244C520 268 470 278 400 274C330 278 280 268 296 244z" fill="#221b17"/><path d="M400 140l9 17 19 2-14 13 4 19-18-9-18 9 4-19-14-13 19-2z" fill="#d9ad5f" stroke-width="5"/></g>'
    # Lunettes d’aviateur, un verre fêlé.
    s += '<g stroke="#17120f" stroke-width="8"><path d="M300 296C330 284 372 286 388 298C388 340 366 366 338 364C310 360 296 334 300 296z" fill="#c98a3f"/><path d="M500 296C470 284 428 286 412 298C412 340 434 366 462 364C490 360 504 334 500 296z" fill="#c98a3f"/><path d="M386 304C394 298 406 298 414 304" fill="none"/></g><path d="M312 304C328 298 344 298 352 300L322 346C314 336 310 320 312 304zM424 304C436 298 450 298 460 300L434 340C426 330 422 316 424 304z" fill="#f0cf8c" opacity=".75"/><path d="M474 300l-12 22 14 10-16 26M462 322l-20 6" stroke="#17120f" stroke-width="4" fill="none"/>'
    s += '<path d="M352 392C352 356 376 344 400 344C424 344 448 356 448 392C448 414 424 424 400 424C376 424 352 414 352 392z" fill="#d98a8c" stroke="#17120f" stroke-width="8"/><ellipse cx="384" cy="388" rx="8" ry="11" fill="#17120f"/><ellipse cx="416" cy="388" rx="8" ry="11" fill="#17120f"/><circle cx="436" cy="368" r="6" fill="#b5636a"/>'
    s += "".join(f'<path d="M{a} {b}q{c} {d} {e} {f}" fill="none" stroke="#17120f" stroke-width="4" stroke-linecap="round"/>' for a, b, c, d, e, f in ((346, 392, -40, -8, -78, 6), (346, 402, -38, 6, -72, 26), (454, 392, 40, -8, 78, 6), (454, 402, 38, 6, 72, 26)))
    s += '<path d="M330 432C360 420 440 420 470 432C464 474 436 486 400 486C364 486 336 474 330 432z" fill="#4a1216" stroke="#17120f" stroke-width="8"/><g fill="#ead9ae" stroke="#17120f" stroke-width="5" stroke-linejoin="round"><path d="M346 430l12 22 8 -24zM372 426l4 36 18 -36zM408 426l12 28 10 -28zM442 428l14 16 4 -14z"/></g>'
    return s + '<g transform="rotate(24 470 452)"><rect x="462" y="442" width="86" height="19" rx="8" fill="#7a5230" stroke="#17120f" stroke-width="6"/><rect x="538" y="442" width="15" height="19" rx="5" fill="#e2703a" stroke="#17120f" stroke-width="5"/></g>'
def patte(x, m): return f'<g transform="translate({x} 486) scale({m} 1)" stroke="#17120f" stroke-width="7" stroke-linejoin="round"><path d="M-52 34C-60 -6 -30 -26 4 -22C38 -22 56 0 50 34z" fill="#d98a8c"/><path d="M-50 22l-14 40 26 -26zM-26 32l-6 42 24 -36zM2 34l4 42 20 -38zM30 30l16 36 6 -40z" fill="#ead9ae"/></g>'
def logo():
    s = f'<g stroke="{N}" stroke-width="9" stroke-linejoin="round"><g transform="translate(196 268) rotate(38) scale(1.06)">{PISTOLET}</g><g transform="translate(604 268) scale(-1 1) rotate(38) scale(1.06)">{PISTOLET}</g></g>'
    s += taupe() + '<path d="M130 566C150 500 220 508 262 478C320 512 480 512 538 478C580 508 650 500 670 566z" fill="#7a5a40" stroke="#17120f" stroke-width="10" stroke-linejoin="round"/>' + patte(262, 1) + patte(538, -1)
    s += '<path d="M50 540H750L722 612L750 684H50L78 612z" fill="#17120f"/><path d="M74 554H726L703 612L726 670H74L97 612z" fill="#d9ad5f"/>' + texte("TAUPE", 400, 654, 112, f'fill="{N}"', 12)
    s += '<path d="M250 690H550L520 778H280z" fill="#8f2f28" stroke="#17120f" stroke-width="10" stroke-linejoin="round"/>' + texte("GUN", 400, 764, 76, 'fill="#f3e3bd"', 10)
    r = random.Random(4); return s + '<g fill="#f3e3bd" opacity=".8">' + "".join(f'<circle cx="{r.uniform(110, 690):.0f}" cy="{r.uniform(566, 660):.0f}" r="{r.uniform(1, 3.2):.1f}"/>' for _ in range(60)) + "</g>"
def soldat(x, y, k): return f'<g transform="translate({x} {y}) scale({k})"><path d="M-62 60C-64 0 -40 -14 0 -14C40 -14 64 0 62 60z" fill="#4d5a3c" stroke="{N}" stroke-width="6"/><circle cy="-46" r="31" fill="#c99b78" stroke="{N}" stroke-width="6"/><path d="M-46 -48C-46 -92 -22 -104 0 -104C22 -104 46 -92 46 -48C20 -60 -20 -60 -46 -48z" fill="#66764c" stroke="{N}" stroke-width="6"/><circle cx="-11" cy="-42" r="4" fill="{N}"/><circle cx="11" cy="-42" r="4" fill="{N}"/><path d="M-9 -26h18" stroke="{N}" stroke-width="5"/><path d="M-78 26L76 2" stroke="{N}" stroke-width="17" stroke-linecap="round"/><path d="M-78 26L-30 18" stroke="#8a5a34" stroke-width="11" stroke-linecap="round"/><ellipse cy="64" rx="98" ry="24" fill="#5a4330"/></g>'
def couverture():
    r = random.Random(5); s = '<defs><linearGradient id="t" x2="0" y2="1"><stop stop-color="#22304d"/><stop offset=".5" stop-color="#8a5b50"/><stop offset=".72" stop-color="#dd9a5f"/></linearGradient></defs><rect width="900" height="1200" fill="url(#t)"/>'
    x = -20; d = "M-20 1200V830"
    while x < 920: l = r.uniform(50, 120); y = 830 - r.uniform(10, 190); d += f"L{x:.0f} {y:.0f}L{x+l*.3:.0f} {y+r.uniform(-10,30):.0f}L{x+l*.6:.0f} {y+r.uniform(8,60):.0f}L{x+l:.0f} {y+r.uniform(0,40):.0f}V830"; x += l + r.uniform(2, 20)
    s += f'<path d="{d}V1200z" fill="#4b3a40"/><path d="M0 850C200 815 700 815 900 850V1200H0z" fill="#6b5138"/>'
    for a, b, k in ((160, 905, .62), (735, 900, .62), (448, 985, .85)): s += f'<ellipse cx="{a}" cy="{b+62*k}" rx="{128*k}" ry="{38*k}" fill="#3b2a1e"/><ellipse cx="{a}" cy="{b+64*k}" rx="{104*k}" ry="{27*k}" fill="#120d0b"/>' + soldat(a, b, k)
    return s + f'<g transform="translate(450 425) scale(.98) translate(-400 -450)">{logo()}</g>'
tete = "<!-- Taupe Gun — Auteur : Tom Rougeaud — Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic) — CC BY-NC 4.0 -->"
open("images/taupe-gun.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 96 720 696">{tete}{logo()}</svg>')
open("histoires/taupe-gun/couverture.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" width="900" height="1200">{tete}{couverture()}</svg>')
