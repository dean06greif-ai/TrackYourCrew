#!/usr/bin/env node
// Ansager-Stimme Satz für Satz mit ElevenLabs (Eleven v4), passend zu make.py.
//   node promo/repninja/tools/ansager_eleven_saetze.mjs <video-ordner> [stimme] [id1,id2,...]
// Text: <video-ordner>/ansager.json ({id: satz}); optional <video-ordner>/ansager_eleven.json überschreibt einzelne Sätze
// (z. B. mit Audio-Tags oder Aussprache wie "WeekUp dot fit").
// Ausgabe: <video-ordner>/assets/voice/<stimme>/<id>.wav (48 kHz), Standard-Stimme adam.
// Schlüssel: ELEVENLABS_API_KEY oder Datei C:/Users/dean0/Desktop/Claude/_tools/elevenlabs.key. Nie ausgeben, nie committen.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const VOICES = { adam: "pNInz6obpgDQGcFmaJgB" };
const dir = path.resolve(process.argv[2] || ".");
const name = process.argv[3] || "adam";
const only = process.argv[4] ? process.argv[4].split(",") : null;
const lines = JSON.parse(fs.readFileSync(path.join(dir, "ansager.json"), "utf8"));
const overFile = path.join(dir, "ansager_eleven.json");
const over = fs.existsSync(overFile) ? JSON.parse(fs.readFileSync(overFile, "utf8")) : {};
const key = (process.env.ELEVENLABS_API_KEY || fs.readFileSync("C:/Users/dean0/Desktop/Claude/_tools/elevenlabs.key", "utf8")).trim();
const out = path.join(dir, "assets", "voice", name);
fs.mkdirSync(out, { recursive: true });

for (const [id, plain] of Object.entries(lines)) {
  if (only && !only.includes(id)) continue;
  const text = over[id] || plain;
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICES[name] || name}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
    // etwas ruhiger als die Probe (Dean: Adam einen Tick zu motiviert)
    body: JSON.stringify({ text, model_id: "eleven_v4", voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
  });
  if (!res.ok) { console.error(`${id}: Fehler ${res.status} ${(await res.text()).slice(0, 200)}`); continue; }
  const mp3 = path.join(out, `${id}.mp3`);
  fs.writeFileSync(mp3, Buffer.from(await res.arrayBuffer()));
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", mp3, "-ar", "48000", "-ac", "1", path.join(out, `${id}.wav`)]);
  fs.unlinkSync(mp3);
  console.log(`${id}: fertig | ${text}`);
}
