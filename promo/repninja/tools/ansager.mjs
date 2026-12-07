#!/usr/bin/env node
// Kommentator-Stimme (Anime-Turnier-Ansager) für RepNinja-Videos, OpenAI TTS.
//   node promo/repninja/tools/ansager.mjs <video-ordner> [stimmen]
//   z. B. node promo/repninja/tools/ansager.mjs promo/repninja/videos/haengen-probe onyx,ash,verse,cedar
// Sätze stehen in <video-ordner>/ansager.json ({id: text}), Ausgabe <video-ordner>/assets/voice/<stimme>/<id>.mp3.
// Schlüssel: OPENAI_API_KEY als Umgebungsvariable, sonst verdeckte Eingabe (wird nicht gespeichert, nie ausgegeben).
// Kosten: unter 1 Cent pro Stimme.
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve(process.argv[2] || ".");
const voices = (process.argv[3] || "onyx,ash,verse,cedar").split(",");
const lines = JSON.parse(fs.readFileSync(path.join(dir, "ansager.json"), "utf8"));
const STYLE =
  "You are a hyped anime fighting tournament announcer commentating a battle live. Explosive, fast, shouting with " +
  "excitement, huge dynamic range, stretch key words dramatically, like a fighting game announcer. Short punchy delivery, " +
  "no pauses at the start.";

function askKey() {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) return Promise.resolve("");
  return new Promise((resolve) => {
    let buf = "";
    const done = (v) => { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.removeListener("data", on); process.stdout.write("\n"); resolve(v); };
    const on = (chunk) => {
      for (const ch of chunk.toString("utf8")) {
        if (ch === "\u0003") process.exit(1);
        if (ch === "\r" || ch === "\n") { if (buf.trim()) return done(buf.trim()); continue; }
        if (ch === "\b" || ch === "\u007f") { if (buf) { buf = buf.slice(0, -1); process.stdout.write("\b \b"); } continue; }
        if (ch >= " ") { buf += ch; process.stdout.write("*"); }
      }
    };
    process.stdout.write("\nOpenAI-Schluessel einfuegen (Rechtsklick) und Enter druecken, wird nicht gespeichert:\n> ");
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on("data", on);
  });
}

const key = (process.env.OPENAI_API_KEY || "").trim() || (await askKey());
if (!key) { console.error("Kein Schluessel."); process.exit(1); }
for (const voice of voices) {
  const out = path.join(dir, "assets", "voice", voice);
  fs.mkdirSync(out, { recursive: true });
  for (const [id, text] of Object.entries(lines)) {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-4o-mini-tts", voice, input: text, instructions: STYLE, response_format: "wav" }),
    });
    if (!res.ok) { console.error(`Fehler ${res.status}: ${(await res.text()).slice(0, 200)}`); process.exit(1); }
    fs.writeFileSync(path.join(out, `${id}.wav`), Buffer.from(await res.arrayBuffer()));
    process.stdout.write(`${voice}/${id} `);
  }
}
console.log("\nFertig. Du kannst das Fenster schliessen.");
