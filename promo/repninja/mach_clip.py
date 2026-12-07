"""Ein Befehl pro Clip: rendern, verkleinern, Video + Prüfbogen bauen.

  python promo/repninja/mach_clip.py clips/lauf_seite.json            ganzer Clip
  python promo/repninja/mach_clip.py clips/lauf_seite.json --probe    nur 6 Bilder + Prüfbogen (schnell, zum Ansehen)
  python promo/repninja/mach_clip.py --figur                          Figur neu bauen (nach Änderungen am Modell)

Ergebnis in clips/out/<name>/: <name>.webm (durchsichtig, für den Schnitt in HyperFrames), <name>.mp4 (Vorschau auf
dunklem Grund), bogen.png (Prüfbogen: ein Bild statt vieler Einzelbilder ansehen), bilder/ (PNG-Folge).
Felder der Beschreibung: siehe blender/clip.py.
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent / "blender"))
from look_vor import optionen  # noqa: E402

ROOT = Path(__file__).resolve().parent
BLENDER = r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
BLEND = ROOT / "bibliothek" / "repninja.blend"
RIG = ROOT / "bibliothek" / "rig2"


def blender(*a):
    r = subprocess.run([BLENDER, "-b", *map(str, a)], capture_output=True, text=True, encoding="utf-8", errors="replace")
    lines = [ln for ln in (r.stdout + r.stderr).splitlines() if ln.startswith("[") or "Error" in ln or "Traceback" in ln]
    print("\n".join(lines[-12:]))
    if r.returncode or any("Traceback" in ln for ln in lines):
        sys.exit("Blender-Fehler:\n" + (r.stdout + r.stderr)[-3000:])


def build_figure():
    moves = sorted(p for p in RIG.glob("*_armature_glb.glb") if not p.name.startswith("running"))
    moves += sorted((ROOT / "bibliothek" / "bewegungen").glob("*.glb"))
    moves += sorted((ROOT.parent / "Bewegungen").glob("*.fbx"))  # Mixamo-Downloads (promo/Bewegungen)
    blender("--factory-startup", "-P", ROOT / "blender" / "grundgeruest.py", "--", RIG / "running_glb.glb",
            BLEND.parent, *moves)


INK = (11, 11, 11)
ZWICKEL = 0.0002   # eingeschlossene Lücken bis zu diesem Anteil der Bildfläche werden schwarz gefüllt
KRUEMEL = 0.00004  # einzelne Tintenpünktchen bis zu diesem Anteil der Bildfläche fallen weg


def fill_gaps(im):
    """Kleine, ringsum eingeschlossene Lücken in der Figur (Zwickel zwischen Fuß und Bein) wie in einer Zeichnung
    schwarz füllen, statt dass dort eine kleine Schlaufe mit hellem Fleck aufblitzt (Dean 2026-12-06). Nur Stellen,
    die keine Verbindung nach außen haben; offene Ecken und große Lücken (Arm am Körper) bleiben, wie sie sind."""
    from scipy import ndimage
    a = np.array(im.getchannel("A"))
    lab, n = ndimage.label(np.pad(a < 128, 1))  # durchsichtige Flächen; Rand frei, damit "außen" eine Fläche ist
    if n < 2:
        return im
    size = np.bincount(lab.ravel())
    small = (size <= ZWICKEL * a.size); small[0] = False; small[lab[0, 0]] = False
    fill = small[lab][1:-1, 1:-1]
    if not fill.any():
        return im
    mask = Image.fromarray((fill * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))
    under = Image.new("RGBA", im.size, (*INK, 0)); under.putalpha(mask)
    return Image.alpha_composite(under, im)


def drop_specks(im):
    """Einzelne Tintenpünktchen auf der Haut (Rest einer Linie, die gerade erst entsteht) entfernen. Nur winzige,
    freistehende Punkte; Augen, Blitz auf dem Stirnband und jede echte Linie sind viel größer (Codex 2026-12-06)."""
    from scipy import ndimage
    px = np.array(im)
    dark = (px[..., :3].astype(int).sum(-1) < 200) & (px[..., 3] > 128)
    lab, n = ndimage.label(dark)
    if not n:
        return im
    size = np.bincount(lab.ravel()); size[0] = 0
    small = size <= KRUEMEL * dark.size; small[0] = False
    weg = small[lab]
    if not weg.any():
        return im
    # Fleck mit der hellsten Farbe aus der Nachbarschaft (Haut) übermalen
    hell = np.array(im.convert("RGB").filter(ImageFilter.MaxFilter(9)))
    weg = ndimage.binary_dilation(weg, iterations=2) & (px[..., 3] > 128)
    px[..., :3][weg] = hell[weg]
    return Image.fromarray(px)


def load_ruhe(path, size):
    """Ruhe-Ort-Bild (EXR aus clip.py) auf Clip-Größe bringen; None, wenn es fehlt."""
    if not path.exists():
        return None
    import OpenEXR
    with OpenEXR.File(str(path)) as f:
        a = next(iter(f.channels().values())).pixels[..., :3].astype(np.float32)
    k = a.shape[0] // size[1]
    return a[::k, ::k][: size[1], : size[0]]


POP_ABSTAND = 0.012  # so nah (Ruhe-Ort-Einheiten, ~0,04 Körperhöhen) muss das Gegenstück im Nachbarbild liegen
POP_ANTEIL = 0.2     # so viel des Linienstücks braucht ein Gegenstück, sonst gilt es als Aufblitzen


def drop_pops(paths, ruhe, show=None):
    """Linienstücke, die nur in einem einzigen Bild vorkommen, entfernen (Dean 2026-12-06: "Aufblitzen").
    Verglichen wird über den Ruhe-Ort, also die Stelle am Körper: dieselbe Linie wird im Nachbarbild auch dann
    gefunden, wenn sie sich mit Arm oder Bein schnell bewegt. Gilt als Schleife (letztes Bild grenzt an das erste)."""
    from scipy import ndimage
    from scipy.spatial import cKDTree
    n = len(paths)
    if n < 3 or any(r is None for r in ruhe):
        return 0
    ims = [np.array(Image.open(p)) for p in paths]
    lines = []
    for a in ims:
        body = ndimage.binary_erosion(a[..., 3] > 128, iterations=4)
        lines.append((a[..., :3].astype(int).sum(-1) < 250) & body)
    trees = []
    for m, r in zip(lines, ruhe):  # Ruhe-Orte rund um alle Linien (beide Seiten der Linie zählen)
        band = ndimage.binary_dilation(m, iterations=3)
        pts = r[band]
        trees.append(cKDTree(pts[:: max(1, len(pts) // 20000)]) if len(pts) else None)
    removed = 0
    for i in range(n):
        lab, k = ndimage.label(lines[i], structure=np.ones((3, 3)))
        weg = np.zeros(lines[i].shape, bool)
        for c in range(1, k + 1):
            comp = lab == c
            pts = ruhe[i][comp]
            if len(pts) < 8:
                continue
            pts = pts[:: max(1, len(pts) // 300)]
            ok = []
            for j in ((i - 1) % n, (i + 1) % n):
                tr = trees[j]
                ok.append(tr is not None and (tr.query(pts, distance_upper_bound=POP_ABSTAND)[0] < POP_ABSTAND).mean() >= POP_ANTEIL)
            if not any(ok):
                weg |= comp
        if weg.any():
            removed += 1
            a = ims[i]
            hell = np.array(Image.fromarray(a).convert("RGB").filter(ImageFilter.MaxFilter(9)))
            w = ndimage.binary_dilation(weg, iterations=2) & (a[..., 3] > 128)
            if show is not None:
                dbg = a.copy(); dbg[w] = [255, 0, 0, 255]; Image.fromarray(dbg).save(show / paths[i].name)
            a[..., :3][w] = hell[w]
            Image.fromarray(a).save(paths[i])
    return removed


def sheet(frames, dest, cols=6, cell=360, bg=(40, 40, 40)):
    pick = frames if len(frames) <= cols * 2 else [frames[round(i * (len(frames) - 1) / (cols * 2 - 1))] for i in range(cols * 2)]
    rows = (len(pick) + cols - 1) // cols
    im0 = Image.open(pick[0]); ch = round(cell * im0.height / im0.width)
    out = Image.new("RGB", (cols * cell, rows * ch), bg)
    for i, p in enumerate(pick):
        im = Image.open(p).convert("RGBA").resize((cell, ch), Image.LANCZOS)
        out.paste(im, ((i % cols) * cell, (i // cols) * ch), im)
    out.save(dest)


def glow(im, farbe):
    """Neon-Schein um die Figur (halbdurchsichtig, passt auf hellen und dunklen Grund)."""
    w = im.width
    a = im.getchannel("A").filter(ImageFilter.MaxFilter(2 * round(w * 0.004) + 1)).filter(ImageFilter.GaussianBlur(w * 0.015))
    r, g, b = (int(farbe.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4))
    layer = Image.new("RGBA", im.size, (r, g, b, 0)); layer.putalpha(a.point(lambda v: int(v * 0.6)))
    return Image.alpha_composite(layer, im)


def bodenschatten(im, boden_y):
    """Weiche Ellipse auf dem Boden unter der Figur; wird kleiner und blasser, je höher die Figur über dem Boden ist."""
    a = np.array(im.getchannel("A")) > 128
    ys, xs = np.nonzero(a)
    if not len(ys):
        return im
    W, Hh = im.size
    gy = boden_y * Hh
    unten = ys.max()
    band = ys > unten - Hh * 0.06
    breite = max(xs[band].max() - xs[band].min(), (xs.max() - xs.min()) * 0.5) * 0.6 + W * 0.02
    abstand = max(0.0, (gy - unten) / Hh)
    k = max(0.0, 1 - abstand * 5)
    if k <= 0:
        return im
    cx = (xs[band].max() + xs[band].min()) / 2
    from PIL import ImageDraw
    s = Image.new("L", im.size, 0); d = ImageDraw.Draw(s)
    rx, ry = breite * (1 - abstand), Hh * 0.018
    d.ellipse([cx - rx, gy - ry, cx + rx, gy + ry], fill=int(90 * k))
    s = s.filter(ImageFilter.GaussianBlur(Hh * 0.008))
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0)); layer.putalpha(s)
    return Image.alpha_composite(layer, im)


def main():
    if "--figur" in sys.argv:
        build_figure(); return
    spec_path = Path(sys.argv[1]).resolve()
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    name = spec.get("name", spec_path.stem)
    LOOK = optionen(spec)
    out = ROOT / "clips" / "out" / name
    raw, small = out / "roh", out / "bilder"
    for d in (raw, small):
        shutil.rmtree(d, ignore_errors=True); d.mkdir(parents=True)
    if not BLEND.exists():
        build_figure()
    extra = []
    if "--probe" in sys.argv:
        n = spec.get("bilder") or 20
        extra = ["--nur", ",".join(str(round(i * (n - 1) / 5)) for i in range(6))]
    blender("--factory-startup", BLEND, "-P", ROOT / "blender" / "clip.py", "--", spec_path, raw, *extra)
    W, H = spec.get("groesse", [1080, 1080])
    frames = []
    ruhe = []
    boden = json.loads((raw / "boden.json").read_text())["y"] if (raw / "boden.json").exists() else None
    for p in sorted(raw.glob("f_*.png")):
        im = drop_specks(fill_gaps(Image.open(p).convert("RGBA"))).resize((W, H), Image.LANCZOS)
        if LOOK["glow"]:
            im = glow(im, LOOK["glow"])
        if LOOK["bodenschatten"] and boden is not None:
            im = bodenschatten(im, boden)
        im.save(small / p.name)
        frames.append(small / p.name)
        ruhe.append(load_ruhe(raw / f"r_{p.stem[2:]}_ruhe.exr", (W, H)))
    if "--probe" not in sys.argv and LOOK["linien"] == "kompositor":  # Freestyle-Linien blitzen nicht auf
        show = None
        if "--pops-zeigen" in sys.argv:
            show = out / "pops"; shutil.rmtree(show, ignore_errors=True); show.mkdir()
        print(f"Aufblitzen entfernt in {drop_pops(frames, ruhe, show)} Bildern")
    for extra_json in ("boden.json", "pose.json", "punkte.json"):  # für den Schnitt (Stange, Effekte an Körperstellen)
        if (raw / extra_json).exists():
            shutil.copy(raw / extra_json, out / extra_json)
    shutil.rmtree(raw)
    sheet(frames, out / "bogen.png", cols=min(6, len(frames)))
    if "--probe" not in sys.argv and len(frames) > 1:
        fps = str(spec.get("fps", 30)); loops = str(spec.get("vorschau_schleifen", 4) - 1)
        seq = str(small / "f_%04d.png")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", fps, "-i", seq, "-c:v", "libvpx-vp9",
                        "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "24", str(out / f"{name}.webm")], check=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"color=0x151515:s={W}x{H}:r={fps}",
                        "-stream_loop", loops, "-framerate", fps, "-i", seq, "-filter_complex",
                        "[0][1]overlay=shortest=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
                        str(out / f"{name}.mp4")], check=True)
    print(f"fertig: {out} ({len(frames)} Bilder)")


if __name__ == "__main__":
    main()
