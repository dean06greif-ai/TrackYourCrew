"""Skelett-Prüfung einer Bewegung, BEVOR gerendert wird (Dean 2026-12-07: jede Bewegung muss schon am Skelett sauber sein).

  python promo/repninja/pruef_bewegung.py push_up        -> clips/out/skelett/push_up.png + Bericht in der Konsole
  python promo/repninja/pruef_bewegung.py --alle

Bild: oben seitlich, unten von vorn, Strichfigur je Bild mit Bodenlinie; rote Punkte = tiefster Punkt von Armenden
und Füßen. Bericht: steckt etwas im Boden, rutschen aufliegende Hände/Füße, schwebt die Figur.
"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
BLEND = ROOT / "bibliothek" / "repninja.blend"
BLENDER = r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
OUT = ROOT / "clips" / "out" / "skelett"

LINIEN = [("Hips", "Spine02"), ("Spine02", "Spine01"), ("Spine01", "Spine"), ("Spine", "neck"), ("neck", "Head"),
          ("Head", "head_end")]
for s in ("Left", "Right"):
    LINIEN += [("Spine", s + "Shoulder"), (s + "Shoulder", s + "Arm"), (s + "Arm", s + "ForeArm"),
               (s + "ForeArm", s + "Hand"), ("Hips", s + "UpLeg"), (s + "UpLeg", s + "Leg"), (s + "Leg", s + "Foot"),
               (s + "Foot", s + "ToeBase")]
FARBE = {"Left": (60, 140, 255), "Right": (255, 120, 60)}


def holen(name):
    OUT.mkdir(parents=True, exist_ok=True)
    dest = OUT / f"{name}.json"
    r = subprocess.run([BLENDER, "-b", str(BLEND), "-P", str(ROOT / "blender" / "skelett.py"), "--", name, str(dest)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if not dest.exists() or "Traceback" in r.stdout + r.stderr:
        sys.exit((r.stdout + r.stderr)[-2500:])
    return json.loads(dest.read_text(encoding="utf-8"))


def bericht(d):
    H, z0, B = d["H"], d["zmin"], d["bilder"]
    tol, kontakt = 0.012 * H, 0.03 * H
    zeilen, fehler = [], 0
    for k in ("hand_l", "hand_r", "fuss_l", "fuss_r", "kopf", "koerper"):
        zs = [(b["tief"][k][2] if isinstance(b["tief"][k], list) else b["tief"][k]) for b in B if k in b["tief"]]
        if not zs:
            continue
        tiefst = min(zs) - z0
        if tiefst < -tol and k != "koerper":
            zeilen.append(f"FEHLER {k}: steckt bis {-tiefst / H * 100:.1f} % Körperhöhe im Boden"); fehler += 1
        if k.startswith(("hand", "fuss")):
            pts = [b["tief"][k] for b in B if k in b["tief"]]
            auf = [p[2] - z0 < kontakt for p in pts]
            # je zusammenhängender Auflage: wie weit weicht der Punkt höchstens von seinem Platz ab
            weg, an, i, laufband = 0.0, sum(auf), 0, False
            while i < len(pts):
                if not auf[i]:
                    i += 1; continue
                j = i
                while j < len(pts) and auf[j]:
                    j += 1
                seg = pts[i:j]
                mx = sum(p[0] for p in seg) / len(seg); my = sum(p[1] for p in seg) / len(seg)
                abw = max(((p[0] - mx) ** 2 + (p[1] - my) ** 2) ** 0.5 for p in seg)
                gerade = ((seg[-1][0] - seg[0][0]) ** 2 + (seg[-1][1] - seg[0][1]) ** 2) ** 0.5 >= 1.7 * abw
                if gerade and len(seg) > 3:
                    laufband = True  # gleitet gleichmäßig in eine Richtung: Bewegung auf der Stelle (gewollt)
                else:
                    weg = max(weg, abw)
                i = j
            if an > 1:
                txt = f"{k}: liegt in {an}/{len(pts)} Bildern auf, weicht dabei höchstens {weg / H * 100:.1f} % Körperhöhe vom Platz ab"
                if laufband:
                    txt += " (dazu gleichmäßiges Gleiten: Bewegung auf der Stelle, gewollt)"
                if weg > 0.015 * H:
                    txt = "FEHLER " + txt; fehler += 1
                zeilen.append(txt)
    unten = min(b["tief"]["koerper"] for b in B) - z0
    if unten > 0.03 * H:
        zeilen.append(f"FEHLER schwebt: tiefster Punkt immer {unten / H * 100:.1f} % über dem Boden"); fehler += 1
    return zeilen, fehler


def zeichnen(name, d, zeilen, cols=8, zelle=300):
    H, z0, B = d["H"], d["zmin"], d["bilder"]
    wahl = [B[round(i * (len(B) - 1) / (cols - 1))] for i in range(cols)]
    kopf = 22 + 18 * len(zeilen)
    im = Image.new("RGB", (cols * zelle, 2 * zelle + kopf), (250, 250, 250))
    dr = ImageDraw.Draw(im)
    dr.text((8, 4), f"{name}: {len(B)} Bilder", fill=(0, 0, 0))
    for i, z in enumerate(zeilen):
        dr.text((8, 22 + 18 * i), z, fill=(200, 0, 0) if z.startswith("FEHLER") else (0, 0, 0))
    s = zelle / (1.6 * H)
    alle = [p for b in B for p in b["j"].values()]
    my = sum(p[1] for p in alle) / len(alle); mx = sum(p[0] for p in alle) / len(alle)
    for row, (achse, mitte) in enumerate(((1, my), (0, mx))):  # seitlich: y waagrecht; von vorn: x waagrecht
        for c, b in enumerate(wahl):
            ox, oy = c * zelle + zelle / 2, kopf + row * zelle + zelle * 0.85
            P = lambda p: (ox + (p[achse] - mitte) * s * (-1 if achse == 1 else 1), oy - (p[2] - z0) * s)
            dr.line([(c * zelle + 5, oy), ((c + 1) * zelle - 5, oy)], fill=(150, 150, 150), width=2)
            for a, e in LINIEN:
                if a in b["j"] and e in b["j"]:
                    col = next((v for k, v in FARBE.items() if e.startswith(k)), (30, 30, 30))
                    dr.line([P(b["j"][a]), P(b["j"][e])], fill=col, width=4)
            for k in ("hand_l", "hand_r", "fuss_l", "fuss_r"):
                if k in b["tief"]:
                    x, y = P(b["tief"][k]); dr.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(220, 0, 0))
            hx, hy = P(b["j"]["Head"]); r = d["H"] * 0.12 * s
            dr.ellipse([hx - r, hy - r * 1.6, hx + r, hy + r * 0.4], outline=(30, 30, 30), width=2)
    dest = OUT / f"{name}.png"; im.save(dest)
    return dest


def main():
    namen = sys.argv[1:]
    if namen == ["--alle"]:
        import re
        r = subprocess.run([BLENDER, "-b", str(BLEND), "--python-expr",
                            "import bpy;print('[A]',[a.name for a in bpy.data.actions])"], capture_output=True, text=True)
        namen = eval(re.search(r"\[A\] (\[.*\])", r.stdout).group(1))
    for n in namen:
        d = holen(n)
        zeilen, fehler = bericht(d)
        dest = zeichnen(n, d, zeilen)
        print(f"== {n}: {'OK' if not fehler else str(fehler) + ' Fehler'}  ({dest})")
        for z in zeilen:
            print("  ", z)


if __name__ == "__main__":
    main()
