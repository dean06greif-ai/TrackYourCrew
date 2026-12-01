"""Eigene, weiche Geräusche für die Advent-Videos (keine fremden Aufnahmen).

    python tools/make_rustle.py

- rustle-<i>.wav: Kalender wackelt (je Stoß aus EGG in make_day.py). Tief und dumpf wie ein Pappkarton,
  der hin und her ruckelt: Schaben (260 bis 2200 Hz) plus leiser, weicher Stoß je Schwung (ohne Knacken).
  (Dean 2026-12-01: vorher zu hoch, klang wie Klicken.)
- door-whoosh.wav: Türchen geht auf, sanftes „Wusch“ (Rauschen, dessen Filter auf- und wieder zugeht).
"""
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from make_day import EGG  # noqa: E402

SR = 44100


def bandpass(x, lo, hi):
    f = np.fft.rfft(x)
    fr = np.fft.rfftfreq(len(x), 1 / SR)
    gain = np.clip((fr - lo * 0.6) / (lo * 0.4), 0, 1) * np.clip((hi * 1.5 - fr) / (hi * 0.5), 0, 1)
    return np.fft.irfft(f * gain, len(x))


def sweep_lowpass(x, cut):
    """Einfacher Tiefpass 1. Ordnung mit zeitlich veränderlicher Grenzfrequenz."""
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        a = 1 - np.exp(-2 * np.pi * cut[i] / SR)
        acc += a * (x[i] - acc)
        y[i] = acc
    return y


def save(name, buf, peak=0.5):
    buf = buf / (np.abs(buf).max() + 1e-9) * peak
    with wave.open(str(ROOT / "assets" / "audio" / name), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((buf * 32767).astype(np.int16).tobytes())


def swing(dur, rng):
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    scrape = bandpass(rng.standard_normal(n), 260, 2200) * np.sin(np.pi * t) ** 2
    thud_n = int(0.07 * SR)
    # weicher Einsatz (8 ms), sonst knackt es
    att = np.minimum(1, np.linspace(0, thud_n / (0.008 * SR), thud_n))
    thud = bandpass(rng.standard_normal(thud_n), 70, 260) * np.exp(-np.linspace(0, 6, thud_n)) * att
    out = scrape * 0.9
    out[:thud_n] += thud * 0.6
    return out


def main():
    rng = np.random.default_rng(7)
    for i, (_, amp, n, dt) in enumerate(EGG):
        total = int((n + 1) * dt * SR)
        buf = np.zeros(total + SR // 5)
        for k in range(n):
            st = int(k * dt * SR)
            s = swing(dt * 1.25, rng) * (1 - 0.3 * k / n)
            buf[st:st + len(s)] += s
        buf = buf[:total]
        fade = int(0.03 * SR)
        buf[-fade:] *= np.linspace(1, 0, fade)
        save(f"rustle-{i}.wav", buf, 0.45)
    # sanftes Wusch, 0,7 s; Höhepunkt nach ca. 0,25 s
    n = int(0.7 * SR)
    t = np.linspace(0, 1, n)
    env = np.where(t < 0.36, (t / 0.36) ** 1.6, ((1 - t) / 0.64) ** 2.2)
    cut = 250 + 1500 * np.sin(np.pi * np.clip(t / 0.75, 0, 1)) ** 2
    whoosh = sweep_lowpass(rng.standard_normal(n), cut) * env
    save("door-whoosh.wav", whoosh, 0.6)
    # A: sanfteres, längeres Wusch (Filter öffnet weniger weit)
    n = int(0.9 * SR)
    t = np.linspace(0, 1, n)
    env = np.where(t < 0.4, (t / 0.4) ** 2, ((1 - t) / 0.6) ** 2.5)
    cut = 200 + 700 * np.sin(np.pi * np.clip(t / 0.8, 0, 1)) ** 2
    save("door-whoosh-soft.wav", sweep_lowpass(rng.standard_normal(n), cut) * env, 0.45)
    # B: weihnachtlicher Klang: vier helle Glöckchen aufwärts (E6 G6 H6 E7) mit leisem Schellenkranz
    n = int(1.6 * SR)
    tt = np.arange(n) / SR
    chime = np.zeros(n)
    for k, f in enumerate([1318.5, 1568.0, 1975.5, 2637.0]):
        st = k * 0.075
        tk = np.clip(tt - st, 0, None)
        on = (tt >= st).astype(float)
        bell = (np.sin(2 * np.pi * f * tk) * np.exp(-tk * 3.2) + 0.35 * np.sin(2 * np.pi * f * 2.76 * tk) * np.exp(-tk * 6)
                + 0.12 * np.sin(2 * np.pi * f * 5.4 * tk) * np.exp(-tk * 10))
        chime += bell * on * np.minimum(1, tk / 0.004) * (0.9 - 0.1 * k)
    for k in range(6):  # Schellen
        st = int((0.02 + k * 0.06) * SR)
        m = int(0.05 * SR)
        chime[st:st + m] += bandpass(rng.standard_normal(m), 5000, 11000) * np.exp(-np.linspace(0, 5, m)) * 0.25
    save("door-chime.wav", chime, 0.5)
    # C: Karton-Tür: Pappe knarzt beim Aufklappen (gepulstes Schaben), am Ende leiser Klapp
    n = int(0.65 * SR)
    t = np.linspace(0, 1, n)
    creak_env = np.sin(np.pi * np.clip(t / 0.8, 0, 1)) ** 1.5
    pulses = 0.55 + 0.45 * np.sin(2 * np.pi * (18 + 10 * t) * t * 0.65) ** 2
    card = bandpass(rng.standard_normal(n), 250, 1600) * creak_env * pulses
    m = int(0.09 * SR)
    att = np.minimum(1, np.linspace(0, m / (0.01 * SR), m))
    flap = bandpass(rng.standard_normal(m), 90, 400) * np.exp(-np.linspace(0, 6, m)) * att
    card[n - m:] += flap * 1.2
    save("door-cardboard.wav", card, 0.5)
    print(len(EGG), "Rascheln + Tür-Wusch geschrieben")


if __name__ == "__main__":
    main()
