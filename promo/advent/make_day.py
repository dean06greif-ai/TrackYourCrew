"""Advent-Video für einen Tag erzeugen (HyperFrames-Projekt in diesem Ordner).

    python make_day.py 1

Schreibt index.html + compositions/*.html für den Tag aus DAYS (Plan: docs/ADVENT-CHALLENGE.md).
Danach: npx hyperframes check / render (HYPERFRAMES_NO_TELEMETRY=1).
Icons: assets/icons = genau die Übungs-Icons der Website (neu erzeugen: node tools/export-icons.mjs).
Sounds: assets/audio (Kenney, CC0). Musik nicht im Video: in TikTok aus der Bibliothek wählen.

Design (Dean 2026-12-01): Website-Stil (dunkel, Neon #CCFF00, Anton/Manrope) plus Weihnachten:
Lichterkette, Schnee, Schneewehe, Geschenkband auf den Türchen, hängende Kugeln.
Türchen unterschiedlich groß (LAYOUT, nach Schwierigkeit), Vorderseite verziert mit Zahl, Rückseite einfarbig;
jedes Video öffnet anders (open + flair in DAYS), nur die 24 ist eine hochkante Doppeltür.
"""
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).parent

# Tag -> Zahl, Wort, Zeile darunter, Icon (Website), Öffnen (wie die Tür aufgeht), Funken (was herauskommt).
# Zahl leer = kein Hochzählen. Öffnen: swing-left, swing-right, flip-up, flip-down, double (nur 24).
DAYS = {
    # Jeder Tag bringt etwas Eigenes mit (Dean 2026-12-01): Art des Öffnens, Funken, Lichtfarbe, Figur
    1: dict(num="30", word="PUSH-UPS", line="Split them up if you need to.", icon="pushup", open="swing-left", flair="stars", light="warm"),
    2: dict(num="10", word="PULL-UPS", line="Too hard? Do slow negatives.", icon="pullup", open="flip-up", flair="snow", light="ice"),
    3: dict(num="50", word="SQUATS", line="Slow down, go deep.", icon="squat", open="swing-right", flair="confetti", light="candy"),
    # Dean 2026-12-02: bis Türchen 7, am 6. etwas mit Nikolaus
    4: dict(num="40", word="SIT-UPS", line="Hands by your ears, not behind your neck.", icon="situp", open="flip-down", flair="crumbs", light="gingerbread", scene="trees"),
    5: dict(num="5", word="KM RUN", line="Run, jog or walk. Just finish it.", icon="run", open="spin", flair="stars", light="gold", scene="reindeer"),
    6: dict(num="1", word="GYM SESSION", line="Happy St. Nicholas Day! Fill your boots.", icon="gym", open="lift", flair="candy", light="nikolaus", scene="nikolaus"),
    7: dict(num="20", word="BURPEES", line="Step back instead of jumping if you need to.", icon="burpee", open="swing-left", flair="flakes", light="ice", scene="gifts"),
    8: dict(num="40", word="LUNGES", line="20 each leg. Step long, stand tall.", icon="lower", open="flip-up", flair="candy", light="candy", scene="trees"),
    24: dict(num="", word="FINALE", line="100 push-ups · 100 sit-ups · 10 km run", icon="fullbody", open="double", flair="confetti", light="warm"),
}

# Icon je Tag für schon geöffnete Türchen im Kalender (Plan: docs/ADVENT-CHALLENGE.md)
PLAN_ICONS = {1: "pushup", 2: "pullup", 3: "squat", 4: "situp", 5: "run", 6: "gym", 7: "burpee", 8: "lower", 9: "plank",
              10: "pushup", 11: "plank", 12: "bike", 13: "swim", 14: "squat", 15: "jump", 16: "situp", 17: "pushup",
              18: "situp", 19: "run", 20: "pushday", 21: "burpee", 22: "plank", 23: "squat", 24: "fullbody"}
# Menge je Tag für geöffnete Türchen (mit × bzw. Einheit, damit es nicht wie eine Türchennummer aussieht)
PLAN_AMOUNT = {1: "×30", 2: "×10", 3: "×50", 4: "×40", 5: "5 km", 6: "", 7: "×20", 8: "×40", 9: "2:30", 10: "×50",
               11: "1:30", 12: "20 km", 13: "500 m", 14: "×75", 15: "×300", 16: "×60", 17: "×100", 18: "×100",
               19: "10 km", 20: "", 21: "×30", 22: "4:00", 23: "×100", 24: ""}
# Lichtfarbe im Türchen und beim Übergang: (innen, Übergang)
LIGHTS = {
    "warm": ("radial-gradient(circle at 50% 55%, #fff9d6 0, #ffd36b 22%, #ff8a00 55%, #4a1d00 100%)",
             "radial-gradient(circle at 50% 46%, #fffdf2 0, #ffe7a3 35%, #ffb347 75%, #ff8a1f 100%)"),
    "ice": ("radial-gradient(circle at 50% 55%, #ffffff 0, #dcf2ff 24%, #7cc4ff 58%, #0d2a4a 100%)",
            "radial-gradient(circle at 50% 46%, #ffffff 0, #e6f6ff 40%, #a3d6ff 80%, #5aa9f0 100%)"),
    "gingerbread": ("radial-gradient(circle at 50% 55%, #fff4e0 0, #f3c58a 24%, #b8692e 58%, #3a1a08 100%)",
                    "radial-gradient(circle at 50% 46%, #fffaf0 0, #ffe2b8 40%, #e0a060 80%, #b8692e 100%)"),
    "gold": ("radial-gradient(circle at 50% 55%, #fffbe6 0, #ffe58a 24%, #e0a81f 58%, #3d2a00 100%)",
             "radial-gradient(circle at 50% 46%, #fffef5 0, #fff0b8 40%, #ffd65c 80%, #e8b22a 100%)"),
    "nikolaus": ("radial-gradient(circle at 50% 55%, #ffffff 0, #ffe1e1 22%, #e0303a 58%, #3d0508 100%)",
                 "radial-gradient(circle at 50% 46%, #ffffff 0, #ffe9e9 40%, #ff8f8f 80%, #e0303a 100%)"),
    "candy": ("radial-gradient(circle at 50% 55%, #fff6fb 0, #ffc6df 24%, #ff5c8a 58%, #4a0b22 100%)",
              "radial-gradient(circle at 50% 46%, #fffafd 0, #ffd9ea 40%, #ff9dbd 80%, #ff6a93 100%)"),
}
CHECK = """<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>"""

W, H = 1080, 1920
# Kalender (Dean 2026-12-01): Türchen unterschiedlich groß, je schwerer die Aufgabe, desto größer.
# Raster 6 x 7 Felder; Tag -> (Spalte, Zeile, Breite, Höhe) in Feldern. 24 = hochkant, Doppeltür, Bogen oben.
UW, UH, GAP = 120, 94, 10
GCOLS, GROWS = 6, 7
GRID_L = (W - (GCOLS * UW + (GCOLS - 1) * GAP)) // 2
GRID_T = 522
LAYOUT = {
    # Dean 2026-12-01: 24 leicht oben links Richtung Mitte; 1/8, dann 1/4 und 14/15 getauscht
    7: (0, 0, 1, 1), 12: (1, 0, 2, 1), 2: (3, 0, 1, 1), 19: (4, 0, 2, 2),
    8: (0, 1, 1, 1), 24: (1, 1, 2, 3), 5: (3, 1, 1, 1),
    9: (0, 2, 1, 1), 14: (3, 2, 1, 1), 18: (4, 2, 2, 1),
    22: (0, 3, 1, 2), 15: (3, 3, 1, 1), 3: (4, 3, 1, 1), 13: (5, 3, 1, 2),
    17: (1, 4, 2, 2), 4: (3, 4, 1, 1), 1: (4, 4, 1, 1),
    11: (0, 5, 1, 1), 16: (3, 5, 1, 1), 23: (4, 5, 2, 1),
    6: (0, 6, 1, 1), 21: (1, 6, 1, 1), 20: (2, 6, 2, 1), 10: (4, 6, 2, 1),
}
ARCH = {22, 13, 24}  # oben rund wie ein Torbogen
COLORS = ["red", "green", "cream"]
PATTERNS = ["ribbon", "stripes", "dots", "snow", "plain"]
TOTAL = 13.6
T_CAL, T_TASK, T_OUT = 6.4, 3.9, 3.3  # Szenenlängen
T_OPEN = 5.0
# Kalender wackelt wie ein schlüpfendes Ei (Dean 2026-12-01): erst Ruhe (Schnee), dann Stöße, immer stärker.
# (Start, Ausschlag in Grad, Anzahl Schwünge, Dauer je Schwung)
EGG = [(1.4, 1.0, 4, 0.11), (2.35, 1.6, 5, 0.1), (3.05, 2.2, 6, 0.09), (3.55, 2.6, 6, 0.085)]
LIME, RED, GOLD = "#CCFF00", "#E0303A", "#F5C451"
BACK = {"red": "#6a1218", "green": "#163d26", "cream": "#c9b385"}  # Rückseite: einfarbig, ohne Zahl

FONTS = """
@font-face { font-family: 'Anton'; src: url('assets/fonts/anton-latin-400-normal.woff2') format('woff2'); font-weight: 400; }
@font-face { font-family: 'Manrope'; src: url('assets/fonts/manrope-latin-500-normal.woff2') format('woff2'); font-weight: 500; }
@font-face { font-family: 'Manrope'; src: url('assets/fonts/manrope-latin-700-normal.woff2') format('woff2'); font-weight: 700; }
"""

BOLT = """<svg viewBox="4 4 248 248" width="100%" height="100%"><path fill="#CCFF00" d="M213.85,125.46l-112,120a8,8,0,0,1-13.69-7l14.66-73.33L45.19,143.49a8,8,0,0,1-3-13l112-120a8,8,0,0,1,13.69,7L153.18,90.9l57.63,21.61a8,8,0,0,1,3,12.95Z"/></svg>"""
SNOWFLAKE = """<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/></svg>"""
# Variante A wie in der App (components/AdventCalendar.jsx NikoHat): über die Ecke gestülpt, Spitze hängt seitlich
NIKO_HAT = """<svg viewBox="0 0 80 84" width="100%" height="100%" style="overflow:visible"><defs>
<linearGradient id="nh-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5d67"/><stop offset=".5" stop-color="#d42a35"/><stop offset="1" stop-color="#8a1219"/></linearGradient>
<radialGradient id="nh-fur" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#ffffff"/><stop offset=".65" stop-color="#f1ebe2"/><stop offset="1" stop-color="#cdc3b5"/></radialGradient>
<filter id="nh-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter></defs>
<ellipse cx="32" cy="42" rx="27" ry="5.5" fill="#000" opacity=".38" filter="url(#nh-blur)"/>
<path d="M8 34 C12 14 30 3 50 6 C64 8 72 20 72 36 C72 48 70 58 74 66 C66 64 63 54 62 44 C61 36 57 31 50 30 Z" fill="url(#nh-red)"/>
<path d="M50 30 C57 31 61 36 62 44 C63 54 66 64 74 66 C70 58 70 46 68 38 C66 30 60 26 50 26 Z" fill="#000" opacity=".2"/>
<path d="M20 18 C30 9 44 7 56 10" stroke="#fff" stroke-width="2.2" fill="none" opacity=".35" stroke-linecap="round"/>
<path d="M3 33 Q8 28 14 31 Q20 27 26 30 Q32 26 38 29 Q44 26 50 29 Q56 27 60 31 Q64 35 60 40 Q56 44 50 41 Q44 45 38 41 Q32 45 26 41 Q20 45 14 41 Q8 44 4 40 Q0 37 3 33 Z" fill="url(#nh-fur)"/>
<path d="M6 39 Q32 35 58 39" stroke="#b9ae9f" stroke-width="1" fill="none" opacity=".5"/>
<circle cx="74" cy="71" r="7" fill="url(#nh-fur)"/><circle cx="72" cy="69" r="2.2" fill="#fff" opacity=".8"/></svg>"""


def hat_pos(w: float) -> tuple[float, float, float, float]:
    """Wie in der App: Breite 58 % der Tür, 19 % über den rechten Rand, 46 % der eigenen Höhe über die Oberkante."""
    hw = w * 0.58
    hh = hw * 84 / 80
    return w + w * 0.19 - hw, -hh * 0.46, hw, hh
HEART = """<svg viewBox="0 0 24 24" width="100%" height="100%"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.1 4.3 2.4h2c.7-1.3 2.2-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>"""
STAR = """<svg viewBox="0 0 24 24" width="100%" height="100%"><path fill="currentColor" d="M12 1.5l2.6 7.1 7.4.3-5.8 4.6 2 7.2L12 16.6l-6.2 4.1 2-7.2L2 8.9l7.4-.3z"/></svg>"""


def icon_svg(icon: str, ids: bool) -> str:
    """Icon der Website. Liegestütz mit IDs, damit die Figur richtig Liegestütze machen kann."""
    svg = (ROOT / "assets" / "icons" / f"{icon}.svg").read_text(encoding="utf-8")
    svg = svg.replace('width="256" height="256"', 'width="100%" height="100%"', 1)
    if ids and icon == "pushup":
        # gleiche Figur wie auf der Website, Körper + Kopf als Gruppe (dreht sich um die Fußspitzen)
        svg = svg.replace('<circle cx="26.5"', '<g id="task-body"><circle cx="26.5"', 1)
        svg = svg.replace('3.5,21"></polyline>', '3.5,21"></polyline></g>', 1)
        svg = svg.replace('<line x1="21.5"', '<line id="task-arm" x1="21.5"', 1)
    if ids and icon == "pullup":
        svg = svg.replace('<polyline points="8.8,2.7', '<polyline id="pu-arms" points="8.8,2.7', 1)
        svg = svg.replace('<circle cx="16" cy="8.4"', '<circle id="pu-head" cx="16" cy="8.4"', 1)
        svg = svg.replace('<line x1="16" y1="13.5"', '<line id="pu-torso" x1="16" y1="13.5"', 1)
        svg = svg.replace('<polyline points="16,20.5 13,27.5">', '<polyline id="pu-leg1" points="16,20.5 13,27.5">', 1)
        svg = svg.replace('<polyline points="16,20.5 19,27.5">', '<polyline id="pu-leg2" points="16,20.5 19,27.5">', 1)
    return svg


def door_box(n: int) -> tuple[float, float, float, float]:
    c, r, cs, rs = LAYOUT[n]
    return GRID_L + c * (UW + GAP), GRID_T + r * (UH + GAP), cs * UW + (cs - 1) * GAP, rs * UH + (rs - 1) * GAP


# Nur Zahlen getauscht, Farbe und Muster bleiben am Platz (Dean 2026-12-01)
LOOK_AS = {}


# Feste Farbe/Muster: 1 und 4 sowie 14 und 15 haben ihr Aussehen mit dem Platz getauscht (Dean 2026-12-01)
LOOK_FIXED = {1: ("red", "dots"), 4: ("green", "snow"), 14: ("cream", "snow"), 15: ("green", "ribbon"),
              8: ("red", "stripes"), 11: ("green", "plain"), 7: ("green", "dots")}  # 8/11 getauscht, Punkte von 11 zur 7


def door_look(n: int) -> tuple[str, str]:
    if n in LOOK_FIXED:
        return LOOK_FIXED[n]
    c, r, _, _ = LAYOUT[n]
    m = LOOK_AS.get(n, n)
    return COLORS[(c + r * 2 + m) % 3], PATTERNS[(m * 7) % 5]


# Türchen 24 = Finale wie auf der Website (Dean 2026-12-02, ab Video 2): Samtrot, goldener Innenrahmen im Bogen,
# goldene 24, Stern, Funkeln, Glanz läuft darüber (im Zeitplan von cal_scene). Ohne Schrift.
FIN_STAR = """<svg viewBox="0 0 24 24" width="100%" height="100%"><defs><linearGradient id="fin-star" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6cf"/><stop offset="1" stop-color="#d9a23a"/></linearGradient></defs><path d="M12 1.8l2.9 6.4 7 .7-5.3 4.7 1.5 6.9L12 17l-6.1 3.5 1.5-6.9L2.1 8.9l7-.7z" fill="url(#fin-star)" stroke="#a8781f" stroke-width=".6"/></svg>"""
FIN_TWINKLE = """<svg viewBox="0 0 10 10" width="100%" height="100%"><path d="M5 0 Q5.6 4.4 10 5 Q5.6 5.6 5 10 Q4.4 5.6 0 5 Q4.4 4.4 5 0Z" fill="#fff3c4"/></svg>"""
FIN_FROM_DAY = 2  # Video 1 bleibt wie gerendert


def finale_html(w: float, h: float) -> str:
    num = int(min(w, h * 1.1) * 0.5 * 1.15)
    star = int(num * 0.36)
    tw = [("16%", "22%", None, None, 14), (None, "34%", "15%", None, 11), ("22%", None, None, "16%", 11), (None, None, "20%", "24%", 12)]
    twinkles = "".join(
        f'<i class="fin-tw" style="{f"left:{lx};" if lx else ""}{f"top:{ty};" if ty else ""}{f"right:{rx};" if rx else ""}{f"bottom:{by};" if by else ""}width:{sz}px;height:{sz}px">{FIN_TWINKLE}</i>'
        for lx, ty, rx, by, sz in tw)
    return (f'<b class="fin-bg"></b><b class="fin-velvet"></b><b class="fin-frame"></b><b class="fin-frame2"></b>'
            f'<div class="fin-in"><i class="fin-star" style="width:{star}px;height:{star}px">{FIN_STAR}</i>'
            f'<span class="fin-num" style="font-size:{num}px">24</span></div>{twinkles}<b class="fin-shine"></b>')


FIN_CSS = """
    .fin-bg { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 30%, #c4303a 0%, #8f1a23 48%, #5a0d13 100%); }
    .fin-velvet { position: absolute; inset: 0; opacity: .4; background: repeating-linear-gradient(135deg, rgba(255,255,255,.05) 0 3px, transparent 3px 9px); }
    .fin-frame { position: absolute; inset: 8px; border: 2px solid rgba(233,196,106,.8); border-radius: 50% 50% 7px 7px / 38px 38px 7px 7px; box-shadow: inset 0 0 24px rgba(0,0,0,.35); }
    .fin-frame2 { position: absolute; inset: 14px; border: 1px solid rgba(233,196,106,.3); border-radius: 50% 50% 6px 6px / 34px 34px 6px 6px; }
    .fin-in { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; z-index: 2; }
    .fin-star { display: block; margin-bottom: 6px; filter: drop-shadow(0 0 8px rgba(255,214,102,.8)); }
    .face .fin-num { font-family: 'Anton'; line-height: 1; color: transparent; text-shadow: none;
      background-image: linear-gradient(175deg, #fff6cf 0%, #f7d16a 38%, #d9a23a 62%, #fff0b0 80%, #b9852b 100%);
      -webkit-background-clip: text; background-clip: text;
      filter: drop-shadow(0 3px 0 rgba(60,8,12,.55)) drop-shadow(0 0 12px rgba(255,200,90,.25)); }
    .fin-tw { position: absolute; display: block; z-index: 3; opacity: .85; }
    .fin-shine { position: absolute; top: 0; bottom: 0; left: 0; width: 50%; z-index: 4; transform: translateX(-120%);
      background: linear-gradient(100deg, transparent 0%, rgba(255,240,200,0) 30%, rgba(255,240,200,.32) 50%, rgba(255,240,200,0) 70%, transparent 100%); }
"""


def front_html(n: int, w: float, h: float, num_style: str = "", day: int = 0) -> str:
    """Vorderseite: verziert, mit Zahl."""
    if n == 24 and day >= FIN_FROM_DAY:
        return finale_html(w, h)
    col, pat = door_look(n)
    extra = f'<i class="flake-ico">{SNOWFLAKE}</i>' if pat == "snow" else ""
    size = int(min(w, h * 1.1) * 0.5)
    return f'<b class="pat"></b>{extra}<span style="font-size:{size}px;{num_style}">{n}</span>'


# ---------------------------------------------------------------------------------------------
# Öffnen: wie die Tür aufgeht (Scharnier). Die Rückseite ist einfarbig und wird beim Aufdrehen sichtbar.
# ---------------------------------------------------------------------------------------------
HINGE = {  # Drehpunkt, Achse, Winkel, Drehung der Rückseite
    "swing-left": ("0% 50%", "rotationY", -112, "rotateY(180deg)"),
    "swing-right": ("100% 50%", "rotationY", 112, "rotateY(180deg)"),
    "flip-up": ("50% 0%", "rotationX", 112, "rotateX(180deg)"),
    "flip-down": ("50% 100%", "rotationX", -112, "rotateX(180deg)"),
    "spin": ("50% 50%", "rotationY", 0, "rotateY(180deg)"),   # dreht sich wie eine Münze weg
    "lift": ("50% 50%", "y", 0, "rotateY(180deg)"),           # wird wie ein Deckel hochgehoben und fliegt weg
}


# Geräusch beim Öffnen (zweites Argument von make_day.py): wusch, klang, karton
DOOR_SOUNDS = {"wusch": ("door-whoosh-soft", -0.2, 0.7), "klang": ("door-chime", 0.0, 0.6),
               "karton": ("door-cardboard", -0.18, 0.8), "alt": ("door-whoosh", -0.12, 0.85)}
DOOR_SOUND = sys.argv[2] if len(sys.argv) > 2 else "klang"  # Dean 2026-12-01: Glöckchen gefällt am besten


def effect_js(effect: str, t: float, rnd: random.Random) -> tuple[str, list]:
    sounds = [DOOR_SOUNDS[DOOR_SOUND], ("sparkle", 0.25, 0.55)]
    if effect == "double":
        js = f"""tl.fromTo("#cal-leaf-l", {{ rotationY: 0 }}, {{ rotationY: -110, duration: 0.85, ease: "back.out(1.3)" }}, {t});
    tl.fromTo("#cal-leaf-r", {{ rotationY: 0 }}, {{ rotationY: 110, duration: 0.85, ease: "back.out(1.3)" }}, {t + 0.05});"""
        return js, sounds
    if effect == "spin":
        js = f"""tl.fromTo("#cal-leaf", {{ rotationY: 0, scale: 1, opacity: 1 }}, {{ keyframes: [{{ rotationY: -12, duration: 0.08 }}, {{ rotationY: 0, duration: 0.08 }},
      {{ rotationY: 540, scale: 0.15, opacity: 0, duration: 0.85, ease: "power2.in" }}] }}, {t - 0.16});"""
        return js, sounds
    if effect == "lift":
        js = f"""tl.fromTo("#cal-leaf", {{ y: 0, x: 0, rotation: 0, opacity: 1 }}, {{ keyframes: [{{ y: -6, duration: 0.07 }}, {{ y: 0, duration: 0.07 }},
      {{ y: -340, x: 90, rotation: 24, opacity: 0, duration: 0.8, ease: "power3.in" }}] }}, {t - 0.14});"""
        return js, sounds
    origin, axis, ang, _ = HINGE[effect]
    # kurzes Rütteln, dann springt die Tür auf
    js = f"""tl.fromTo("#cal-leaf", {{ {axis}: 0 }}, {{ keyframes: [{{ {axis}: {ang * 0.06:.0f}, duration: 0.07 }}, {{ {axis}: 0, duration: 0.07 }},
      {{ {axis}: {ang}, duration: 0.8, ease: "back.out(1.4)" }}] }}, {t - 0.14});"""
    return js, sounds


FLAIR = {  # Farben + Form der Funken, die herausfliegen
    "stars": ([GOLD, "#ffffff", GOLD, LIME], "star"),
    "snow": (["#ffffff", "#e8f4ff", "#ffffff"], "dot"),
    "confetti": ([LIME, RED, GOLD, "#ffffff", "#3fbf6a"], "rect"),
    "crumbs": (["#c98a4b", "#f3e3c3", "#8a5226", GOLD, "#ffffff"], "dot"),      # Lebkuchen-Krümel + Zuckerguss
    "candy": ([RED, "#ffffff", RED, GOLD], "star"),                               # Nikolaus: rot-weiß + Gold
    "flakes": (["#ffffff", "#dff1ff", "#ffffff"], "flake"),                        # Schneeflocken
}


def sparks(flair: str, rnd: random.Random, n: int = 22) -> tuple[str, str]:
    """Funken/Schnee/Konfetti aus dem geöffneten Türchen (Koordinaten relativ zur Türmitte)."""
    cols, kind = FLAIR[flair]
    html, js = [], []
    for i in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        d = rnd.uniform(50, 120)
        col = rnd.choice(cols)
        if kind == "star":
            s = rnd.choice([10, 12, 14])
            html.append(f'<i class="spark" id="cal-sp{i}" style="width:{s}px;height:{s}px;color:{col};filter:drop-shadow(0 0 3px {col})">{STAR}</i>')
        elif kind == "flake":
            s = rnd.choice([14, 18, 22])
            html.append(f'<i class="spark" id="cal-sp{i}" style="width:{s}px;height:{s}px;color:{col};filter:drop-shadow(0 0 4px #bfe4ff)">{SNOWFLAKE}</i>')
        elif kind == "rect":
            html.append(f'<i class="spark" id="cal-sp{i}" style="width:5px;height:9px;background:{col}"></i>')
        else:
            s = rnd.choice([4, 5, 6])
            html.append(f'<i class="spark" id="cal-sp{i}" style="width:{s}px;height:{s}px;border-radius:50%;background:{col};box-shadow:0 0 5px {col}"></i>')
        js.append(f'tl.fromTo("#cal-sp{i}", {{ x: 0, y: 0, opacity: 0, rotation: 0 }}, {{ keyframes: [{{ opacity: 1, duration: 0.05 }}, '
                  f'{{ x: {math.cos(a) * d:.0f}, y: {math.sin(a) * d + (25 if kind not in ("star", "flake") else 0):.0f}, rotation: {rnd.uniform(-200, 200):.0f}, opacity: 0, '
                  f'duration: {rnd.uniform(0.7, 1.05):.2f}, ease: "power2.out" }}] }}, {T_OPEN + 0.12 + rnd.uniform(0, 0.18):.2f});')
    return "".join(html), "\n    ".join(js)


def cal_scene(day: int, cfg: dict) -> str:
    effect = "double" if day == 24 else cfg["open"]
    x0, y0, w0, h0 = door_box(day)
    cx, cy = x0 + w0 / 2, y0 + h0 / 2
    spark_html, spark_js = sparks(cfg["flair"], random.Random(day * 7))
    zoom = min(560 / w0, 600 / h0)
    cells = []
    for n in LAYOUT:
        x, y, w, h = door_box(n)
        col, pat = door_look(n)
        arch = " arch" if n in ARCH else ""
        pos = f"left:{x}px;top:{y}px;width:{w}px;height:{h}px"
        if n < day:
            # schon geöffnet: Inneres mit dem Icon der Übung und Haken (Dean 2026-12-01)
            cells.append(f'<div class="cell opened{arch}" id="cal-c{n}" style="{pos}"><i class="ico" style="width:{int(min(w, h) * 0.5)}px;height:{int(min(w, h) * 0.5)}px">'
                         f'{icon_svg(PLAN_ICONS[n], ids=False)}</i>{f'<span class="amt" style="font-size:{max(18, int(min(w, h) * 0.2))}px">{PLAN_AMOUNT[n]}</span>' if PLAN_AMOUNT.get(n) else ''}<b class="tick">{CHECK}</b><span class="onum" data-layout-ignore>{n}</span></div>')
            continue
        if n != day:
            cells.append(f'<div class="cell face c-{col} p-{pat}{arch}" id="cal-c{n}" style="{pos}">{front_html(n, w, h, day=day)}</div>')
            continue
        if effect == "double":
            # Doppeltür: jede Hälfte zeigt ihre Hälfte der Zahl, Rückseiten einfarbig
            half = w / 2
            leaves = ""
            for side, origin, shift in (("l", "100% 50%", 0), ("r", "0% 50%", -half)):
                leaves += (f'<div class="leaf" id="cal-leaf-{side}" style="{"left" if side == "l" else "right"}:0;width:{half}px;transform-origin:{"0% 50%" if side == "l" else "100% 50%"}">'
                           f'<div class="face front c-{col} p-{pat}{arch} half-{side}"><div class="halfin" style="left:{shift}px;width:{w}px">{front_html(n, w, h)}</div></div>'
                           f'<div class="face back{arch} half-{side}" style="background:{BACK[col]};transform:rotateY(180deg)"></div></div>')
        else:
            origin, _, _, back_rot = HINGE[effect]
            leaves = (f'<div class="leaf" id="cal-leaf" style="inset:0;transform-origin:{origin}">'
                      f'<div class="face front c-{col} p-{pat}{arch}">{front_html(n, w, h)}</div>'
                      f'<div class="face back{arch}" style="background:{BACK[col]};transform:{back_rot}"></div></div>')
        cells.append(f'<div id="cal-door" class="cell face front c-{col} p-{pat}{arch}" style="{pos}">{front_html(n, w, h)}</div>')
        # Große Tür (Dean 2026-12-01: Kanten beim Öffnen scharf): dieselbe Tür in voller Größe über dem Bild,
        # per CSS zoom gezeichnet statt hochskaliert; sie übernimmt, sobald die Kamera angekommen ist.
        big_door = f"""<div class="cell today{arch}" style="left:0;top:0;width:{w}px;height:{h}px">
        <div class="inside{arch}"><div class="rays" id="cal-rays"></div><div class="glow" id="cal-glow"></div></div>
        <div class="sparks">{spark_html}</div>
        {leaves}
      </div>"""
    eff_js, _ = effect_js(effect, T_OPEN, random.Random(day * 11))
    hat_html = hat_js = ""
    if day == 6:
        hx, hy, hw, _ = door_box(6)
        # Mütze hängt an der Tür und geht mit ihr ab (Dean 2026-12-03); die große Tür bekommt sie an den Deckel
        px, py, pw, ph = hat_pos(hw)
        hat_html = f'<div id="cal-hat" class="niko" style="left:{hx + px:.1f}px;top:{hy + py:.1f}px;width:{pw:.1f}px;height:{ph:.1f}px">{NIKO_HAT}</div>'
        big_hat = f'<div id="cal-hat-big" class="niko" style="left:{px:.1f}px;top:{py:.1f}px;width:{pw:.1f}px;height:{ph:.1f}px">{NIKO_HAT}</div>'
        cut = leaves.rfind("</div>")
        big_door = big_door.replace(leaves, leaves[:cut] + big_hat + leaves[cut:], 1)
        hat_js = f'tl.fromTo("#cal-hat", {{ rotation: 0 }}, {{ rotation: -6, duration: 0.25, yoyo: true, repeat: 3, transformOrigin: "20% 50%", ease: "sine.inOut" }}, {T_OPEN - 2.6:.2f});'
        hat_js += f'tl.set("#cal-hat", {{ opacity: 0 }}, {T_OPEN - 0.08:.2f});'  # große Tür übernimmt, keine doppelte Mütze
    fin_css = FIN_CSS if day >= FIN_FROM_DAY else ""
    # Glanz über die 24 und Funkeln (nur, solange sie im Bild ist)
    fin_js = "" if not (FIN_FROM_DAY <= day < 24) else (
        'tl.fromTo("#cal-c24 .fin-shine", { x: "-120%" }, { x: "260%", duration: 1.1, ease: "sine.inOut" }, 0.35);'
        'tl.fromTo("#cal-c24 .fin-tw", { scale: 0.4, opacity: 0.2 }, { scale: 1, opacity: 1, duration: 0.5, yoyo: true, repeat: 3, stagger: 0.25, ease: "sine.inOut" }, 0.2);')
    # Türchen wackeln nacheinander, von der heutigen Tür nach außen (Welle)
    wave = []
    for n in LAYOUT:
        if n == day:
            continue
        x, y, w, h = door_box(n)
        dist = math.hypot(x + w / 2 - cx, y + h / 2 - cy) / 130
        wave.append(f'tl.fromTo("#cal-c{n}", {{ scale: 1 }}, {{ scale: 1.05, duration: 0.14, yoyo: true, repeat: 1, ease: "sine.out" }}, {0.15 + dist * 0.08:.2f});')
    egg = []
    for at, amp, n, dt in EGG:
        frames = ", ".join(f"{{ rotation: {amp * (1 - k / (n + 1)) * (1 if k % 2 == 0 else -1):.2f}, duration: {dt} }}" for k in range(n))
        egg.append(f'tl.fromTo("#cal-egg", {{ rotation: 0 }}, {{ keyframes: [{frames}, {{ rotation: 0, duration: {dt} }}], immediateRender: false }}, {at});')
    egg_js = "\n    ".join(egg)
    tx, ty = W / 2 - cx, 880 - cy
    gw, gh = GCOLS * UW + (GCOLS - 1) * GAP, GROWS * UH + (GROWS - 1) * GAP
    return f"""<template>
  <style>
    {FONTS}
    #root {{ position: absolute; inset: 0; font-family: 'Manrope'; color: #fff; }}
    #cal-head {{ position: absolute; left: 0; right: 0; top: 300px; text-align: center; }}
    #cal-kicker {{ display: flex; align-items: center; justify-content: center; gap: 14px; font: 700 28px 'Manrope'; letter-spacing: .3em; color: {LIME}; text-transform: uppercase; }}
    #cal-kicker i {{ display: block; width: 22px; height: 22px; color: {GOLD}; }}
    /* Doppeltippen = Like bei TikTok (Dean 2026-12-01): Hinweis, dann zwei Herzen auf dem Türchen */
    #cal-hint {{ margin-top: 16px; font: 500 30px 'Manrope'; letter-spacing: .12em; color: rgba(255,243,220,.72); }}
    #cal-title {{ font: 400 92px/1 'Anton'; letter-spacing: .01em; margin-top: 14px; text-transform: uppercase; }}
    #cal-grid, #cal-egg {{ position: absolute; inset: 0; }}
    #cal-egg {{ transform-origin: 540px {GRID_T + GROWS * (UH + GAP)}px; }}
    /* gemütlicher Adventskalender: Rot, Tannengrün, Creme, Goldrand; Vorderseite verziert mit Zahl */
    .cell {{ position: absolute; }}
    .face {{ border-radius: 10px; border: 2px solid rgba(214,174,86,.75); box-shadow: inset 0 0 0 3px rgba(0,0,0,.12), 0 8px 16px rgba(0,0,0,.5);
      display: flex; align-items: center; justify-content: center; overflow: hidden; }}
    .arch, .face.arch {{ border-radius: 50% 50% 10px 10px / 46px 46px 10px 10px; }}
    .c-red {{ background: linear-gradient(160deg, #a8262f, #7a161d); }}
    .c-green {{ background: linear-gradient(160deg, #2c6e3e, #1a4627); }}
    .c-cream {{ background: linear-gradient(160deg, #f4e8cc, #e0cb9c); }}
    .pat {{ position: absolute; inset: 0; }}
    .p-stripes .pat {{ background: repeating-linear-gradient(45deg, rgba(255,255,255,.09) 0 10px, transparent 10px 22px); }}
    .p-dots .pat {{ background: radial-gradient(circle, rgba(255,255,255,.22) 2px, transparent 2.6px) 0 0 / 18px 18px; }}
    .c-cream.p-dots .pat {{ background: radial-gradient(circle, rgba(168,38,47,.25) 2px, transparent 2.6px) 0 0 / 18px 18px; }}
    .c-cream.p-stripes .pat {{ background: repeating-linear-gradient(45deg, rgba(168,38,47,.12) 0 10px, transparent 10px 22px); }}
    .p-ribbon .pat::before {{ content: ""; position: absolute; left: 20%; top: 0; bottom: 0; width: 12px; margin-left: -6px; background: linear-gradient(90deg, #b8893a, #f1cf7a, #b8893a); }}
    .p-ribbon .pat::after {{ content: ""; position: absolute; top: 24%; left: 0; right: 0; height: 12px; margin-top: -6px; background: linear-gradient(#b8893a, #f1cf7a, #b8893a); }}
    .flake-ico {{ position: absolute; right: 8px; top: 7px; width: 20px; height: 20px; color: rgba(255,255,255,.55); }}
    .c-cream .flake-ico {{ color: rgba(168,38,47,.55); }}
    .face span {{ position: relative; z-index: 2; font-family: 'Anton'; line-height: 1; color: #fff3dc; text-shadow: 0 3px 0 rgba(0,0,0,.28); }}
    .c-cream span {{ color: #9b1c24; text-shadow: 0 2px 0 rgba(255,255,255,.5); }}
    {fin_css}
    .cell.today {{ perspective: 800px; }}
    .inside {{ position: absolute; inset: 0; overflow: hidden; border-radius: 10px; background: {LIGHTS[cfg.get("light", "warm")][0]}; }}
    .opened {{ border-radius: 10px; border: 2px solid rgba(214,174,86,.45); background: radial-gradient(circle at 50% 42%, #3d2614 0, #1b100a 70%);
      box-shadow: inset 0 8px 18px rgba(0,0,0,.75); display: flex; align-items: center; justify-content: center; overflow: hidden; }}
    .opened {{ flex-direction: column; gap: 2px; }}
    .opened .ico {{ display: block; color: #e3d8c2; }}  /* deckend wie in der App (Dean 2026-12-03: halbdurchsichtig sah komisch aus) */
    .opened .amt {{ font-family: 'Anton'; line-height: 1; color: {LIME}; text-shadow: 0 0 8px rgba(204,255,0,.45); }}
    .opened .tick {{ position: absolute; right: 6px; top: 6px; width: 20px; height: 20px; color: {LIME}; filter: drop-shadow(0 0 4px rgba(204,255,0,.7)); }}
    .opened .onum {{ position: absolute; left: 8px; top: 5px; font: 400 18px 'Anton'; color: rgba(255,243,220,.45); }}
    .inside.arch {{ border-radius: 50% 50% 10px 10px / 46px 46px 10px 10px; }}
    .rays {{ position: absolute; left: 50%; top: 55%; width: 520px; height: 520px; margin: -260px 0 0 -260px;
      background: repeating-conic-gradient(rgba(255,255,255,.55) 0 8deg, transparent 8deg 22deg); border-radius: 50%; opacity: 0; }}
    .glow {{ position: absolute; inset: 0; background: radial-gradient(circle at 50% 55%, #fff 0, rgba(255,255,255,0) 60%); opacity: 0; }}
    .sparks {{ position: absolute; left: 50%; top: 50%; z-index: 4; }}
    .spark {{ position: absolute; left: 0; top: 0; display: block; opacity: 0; }}
    .leaf {{ position: absolute; top: 0; bottom: 0; transform-style: preserve-3d; z-index: 3; }}
    .leaf .face {{ position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; }}
    .leaf .face.back {{ box-shadow: inset 0 0 0 3px rgba(0,0,0,.15); }}
    .half-l {{ border-top-right-radius: 0 !important; border-bottom-right-radius: 0 !important; border-right-width: 1px; }}
    .half-r {{ border-top-left-radius: 0 !important; border-bottom-left-radius: 0 !important; border-left-width: 1px; }}
    .halfin {{ position: absolute; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; }}
    #cal-door, #cal-big .front {{ box-shadow: 0 0 0 3px {LIME}, 0 0 26px rgba(204,255,0,.55), 0 8px 16px rgba(0,0,0,.5); }}
    #cal-shine {{ position: absolute; left: {GRID_L}px; top: {GRID_T}px; width: {gw}px; height: {gh}px; overflow: hidden; pointer-events: none; }}
    #cal-shine i {{ position: absolute; top: -50%; left: -70%; width: 30%; height: 200%; transform: rotate(20deg);
      background: linear-gradient(90deg, transparent, rgba(255,255,255,.10), transparent); display: block; }}
    #cal-big {{ position: absolute; opacity: 0; }}
    .niko {{ position: absolute; z-index: 6; }}
    #cal-flash {{ position: absolute; inset: 0; background: {LIGHTS[cfg.get("light", "warm")][1]}; opacity: 0; }}
  </style>
  <div id="root" data-composition-id="cal" data-width="{W}" data-height="{H}">
    <div id="cal-egg" data-layout-allow-overflow data-layout-allow-safe-zone><div id="cal-grid" data-layout-allow-overflow data-layout-allow-safe-zone>
      {"".join(cells)}
      <div id="cal-shine" data-layout-ignore><i id="cal-shine-bar"></i></div>
      {hat_html}
    </div></div>
    <div id="cal-head">
      <div id="cal-kicker"><i>{STAR}</i>Fitness advent challenge<i>{STAR}</i></div>
      <div id="cal-title">Door {day} of 24</div>
      <div id="cal-hint">double tap to open</div>
    </div>
    <div id="cal-big" style="left:{W / 2 - w0 * zoom / 2:.1f}px;top:{880 - h0 * zoom / 2:.1f}px;width:{w0 * zoom:.1f}px;height:{h0 * zoom:.1f}px">
      <div style="zoom:{zoom:.4f};width:{w0}px;height:{h0}px;position:relative">{big_door}</div>
    </div>
    <div id="cal-flash"></div>
  </div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
    // Lichtschimmer über den Kalender, Türchen wackeln als Welle, das heutige klopft
    tl.fromTo("#cal-shine-bar", {{ x: 0 }}, {{ x: 1300, duration: 1.1, ease: "power1.inOut" }}, 0.1);
    {fin_js}
    {hat_js}
    {egg_js}
    tl.fromTo("#cal-door", {{ rotation: 0, scale: 1 }}, {{ keyframes: [{{ rotation: -4, scale: 1.08, duration: 0.08 }}, {{ rotation: 4, duration: 0.08 }},
      {{ rotation: -3, duration: 0.08 }}, {{ rotation: 0, scale: 1, duration: 0.12 }}] }}, {EGG[-1][0] + 0.15});
    // Kamera fährt auf das Türchen
    tl.fromTo("#cal-hint", {{ opacity: 0.55 }}, {{ opacity: 1, duration: 0.6, yoyo: true, repeat: 2, ease: "sine.inOut" }}, 0.2);
    tl.fromTo("#cal-head", {{ opacity: 1, y: 0 }}, {{ opacity: 0, y: -40, duration: 0.3, ease: "power2.in" }}, {T_OPEN - 1.25});
    tl.fromTo("#cal-grid", {{ x: 0, y: 0, scale: 1 }},
      {{ x: {tx}, y: {ty}, scale: {zoom:.3f}, transformOrigin: "{cx}px {cy}px", duration: 0.95, ease: "power3.inOut" }}, {T_OPEN - 1.05});
    // Öffnen ({effect}), dann {cfg["flair"]}
    {eff_js}
    {spark_js}
    tl.fromTo("#cal-rays", {{ opacity: 0, rotation: 0, scale: 0.6 }}, {{ opacity: 1, rotation: 40, scale: 1.25, duration: 1.3, ease: "power2.out" }}, {T_OPEN + 0.05});
    tl.fromTo("#cal-glow", {{ opacity: 0 }}, {{ opacity: 0.9, duration: 0.9, ease: "power2.in" }}, {T_OPEN + 0.3});
    // Übergang (Dean 2026-12-01: nicht abschneiden): Kamera fliegt durch das offene Türchen ins Licht
    // Tausch: große, scharfe Tür übernimmt (deckt die kleine exakt ab)
    tl.fromTo("#cal-big", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.01 }}, {T_OPEN - 0.08});
    tl.fromTo("#cal-big", {{ scale: 1 }}, {{ scale: 5, transformOrigin: "50% 50%", duration: 0.75, ease: "power2.in", immediateRender: false }}, {T_CAL - 0.75});
    tl.fromTo("#cal-grid", {{ x: {tx}, y: {ty}, scale: {zoom:.3f} }},
      {{ scale: {zoom * 5:.3f}, transformOrigin: "{cx}px {cy}px", duration: 0.75, ease: "power2.in", immediateRender: false }}, {T_CAL - 0.75});
    tl.fromTo("#cal-flash", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.42, ease: "sine.inOut" }}, {T_CAL - 0.56});
    window.__timelines["cal"] = tl;
  </script>
</template>
"""


def task_scene(day: int, cfg: dict) -> str:
    num, word, line, icon = cfg["num"], cfg["word"], cfg["line"], cfg["icon"]
    count = f"""
    const counter = {{ v: 0 }};
    tl.fromTo(counter, {{ v: 0 }}, {{ v: {num}, duration: 1.1, ease: "power2.out",
      onUpdate: () => {{ document.querySelector("#task-num").textContent = Math.round(counter.v); }} }}, 0.45);""" if num.isdigit() and int(num) > 1 else ""  # bei "1" nicht von 0 hochzählen
    if icon == "pushup":
        # Körper dreht sich um die Fußspitzen (3.5|21), die Hand bleibt am Boden, die Schulter geht mit
        fig = """tl.fromTo("#task-body", { rotation: 0 }, { rotation: 12, svgOrigin: "3.5 21", duration: 0.32, yoyo: true, repeat: 7, ease: "sine.inOut" }, 0.9);
    tl.fromTo("#task-arm", { attr: { x1: 21.5, y1: 14.6 } }, { attr: { x1: 22.4, y1: 18.5 }, duration: 0.32, yoyo: true, repeat: 7, ease: "sine.inOut" }, 0.9);"""
    elif icon == "pullup":
        # Klimmzug: Hände bleiben an der Stange, Ellbogen beugen sich, Körper zieht hoch
        up = "0.32, yoyo: true, repeat: 7, ease: \"sine.inOut\""
        fig = "\n    ".join([
            f'tl.fromTo("#pu-arms", {{ attr: {{ points: "8.8,2.7 12.4,12 16,13.5 19.6,12 23.2,2.7" }} }}, {{ attr: {{ points: "8.8,2.7 10.8,8.6 16,10.5 21.2,8.6 23.2,2.7" }}, duration: {up} }}, 0.9);',
            f'tl.fromTo("#pu-head", {{ attr: {{ cy: 8.4 }} }}, {{ attr: {{ cy: 5.4 }}, duration: {up} }}, 0.9);',
            f'tl.fromTo("#pu-torso", {{ attr: {{ y1: 13.5, y2: 20.5 }} }}, {{ attr: {{ y1: 10.5, y2: 17.5 }}, duration: {up} }}, 0.9);',
            f'tl.fromTo("#pu-leg1", {{ attr: {{ points: "16,20.5 13,27.5" }} }}, {{ attr: {{ points: "16,17.5 13,24.5" }}, duration: {up} }}, 0.9);',
            f'tl.fromTo("#pu-leg2", {{ attr: {{ points: "16,20.5 19,27.5" }} }}, {{ attr: {{ points: "16,17.5 19,24.5" }}, duration: {up} }}, 0.9);'])
    else:
        fig = """tl.fromTo("#task-fig-in", { y: 0, scaleY: 1 }, { y: 10, scaleY: 0.94, transformOrigin: "50% 100%", duration: 0.32, yoyo: true, repeat: 7, ease: "sine.inOut" }, 0.9);"""
    baubles = ""
    for side, x, length, col in (("l", 150, 210, RED), ("r", 930, 150, LIME), ("l2", 260, 120, GOLD)):
        baubles += (f'<div class="hang" id="task-hang-{side}" style="left:{x}px"><i class="str" style="height:{length}px"></i>'
                    f'<i class="orn" style="background: radial-gradient(circle at 32% 28%, #fff 0, {col} 35%, #1a1a1a 110%); box-shadow: 0 0 22px {col}88"></i></div>')
    return f"""<template>
  <style>
    {FONTS}
    #root {{ position: absolute; inset: 0; color: #fff; font-family: 'Manrope'; }}
    #task-bg {{ position: absolute; inset: 0; background: radial-gradient(circle at 50% 46%, rgba(204,255,0,.20) 0, rgba(204,255,0,0) 52%); }}
    #task-flash {{ position: absolute; inset: 0; background: {LIGHTS[cfg.get("light", "warm")][1]}; }}
    .t-center {{ position: absolute; left: 0; right: 0; text-align: center; }}
    #task-kicker {{ top: 330px; display: flex; align-items: center; justify-content: center; gap: 14px; font: 700 28px 'Manrope'; letter-spacing: .42em; color: {LIME}; text-transform: uppercase; }}
    #task-kicker i {{ display: block; width: 22px; height: 22px; color: {GOLD}; }}
    #task-fig {{ position: absolute; left: 50%; top: 385px; width: 180px; height: 180px; margin-left: -90px; color: #fff; }}
    #task-fig-in {{ width: 100%; height: 100%; }}
    #task-num {{ top: 590px; font: 400 440px/1 'Anton'; color: {LIME}; text-shadow: 0 0 40px rgba(204,255,0,.55); }}
    #task-word {{ top: 1040px; font: 400 128px/1 'Anton'; letter-spacing: .01em; }}
    #task-line {{ top: 1190px; font: 500 34px 'Manrope'; color: #b5b5b5; }}
    .hang {{ position: absolute; top: 0; width: 60px; margin-left: -30px; transform-origin: 50% 0; }}
    .hang .str {{ display: block; width: 2px; margin: 0 auto; background: linear-gradient(#666, #999); }}
    .hang .orn {{ display: block; width: 60px; height: 60px; border-radius: 50%; position: relative; }}
    .hang .orn::before {{ content: ""; position: absolute; left: 50%; top: -8px; width: 16px; height: 10px; margin-left: -8px; border-radius: 2px; background: linear-gradient(90deg, #8a6a1e, {GOLD}, #8a6a1e); }}
  </style>
  <div id="root" data-composition-id="task" data-width="{W}" data-height="{H}">
    <div id="task-bg"></div>
    <div id="task-hangs" data-layout-ignore data-layout-allow-safe-zone>{baubles}</div>
    <div id="task-kicker" class="t-center"><i>{STAR}</i>Door {day} · Dec {day}<i>{STAR}</i></div>
    <div id="task-fig"><div id="task-fig-in">{icon_svg(icon, ids=True)}</div></div>
    <div id="task-num" class="t-center">{num}</div>
    <div id="task-word" class="t-center">{word}</div>
    <div id="task-line" class="t-center">{line}</div>
    <div id="task-flash"></div>
  </div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
    tl.fromTo("#task-flash", {{ opacity: 1, scale: 1 }}, {{ opacity: 0, scale: 1.15, duration: 0.6, ease: "power2.out" }}, 0);
    tl.fromTo("#task-hang-l", {{ rotation: 7 }}, {{ rotation: -7, duration: 0.95, yoyo: true, repeat: 3, ease: "sine.inOut" }}, 0);
    tl.fromTo("#task-hang-r", {{ rotation: -6 }}, {{ rotation: 6, duration: 1.1, yoyo: true, repeat: 2, ease: "sine.inOut" }}, 0);
    tl.fromTo("#task-hang-l2", {{ rotation: -5 }}, {{ rotation: 5, duration: 0.8, yoyo: true, repeat: 4, ease: "sine.inOut" }}, 0);
    tl.fromTo("#task-kicker", {{ opacity: 0, y: 20 }}, {{ opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }}, 0.2);
    tl.fromTo("#task-num", {{ opacity: 0, scale: 0.25 }}, {{ opacity: 1, scale: 1, duration: 0.55, ease: "back.out(1.5)" }}, 0.12);{count}
    tl.fromTo("#task-num", {{ scale: 1 }}, {{ scale: 1.12, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.out", immediateRender: false }}, 1.55);
    tl.fromTo("#task-word", {{ opacity: 0, y: 80, skewX: -8 }}, {{ opacity: 1, y: 0, skewX: 0, duration: 0.4, ease: "power4.out" }}, 1.6);
    tl.fromTo("#task-fig", {{ opacity: 0, y: 20 }}, {{ opacity: 1, y: 0, duration: 0.35, ease: "power2.out" }}, 0.5);
    {fig}
    tl.fromTo("#task-line", {{ opacity: 0, y: 16 }}, {{ opacity: 1, y: 0, duration: 0.4, ease: "power2.out" }}, 1.8);
    window.__timelines["task"] = tl;
  </script>
</template>
"""


def outro_scene(day: int) -> str:
    dots = "".join(f'<i class="{"on" if i < day else ""}"></i>' for i in range(24))
    return f"""<template>
  <style>
    {FONTS}
    #root {{ position: absolute; inset: 0; color: #fff; font-family: 'Manrope'; }}
    .o-center {{ position: absolute; left: 0; right: 0; text-align: center; }}
    #out-q {{ top: 380px; font: 400 104px/1.02 'Anton'; text-transform: uppercase; }}
    #out-q b {{ color: {LIME}; font-weight: 400; }}
    #out-dots {{ top: 740px; display: flex; justify-content: center; gap: 10px; }}
    #out-dots i {{ width: 18px; height: 18px; border: 2px solid #333; display: block; position: relative; }}
    #out-dots i.on {{ background: {LIME}; border-color: {LIME}; box-shadow: 0 0 12px rgba(204,255,0,.8); }}
    #out-count {{ top: 776px; font: 700 28px 'Manrope'; letter-spacing: .3em; color: #8a8a8a; }}
    #out-brand {{ top: 920px; display: flex; align-items: center; justify-content: center; gap: 18px; }}
    #out-bolt {{ width: 70px; height: 70px; }}
    #out-name {{ font: 400 60px/1 'Anton'; letter-spacing: .01em; }}
    #out-url {{ top: 1015px; font: 700 40px 'Manrope'; color: {LIME}; }}
    #out-tag {{ top: 1085px; font: 700 34px 'Manrope'; color: #fff3dc; }}
    #out-free {{ top: 1140px; font: 500 28px 'Manrope'; color: #8f8f8f; }}
  </style>
  <div id="root" data-composition-id="outro" data-width="{W}" data-height="{H}">
    <div id="out-q" class="o-center">Who's in?<br/><b>Track it</b><br/>with your crew</div>
    <div id="out-dots" class="o-center">{dots}</div>
    <div id="out-count" class="o-center">{day} / 24</div>
    <div id="out-brand" class="o-center"><div id="out-bolt">{BOLT}</div><div id="out-name">WEEK<span style="color:{LIME}">UP</span></div></div>
    <div id="out-url" class="o-center">weekup.fit</div>
    <div id="out-tag" class="o-center">{"Merry Christmas, crew!" if day == 24 else f"See you tomorrow for door {day + 1}!"}</div>
    <div id="out-free" class="o-center">Free · no ads</div>
  </div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
    tl.fromTo("#out-q", {{ opacity: 0, y: 60 }}, {{ opacity: 1, y: 0, duration: 0.45, ease: "power4.out" }}, 0.05);
    tl.fromTo("#out-dots i", {{ opacity: 0, scale: 0.4 }}, {{ opacity: 1, scale: 1, duration: 0.25, stagger: 0.012, ease: "back.out(2)" }}, 0.25);
    tl.fromTo("#out-count", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.3 }}, 0.4);
    tl.fromTo("#out-brand", {{ opacity: 0, scale: 0.85 }}, {{ opacity: 1, scale: 1, duration: 0.4, ease: "back.out(1.7)" }}, 0.5);
    tl.fromTo("#out-url", {{ opacity: 0, y: 14 }}, {{ opacity: 1, y: 0, duration: 0.35, ease: "power2.out" }}, 0.6);
    tl.fromTo("#out-tag", {{ opacity: 0, y: 10 }}, {{ opacity: 1, y: 0, duration: 0.4, ease: "power2.out" }}, 0.75);
    tl.fromTo("#out-free", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.35 }}, 0.9);
    window.__timelines["outro"] = tl;
  </script>
</template>
"""


SOUNDS = {"door-open": ("door-open.wav", 0.32), "door-whoosh": ("door-whoosh.wav", 0.7),
          "door-whoosh-soft": ("door-whoosh-soft.wav", 0.9), "door-chime": ("door-chime.wav", 1.6), "door-cardboard": ("door-cardboard.wav", 0.65), "sparkle": ("sparkle.wav", 0.13), "shatter": ("shatter.wav", 0.13),
          "whoosh": ("whoosh.wav", 0.39), "land": ("land.wav", 0.29), "tick": ("tick.wav", 0.04), "tick2": ("tick2.wav", 0.02),
          **{f"rustle{i}": (f"rustle-{i}.wav", round((n + 1) * dt, 2)) for i, (_, _, n, dt) in enumerate(EGG)}, "outro": ("outro.wav", 0.56)}


SCENES = ["trees", "reindeer", "gifts"]


def tree_svg(x, h, z, rnd):
    w = h * 0.62
    lights = "".join(f'<circle cx="{rnd.uniform(-w * .3, w * .3):.0f}" cy="{rnd.uniform(h * .3, h * .85):.0f}" r="4" fill="{rnd.choice([LIME, RED, GOLD])}"/>' for _ in range(5))
    return (f'<svg class="tree" style="left:{x - w / 2:.0f}px;bottom:70px;width:{w:.0f}px;height:{h + 20:.0f}px;z-index:{z}" viewBox="{-w / 2:.0f} -20 {w:.0f} {h + 20:.0f}">'
            f'<path d="M0,0 L{w * .32:.0f},{h * .38:.0f} L{w * .18:.0f},{h * .38:.0f} L{w * .44:.0f},{h * .7:.0f} L{w * .26:.0f},{h * .7:.0f} L{w * .5:.0f},{h:.0f} '
            f'L{-w * .5:.0f},{h:.0f} L{-w * .26:.0f},{h * .7:.0f} L{-w * .44:.0f},{h * .7:.0f} L{-w * .18:.0f},{h * .38:.0f} L{-w * .32:.0f},{h * .38:.0f} Z" fill="#11301b"/>'
            f'{lights}<path transform="translate(0,-8) scale(.7)" fill="{LIME}" d="M0,-14 L4,-4 L14,-4 L6,3 L9,13 L0,7 L-9,13 L-6,3 L-14,-4 L-4,-4 Z"/></svg>')


def reindeer_svg(i, x, scale, flip, red_nose):
    w, h = 170 * scale, 160 * scale
    tf = ' transform="translate(170,0) scale(-1,1)"' if flip else ""
    nose = RED if red_nose else "#24160d"
    return (f'<svg class="tree" id="rd{i}" style="left:{x - w / 2:.0f}px;bottom:66px;width:{w:.0f}px;height:{h:.0f}px;z-index:1" viewBox="0 0 170 160"><g{tf}>'
            '<g stroke="#6a4528" stroke-width="8" stroke-linecap="round"><line x1="40" y1="98" x2="36" y2="152"/><line x1="54" y1="100" x2="58" y2="152"/>'
            '<line x1="92" y1="100" x2="96" y2="152"/><line x1="104" y1="98" x2="112" y2="152"/></g>'
            '<g fill="#6a4528"><ellipse cx="72" cy="86" rx="48" ry="22"/><path d="M102 74 L120 36 L136 42 L122 88 Z"/>'
            '<ellipse cx="136" cy="40" rx="17" ry="10" transform="rotate(16 136 40)"/><path d="M124 32 l-9 -4 l7 9 z"/></g>'
            '<ellipse cx="25" cy="80" rx="7" ry="5" fill="#e9dcc5"/>'
            '<g stroke="#a8804f" stroke-width="4" fill="none" stroke-linecap="round"><path d="M128 30 C124 18 118 11 108 5 M120 16 L111 19"/>'
            '<path d="M140 30 C145 17 152 11 162 7 M150 16 L159 21"/></g>'
            f'<path d="M106 70 L124 78" stroke="{RED}" stroke-width="5" stroke-linecap="round"/><circle cx="115" cy="80" r="4.5" fill="{GOLD}"/>'
            f'<circle cx="151" cy="45" r="5" fill="{nose}"/></g></svg>')


def gifts_svg(x, scale, flip):
    w, h = 200 * scale, 200 * scale
    tf = ' transform="translate(200,0) scale(-1,1)"' if flip else ""
    def box(bx, by, bw, bh, col, rib):
        return (f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" rx="5" fill="{col}"/>'
                f'<rect x="{bx + bw / 2 - 5}" y="{by}" width="10" height="{bh}" fill="{rib}"/><rect x="{bx}" y="{by + bh * .4}" width="{bw}" height="10" fill="{rib}"/>'
                f'<ellipse cx="{bx + bw / 2 - 11}" cy="{by - 5}" rx="12" ry="7" fill="none" stroke="{rib}" stroke-width="5"/>'
                f'<ellipse cx="{bx + bw / 2 + 11}" cy="{by - 5}" rx="12" ry="7" fill="none" stroke="{rib}" stroke-width="5"/>')
    return (f'<svg class="tree" style="left:{x - w / 2:.0f}px;bottom:66px;width:{w:.0f}px;height:{h:.0f}px;z-index:1" viewBox="0 0 200 200"><g{tf}>'
            + box(8, 112, 104, 84, "#a8262f", GOLD) + box(118, 136, 76, 60, "#1f5c34", "#e8d5a8") + box(34, 52, 66, 54, "#efe2c4", RED)
            + '</g></svg>')


def boot_svg(x, scale, flip, fill):
    """Nikolausstiefel (rot, weißer Pelz), gefüllt mit Zuckerstange/Geschenk/Stern."""
    w, h = 150 * scale, 190 * scale
    tf = ' transform="translate(150,0) scale(-1,1)"' if flip else ""
    stuff = {"cane": f'<path d="M70 70 L70 18 C70 4 50 4 50 16" fill="none" stroke="#f4efe6" stroke-width="10" stroke-linecap="round"/><path d="M70 70 L70 18 C70 4 50 4 50 16" fill="none" stroke="{RED}" stroke-width="10" stroke-dasharray="8 10"/>',
             "gift": f'<rect x="44" y="34" width="44" height="34" rx="4" fill="#1f5c34"/><rect x="62" y="34" width="8" height="34" fill="{GOLD}"/><rect x="44" y="46" width="44" height="7" fill="{GOLD}"/>',
             "star": f'<g transform="translate(46 14) scale(1.6)" fill="{GOLD}">{STAR[STAR.index("<path"):STAR.index("</svg>")]}</g>'}[fill]
    return (f'<svg class="tree" style="left:{x - w / 2:.0f}px;bottom:66px;width:{w:.0f}px;height:{h:.0f}px;z-index:2" viewBox="0 0 150 190"><g{tf}>'
            + stuff
            + '<path d="M40 74 L100 74 L100 140 C100 150 106 154 118 156 C136 159 144 166 144 176 L144 182 L40 182 Z" fill="#b8202a"/>'
            + '<path d="M40 150 L40 182 L144 182 L144 176 C144 172 142 168 138 166 L40 166 Z" fill="#2a1410" opacity=".85"/>'
            + '<rect x="32" y="62" width="76" height="22" rx="11" fill="#f6f1ea"/></g></svg>')


def cane_svg(x, h, flip):
    w = h * 0.32
    tf = ' transform="translate(60,0) scale(-1,1)"' if flip else ""
    return (f'<svg class="tree" style="left:{x - w / 2:.0f}px;bottom:70px;width:{w:.0f}px;height:{h:.0f}px;z-index:2" viewBox="0 0 60 190"><g{tf}>'
            '<path d="M40 186 L40 48 C40 16 10 16 10 42" fill="none" stroke="#f4efe6" stroke-width="13" stroke-linecap="round"/>'
            f'<path d="M40 186 L40 48 C40 16 10 16 10 42" fill="none" stroke="{RED}" stroke-width="13" stroke-dasharray="11 13"/></g></svg>')


def scene_html(scene, rnd):
    """Deko auf der Schneewehe unten (außerhalb der Fläche, die TikTok freihält). Rückgabe: (html, tweens)."""
    if scene == "reindeer":
        parts = [tree_svg(40, 240, 0, rnd), tree_svg(1000, 260, 0, rnd),
                 reindeer_svg(0, 270, 1.15, False, True), reindeer_svg(1, 520, 0.95, False, False), reindeer_svg(2, 790, 1.05, True, False)]
        js = [f'tl.fromTo("#rd{i}", {{ rotation: -1.5 }}, {{ rotation: 1.5, transformOrigin: "50% 100%", duration: {1.1 + i * 0.2:.1f}, yoyo: true, repeat: {int(TOTAL / (1.1 + i * 0.2))}, ease: "sine.inOut" }}, {i * 0.3:.1f});'
              for i in range(3)]
        return "".join(parts), js
    if scene == "nikolaus":
        parts = [tree_svg(40, 250, 0, rnd), tree_svg(1000, 260, 0, rnd),
                 boot_svg(300, 1.1, False, "cane"), boot_svg(540, 1.25, False, "gift"), boot_svg(780, 1.1, True, "star"),
                 gifts_svg(165, 0.6, False), gifts_svg(915, 0.6, True)]
        js = [f'tl.fromTo("#root .tree:nth-of-type({i})", {{ rotation: -1.2 }}, {{ rotation: 1.2, transformOrigin: "50% 100%", duration: 1.3, yoyo: true, repeat: {int(TOTAL / 1.3)}, ease: "sine.inOut" }}, {i * 0.25:.2f});'
              for i in (3, 4, 5)]
        return "".join(parts), js
    if scene == "gifts":
        parts = [tree_svg(40, 250, 0, rnd), tree_svg(990, 270, 0, rnd), gifts_svg(240, 1.05, False), gifts_svg(820, 0.95, True),
                 cane_svg(420, 170, False), cane_svg(650, 150, True)]
        return "".join(parts), []
    parts = [tree_svg(x, h, z, rnd) for x, h, z in ((40, 250, 0), (175, 170, 1), (830, 200, 1), (975, 290, 0), (300, 120, 2), (720, 130, 2))]
    return "".join(parts), []


def index(day: int, cfg: dict) -> str:
    rnd = random.Random(day)
    flakes, tweens = [], []
    for i in range(70):
        x = rnd.randint(10, W - 10)
        s = rnd.choice([5, 6, 8, 10, 12, 14])
        d = rnd.uniform(5.5, 9.5)
        y0 = rnd.uniform(-H, 0)
        flakes.append(f'<i id="sn{i}" class="flake" style="left:{x}px;width:{s}px;height:{s}px;opacity:{rnd.uniform(.4, .9):.2f};box-shadow:0 0 6px rgba(255,255,255,.6)"></i>')
        tweens.append(f'tl.fromTo("#sn{i}", {{ y: {y0:.0f}, x: 0 }}, {{ y: {y0 + H * TOTAL / d:.0f}, x: {rnd.uniform(-40, 40):.0f}, duration: {TOTAL}, ease: "none" }}, 0);')
    # Lichterkette oben (durchhängender Draht), Birnen glimmen versetzt
    bulbs, wire = [], []
    n = 13
    for i in range(n + 1):
        x = -20 + i * (W + 40) / n
        y = 120 + 75 * (1 - ((x - W / 2) / (W / 2)) ** 2)
        wire.append(f"{x:.0f},{y:.0f}")
        if i == 0 or i == n:
            continue
        col = [LIME, RED, "#FFE9A8", GOLD][i % 4]
        bulbs.append(f'<i class="bulb" id="bl{i}" style="left:{x - 9:.0f}px;top:{y + 2:.0f}px;background:{col};box-shadow:0 0 18px 4px {col}aa"></i>')
        p = rnd.uniform(0.5, 0.9)
        tweens.append(f'tl.fromTo("#bl{i}", {{ opacity: 1 }}, {{ opacity: 0.35, duration: {p:.2f}, yoyo: true, repeat: {int(TOTAL / p)}, ease: "sine.inOut" }}, {rnd.uniform(0, 0.5):.2f});')
    # Szene auf der Schneewehe, je Tag etwas anders (Dean 2026-12-01: Tannen, Rentiere, Geschenke …)
    trees, scene_js = scene_html(cfg.get("scene") or SCENES[(day - 1) % len(SCENES)], rnd)
    tweens.extend(scene_js)
    t1, t2 = T_CAL, T_CAL + T_TASK
    _, eff_sounds = effect_js("double" if day == 24 else cfg["open"], T_OPEN, random.Random(0))
    cues = [(name, T_OPEN + dt, vol) for name, dt, vol in eff_sounds]
    # leises Rappeln bei jedem Wackel-Stoß
    for i, (at, amp, n, dt) in enumerate(EGG):
        cues.append((f"rustle{i}", at, 0.55 + 0.15 * i))
    cues += [("whoosh", t1 - 0.2, 0.9), ("land", t1 + 1.55, 1.0), ("outro", t2 + 0.5, 0.9)]
    # Ticks genau dann, wenn die hochzählende Zahl eine Stufe erreicht (Zählen: 0.45 s + 1.1 s, power2.out)
    if cfg["num"].isdigit() and int(cfg["num"]) > 1:
        total = float(cfg["num"])
        step = max(1, round(total / 6))
        k = step
        while k < total:
            u = 1 - math.sqrt(1 - k / total)
            cues.append(("tick" if (k // step) % 2 else "tick2", t1 + 0.45 + 1.1 * u, 0.55))
            k += step
    audio = []
    for i, (name, at, vol) in enumerate(cues):
        f, dur = SOUNDS[name]
        audio.append(f'<audio id="sfx-{i}-{name}" class="clip" src="assets/audio/{f}" data-start="{at:.2f}" data-duration="{dur}" data-track-index="{5 if name.startswith('door') else 3 + i % 2}" data-volume="{vol}"></audio>')
    return f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={H}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: {W}px; height: {H}px; overflow: hidden; background: #0A0A0A; }}
      #root {{ width: 100%; height: 100%; position: relative; }}
      #bg {{ position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 32%, #2e1709 0, #150b06 45%, #0A0A0A 78%), #0A0A0A; }}
      #deco {{ position: absolute; inset: 0; z-index: 5; pointer-events: none; overflow: hidden; }}
      .flake {{ position: absolute; top: 0; border-radius: 50%; background: #fff; display: block; }}
      .bulb {{ position: absolute; width: 18px; height: 26px; border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%; display: block; }}
      .bulb::before {{ content: ""; position: absolute; left: 4px; top: -6px; width: 10px; height: 8px; border-radius: 2px; background: #3a3a3a; }}
      .tree {{ position: absolute; }}
      #drift {{ position: absolute; left: -40px; right: -40px; bottom: -30px; height: 170px; }}
    </style>
  </head>
  <body>
    <!-- Advent Tag {day}: erzeugt mit make_day.py, Änderungen dort machen -->
    <div id="root" data-composition-id="main" data-start="0" data-duration="{TOTAL}" data-width="{W}" data-height="{H}">
      <div id="bg"></div>
      <div id="cal" data-composition-id="cal" data-composition-src="compositions/cal.html" data-start="0" data-duration="{T_CAL}"
        data-track-index="1" data-track-kind="graphics" data-width="{W}" data-height="{H}"></div>
      <div id="task" data-composition-id="task" data-composition-src="compositions/task.html" data-start="{t1}" data-duration="{T_TASK}"
        data-track-index="1" data-track-kind="graphics" data-width="{W}" data-height="{H}"></div>
      <div id="outro" data-composition-id="outro" data-composition-src="compositions/outro.html" data-start="{t2}" data-duration="{T_OUT}"
        data-track-index="1" data-track-kind="graphics" data-width="{W}" data-height="{H}"></div>
      <div id="deco" data-layout-ignore>
        {"".join(flakes)}
        {trees}
        <svg id="drift" viewBox="0 0 1160 170" preserveAspectRatio="none"><path d="M0,90 C140,40 260,110 400,70 C540,30 640,100 780,64 C900,34 1020,90 1160,58 L1160,170 L0,170 Z" fill="#e9eef2" opacity=".9"/>
          <path d="M0,118 C180,84 320,140 520,104 C700,74 860,130 1160,96 L1160,170 L0,170 Z" fill="#ffffff"/></svg>
        <svg style="position:absolute;left:0;top:0" width="{W}" height="300"><polyline points="{" ".join(wire)}" fill="none" stroke="#2a2a2a" stroke-width="3"/></svg>
        {"".join(bulbs)}
      </div>
      {chr(10).join("      " + a for a in audio).strip()}
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
      {chr(10).join("      " + t for t in tweens).strip()}
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
"""


def main():
    day = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    cfg = DAYS[day]
    (ROOT / "compositions").mkdir(exist_ok=True)
    (ROOT / "compositions" / "cal.html").write_text(cal_scene(day, cfg), encoding="utf-8")
    (ROOT / "compositions" / "task.html").write_text(task_scene(day, cfg), encoding="utf-8")
    (ROOT / "compositions" / "outro.html").write_text(outro_scene(day), encoding="utf-8")
    (ROOT / "index.html").write_text(index(day, cfg), encoding="utf-8")
    print("Tag", day, "geschrieben")


if __name__ == "__main__":
    main()
