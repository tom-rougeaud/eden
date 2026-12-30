"""
Projet : Le QG d’Eden  ·  Version : 2.11.1  ·  Date : 30/12/2026
Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
Rôle : dessiner le logo du « Grand Quiz » et sa couverture (SVG).
Usage : python3 outils/logo-quiz.py <police Black Ops One .woff2>
"""
import importlib.util, os
s_ = importlib.util.spec_from_file_location("eden", os.path.join(os.path.dirname(__file__), "logo-edens-war.py")); E = importlib.util.module_from_spec(s_); s_.loader.exec_module(E); texte = E.texte
N = "#17120f"
def casque_adrian(): return f'<g stroke="{N}" stroke-width="9" stroke-linejoin="round"><path d="M-112 34C-118 -50 -66 -100 0 -100C66 -100 118 -50 112 34z" fill="#6f8fb0"/><path d="M-66 -74C-40 -124 40 -124 66 -74C36 -98 -36 -98 -66 -74z" fill="#86a5c4"/><path d="M-146 40C-100 14 100 14 146 40C120 66 -120 66 -146 40z" fill="#5f7d9c"/><path d="M0 -50l9 20 22 2-16 15 5 22-20-11-20 11 5-22-16-15 22-2z" fill="#d9ad5f" stroke-width="5"/></g>'
def casque_m1(): return f'<g stroke="{N}" stroke-width="9" stroke-linejoin="round"><path d="M-124 44C-134 -56 -74 -104 0 -104C74 -104 134 -56 124 44C80 22 -80 22 -124 44z" fill="#6f7d4e"/><path d="M-134 46C-90 18 90 18 134 46C100 42 -100 42 -134 46z" fill="#59663d"/><path d="M-96 40C-92 96 -40 122 0 122C40 122 92 96 96 40" fill="none" stroke-width="13"/><path d="M-96 40C-92 96 -40 122 0 122C40 122 92 96 96 40" fill="none" stroke="#a98a5a" stroke-width="6"/></g>'
def logo():
    s = f'<g transform="translate(196 246) rotate(-14)">{casque_adrian()}</g><g transform="translate(604 236) rotate(13)">{casque_m1()}</g>'
    s += f'<circle cx="400" cy="250" r="146" fill="#d9ad5f" stroke="{N}" stroke-width="12"/><circle cx="400" cy="250" r="118" fill="#8f2f28" stroke="{N}" stroke-width="6"/>' + texte("?", 400, 328, 220, 'fill="#f3e3bd"', 0)
    s += f'<path d="M50 420H750L722 512L750 604H50L78 512z" fill="{N}"/><path d="M74 434H726L703 512L726 590H74L97 512z" fill="#d9ad5f"/>' + texte("LE GRAND", 400, 560, 100, f'fill="{N}"', 6)
    return s + f'<path d="M190 610H610L580 728H220z" fill="#8f2f28" stroke="{N}" stroke-width="10" stroke-linejoin="round"/>' + texte("QUIZ", 400, 710, 112, 'fill="#f3e3bd"', 12)
TETE = "<!-- Le Grand Quiz — Auteur : Tom Rougeaud — Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic) — CC BY-NC 4.0 -->"
open("images/quiz.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="30 90 740 660">{TETE}{logo()}</svg>')
fond = '<defs><radialGradient id="q" cy=".36" r=".9"><stop stop-color="#3a4f7d"/><stop offset="1" stop-color="#101a31"/></radialGradient></defs><rect width="900" height="1200" fill="url(#q)"/>'
# Frise du temps : deux guerres, deux couleurs.
fond += '<g stroke-linecap="round"><path d="M110 1010H790" stroke="#f3e3bd" stroke-width="8"/><path d="M170 1010H290" stroke="#6f8fb0" stroke-width="26"/><path d="M590 1010H760" stroke="#8a9a62" stroke-width="26"/></g>' + "".join(texte(t, x, 965, 40, f'fill="{c}"', 1) for t, x, c in (("1914", 170, "#a9c4de"), ("1918", 296, "#a9c4de"), ("1939", 590, "#c3d199"), ("1945", 760, "#c3d199")))
open("histoires/quiz/couverture.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" width="900" height="1200">{TETE}{fond}<g transform="translate(-6 60) scale(1.14)">{logo()}</g></svg>')
