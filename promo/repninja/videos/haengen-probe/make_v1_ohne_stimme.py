"""RepNinja-Probe "Day 1 Dead Hang" im Anime-Action-Stil (Dean 2026-12-07).

Neuer Weg statt v1: Codex zeichnet Schlüsselbilder (keys/), wir schneiden sie schnell (0,3 bis 0,5 s pro
Einstellung) mit Kamerastößen, Impact-Frames, Textschlägen und Geräuschen.

  python make.py      Bilder vorbereiten, Töne erzeugen, index.html schreiben
  danach: node <skills>/hyperframes/scripts/plugin-cli.mjs render --output probe.mp4
"""
import shutil
import sys
import subprocess
from pathlib import Path

import numpy as np
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
KEYS = HERE / "keys"                      # Codex-Bilder (1024x1536)
A = HERE / "assets"
ALT = HERE.parent / "haengen" / "assets"  # Töne und Schriften aus v1
W, H = 1080, 1920
NEON, RED = "#CCFF00", "#FF3B30"
SR = 44100


# ---------- Töne (selbst erzeugt) ----------
def _env(n, a, d):
    t = np.arange(n) / SR
    return (1 - np.exp(-t / a)) * np.exp(-t / d)


def _save(name, x):
    x = x / (np.abs(x).max() + 1e-9) * 0.9
    wavfile.write(A / "audio" / f"{name}.wav", SR, (x * 32767).astype(np.int16))


def make_sounds():
    rng = np.random.default_rng(7)
    n = int(SR * 1.2); t = np.arange(n) / SR
    # Metall-Klang: unharmonische Teiltöne
    clang = sum(np.sin(2 * np.pi * f * t) * np.exp(-t / d) * g
                for f, d, g in [(523, .5, 1), (1187, .35, .7), (1876, .25, .5), (2741, .15, .4), (3990, .08, .3)])
    clang += rng.normal(0, 1, n) * np.exp(-t / .01) * .8
    _save("clang", clang)
    # Tiefer Schlag
    f = 120 * np.exp(-t / .08) + 38
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(n, .002, .35)
    boom += rng.normal(0, 1, n) * np.exp(-t / .03) * .5
    _save("boom", boom)
    # Herzschlag (zwei Schläge)
    hb = np.zeros(int(SR * .7))
    for s in (0, .2):
        i = int(s * SR); m = int(.18 * SR); tt = np.arange(m) / SR
        hb[i:i + m] += np.sin(2 * np.pi * (60 + 40 * np.exp(-tt / .03)) * tt) * _env(m, .004, .06) * (1 if s == 0 else .7)
    _save("heart", hb)
    # Ausatmen: gefiltertes Rauschen
    m = int(SR * .6); tt = np.arange(m) / SR
    br = np.convolve(rng.normal(0, 1, m), np.ones(30) / 30, "same") * np.sin(np.pi * tt / .6) ** 2
    _save("breath", br)


# ---------- Bilder ----------
def make_images():
    (A / "keys").mkdir(parents=True, exist_ok=True)
    for p in KEYS.glob("*.png"):
        if p.stem.endswith("_alt"):
            continue
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(p), "-q:v", "3", str(A / "keys" / f"{p.stem}.jpg")], check=True)
    # Impact-Frames: schwarz-weiß umgedreht, harter Kontrast
    for k in ("s1_grip", "s9_slip", "s10_land"):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(KEYS / f"{k}.png"), "-vf",
                        "format=gray,negate,lutyuv=y='if(gt(val,150),255,if(gt(val,90),110,0))'", "-q:v", "3",
                        str(A / "keys" / f"{k}_imp.jpg")], check=True)


# ---------- Ansager ----------
def voice_track():
    """Stimme säubern (Stille weg, Kompressor, kurzer Hallen-Hall) und ohne Überlappung einplanen."""
    if not VOICE:
        return []
    vo, t_free = [], 0
    for vid, st in VOICE_AT:
        src = A / "voice" / VOICE / f"{vid}.wav"
        dst = A / "voice" / VOICE / f"fx_{vid}.wav"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-af",
                        "silenceremove=start_periods=1:start_threshold=-40dB,areverse,"
                        "silenceremove=start_periods=1:start_threshold=-40dB,areverse,"
                        "highpass=f=90,acompressor=threshold=-18dB:ratio=4:attack=5:release=80:makeup=6,"
                        "aecho=0.8:0.5:45|90:0.22|0.12,alimiter=limit=0.95", "-ar", "44100", str(dst)], check=True)
        sr, x = wavfile.read(dst)
        st = max(st, t_free)
        vo.append((vid, st, len(x) / sr))
        t_free = st + len(x) / sr + 0.08
    return vo


# ---------- Schnittliste ----------
# (Start, Dauer, Bild, Kamera von, Kamera bis) Kamera = (scale, x, y)
SHOTS = [
    (0.00, 0.33, "s2_jump",       (1.30, 0, 160), (1.05, 0, -80)),
    (0.33, 0.07, "s1_grip_imp",   (1.10, 0, 0), (1.10, 0, 0)),
    (0.40, 0.30, "s1_grip",       (1.18, 0, 0), (1.02, 0, 0)),
    (0.70, 0.55, "anker",         (1.00, 0, 0), (1.10, 0, 40)),
    (1.25, 0.37, "s4_forearm",    (1.08, 0, 0), (1.20, 0, 30)),
    (1.62, 0.33, "s4_forearm",    (1.75, 260, 120), (1.95, 280, 140)),
    (1.95, 0.45, "s6_face",       (1.05, 0, 0), (1.22, 0, -40)),
    (2.40, 0.55, "s7_spine",      (1.10, 0, 80), (1.28, 0, 0)),
    (2.95, 0.50, "anker",         (1.55, 0, 380), (1.62, 0, 400)),
    (3.45, 0.07, "s9_slip_imp",   (1.15, 0, 0), (1.15, 0, 0)),
    (3.52, 0.33, "s9_slip",       (1.15, 0, 0), (1.00, 0, 0)),
    (3.85, 0.07, "s10_land_imp",  (1.25, 0, 0), (1.25, 0, 0)),
    (3.92, 2.08, "s10_land",      (1.22, 0, 0), (1.00, 0, 0)),
]
END = 6.0
VOICE = sys.argv[1] if len(sys.argv) > 1 else None   # Ansager-Stimme (assets/voice/<stimme>/)
# Ansager-Sätze: (id, Start)
VOICE_AT = [("v1", 0.70), ("v2", 1.25), ("v3", 2.42), ("v4", 3.40), ("v5", 4.10)]

# Kamerastöße (Start, Dauer, Stärke px) - auf Zweiern (15 Bilder/s) wie im Anime
SHAKES = [(0.33, 0.30, 34), (0.72, 0.20, 22), (1.62, 0.33, 18), (1.95, 0.45, 8), (2.95, 0.50, 7),
          (3.45, 0.30, 30), (3.85, 0.35, 40)]
# Blitze (Start, Farbe)
FLASHES = [(0.40, "#fff"), (0.72, "#fff"), (1.62, RED), (2.40, "#7ff"), (3.52, "#fff"), (3.92, "#fff")]  # nach den Impact-Frames


def main():
    (A / "audio").mkdir(parents=True, exist_ok=True)
    shutil.copytree(ALT / "fonts", A / "fonts", dirs_exist_ok=True)
    for s in ("whoosh", "swish", "sizzle", "zap", "crack", "land", "tick", "sparkle"):
        shutil.copy(ALT / "audio" / f"{s}.wav", A / "audio" / f"{s}.wav")
    make_sounds()
    make_images()
    global END
    vo = voice_track()
    if vo:
        END = max(END, round(vo[-1][1] + vo[-1][2] + 0.5, 2))
    last = SHOTS[-1]
    SHOTS[-1] = (last[0], END - last[0], *last[2:])

    els, tw, sfx = [], [], []
    for i, (st, du, img, c0, c1) in enumerate(SHOTS):
        els.append(f'<div id="sh{i}" class="clip shot" data-start="{st:.2f}" data-duration="{du:.2f}" data-track-index="1">'
                   f'<img src="assets/keys/{img}.jpg" alt=""></div>')
        tw.append(f'tl.fromTo("#sh{i} img", {{scale:{c0[0]}, x:{c0[1]}, y:{c0[2]}}}, '
                  f'{{scale:{c1[0]}, x:{c1[1]}, y:{c1[2]}, duration:{du:.2f}, ease:"power2.out"}}, {st:.2f});')

    # Wackeln auf Zweiern
    rng = np.random.default_rng(3)
    for st, du, amp in SHAKES:
        steps = max(2, int(du * 15))
        for k in range(steps):
            a = amp * (1 - k / steps)
            tw.append(f'tl.set("#cam", {{x:{rng.uniform(-a, a):.1f}, y:{rng.uniform(-a, a):.1f}, rotation:{rng.uniform(-a, a) / 20:.2f}}}, {st + k / 15:.3f});')
        tw.append(f'tl.set("#cam", {{x:0, y:0, rotation:0}}, {st + steps / 15:.3f});')

    for i, (st, col) in enumerate(FLASHES):
        els.append(f'<div id="fl{i}" class="clip flash" data-start="{st:.2f}" data-duration="0.20" data-track-index="2" style="background:{col}"></div>')
        tw.append(f'tl.fromTo("#fl{i}", {{opacity:.85}}, {{opacity:0, duration:.18, ease:"power2.in"}}, {st:.2f});')

    # Speedlines über dem Sprung und der Landung
    for i, (st, du) in enumerate([(0.0, 0.33), (3.85, 0.4)]):
        els.append(f'<div id="sl{i}" class="clip lines" data-start="{st:.2f}" data-duration="{du:.2f}" data-track-index="3"></div>')
        tw.append(f'tl.fromTo("#sl{i}", {{opacity:.9, scale:1.3}}, {{opacity:0, scale:1, duration:{du:.2f}, ease:"none"}}, {st:.2f});')

    # Textschläge
    def slam(id_, st, du, html, top, size, color="#fff", rot=-4):
        els.append(f'<div id="{id_}" class="clip t" data-start="{st:.2f}" data-duration="{du:.2f}" data-track-index="4" '
                   f'style="top:{top}px;font-size:{size}px;color:{color}"><span class="in" style="transform:rotate({rot}deg)">{html}</span></div>')
        tw.append(f'tl.fromTo("#{id_} .in", {{scale:2.4, opacity:0}}, {{scale:1, opacity:1, duration:.12, ease:"power4.out"}}, {st:.2f});')
        tw.append(f'tl.to("#{id_} .in", {{scale:1.06, duration:{du - .12:.2f}, ease:"none"}}, {st + .12:.2f});')

    slam("tDay", 0.72, 0.53, f'DAY <b style="color:{NEON}">1</b>', 1080, 230)
    slam("tFa", 1.27, 0.68, "FOREARMS", 360, 170, "#fff", -3)
    slam("tFire", 1.62, 0.33, "ON FIRE", 540, 170, RED, 3)
    slam("tSp", 2.42, 0.53, f'SPINE GETS<br><b style="color:{NEON}">SPACE</b>', 1150, 130, "#fff", -2)
    slam("tFin", 4.05, 1.95, f'DAY 1:<br><b style="color:{NEON}">0:14</b>', 360, 200, "#fff", -3)
    slam("tNext", 4.75, 1.25, "NOW DO DAY 30.", 790, 72, "#fff", 0)

    # Stoppuhr zählt 0:12 -> 0:14 beim Zittern
    els.append('<div id="tm" class="clip timer" data-start="2.95" data-duration="0.50" data-track-index="4" style="top:1180px">'
               '<span class="in">0:<span id="tmv">12</span></span></div>')
    for k, v in enumerate((12, 13, 14)):
        tw.append(f'tl.set("#tmv", {{textContent:"{v}"}}, {2.95 + k * 0.16:.2f});')
    tw.append('tl.fromTo("#tm .in", {scale:1.6}, {scale:1, duration:.12, ease:"power4.out"}, 2.95);')

    def sound(name, st, du, vol=0.8):
        sfx.append(f'<audio id="a{len(sfx)}" class="clip" src="assets/audio/{name}.wav" data-start="{st:.2f}" '
                   f'data-duration="{du}" data-track-index="{10 + len(sfx) % 6}" data-volume="{vol * (0.6 if VOICE else 1):.2f}"></audio>')

    sound("whoosh", 0.0, 0.39, .9)
    sound("clang", 0.33, 1.0, 1.0); sound("boom", 0.33, 0.8, .8)
    sound("boom", 0.72, 0.8, .9); sound("swish", 0.72, 0.45, .5)
    sound("sizzle", 1.25, 0.7, .9); sound("crack", 1.62, 0.35, .8)
    sound("heart", 1.95, 0.7, 1.0); sound("breath", 2.05, 0.6, .6)
    sound("zap", 2.40, 0.45, .7); sound("sparkle", 2.55, 0.13, .6)
    for k in range(3):
        sound("tick", 2.95 + k * 0.16, 0.04, .9)
    sound("crack", 3.45, 0.35, 1.0); sound("swish", 3.52, 0.45, .8)
    sound("boom", 3.85, 0.8, 1.0); sound("land", 3.88, 0.29, 1.0)
    sound("breath", 4.3, 0.6, .7); sound("swish", 4.05, 0.45, .5)

    for vid, st, du in vo:
        sfx.append(f'<audio id="vo{vid}" class="clip" src="assets/voice/{VOICE}/fx_{vid}.wav" data-start="{st:.2f}" '
                   f'data-duration="{du:.2f}" data-track-index="9" data-volume="1"></audio>')

    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={H}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      @font-face {{ font-family: "Anton"; src: url("assets/fonts/anton-latin-400-normal.woff2"); }}
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: {W}px; height: {H}px; overflow: hidden; background: #000; }}
      #root {{ width: 100%; height: 100%; position: relative; overflow: hidden; }}
      #cam {{ position: absolute; inset: -60px; }}
      .shot {{ position: absolute; inset: 0; overflow: hidden; }}
      .shot img {{ position: absolute; left: -40px; top: 0; width: 1240px; height: 2040px; object-fit: cover; }}
      .flash {{ position: absolute; inset: 0; z-index: 20; mix-blend-mode: screen; }}
      .lines {{ position: absolute; inset: -200px; z-index: 15;
        background: repeating-conic-gradient(from 0deg at 50% 50%, #fff0 0deg 4deg, #ffffff55 4deg 4.6deg, #fff0 4.6deg 9deg);
        -webkit-mask: radial-gradient(circle at 50% 50%, #0000 30%, #000 62%); mask: radial-gradient(circle at 50% 50%, #0000 30%, #000 62%); }}
      .t {{ position: absolute; left: 110px; width: 860px; text-align: center; z-index: 30; font-family: "Anton";
        line-height: 1.0; letter-spacing: 2px; -webkit-text-stroke: 10px #000; paint-order: stroke fill;
        text-shadow: 0 10px 0 #000, 0 0 40px #000; }}
      .t b {{ font-weight: 400; }}
      .in {{ display: inline-block; }}
      .timer {{ position: absolute; left: 240px; width: 600px; text-align: center; z-index: 30; font-family: "Anton";
        font-size: 210px; color: {NEON}; -webkit-text-stroke: 10px #000; paint-order: stroke fill;
        text-shadow: 0 0 40px {NEON}, 0 10px 0 #000; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{END}" data-width="{W}" data-height="{H}">
      <div id="cam">
{chr(10).join('        ' + e for e in els if 'class="clip shot"' in e or 'class="clip lines"' in e)}
      </div>
{chr(10).join('      ' + e for e in els if 'class="clip shot"' not in e and 'class="clip lines"' not in e)}
{chr(10).join('      ' + e for e in sfx)}
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
{chr(10).join('      ' + t for t in tw)}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
"""
    (HERE / "index.html").write_text(html, encoding="utf-8")
    print("index.html:", len(SHOTS), "Einstellungen,", len(sfx), "Töne,", END, "s")


if __name__ == "__main__":
    main()
