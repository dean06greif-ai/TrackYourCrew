"""RepNinja-Video "Jeden Tag an die Stange hängen" (erstes Test-Video, Dean 2026-12-07).

Baut index.html aus den fertigen Clips (clips/out/<name>/) und ihren punkte.json (Bildposition von Körperstellen),
damit Effekte (glühende Unterarme, Nerven, Wirbelsäule, Schultern) genau auf der Figur sitzen.

  python make.py            Clips kopieren + index.html schreiben
  danach: node <skills>/hyperframes/scripts/plugin-cli.mjs render --output haengen.mp4
"""
import json
import shutil
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "clips" / "out"
CLIPS = ["rn_haengen", "rn_haengen_froh", "rn_tag1", "neben_stehen", "neben_tag30"]

W, HV = 1080, 1920
CW, CH = 720, 1500          # Clipgröße (clips/haengen/*.json)
S = 0.78                    # Anzeigegröße der Clips
BODEN_Y = 1600              # Boden im Video
LEFT_CX, RIGHT_CX = 300, 765  # Mitte der beiden Figuren
NEON, RED, INK = "#CCFF00", "#FF3B30", "#0B0B0B"
FPS = 30


def clip_info(name):
    d = OUT / name
    boden = json.loads((d / "boden.json").read_text())["y"]
    punkte = {int(k): v for k, v in json.loads((d / "punkte.json").read_text()).items()}
    n = len(list((d / "bilder").glob("f_*.png")))
    return dict(boden=boden, punkte=punkte, n=n, dur=n / FPS)


def placement(info, cx):
    """Linke obere Ecke des Clips so, dass sein Boden auf BODEN_Y und seine Mitte auf cx liegt."""
    w, h = CW * S, CH * S
    return cx - w / 2, BODEN_Y - info["boden"] * h, w, h


def to_video(pt, place):
    x0, y0, w, h = place
    return x0 + pt[0] * w, y0 + pt[1] * h


# ---------- Ablauf (Sekunden) ----------
T = dict(hook=0.0, d1=2.6, d7=5.8, d14=9.0, d21=12.2, d30=15.0, bonus=18.2, cta=21.0, end=23.8)  # d7 - d1 = Länge rn_tag1


def main():
    info = {c: clip_info(c) for c in CLIPS}
    for c in CLIPS:  # durchsichtige Clips ins Projekt
        shutil.copy(OUT / c / f"{c}.webm", HERE / "assets" / "clips" / f"{c}.webm")
    L = {c: placement(info[c], LEFT_CX) for c in CLIPS if c.startswith("rn")}
    R = {c: placement(info[c], RIGHT_CX) for c in CLIPS if c.startswith("neben")}
    p0 = info["rn_haengen"]["punkte"][0]
    P = {k: to_video(v, L["rn_haengen"]) for k, v in p0.items()}
    stange_y = (P["LeftGriff"][1] + P["RightGriff"][1]) / 2 - 4
    fall_t = 54 / FPS          # rn_tag1: loslassen bei Bild 54
    neben_fall_t = 22 / FPS    # neben_tag30: loslassen bei Bild 22

    els, tw, sfx = [], [], []

    def video(id_, c, start, dur, place, z=10, loop=False):
        x, y, w, h = place
        # Schleife: mehrere Clips hintereinander statt loop-Attribut (HyperFrames spult selbst)
        n = info[c]["dur"]
        t, k = start, 0
        while t < start + dur - 1e-3:
            d = min(n, start + dur - t)
            els.append(f'<video id="{id_}{k}" class="clip" src="assets/clips/{c}.webm" muted playsinline '
                       f'data-start="{t:.3f}" data-duration="{d:.3f}" data-track-index="{2 if "rn" in c else 3}" '
                       f'style="position:absolute;left:{x:.0f}px;top:{y:.0f}px;width:{w:.0f}px;height:{h:.0f}px;z-index:{z}"></video>')
            t += d; k += 1
            if not loop:
                break

    def sound(name, t, vol=0.8, dur=None):
        lens = dict(land=0.29, whoosh=0.39, tick=0.04, tick2=0.02, sparkle=0.13, outro=0.56, sizzle=0.7, zap=0.45,
                    crack=0.35, boing=0.5, swish=0.45, shatter=0.13)
        sfx.append(f'<audio id="sfx{len(sfx)}" class="clip" src="assets/audio/{name}.wav" data-start="{t:.2f}" '
                   f'data-duration="{dur or lens[name]}" data-track-index="{8 + len(sfx) % 5}" data-volume="{vol}"></audio>')

    # Figuren
    video("rnA", "rn_haengen", T["hook"], T["d1"] - T["hook"], L["rn_haengen"], loop=True)
    video("rnB", "rn_tag1", T["d1"], T["d7"] - T["d1"], L["rn_tag1"])
    video("rnC", "rn_haengen", T["d7"], T["d30"] - T["d7"], L["rn_haengen"], loop=True)
    video("rnD", "rn_haengen_froh", T["d30"], T["end"] - T["d30"], L["rn_haengen_froh"], loop=True)
    video("nbA", "neben_stehen", T["hook"], T["d30"] - T["hook"], R["neben_stehen"], loop=True)
    video("nbB", "neben_tag30", T["d30"], info["neben_tag30"]["dur"], R["neben_tag30"])
    video("nbC", "neben_stehen", T["d30"] + info["neben_tag30"]["dur"], T["end"] - T["d30"] - info["neben_tag30"]["dur"], R["neben_stehen"], loop=True)

    # ---------- Texte ----------
    def text(id_, start, dur, html, top, size=96, color="#fff", cls="h", left=None, width=None, align="center"):
        pos = f"left:{left}px;width:{width}px;" if left is not None else "left:150px;width:780px;"
        els.append(f'<div id="{id_}" class="clip {cls}" data-start="{start:.2f}" data-duration="{dur:.2f}" data-track-index="5" '
                   f'style="position:absolute;top:{top}px;{pos}font-size:{size}px;color:{color};text-align:{align};z-index:30">'
                   f'<span class="in">{html}</span></div>')
        tw.append(f'tl.fromTo("#{id_} .in", {{y: 40, opacity: 0, scale: .9}}, {{y: 0, opacity: 1, scale: 1, duration: .28, ease: "back.out(2)"}}, {start + 0.02:.2f});')

    def day(id_, start, dur, nr, line, color=NEON):
        text(id_ + "d", start, dur, f'DAY {nr}<small> / 30</small>', 345, 120, "#fff")
        text(id_ + "l", start + 0.25, dur - 0.25, line, 485, 60, color, cls="h2")
        sound("swish", start, 0.6)

    text("hk1", 0, 2.6, f'HANG FROM A BAR<br><b style="color:{NEON}">EVERY DAY.</b>', 345, 96)
    text("hk2", 0.9, 1.7, 'HERE\'S WHAT HAPPENS', 570, 50, "#bbb", cls="h2")
    sound("whoosh", 0.05, 0.7)
    # Namensschilder über den Figuren
    els.append(f'<div id="tagA" class="clip tag" data-start="0.5" data-duration="2.1" data-track-index="6" '
               f'style="left:{LEFT_CX - 140}px;top:660px;color:{NEON};border-color:{NEON}"><span class="in">EVERY DAY</span></div>')
    els.append(f'<div id="tagB" class="clip tag" data-start="0.8" data-duration="1.8" data-track-index="6" '
               f'style="left:{RIGHT_CX - 140}px;top:790px;color:#9a9a9a;border-color:#555"><span class="in">NEVER</span></div>')
    tw.append('tl.fromTo("#tagA .in", {scale: 0}, {scale: 1, duration: .3, ease: "back.out(3)"}, 0.5);')
    tw.append('tl.fromTo("#tagB .in", {scale: 0}, {scale: 1, duration: .3, ease: "back.out(3)"}, 0.8);')
    sound("tick", 0.5, 0.6); sound("tick2", 0.8, 0.6)

    day("t1", T["d1"], T["d7"] - T["d1"], 1, f'FOREARMS <b style="color:{RED}">ON FIRE</b>')
    day("t7", T["d7"], T["d14"] - T["d7"], 7, f'YOUR BRAIN LEARNS<br>TO <b style="color:{NEON}">GRIP</b>', "#fff")
    day("t14", T["d14"], T["d21"] - T["d14"], 14, f'YOUR SPINE GETS <b style="color:{NEON}">SPACE</b>', "#fff")
    text("t14s", T["d14"] + 1.0, T["d21"] - T["d14"] - 1.0, "(while you hang)", 560, 40, "#9a9a9a", cls="h2")
    day("t21", T["d21"], T["d30"] - T["d21"], 21, f'SHOULDERS <b style="color:{NEON}">OPEN UP</b>', "#fff")
    text("t30d", T["d30"], T["bonus"] - T["d30"], 'DAY 30<small> / 30</small>', 345, 120)
    sound("swish", T["d30"], 0.6)

    # ---------- Stoppuhren ----------
    def timer(id_, start, dur, cx, top, ziel_s, count_dur, color=NEON, stop_at=None):
        els.append(f'<div id="{id_}" class="clip timer" data-start="{start:.2f}" data-duration="{dur:.2f}" data-track-index="7" '
                   f'style="left:{min(cx, 755) - 130}px;top:{top}px;color:{color}"><span class="in">0:00</span></div>')
        tw.append(f'tl.fromTo("#{id_} .in", {{opacity: 0}}, {{opacity: 1, duration: .15}}, {start:.2f});')
        tw.append(f'(function(){{const o={{v:0}}, el=document.querySelector("#{id_} .in"); tl.fromTo(o, {{v: 0}}, {{v: {ziel_s}, duration: {count_dur:.2f}, ease: "none", '
                  f'onUpdate(){{const s=Math.floor(o.v); el.textContent=Math.floor(s/60)+":"+String(s%60).padStart(2,"0");}}}}, {start + 0.1:.2f});}})();')
        # Ticks im Sekundentakt der Anzeige (gedeckelt, sonst Dauerrattern)
        k = min(int(ziel_s), 10)
        for j in range(k):
            sound("tick" if j % 2 == 0 else "tick2", start + 0.1 + count_dur * (j + 0.5) / k, 0.35)

    timer("tm1", T["d1"], T["d7"] - T["d1"], LEFT_CX, 600, 14, fall_t - 0.1, RED)
    timer("tm7", T["d7"], T["d14"] - T["d7"], LEFT_CX, 600, 35, 2.2)
    timer("tm14", T["d14"], T["d21"] - T["d14"], LEFT_CX, 600, 50, 2.2)
    timer("tm21", T["d21"], T["d30"] - T["d21"], LEFT_CX, 600, 65, 2.0)
    timer("tm30a", T["d30"], T["bonus"] - T["d30"], LEFT_CX, 470, 90, 2.6)
    timer("tm30b", T["d30"], T["bonus"] - T["d30"], RIGHT_CX, 470, 8, neben_fall_t + 0.05, "#9a9a9a")
    sound("land", T["d1"] + fall_t + 0.38, 1.0)
    sound("land", T["d30"] + neben_fall_t + 0.36, 1.0)
    # (früher zusätzlich "HIM: 0:08" als Text, doppelt zur grauen Stoppuhr)
    sound("outro", T["d30"] + 2.75, 0.8)

    # ---------- Effekte auf der Figur ----------
    def capsule(id_, a, b, start, dur, color, width=46):
        import math
        (x1, y1), (x2, y2) = a, b
        ln = math.hypot(x2 - x1, y2 - y1); ang = math.degrees(math.atan2(y2 - y1, x2 - x1))
        els.append(f'<div id="{id_}" class="clip fx" data-start="{start:.2f}" data-duration="{dur:.2f}" data-track-index="4" '
                   f'style="left:{x1:.0f}px;top:{y1 - width / 2:.0f}px;width:{ln:.0f}px;height:{width}px;'
                   f'transform-origin:0 50%;rotate:{ang:.1f}deg"><i class="glow" style="background:{color};box-shadow:0 0 30px 12px {color}"></i></div>')
        tw.append(f'tl.fromTo("#{id_} .glow", {{opacity: 0}}, {{opacity: .85, duration: .3}}, {start:.2f});')
        tw.append(f'tl.to("#{id_} .glow", {{opacity: .45, duration: .22, yoyo: true, repeat: {int(dur / 0.22) - 3}, ease: "sine.inOut"}}, {start + 0.3:.2f});')

    p1 = info["rn_tag1"]["punkte"][0]
    P1 = {k: to_video(v, L["rn_tag1"]) for k, v in p1.items()}
    for s in ("Left", "Right"):
        capsule(f"fa{s}", P1[s + "ForeArm"], P1[s + "Griff"], T["d1"] + 0.2, fall_t - 0.2, RED)
    sound("sizzle", T["d1"] + 0.3, 0.7); sound("sizzle", T["d1"] + 1.0, 0.6)

    # Nerven: Blitzlinie vom Griff über die Arme zur Brust
    for s in ("Left", "Right"):
        pts = [P[s + "Griff"], P[s + "ForeArm"], P[s + "Arm"], P["Spine"]]
        path = " ".join(f"{x:.0f},{y:.0f}" for x, y in pts)
        els.append(f'<svg id="nv{s}" class="clip fxs" data-start="{T["d7"] + 0.3:.2f}" data-duration="{T["d14"] - T["d7"] - 0.3:.2f}" '
                   f'data-track-index="4" width="{W}" height="{HV}" viewBox="0 0 {W} {HV}">'
                   f'<polyline points="{path}" fill="none" stroke="{NEON}" stroke-width="9" stroke-linejoin="round" '
                   f'stroke-linecap="butt" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" style="filter:drop-shadow(0 0 10px {NEON})"/></svg>')
        tw.append(f'tl.fromTo("#nv{s} polyline", {{strokeDashoffset: 1}}, {{strokeDashoffset: 0, duration: .45, ease: "power2.in"}}, {T["d7"] + 0.35:.2f});')
        tw.append(f'tl.fromTo("#nv{s} polyline", {{opacity: 1}}, {{opacity: .35, duration: .08, yoyo: true, repeat: 15, ease: "none"}}, {T["d7"] + 0.85:.2f});')
    sound("zap", T["d7"] + 0.35, 0.7); sound("zap", T["d7"] + 1.4, 0.5)

    # Wirbelsäule: Wirbel vom Hals bis zur Hüfte, Abstände wachsen
    top_, bot = P["neck"], P["Hips"]
    n_w = 7
    for j in range(n_w):
        f = j / (n_w - 1)
        x = top_[0] + (bot[0] - top_[0]) * f; y = top_[1] + (bot[1] - top_[1]) * f
        dy = (f - 0.5) * 34  # beim Dehnen auseinander
        els.append(f'<div id="vb{j}" class="clip vert" data-start="{T["d14"] + 0.3:.2f}" data-duration="{T["d21"] - T["d14"] - 0.3:.2f}" '
                   f'data-track-index="4" style="left:{x - 26:.0f}px;top:{y - 11:.0f}px"><i></i></div>')
        tw.append(f'tl.fromTo("#vb{j} i", {{scale: 0, opacity: 0}}, {{scale: 1, opacity: 1, duration: .2, ease: "back.out(2)"}}, {T["d14"] + 0.3 + j * 0.05:.2f});')
        tw.append(f'tl.fromTo("#vb{j} i", {{y: 0}}, {{y: {dy:.0f}, duration: .9, ease: "power3.inOut"}}, {T["d14"] + 1.0:.2f});')
    sound("crack", T["d14"] + 1.05, 0.9)

    # Schultern: Ringe gehen auf
    for s in ("Left", "Right"):
        x, y = P[s + "Arm"]
        els.append(f'<div id="sh{s}" class="clip ring" data-start="{T["d21"] + 0.3:.2f}" data-duration="{T["d30"] - T["d21"] - 0.3:.2f}" '
                   f'data-track-index="4" style="left:{x - 60:.0f}px;top:{y - 60:.0f}px"><i></i><i></i></div>')
        tw.append(f'tl.fromTo("#sh{s} i", {{scale: .3, opacity: 1}}, {{scale: 1.8, opacity: 0, duration: .9, stagger: .3, repeat: 1, ease: "power2.out"}}, {T["d21"] + 0.3:.2f});')
    sound("sparkle", T["d21"] + 0.35, 0.7); sound("sparkle", T["d21"] + 0.65, 0.6)

    # ---------- Bonus ----------
    text("bn1", T["bonus"], T["cta"] - T["bonus"], f'BONUS:<br><b style="color:{NEON}">YOU GET TALLER.</b>', 345, 92)
    text("bn2", T["bonus"] + 1.2, T["cta"] - T["bonus"] - 1.2, 'for like an hour.', 570, 58, "#bbb", cls="h2")
    sound("boing", T["bonus"] + 0.05, 0.7)
    sound("tick", T["bonus"] + 1.2, 0.6)
    text("ct1", T["cta"], T["end"] - T["cta"], f'HOW LONG<br>CAN <b style="color:{NEON}">YOU</b> HANG?', 345, 104)
    text("ct2", T["cta"] + 0.7, T["end"] - T["cta"] - 0.7, 'comment your time 👇', 580, 54, "#bbb", cls="h2")
    sound("whoosh", T["cta"], 0.7); sound("sparkle", T["cta"] + 0.7, 0.6)

    # ---------- Stange (lange Stange mit zwei Pfosten) ----------
    stange = (f'<div id="bar" style="position:absolute;left:50px;top:{stange_y - 9:.0f}px;width:{W - 100}px;height:18px;'
              f'border-radius:9px;background:linear-gradient(#e9e9e9,#8a8a8a);border:3px solid {INK};z-index:8"></div>'
              f'<div id="postL" style="position:absolute;left:40px;top:{stange_y - 14:.0f}px;width:26px;height:{BODEN_Y - stange_y + 14:.0f}px;'
              f'background:linear-gradient(90deg,#444,#2a2a2a);border:3px solid {INK};border-radius:6px;z-index:7"></div>'
              f'<div id="postR" style="position:absolute;left:{W - 66}px;top:{stange_y - 14:.0f}px;width:26px;height:{BODEN_Y - stange_y + 14:.0f}px;'
              f'background:linear-gradient(90deg,#444,#2a2a2a);border:3px solid {INK};border-radius:6px;z-index:7"></div>')

    html = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width={W}, height={HV}" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      @font-face {{ font-family: "Anton"; src: url("assets/fonts/anton-latin-400-normal.woff2"); }}
      @font-face {{ font-family: "Manrope"; font-weight: 700; src: url("assets/fonts/manrope-latin-700-normal.woff2"); }}
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: {W}px; height: {HV}px; overflow: hidden; background: #08090c; }}
      #root {{ width: 100%; height: 100%; position: relative; }}
      #bg {{ position: absolute; inset: 0; background: radial-gradient(ellipse 70% 45% at 30% 52%, #1b2230 0, #0e1118 55%, #08090c 85%); }}
      #floor {{ position: absolute; left: 0; right: 0; top: {BODEN_Y}px; bottom: 0; background: linear-gradient(#15181f, #0a0b0e); border-top: 4px solid #2a2f3a; }}
      .h {{ font-family: "Anton"; line-height: 1.02; letter-spacing: 1px; text-shadow: 0 6px 0 #000; }}
      .h small {{ font-size: .4em; color: #8a8a8a; letter-spacing: 3px; }}
      .h2 {{ font-family: "Anton"; line-height: 1.05; letter-spacing: 1px; text-shadow: 0 4px 0 #000; }}
      .in {{ display: inline-block; }}
      .tag {{ position: absolute; width: 280px; text-align: center; font-family: "Anton"; font-size: 44px; z-index: 30; }}
      .tag .in {{ padding: 4px 18px; border: 4px solid; border-color: inherit; border-radius: 12px; background: #000a; }}
      .timer {{ position: absolute; width: 260px; text-align: center; font-family: "Anton"; font-size: 88px; z-index: 30; text-shadow: 0 0 24px currentColor, 0 5px 0 #000; }}
      .fx {{ position: absolute; z-index: 20; mix-blend-mode: screen; }}
      .fx .glow {{ position: absolute; inset: 8px; border-radius: 30px; display: block; filter: blur(6px); }}
      .fxs {{ position: absolute; left: 0; top: 0; z-index: 20; }}
      .vert {{ position: absolute; width: 52px; height: 22px; z-index: 20; }}
      .vert i {{ position: absolute; inset: 0; border-radius: 9px; background: {NEON}; border: 3px solid {INK}; box-shadow: 0 0 14px {NEON}; display: block; }}
      .ring {{ position: absolute; width: 120px; height: 120px; z-index: 20; }}
      .ring i {{ position: absolute; inset: 0; border-radius: 50%; border: 6px solid {NEON}; box-shadow: 0 0 16px {NEON}; display: block; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{T['end']}" data-width="{W}" data-height="{HV}">
      <div id="bg"></div>
      <div id="floor"></div>
      {stange}
      {chr(10).join('      ' + e for e in els)}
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
    print("index.html geschrieben,", len(els), "Elemente,", len(sfx), "Töne, Stange y", round(stange_y))


if __name__ == "__main__":
    main()
