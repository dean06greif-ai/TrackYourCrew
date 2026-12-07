"""Gesichter als Bilder (Dean 2026-12-06: Augen waren als Flächen nicht sauber gefüllt).

  python promo/repninja/gesichter.py

Schreibt gesichter/<name>.png: schwarze Formen auf durchsichtigem Grund, das Bild deckt genau den Kopf von vorn ab
(Mitte = Kopfmitte, Rand = Kopfrand). Die Figur legt das Bild von vorn auf die Kugel. Jede PNG in gesichter/ wird
beim Bauen der Figur (mach_clip.py --figur) zu einem wählbaren Gesicht ("augen": "<name>" in der Clip-Beschreibung),
also können hier auch von Hand gezeichnete Gesichter liegen.
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent / "gesichter"
N, SS = 1024, 4          # Bildgröße, Überabtastung für glatte Kanten
ABSTAND, GROESSE, HOEHE = 0.33, 1.35, -0.16   # Augenmitte seitlich, Größe, Höhe (Einheit Kopfradius)


def eye(kind):
    """Rechtes Auge als Punktliste (x nach außen, z hoch), Einheit Kopfradius; das linke ist gespiegelt."""
    t = [i / 16 for i in range(17)]
    if kind == "boese":      # obere Kante gerade und nach innen abfallend, unten runder Bogen
        inner, outer = (-0.16, -0.03), (0.24, 0.13)
        return [inner, outer] + [(outer[0] + (inner[0] - outer[0]) * u,
                                  outer[1] + (inner[1] - outer[1]) * u - 0.20 * math.sin(math.pi * u) ** 0.8) for u in t[1:-1]]
    if kind == "zu":         # schmaler Bogen nach unten
        top = [(-0.26 + 0.52 * u, -0.04 * math.sin(math.pi * u)) for u in t]
        return top + [(x, z - 0.045) for x, z in reversed(top)]
    if kind == "froh":       # Bogen nach oben
        top = [(-0.26 + 0.52 * u, 0.10 * math.sin(math.pi * u)) for u in t]
        return top + [(x, z - 0.055) for x, z in reversed(top)]
    if kind == "rund":       # neutral, überrascht
        return [(0.13 * math.cos(2 * math.pi * u), 0.02 + 0.17 * math.sin(2 * math.pi * u)) for u in t[:-1]]
    if kind == "muede":      # halb geschlossen: unten rund, oben flach
        return [(-0.2, 0.0), (0.2, 0.0)] + [(0.2 * math.cos(math.pi * u), -0.12 * math.sin(math.pi * u)) for u in t[1:-1]]
    # Nebenfiguren (Dean 2026-12-07: "bissle normaler", ggf. gesichtslos)
    if kind == "punkt":      # kleine runde Punkte
        return [(0.075 * math.cos(2 * math.pi * u), 0.075 * math.sin(2 * math.pi * u)) for u in t[:-1]]
    if kind.startswith("oval"):  # hohe Ovale, freundlich-neutral; Größen für verschiedene Nebenfiguren
        k = {"oval_klein": 0.7, "oval": 1.0, "oval_gross": 1.35, "oval_xl": 1.75}[kind]
        return [(0.065 * k * math.cos(2 * math.pi * u), 0.02 + 0.11 * k * math.sin(2 * math.pi * u)) for u in t[:-1]]
    if kind == "normal":     # entspannte Mandelform, leicht gesenkter Blick
        return ([(-0.15 + 0.30 * u, 0.035 + 0.05 * math.sin(math.pi * u)) for u in t] +
                [(0.15 - 0.30 * u, 0.035 - 0.09 * math.sin(math.pi * u)) for u in t[1:-1]])
    if kind == "strich":     # kurze senkrechte Striche
        return [(-0.03, -0.1), (0.03, -0.1), (0.03, 0.12), (-0.03, 0.12)]
    if kind == "ohne":       # gesichtslos
        return []
    raise ValueError(kind)


def draw(kind):
    S = N * SS
    im = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(im)
    for side in (1, -1):
        if not eye(kind):
            break
        pts = [((0.5 + (side * (ABSTAND + x * GROESSE)) / 2) * S, (0.5 - (z * GROESSE + HOEHE) / 2) * S) for x, z in eye(kind)]
        d.polygon(pts, fill=255)
    a = im.resize((N, N), Image.LANCZOS)
    out = Image.new("RGBA", (N, N), (11, 11, 11, 0)); out.putalpha(a)
    OUT.mkdir(exist_ok=True); out.save(OUT / f"{kind}.png")


if __name__ == "__main__":
    for k in ("boese", "zu", "froh", "rund", "muede", "punkt", "oval_klein", "oval", "oval_gross", "oval_xl", "normal", "strich", "ohne"):
        draw(k)
    print("Gesichter:", sorted(p.stem for p in OUT.glob("*.png")))
