"""Wortzeiten je Satz (faster-whisper), damit Schnitte und Textschläge genau auf das Wort fallen.

  <chatterbox-python> words.py <stimme>    liest assets/voice/<stimme>/fx_<id>.wav, schreibt words_<stimme>.json
Zeiten in Sekunden ab Satzbeginn (fx-Dateien sind vorne beschnitten). make.py muss vorher einmal gelaufen sein.
"""
import json
import re
import sys
from pathlib import Path

from faster_whisper import WhisperModel

HERE = Path(__file__).resolve().parent
VOICE = sys.argv[1] if len(sys.argv) > 1 else "entwurf"
lines = json.loads((HERE / "ansager.json").read_text(encoding="utf-8"))
model = WhisperModel("small.en", device="cpu", compute_type="int8")
out = {}
for vid, text in lines.items():
    f = HERE / "assets" / "voice" / VOICE / f"fx_{vid}.wav"
    segs, _ = model.transcribe(str(f), language="en", word_timestamps=True, initial_prompt=text)
    words = [(re.sub(r"[^a-z0-9]", "", w.word.lower()), round(w.start, 3), round(w.end, 3)) for s in segs for w in s.words]
    out[vid] = words
    print(vid, " ".join(f"{w}@{a:.2f}" for w, a, _ in words))
(HERE / f"words_{VOICE}.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
