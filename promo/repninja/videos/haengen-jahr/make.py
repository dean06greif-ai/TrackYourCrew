"""RepNinja "Ein Jahr jeden Tag an der Stange hängen" (Dean 2026-12-08).

Fortschritt der Übung (Tag + Zeit zählen hoch) und gleichzeitig, was im Körper passiert.
Ruhigeres Tempo als die Probe: ein Satz = eine Szene (bei langen Sätzen zwei Einstellungen).

  python make.py <stimme>     Stimme aus assets/voice/<stimme>/<id>.wav (Entwurf: entwurf, Endfassung: adam)
  danach: node <skills>/hyperframes/scripts/plugin-cli.mjs render --output jahr_<stimme>.mp4
Geräusche: Sonniss-Kasten C:/Users/dean0/Desktop/Claude/_tools/sounds/repninja-kit (nie ins Repo).
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
A = HERE / "assets"
KEYS_OLD = HERE.parent / "haengen-probe" / "keys"
KEYS_NEW = HERE / "keys"
KIT = Path("C:/Users/dean0/Desktop/Claude/_tools/sounds/repninja-kit")
ALT = HERE.parent / "haengen" / "assets"
W, H = 1080, 1920
NEON, RED, CYAN = "#CCFF00", "#FF3B30", "#7FF6FF"
VOICE = sys.argv[1] if len(sys.argv) > 1 else "entwurf"

# Szenen je Satz: Tag/Zeit-Anzeige (oder None), Textschlag, Einstellungen (Anteil am Satz, Bild, Kamera von, bis)
# Kamera = (scale, x, y)
SCENES = {
    "v1": dict(day=1, time="0:30", text=None, hold=0.3,
               shots=[(0, "anker", (1.00, 0, 0), (1.03, 0, 10))]),
    "v1b": dict(text=("EASY.", "#fff"), tw="easy", hold=0.3,             # erst locker und überheblich
                cont=True,   # Bild von "Day one" läuft weiter (Dean: Grinse-Bild raus)
                shots=[(0, "anker", (1.03, 0, 10), (1.05, 0, 14))]),
    "v1c": dict(text=None, hold=1.0,                          # dann fängt er an zu zittern (genau bei "shaking")
                cont=True,
                shots=[(0, "anker", (1.05, 0, 14), (1.05, 0, 14)), ("then", "n_strain1", (1.05, 0, 14), (1.06, 0, 16), .12), ("shak", "n_shake2", (1.06, 0, 16), (1.07, 0, 18))]),
    "v2": dict(text=("FOREARMS<br>BURNING", RED), tw="forearm", hold=0.3, cont=True,   # Dean: rote Arme erst bei "Your forearms"
               shots=[(0, "n_shake2", (1.07, 0, 18), (2.0, 0, 1000), 0, "power1.in"), ("your", "s4_forearm", (1.16, 0, 120), (1.13, 0, 100))]),
    "v2b": dict(text=("NO<br>OXYGEN", RED), tw="oxygen", fall=0.9, slip_at="slip", face_at="and", once="squeeze",   # warum es brennt: Muskeln drücken die eigenen Adern zu
                shots=[(0, "s4_vessel_b", (1.13, 0, 100), (1.15, 0, 100), .35), ("and", "s6_face", (1.00, 0, 0), (1.03, 0, -10), .3), ("you", "n_slip2", (1.04, 0, 0), (1.04, 0, 12), .15)]),
    "v2c": dict(text=("AGAIN.", NEON), tw="again", hold=0.4, cont=True,   # Dean: Satz schon während er noch liegt
                shots=[(0, "n_flop_ns", (1.01, 0, -2), (1.04, 0, -8)), ("stand", "n_standup", (1.00, 0, 0), (1.04, 0, -10), .2)]),
    "v3": dict(day=7, time="0:40", text=("YOU GOT<br>STRONGER", NEON), tw="strong", hold=1.1,
               once="stronger", shots=[(0, "n_smirk", (1.04, 0, 15), (1.00, 0, 0))]),
    "v4": dict(day=30, time="1:00", text=("SPINE GETS<br>SPACE", CYAN), tw="spine",
               shots=[(0, "s7_spine", (1.00, 0, 20), (1.05, 0, 0))]),
    "v5": dict(text=("A LITTLE<br>TALLER", NEON), tw="little",
               shots=[(0, "n_taller", (1.04, 0, 15), (1.00, 0, 0))]),
    "v6": dict(day=90, time="1:30", text=("SHOULDERS<br>OPEN UP", CYAN), tw="open", once="open",
               shots=[(0, "n_shoulders", (1.00, 0, 0), (1.05, 0, 15))]),
    "v7": dict(day=180, time="2:30", text=("THE BAR STARTS<br>TO FEAR YOU", "#fff"), tw="bar", hold=1.3,   # Dean: verbogene Stange länger zeigen   # biegt sich ab "bar" in zwei Stufen
               shots=[(0, "n_bar_straight", (1.02, 0, 8), (1.02, 0, 8)), ("bar", "n_bar_half", (1.02, 0, 8), (1.02, 0, 8), .25),
                      ("fear", "n_bar_bend", (1.02, 0, 8), (1.03, 0, 10), .25)]),
    "v8": dict(day=365, time="4:00", text=("ONE ARM.", NEON), tw="arm",
               shots=[(0, "anker", (1.00, 0, 0), (1.03, 0, 10)), ("even", "n_onearm", (1.06, 0, 20), (1.00, 0, 0))]),
    "v8b": dict(text=("FEWER THAN <b style=\"color:#fff\">1%</b>", NEON), tw="one", hold=1.0, cont=True,
                shots=[(0, "n_onearm", (1.00, 0, 0), (1.04, 0, 10))]),
    "v9": dict(text=("STRONG GRIP<br>= LIVE LONGER", NEON), tw="strong", hold=1.1, cont=True,
               shots=[(0, "n_old", (1.00, 0, 0), (1.04, 0, 12), .7)]),
    "v10": dict(text=("YOUR DAY 1<br>STARTS TODAY", NEON), end=True, calm=True, hold=0.4,   # ruhiges Ende beim Opa
                shots=[(0, "n_old_end", (1.10, 0, 95), (1.12, 0, 110))]),
    "v11": dict(text=None, calm=True,
                shots=[(0, "n_old_end", (1.12, 0, 110), (1.13, 0, 110))]),
}
ORDER = list(SCENES)
# Zwischenbild (<bild>_b) im Wechsel: Sekunden pro Bild. Zittern in px (auf Zweiern).
FLICK = {"n_hey": 0.40, "n_shake2": 0.13, "n_intro": 0.38, "n_onearm": 0.30}   # nur echte Dauerbewegung (Winken, Zittern, Schweben)
# Einmal-Wechsel statt Hin und Her: erst Vorher-Bild, bei Anteil x des Satzes weich zum Hauptbild
ONCE = {"n_shoulders": ("n_shoulders_closed", 0.42, .35), "n_smirk": ("anker", 0.8, .3), "s4_vessel_b": ("s4_vessel_a", 0.2, .6)}
# Atemgeräusche (ElevenLabs Sound Effects, Entwurf), in prep() auf gleiche Lautheit gebracht
BREATH = Path("C:/Users/dean0/AppData/Local/Temp/claude/094042c15cf54260/4f96b68c-2d1c-44fd-99fd-07091a49d5f7/scratchpad/atem")
BREATHS = {"br_calm": "calm_1", "br_shake": "shake_3", "br_strain": "strain_2", "br_pant": "pant_1"}
JITTER = {}   # ganzes Bild zittern lassen: verworfen (Hintergrund wackelt mit)
PRE = ["v0a", "v0b"]
SFX = 0.5          # alle Geräusche leiser (Dean: zu intensiv)
GAP = 0.75         # Luft zwischen zwei Sätzen
STAGE_GAP = 1.10   # vor einem neuen Tag: Übergang mit Zählwerk
TAIL = 2.5         # Abspann nach dem letzten Satz


WORDS_FILE = HERE / f"words_{VOICE}.json"
WORDS = json.loads(WORDS_FILE.read_text(encoding="utf-8")) if WORDS_FILE.exists() else {}


def wt(vid, word, n=0, frac=0.5, dur=None):
    """Sekunden ab Satzbeginn, an denen das n-te Wort mit diesem Anfang beginnt (sonst Anteil frac)."""
    hits = [a for w, a, _ in WORDS.get(vid, []) if w.startswith(word)]
    if len(hits) > n:
        return hits[n]
    print(f"  Wort fehlt: {vid} '{word}'")
    return frac * (dur or 1)


def voice():
    out = {}
    for vid in PRE + ORDER:
        src = A / "voice" / VOICE / f"{vid}.wav"
        dst = A / "voice" / VOICE / f"fx_{vid}.wav"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-af",
                        "silenceremove=start_periods=1:start_threshold=-42dB,areverse,"
                        "silenceremove=start_periods=1:start_threshold=-42dB,areverse,"
                        + ("afade=t=in:d=0.01,highpass=f=60,loudnorm=I=-15:TP=-1.5" + (",volume=0.62:enable='lt(t,1.5)'" if vid == "v0a" else "") if VOICE == "adam" else
                        "afade=t=in:d=0.01,highpass=f=90,acompressor=threshold=-18dB:ratio=3:attack=5:release=80:makeup=4,"
                        "aecho=0.8:0.5:45|90:0.16|0.08,alimiter=limit=0.95"), "-ar", "48000", str(dst)], check=True)
        sr, x = wavfile.read(dst)
        out[vid] = len(x) / sr
    return out


def prep():
    (A / "keys").mkdir(parents=True, exist_ok=True)
    (A / "audio").mkdir(parents=True, exist_ok=True)
    shutil.copytree(ALT / "fonts", A / "fonts", dirs_exist_ok=True)
    shutil.copy(ALT / "audio" / "tick.wav", A / "audio" / "tick.wav")
    for p in KIT.glob("*.wav"):
        shutil.copy(p, A / "audio" / p.name)
    imgs = {s[1] for sc in SCENES.values() for s in sc["shots"]} | {"s2_jump", "s1_grip", "n_crouch", "n_intro", "n_fall", "n_hey", "n_flop", "n_point", "n_slip1", "n_slip2"}
    imgs |= {f"{i}_b" for i in FLICK} | {v[0] for v in ONCE.values()}
    for dst, src in BREATHS.items():
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(BREATH / f"{src}.mp3"), "-af",
                        "silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-18:TP=-2", "-ar", "48000",
                        str(A / "audio" / f"{dst}.wav")], check=True)
    for name in imgs:
        src = KEYS_NEW / f"{name}.png" if (KEYS_NEW / f"{name}.png").exists() else KEYS_OLD / f"{name}.png"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-q:v", "3", str(A / "keys" / f"{name}.jpg")], check=True)
    for k in ("s9_slip", "s10_land"):
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(KEYS_OLD / f"{k}.png"), "-q:v", "3", str(A / "keys" / f"{k}.jpg")], check=True)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(KEYS_OLD / f"{k}.png"), "-vf",
                        "format=gray,negate,lutyuv=y='if(gt(val,150),255,if(gt(val,90),110,0))'", "-q:v", "3",
                        str(A / "keys" / f"{k}_imp.jpg")], check=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(KEYS_NEW / "n_point.png"), "-vf",
                    "format=gray,negate,lutyuv=y='if(gt(val,150),255,if(gt(val,90),110,0))'", "-q:v", "3",
                    str(A / "keys" / "n_point_imp.jpg")], check=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(KEYS_OLD / "s1_grip.png"), "-vf",
                    "format=gray,negate,lutyuv=y='if(gt(val,150),255,if(gt(val,90),110,0))'", "-q:v", "3",
                    str(A / "keys" / "s1_grip_imp.jpg")], check=True)


def main():
    prep()
    dur = voice()
    # Zeitplan der Sätze
    global INTRO
    a0a = 0.30
    a0b = a0a + dur["v0a"] + 0.70
    jump = a0b + dur["v0b"] + 0.05
    INTRO = jump + 1.50
    at, t = {"v0a": a0a, "v0b": a0b}, INTRO
    for i, vid in enumerate(ORDER):
        if i:
            t += STAGE_GAP if "day" in SCENES[vid] else GAP
        at[vid] = t
        t += dur[vid] + SCENES[vid].get("fall", 0) + SCENES[vid].get("hold", 0.35)   # Dean: nicht so schnell wegschneiden
    END = round(t + TAIL, 2)

    els, tw, sfx, hud = [], [], [], []
    slip_t = None
    # Absprung in drei Phasen: Hocke (Kamera sinkt mit), Sprung (Figur fliegt durchs Bild), Griff
    g = jump + 0.50
    D0 = dur["v0a"]
    w_hey = a0a + wt("v0a", "hey", frac=0.0, dur=D0)
    p0 = a0a + wt("v0a", "you", frac=0.12, dur=D0)          # "You there!": zeigt mit Wucht auf dich
    w_what = a0a + wt("v0a", "what", frac=0.30, dur=D0)
    w_bar = a0a + wt("v0a", "bar", frac=0.55, dur=D0)        # Stange erst zeigen, wenn sie genannt wird
    w_jump = a0b + wt("v0b", "jump", frac=0.5, dur=dur["v0b"])   # Hocke genau bei "Jump"
    shots = [(0.0, p0, "n_hey", (1.00, 0, 0), (1.03, 0, 0)),
             (p0, 0.08, "n_point_imp", (1.06, 0, 0), (1.06, 0, 0)),
             (p0 + .08, w_what - p0 - .08, "n_point", (1.08, 0, 0), (1.00, 0, 0)),
             (w_what, w_jump - w_what, "n_intro", (1.00, 40, 0), (1.00, 40, 0)),
             (w_jump, jump - w_jump, "n_crouch", (1.00, 0, 0), (1.05, 0, 20)),
             (jump, 0.50, "s2_jump", (1.15, 0, 300), (1.05, 0, -100)),
             (g, 0.10, "s1_grip_imp", (1.05, 0, 0), (1.05, 0, 0)),
             (g + .10, INTRO - g - .10, "s1_grip", (1.10, 0, 0), (1.00, 0, 0))]
    shakes = [(g, 0.45, 30), (p0, 0.35, 26)]
    flashes = [(g + .10, "#fff"), (w_jump, "#ffffff55"), (p0 + .08, "#fff"), (w_what, "#CCFF0055")]

    def soft(name, st, du, vol=0.7):
        """Geräusch auf Länge du gekürzt und weich ausgeblendet (nichts läuft hart in die Stimme)."""
        if du < .25:
            return
        out = A / "audio" / f"{name}_{int(du * 100)}.wav"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(A / "audio" / f"{name}.wav"), "-af",
                        f"atrim=0:{du:.2f},afade=t=in:d=0.08,afade=t=out:st={max(0, du - .35):.2f}:d=0.35", str(out)], check=True)
        sound(out.stem, st, du, vol)

    def sound(name, st, du=None, vol=0.7):
        d = f'data-duration="{du:.2f}" ' if du else ""
        sfx.append(f'<audio id="a{len(sfx)}" class="clip" src="assets/audio/{name}.wav" data-start="{st:.2f}" {d}'
                   f'data-track-index="{10 + len(sfx) % 8}" data-volume="{vol * SFX:.2f}"></audio>')

    def slam(id_, st, du, html, top, size, color="#fff", rot=-3, calm=False):
        els.append(f'<div id="{id_}" class="clip t" data-start="{st:.2f}" data-duration="{du:.2f}" data-track-index="4" '
                   f'style="top:{top}px;font-size:{size}px;color:{color}"><span class="in" style="transform:rotate({0 if calm else rot}deg)">{html}</span></div>')
        if calm:
            tw.append(f'tl.fromTo("#{id_} .in", {{y:30, opacity:0}}, {{y:0, opacity:1, duration:.6, ease:"power2.out"}}, {st:.2f});')
        else:
            tw.append(f'tl.fromTo("#{id_} .in", {{scale:2.2, opacity:0}}, {{scale:1, opacity:1, duration:.14, ease:"power4.out"}}, {st:.2f});')
        tw.append(f'tl.to("#{id_} .in", {{scale:1.05, duration:{max(.1, du - .14):.2f}, ease:"none"}}, {st + .14:.2f});')

    sound("whoosh_wind", jump - .05, vol=.7)
    sound("hit_metal_ring", g, vol=.6)
    sound("hit_punch_body", g, 0.6, .7)            # Griff mit Wucht
    sound("hit_punch_anime", p0, vol=.7)    # Zeigen mit Wucht
    sound("stinger_powerup", w_what, 1.5, .35)                                        # Stange erscheint wie ein Gegenstand
    slam("t_hey", w_hey, p0 - w_hey, "HEY!", 1250, 170)
    slam("t_you", p0, w_what - p0, f'<b style="color:{NEON}">YOU</b> THERE!', 1250, 150)
    w_every = a0a + wt("v0a", "every", frac=0.7, dur=D0)
    slam("t_title", w_every, a0b - w_every, f'1 YEAR.<br><b style="color:{NEON}">EVERY DAY.</b>', 1180, 150)
    for vid in PRE:
        sfx.append(f'<audio id="vo{vid}" class="clip" src="assets/voice/{VOICE}/fx_{vid}.wav" data-start="{at[vid]:.2f}" '
                   f'data-duration="{dur[vid]:.2f}" data-track-index="9" data-volume="1"></audio>')

    def sstart(i):
        v = ORDER[i]
        return INTRO if i == 0 else at[v] - (STAGE_GAP if "day" in SCENES[v] else GAP)

    prev_day, prev_t = 0, "0:00"
    for i, vid in enumerate(ORDER):
        sc, st = SCENES[vid], at[vid]
        scene_start = sstart(i)
        nxt = sstart(i + 1) if i + 1 < len(ORDER) else END
        cut = st + dur[vid] + sc.get("linger", 0.15) if sc.get("fall") else nxt
        if sc.get("slip_at"):
            cut = st + wt(vid, sc["slip_at"], frac=0.1, dur=dur[vid])
        for k, shot in enumerate(sc["shots"]):
            frac, img, c0, c1 = shot[:4]
            xf = shot[4] if len(shot) > 4 else 0
            if k == 0 and i and "day" not in sc and not sc.get("cont") and not xf:
                xf = .4   # Dean: kein weißes Aufblitzen, Bilder gehen ineinander über
            sease = shot[5] if len(shot) > 5 else "power1.out"
            rel = lambda f: wt(vid, f, dur=dur[vid]) if isinstance(f, str) else f * dur[vid]
            s0 = scene_start if k == 0 else st + rel(frac)
            s1 = cut if k + 1 >= len(sc["shots"]) else st + rel(sc["shots"][k + 1][0])
            shots.append((s0, s1 - s0, img, c0, c1, sease, xf))
            if img == "s4_forearm" and vid == "v2":
                flashes.append((s0, "#FF3B3088"))
        if sc.get("zoomend"):   # zum Schluss auf die Arme zoomen (Übergang in die Nahaufnahme danach)
            z0, zdu, zimg, zc0, zc1 = shots.pop()
            zt = sc["zoomend"]
            shots += [(z0, zdu - 1.1, zimg, zc0, zc1), (z0 + zdu - 1.1, 1.1, zimg, zc1, zt, "power1.in")]
            flashes.append((z0 + zdu, "#FF3B3088"))
        if vid == "v2":
            b0 = st
            b1 = at["v2b"] + wt("v2b", "and", frac=0.0, dur=dur["v2b"])
            n = int((b1 - b0) / .9)
            els.append(f'<div id="burn" class="clip burn" data-start="{b0:.2f}" data-duration="{b1 - b0:.2f}" data-track-index="3"></div>')
            tw.append(f'tl.fromTo("#burn", {{opacity:.05}}, {{opacity:.45, duration:.45, ease:"sine.inOut", repeat:{2 * n - 1}, yoyo:true}}, {b0:.2f});')
        if sc.get("fall"):   # Arme geben auf: abrutschen, fallen, aufschlagen
            text_end = st + wt(vid, sc["face_at"], frac=0.0, dur=dur[vid]) - .3 if sc.get("face_at") else (st + dur[vid] + .05 if sc.get("text_voice") else cut)
            z0 = cut                                           # Dean: schnell, ein Fall statt Bilderfolge
            sound("sfx_slip", z0 - .1, 0.8, .55)   # dezentes Abrutschen
            slip_t = z0
            cut = z0 + 0.28                                    # Hände rutschen ab: kurz aus den Armen rauszoomen
            land = cut + 0.30
            shots += [(z0, cut - z0, "n_fall", (1.06, 0, -60), (1.06, 0, -40), "none", .1),
                      (cut, land - cut, "n_fall", (1.06, 0, -40), (1.08, 0, 150), "power3.in"),   # dann fällt er, zum Ende immer schneller
                      (land, .45, "n_flop_ns", (1.15, 0, 150), (1.00, 0, 0), "power2.out"),   # Dean: Kamera fährt mit nach unten
                      (land + .45, nxt - land - .45, "n_flop_ns", (1.00, 0, 0), (1.01, 0, -2))]   # Tag 1: platt und schwach, nicht episch
            # Sternchen kreiseln über dem Kopf (Kopfmitte im Bild 512/705, bis er aufsteht)
            s_end = at["v2c"] + wt("v2c", "stand", dur=dur["v2c"]) + .2
            for k in range(4):
                els.append(f'<div id="star{k}" class="clip star" data-start="{land + .45:.2f}" data-duration="{s_end - land - .45:.2f}" data-track-index="8">'
                           '<svg viewBox="-12 -12 24 24"><path d="M0-10L2.8-3.2 10-3 4.3 1.6 6.4 9 0 4.8-6.4 9-4.3 1.6-10-3-2.8-3.2Z" '
                           'fill="#FFE135" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg></div>')
                n_f = int((s_end - land) * 30)
                for f in range(n_f + 1):
                    t = f / 30
                    u = t / max(.01, s_end - land)
                    sc_ = 1.00 + .04 * u
                    cy = 1020 + sc_ * (705 * 1.328 - 1020) - 8 * u - 115
                    ang = t * 2 * np.pi / 1.1 + k * np.pi / 2
                    x = 580 + np.cos(ang) * 135 * 1.328 * sc_
                    y = cy + np.sin(ang) * 30 * 1.328 * sc_
                    z = .95 + .35 * np.sin(ang)
                    tw.append(f'tl.set("#star{k}", {{x:{x - 28:.1f}, y:{y - 28:.1f}, scale:{z:.2f}, rotation:{t * 360 % 360:.0f}}}, {land + t:.3f});')
            els.append(f'<div id="fallfx" class="clip streaks" data-start="{z0 + .1:.2f}" data-duration="{land - z0 - .1:.2f}" data-track-index="3"></div>')
            tw.append(f'tl.fromTo("#fallfx", {{backgroundPositionY:"0px", opacity:.9}}, {{backgroundPositionY:"-900px", opacity:.6, duration:{land - z0 - .1:.2f}, ease:"none"}}, {z0 + .1:.2f});')
            shakes.extend([(land, 0.25, 12)])
            sound("sfx_thud", land, 0.8, .45); soft("sfx_dizzy", land + .15, 1.6, .6)   # klassischer Verwirrt-Ton zu den Sternchen
        # neuer Tag: Blitz, Stoß, Zählwerk
        if "day" in sc:
            flashes.append((scene_start, "#fff" if i else NEON))
            sound("whoosh_short", scene_start - .1, vol=.3)
            hud.append((scene_start, sc["day"], sc["time"], prev_day, prev_t))
            prev_day, prev_t = sc["day"], sc["time"]
        elif sc.get("cont"):
            pass
        elif False:
            pass
            pass
        if sc.get("text"):
            html, col = sc["text"]
            top = 1050 if sc.get("end") else 1260
            size = 150 if sc.get("end") else 120
            if sc.get("big"):
                top, size = 1150, 230
            t0 = st + (wt(vid, sc["tw"], dur=dur[vid]) if sc.get("tw") else .05)
            if vid == "v10":   # Satz bleibt bis zum Schluss stehen, die Adresse kommt darunter
                cut = END
            te = text_end if sc.get("fall") else cut
            if i + 1 < len(ORDER) and not sc.get("fall"):
                ns = SCENES[ORDER[i + 1]]
                nxf = ns["shots"][0][4] if len(ns["shots"][0]) > 4 else (.4 if "day" not in ns and not ns.get("cont") else 0)
                te -= nxf   # Text weg, bevor das nächste Bild überblendet
            slam(f"t_{vid}", t0, te - t0, html, (1000 if vid == "v10" else top), (130 if vid == "v10" else size), col, calm=sc.get("calm", False))
        sfx.append(f'<audio id="vo{vid}" class="clip" src="assets/voice/{VOICE}/fx_{vid}.wav" data-start="{st:.2f}" '
                   f'data-duration="{dur[vid]:.2f}" data-track-index="9" data-volume="1"></audio>')

    # Szenen-Geräusche
    A_ = at
    pass                       # locker
    if False:   # Dean 2026-12-09: Zitter-/Kampfgeräusche generell raus
      soft("br_shake", A_["v1c"] + wt("v1c", "shak", dur=dur["v1c"]), A_["v2"] - .15 - A_["v1c"] - wt("v1c", "shak", dur=dur["v1c"]), .75)   # Zittern, endet vor "Thirty seconds"
    e2 = A_["v2"] + dur["v2"] + .05
    if False:
      soft("br_strain", e2, A_["v2b"] - .1 - e2, .7)               # Pressen nur in der Pause
      soft("br_strain", A_["v2b"] + dur["v2b"] + .05, 1.3, .8)     # nach "Just burn": er kämpft, rutscht ab

    sound("stinger_powerup", A_["v2c"] + wt("v2c", "again", dur=dur["v2c"]), 1.6, .35)



    bend = A_["v7"] + wt("v7", "fear", dur=dur["v7"])
    sound("hit_metal_tap", A_["v7"] + wt("v7", "bar", dur=dur["v7"]), vol=.5)   # erstes Nachgeben
    sound("hit_metal_ring", bend, vol=.6)
    shakes.append((bend, 0.35, 16))   # Stange gibt nach
    sound("braam_1", A_["v8"] + wt("v8", "arm", dur=dur["v8"]) - .3, 4.0, .28)



   # Ende entspannt: kein Schlag, kein Ruck

    # Bilder
    at_once = {img: at[v] + (wt(v, SCENES[v]["once"], dur=dur[v]) if SCENES[v].get("once") else dur[v] * fr)
               for img, (_, fr, _d) in ONCE.items() for v in ORDER if any(sh[1] == img for sh in SCENES[v]["shots"])}
    rng = np.random.default_rng(5)
    for i, sh in enumerate(shots):
        st, du, img, c0, c1 = sh[:5]
        ease = sh[5] if len(sh) > 5 else "power1.out"
        xf = sh[6] if len(sh) > 6 else 0
        if xf:
            st, du = st - xf, du + xf
        b = f'<img class="b" src="assets/keys/{img}_b.jpg" alt="">' if img in FLICK else ""
        if img in ONCE:
            b = f'<img class="b" src="assets/keys/{ONCE[img][0]}.jpg" alt="" style="opacity:1">'
            sw = at_once[img]
            tw.append(f'tl.fromTo("#sh{i} .b", {{opacity:1}}, {{opacity:0, duration:{ONCE[img][2]}, ease:"power2.inOut", immediateRender:false}}, {sw:.2f});')
            tw.append(f'tl.set("#sh{i} .b", {{opacity:1}}, {st:.2f});')
            pass
        els.append(f'<div id="sh{i}" class="clip shot" data-start="{round(st, 2):.2f}" data-duration="{round(st + du, 2) - round(st, 2) + .04:.2f}" data-track-index="{2 + i % 2 if xf else 1 + i % 2 * 19}"'
                   + (f' style="z-index:5"' if xf else '') + '>'
                   f'<div class="jit"><img src="assets/keys/{img}.jpg" alt="">{b}</div></div>')
        tw.append(f'tl.fromTo("#sh{i} img", {{scale:{c0[0]}, x:{c0[1]}, y:{c0[2]}}}, '
                  f'{{scale:{c1[0]}, x:{c1[1]}, y:{c1[2]}, duration:{du:.2f}, ease:"{ease}"}}, {st:.2f});')
        if xf:
            tw.append(f'tl.fromTo("#sh{i} .jit", {{opacity:0, filter:"blur(10px)", y:-18}}, {{opacity:1, filter:"blur(0px)", y:0, duration:{xf:.2f}, ease:"sine.inOut"}}, {st:.2f});')
            if i and len(shots[i - 1]) and shots[i - 1][0] + shots[i - 1][1] <= sh[0] + .01:   # vorheriges Bild verwischt mit
                tw.append(f'tl.fromTo("#sh{i - 1} .jit", {{filter:"blur(0px)"}}, {{filter:"blur(10px)", duration:{xf:.2f}, ease:"sine.in", immediateRender:false}}, {st:.2f});')
        if img in FLICK:
            step, k, on = FLICK[img], 0, False
            while st + k * step < st + du:
                tw.append(f'tl.set("#sh{i} .b", {{opacity:{1 if on else 0}}}, {st + k * step:.3f});')
                on, k = not on, k + 1
        a = JITTER.get(img, 0)
        if a:
            for k in range(int(du * 15)):
                tw.append(f'tl.set("#sh{i} .jit", {{x:{rng.uniform(-a, a):.1f}, y:{rng.uniform(-a, a):.1f}}}, {st + k / 15:.3f});')
    # Staub, der langsam durchs Bild schwebt
    for k in range(22):
        x, y0, sz, d0 = rng.uniform(0, W), rng.uniform(200, H), rng.uniform(4, 11), rng.uniform(0, 4)
        els.append(f'<div id="du{k}" class="clip dust" data-start="0" data-duration="{END}" data-track-index="7" '
                   f'style="left:{x:.0f}px;top:{y0:.0f}px;width:{sz:.1f}px;height:{sz:.1f}px"></div>')
        tw.append(f'tl.fromTo("#du{k}", {{y:0, x:0, opacity:0}}, {{y:{-rng.uniform(250, 600):.0f}, x:{rng.uniform(-80, 80):.0f}, '
                  f'opacity:{rng.uniform(.35, .8):.2f}, duration:{END:.2f}, ease:"none"}}, 0);')
    for st, du, amp in shakes:
        steps = max(2, int(du * 15))
        for k in range(steps):
            a = amp * (1 - k / steps)
            tw.append(f'tl.set("#cam", {{x:{rng.uniform(-a, a):.1f}, y:{rng.uniform(-a, a):.1f}, rotation:{rng.uniform(-a, a) / 25:.2f}}}, {st + k / 15:.3f});')
        tw.append(f'tl.set("#cam", {{x:0, y:0, rotation:0}}, {st + steps / 15:.3f});')
    for i, (st, col) in enumerate(flashes):
        els.append(f'<div id="fl{i}" class="clip flash" data-start="{st:.2f}" data-duration="0.22" data-track-index="2" style="background:{col}"></div>')
        tw.append(f'tl.fromTo("#fl{i}", {{opacity:.8}}, {{opacity:0, duration:.2, ease:"power2.in"}}, {st:.2f});')
    els.append(f'<div id="sl0" class="clip lines" data-start="{jump:.2f}" data-duration="0.50" data-track-index="3"></div>')
    tw.append(f'tl.fromTo("#sl0", {{opacity:.9, scale:1.3}}, {{opacity:0, scale:1, duration:.5, ease:"none"}}, {jump:.2f});')

    # Anzeige oben: Tag + Zeit, zählt beim Wechsel hoch (mit Ticks)
    hud_end = at["v9"] - GAP
    els.append(f'<div id="hud" class="clip hud" data-start="{INTRO:.2f}" data-duration="{hud_end - INTRO:.2f}" data-track-index="5">'
               '<div class="d">DAY <b id="hd">1</b></div><div class="tm" id="ht">0:00</div></div>')
    tw.append(f'tl.fromTo("#hud .d", {{scale:2, opacity:0}}, {{scale:1, opacity:1, duration:.15, ease:"power4.out"}}, {INTRO:.2f});')
    for st, day, tm, pday, ptm in hud:
        if pday == 0 and slip_t:
            tw.append(f'tl.set("#ht", {{textContent:"0:00"}}, {st:.2f});')
            for sec in range(1, 31):
                tw.append(f'tl.set("#ht", {{textContent:"0:{sec:02d}"}}, {st + (slip_t - st) * sec / 30:.2f});')
            tw.append(f'tl.fromTo("#hud", {{scale:1.18}}, {{scale:1, duration:.25, ease:"power3.out"}}, {slip_t:.2f});')
            continue
        steps = 6
        def secs(s):
            m, ss = s.split(":"); return int(m) * 60 + int(ss)
        for k in range(steps + 1):
            f = k / steps
            d = round(pday + (day - pday) * f)
            s = round(secs(ptm) + (secs(tm) - secs(ptm)) * f)
            tw.append(f'tl.set("#hd", {{textContent:"{max(1, d)}"}}, {st + k * 0.06:.2f});')
            tw.append(f'tl.set("#ht", {{textContent:"{s // 60}:{s % 60:02d}"}}, {st + k * 0.06:.2f});')
            if k < steps and pday:
                sound("tick", st + k * 0.06, 0.04, .5)
        tw.append(f'tl.fromTo("#hud", {{scale:1.18}}, {{scale:1, duration:.25, ease:"power3.out"}}, {st + steps * 0.06:.2f});')
    tw.append(f'tl.to("#hud", {{opacity:0, duration:.25}}, {hud_end - .25:.2f});')

    # Abspann-Zeile
    u0 = at["v11"] + wt("v11", "week", frac=0.6, dur=dur["v11"])   # Adresse genau bei "Week Up"
    els.append(f'<div id="url" class="clip url" data-start="{u0 - .9:.2f}" data-duration="{END - u0 + .9:.2f}" data-track-index="6">'
               '<div class="u1">track every hang for free</div><div class="u2">weekup.fit</div></div>')
    tw.append(f'tl.fromTo("#url .u1", {{opacity:0, y:20}}, {{opacity:1, y:0, duration:.5, ease:"power2.out"}}, {u0 - .9:.2f});')
    tw.append(f'tl.fromTo("#url .u2", {{opacity:0, scale:.85}}, {{opacity:1, scale:1, duration:.5, ease:"back.out(2)"}}, {u0:.2f});')
    clk = at["v11"] + dur["v11"] + .2                 # Dean: statt Fanfare ein Klick, als würde man auf die Adresse tippen
    sound("sfx_click", clk, 0.5, .7)
    tw.append(f'tl.to("#url .u2", {{scale:.9, duration:.07, ease:"power2.in"}}, {clk:.2f});')
    tw.append(f'tl.to("#url .u2", {{scale:1, duration:.25, ease:"back.out(3)"}}, {clk + .07:.2f});')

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
      .streaks {{ position: absolute; inset: 0; z-index: 15;
        background: repeating-linear-gradient(90deg, #fff0 0 46px, #ffffff40 46px 49px, #fff0 49px 120px, #ffffff22 120px 122px, #fff0 122px 180px);
        background-size: 180px 300px; -webkit-mask: linear-gradient(#000, #0008 60%, #000); }}
      .jit {{ position: absolute; inset: 0; }}
      .shot img.b {{ opacity: 0; }}
      .dust {{ position: absolute; z-index: 16; border-radius: 50%; background: #fff;
        box-shadow: 0 0 10px #ffffffaa; }}
      .burn {{ position: absolute; inset: 0; z-index: 14; mix-blend-mode: screen; pointer-events: none;
               background: linear-gradient(90deg, rgba(255,90,20,.9) 0%, rgba(255,60,0,.25) 22%, rgba(0,0,0,0) 34%,
                           rgba(0,0,0,0) 66%, rgba(255,60,0,.25) 78%, rgba(255,90,20,.9) 100%); }}
      .star {{ position: absolute; left: 0; top: 0; width: 56px; height: 56px; z-index: 16; filter: drop-shadow(0 0 8px #FFE13588); }}
      .star svg {{ width: 100%; height: 100%; }}
      .flash {{ position: absolute; inset: 0; z-index: 20; mix-blend-mode: screen; }}
      .lines {{ position: absolute; inset: -200px; z-index: 15;
        background: repeating-conic-gradient(from 0deg at 50% 50%, #fff0 0deg 4deg, #ffffff55 4deg 4.6deg, #fff0 4.6deg 9deg);
        -webkit-mask: radial-gradient(circle at 50% 50%, #0000 30%, #000 62%); mask: radial-gradient(circle at 50% 50%, #0000 30%, #000 62%); }}
      .t {{ position: absolute; left: 90px; width: 900px; text-align: center; z-index: 30; font-family: "Anton";
        line-height: 1.0; letter-spacing: 2px; -webkit-text-stroke: 10px #000; paint-order: stroke fill;
        text-shadow: 0 10px 0 #000, 0 0 40px #000; }}
      .t b {{ font-weight: 400; }}
      .in {{ display: inline-block; }}
      .hud {{ position: absolute; top: 210px; left: 56px; z-index: 31; font-family: "Anton"; transform-origin: 0 0;
        background: #000000b8; border: 4px solid {NEON}; border-radius: 26px; padding: 14px 30px 12px; text-align: left;
        box-shadow: 0 0 30px #ccff0055; }}
      .hud .d {{ font-size: 64px; color: #fff; letter-spacing: 3px; line-height: 1; }}
      .hud .d b {{ font-weight: 400; color: {NEON}; }}
      .hud .tm {{ font-size: 52px; color: {NEON}; line-height: 1.15; text-shadow: 0 0 20px {NEON}; }}
      .url {{ position: absolute; top: 1420px; left: 0; width: 100%; text-align: center; z-index: 30; font-family: "Anton";
        font-size: 66px; color: #fff; letter-spacing: 2px; -webkit-text-stroke: 6px #000; paint-order: stroke fill; }}
      .url .u2 {{ display: inline-block; margin-top: 18px; padding: 10px 44px; font-size: 96px; color: #000; background: {NEON};
        border-radius: 28px; -webkit-text-stroke: 0; box-shadow: 0 0 40px {NEON}88; }}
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
    json.dump({"at": at, "dur": dur, "end": END}, open(HERE / "zeitplan.json", "w"), indent=1)
    print("index.html:", len(shots), "Einstellungen,", len(sfx), "Töne,", END, "s")


if __name__ == "__main__":
    main()
