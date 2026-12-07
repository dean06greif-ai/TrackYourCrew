"""Ansager-Stimme lokal und kostenlos mit Chatterbox (Resemble AI, MIT-Lizenz).

Läuft in eigener Umgebung C:/Users/dean0/Desktop/Claude/_tools/chatterbox (Python 3.11, Torch mit CUDA,
dazu faster-whisper und setuptools<81).
  <venv>/Scripts/python ansager_chatterbox.py <video-ordner> <name> [vorlage.wav|-] [exaggeration] [cfg] [takes]
Sätze aus <video-ordner>/ansager.json. Pro Satz mehrere Takes, Whisper schreibt mit, der Take mit dem
richtigsten Text (bei Gleichstand der kürzeste) wird <video-ordner>/assets/voice/<name>/<id>.wav.
Tipp: Wörter nicht in GROSSBUCHSTABEN schreiben, sonst buchstabiert die Stimme sie ("ON" -> "O N").
"""
import difflib
import json
import re
import sys
from pathlib import Path

import torch
import torchaudio as ta
from chatterbox.tts import ChatterboxTTS
from faster_whisper import WhisperModel

folder, name = Path(sys.argv[1]), sys.argv[2]
ref = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != "-" else None
exa = float(sys.argv[4]) if len(sys.argv) > 4 else 0.9
cfg = float(sys.argv[5]) if len(sys.argv) > 5 else 0.3
takes = int(sys.argv[6]) if len(sys.argv) > 6 else 4
lines = json.loads((folder / "ansager.json").read_text(encoding="utf-8"))
out = folder / "assets" / "voice" / name
(out / "takes").mkdir(parents=True, exist_ok=True)

NUM = {"1": "one", "14": "fourteen", "30": "thirty"}


def norm(s):
    s = re.sub(r"[^a-z0-9 ]", " ", s.lower())
    return " ".join(NUM.get(w, w) for w in s.split())


model = ChatterboxTTS.from_pretrained(device="cuda" if torch.cuda.is_available() else "cpu")
asr = WhisperModel("small.en", device="cpu", compute_type="int8")
for vid, text in lines.items():
    best = None
    for k in range(takes):
        torch.manual_seed(100 + k)
        wav = model.generate(text, audio_prompt_path=ref, exaggeration=exa, cfg_weight=cfg, temperature=0.8)
        f = out / "takes" / f"{vid}_{k}.wav"
        ta.save(str(f), wav, model.sr)
        heard = " ".join(s.text for s in asr.transcribe(str(f), beam_size=3)[0])
        score = difflib.SequenceMatcher(None, norm(heard), norm(text)).ratio()
        dur = wav.shape[-1] / model.sr
        key = (round(score, 2), -dur)
        if best is None or key > best[0]:
            best = (key, f, heard)
    (out / f"{vid}.wav").write_bytes(best[1].read_bytes())
    print(name, vid, "score", best[0][0], round(-best[0][1], 2), "s |", best[2].strip(), flush=True)
