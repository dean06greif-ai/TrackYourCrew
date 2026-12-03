"""RepNinja-Bild über Codex erzeugen (ChatGPT-Login des Besitzers, zählt gegen dessen Limit).

  python promo/repninja/bild.py <name> --auftrag "..." [--ref bild1 bild2 ...]

Nach dem Vorbild von Fitness-Kanal/tools/bild.py. Ein Bild pro Aufruf, eine Figur pro Bild.
Ergebnis: promo/repninja/teile/<name>/<name>.png (plus Auftrag und Log).
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
FIGUR_DIR = ROOT.parent / "figur"
STANDARD_REFS = [FIGUR_DIR / "profilbild-final.png", FIGUR_DIR / "posen-v2.png"]

FIGUR = """The character "RepNinja": a cute but tough stick-figure mascot. Big round bald head, cream skin (#F6EEDC),
thick black cartoon outline everywhere, soft cel shading and a small white gloss on the head. Neon yellow-green headband
(#CCFF00) with a black outline and a light gloss stripe, tied at the right side of the head with two flat ribbon ends
sticking out to the right; the upper ribbon end has a black lightning bolt. Angry almond-shaped black eyes, no mouth,
no nose. Long thin neck, a narrow stick body, chunky rounded arms with big mitten-like fists. Keep proportions, line
thickness, colours and shading EXACTLY like the reference images."""

STIL = """Style: exactly the same art style as the references (bold clean black outline, cel shading). Only one
figure, centered, plain pure white background, no glow ring, no shadow, no text, no logos. Highest resolution."""


def codex_pfad() -> str:
    if env := os.environ.get("CODEX_PATH"):
        return env
    r = subprocess.run(["powershell", "-NoProfile", "-Command", "(Get-AppxPackage OpenAI.Codex).InstallLocation"],
                       capture_output=True, text=True)
    exe = Path(r.stdout.strip()) / "app" / "resources" / "codex.exe"
    if r.stdout.strip() and exe.exists():
        return str(exe)
    sys.exit("Codex nicht gefunden.")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser()
    p.add_argument("name")
    p.add_argument("--auftrag", required=True)
    p.add_argument("--ref", nargs="*")
    a = p.parse_args()
    ziel = ROOT / "teile" / a.name
    ziel.mkdir(parents=True, exist_ok=True)
    bild = ziel / f"{a.name}.png"
    if bild.exists():
        sys.exit(f"{bild} gibt es schon.")
    refs = []
    for i, q in enumerate(a.ref or STANDARD_REFS, 1):
        ref = ziel / f"ref{i}.png"
        Image.open(q).convert("RGB").save(ref)
        refs.append(ref)
    text = (f"Generate exactly ONE image with your built-in image generation tool, using the attached reference "
            f"images of the character. Do not write code and do not modify other files.\n\n{FIGUR}\n\n"
            f"Task: {a.auftrag}\n\n{STIL}\n\nSave the image into the current directory as {bild.name} and reply "
            f"with only the file name.")
    (ziel / "auftrag.md").write_text(text, encoding="utf-8")
    cmd = [codex_pfad(), "exec", "--skip-git-repo-check", "-s", "workspace-write", "-C", str(ziel)]
    for r in refs:
        cmd += ["-i", str(r)]
    cmd += ["--", "-"]
    res = subprocess.run(cmd, input=text, capture_output=True, text=True, encoding="utf-8", errors="replace",
                         timeout=900)
    (ziel / "codex.log").write_text(res.stdout + res.stderr, encoding="utf-8")
    for r in refs:
        r.unlink()
    if not bild.exists():
        sys.exit(f"Kein Bild erzeugt. Details: {ziel / 'codex.log'}")
    with Image.open(bild) as im:
        print(f"{bild}  {im.width}x{im.height}")


if __name__ == "__main__":
    main()
