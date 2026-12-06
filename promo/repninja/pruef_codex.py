"""Bilder eines Clips automatisch von Codex prüfen lassen (Dean 2026-12-06: "selbständig mit Codex die Frames prüfen").

  python promo/repninja/pruef_codex.py clips/out/geh_seite [--bilder 6]

Baut aus bilder/ zwei Prüfbilder (Übersicht + Nahaufnahme Beine/Hals, auf hellem Grund, damit Linien gut sichtbar sind),
gibt sie mit der Checkliste an Codex (nur lesen, nichts ändern) und schreibt die Antwort nach <ordner>/codex.txt.
Codex steckt in der Codex-App; der Pfad wird selbst gesucht.
"""
import subprocess
import sys
from pathlib import Path

from PIL import Image

CHECK = """Du prüfst Einzelbilder einer 3D-Figur im 2D-Cartoon-Stil (helles Strichmännchen, dicker schwarzer Außenrand,
dünnere Innenlinien nur dort, wo ein Körperteil ein anderes überdeckt). Bild 1: Übersicht der Bilder in Reihenfolge
(Nummern oben links). Bild 2: Nahaufnahme Unterkörper (Hüfte, Schritt, Beine, Füße), Bild 3: Nahaufnahme Oberkörper (Hals, Schultern, Arme).
Regeln, die gelten sollen:
1. Außenrand überall geschlossen und gleich dick, keine Dellen, Beulen oder Stummel nach außen (vor allem am Hals).
2. Keine Linie zwischen Kopf und Hals.
3. Innenlinie zwischen den Beinen / am Schritt ist da, sobald sich die Beine überdecken, und läuft natürlich spitz aus.
4. Innenlinien sind dünner als der Außenrand, haben runde Enden, keine frei schwebenden Linienstücke ohne Bezug.
5. Keine schwarzen Kleckse, Punkte, weißen Flecken, doppelten Linien, Zacken.
6. Innenlinien wechseln von Bild zu Bild nicht hart (an/aus), sondern bleiben ähnlich.
7. Keine kleinen Striche an der Schulter, die keinen Sinn haben.
Antworte auf Deutsch, knapp: je Regel "ok" oder Fehler mit Bildnummer und Stelle (z. B. "Bild 3, hinterer Fuß, Linie fehlt").
Am Ende eine Zeile "GESAMT: ok" oder "GESAMT: Fehler". Erfinde nichts; wenn etwas zu klein zum Beurteilen ist, sag das. Ändere keine Dateien."""


def codex_exe():
    # Ordner der Store-App lässt sich nicht auflisten, daher Windows nach dem Ort fragen
    loc = subprocess.run(["powershell", "-NoProfile", "-c", "(Get-AppxPackage OpenAI.Codex).InstallLocation"],
                         capture_output=True, text=True).stdout.strip()
    exe = Path(loc) / "app" / "resources" / "codex.exe" if loc else None
    if not exe or not exe.exists():
        sys.exit("Codex nicht gefunden (Codex-App installiert?)")
    return str(exe)


def sheets(frames, dest_dir, cols=3):
    ims = [Image.open(p).convert("RGBA") for p in frames]
    bbox = None
    for im in ims:  # gemeinsamer Rahmen um die Figur
        b = im.getchannel("A").getbbox()
        if b:
            bbox = b if not bbox else (min(bbox[0], b[0]), min(bbox[1], b[1]), max(bbox[2], b[2]), max(bbox[3], b[3]))
    x0, y0, x1, y1 = bbox
    h = y1 - y0
    teile = {"uebersicht": (y0, y1), "unten": (y0 + int(h * 0.42), y1), "oben": (y0, y0 + int(h * 0.55))}
    out = []
    from PIL import ImageDraw
    for name, (a, b) in teile.items():
        crops = [im.crop((x0 - 10, a - 10, x1 + 10, b + 10)) for im in ims]
        cw, ch = crops[0].size
        scale = min(1.0, 700 / cw) if name == "uebersicht" else max(1.0, 640 / cw)
        cw, ch = int(cw * scale), int(ch * scale)
        rows = (len(crops) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * cw, rows * ch), (235, 235, 235))
        d = ImageDraw.Draw(sheet)
        for i, c in enumerate(crops):
            c = c.resize((cw, ch), Image.LANCZOS)
            pos = ((i % cols) * cw, (i // cols) * ch)
            sheet.paste(c, pos, c)
            d.text((pos[0] + 6, pos[1] + 4), str(i + 1), fill=(200, 0, 0))
        p = dest_dir / f"codex_{name}.png"
        sheet.save(p); out.append(p)
    return out


def main():
    folder = Path(sys.argv[1]).resolve()
    n = int(sys.argv[sys.argv.index("--bilder") + 1]) if "--bilder" in sys.argv else 6
    frames = sorted((folder / "bilder").glob("f_*.png"))
    if not frames:
        sys.exit(f"keine Bilder in {folder / 'bilder'}")
    pick = frames if len(frames) <= n else [frames[round(i * (len(frames) - 1) / (n - 1))] for i in range(n)]
    imgs = sheets(pick, folder)
    ans = folder / "codex.txt"
    cmd = [codex_exe(), "exec", "-s", "read-only", "--skip-git-repo-check", "-o", str(ans)]
    for p in imgs:
        cmd += ["-i", str(p)]
    cmd += ["--", CHECK]
    r = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding="utf-8", errors="replace",
                       cwd=folder, timeout=900)
    if r.returncode or not ans.exists():
        sys.exit("Codex-Fehler:\n" + (r.stdout + r.stderr)[-2000:])
    print(f"== {folder.name} ({', '.join(p.name for p in pick)})\n" + ans.read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
