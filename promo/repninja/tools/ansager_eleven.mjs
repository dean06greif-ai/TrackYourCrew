#!/usr/bin/env node
// Ansager-Stimme mit ElevenLabs (Modell Eleven v4, Audio-Tags wie [shouting]).
//   node promo/repninja/tools/ansager_eleven.mjs <video-ordner> [stimmen]
// Text: <video-ordner>/ansager_eleven.txt (ein Block, Tags erlaubt).
// Stimmen: name=voiceId,name=voiceId ... (ohne Angabe die Liste unten).
// Ausgabe: <video-ordner>/assets/voice/eleven/<name>.mp3
// Schlüssel: ELEVENLABS_API_KEY, sonst Datei C:/Users/dean0/Desktop/Claude/_tools/elevenlabs.key
// (außerhalb des Repos), sonst verdeckte Eingabe mit Angebot zum Speichern dort. Nie ausgeben, nie committen.
import fs from "node:fs";
import path from "node:path";

const KEYFILE = "C:/Users/dean0/Desktop/Claude/_tools/elevenlabs.key";
const DEFAULT = {
  adam: "pNInz6obpgDQGcFmaJgB",
  grant_hyper: "QvlD90AkjGTCqc9685Rq",
  david_arena: "DduhIyyKkOosbP8VefhP",
  chris_power: "GajVvhZvi2sVN7lYuhtB",
  basti_boom: "VBhW9TV6mNHCxbcqSl17",
};
const dir = path.resolve(process.argv[2] || ".");
const voices = process.argv[3]
  ? Object.fromEntries(process.argv[3].split(",").map((p) => p.split("=")))
  : DEFAULT;
const text = fs.readFileSync(path.join(dir, "ansager_eleven.txt"), "utf8").trim();

function ask(question, hidden) {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) return Promise.resolve("");
  return new Promise((resolve) => {
    let buf = "";
    const done = (v) => { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.removeListener("data", on); process.stdout.write("\n"); resolve(v); };
    const on = (chunk) => {
      for (const ch of chunk.toString("utf8")) {
        if (ch === "\u0003") process.exit(1);
        if (ch === "\r" || ch === "\n") { if (buf.trim() || !hidden) return done(buf.trim()); continue; }
        if (ch === "\b" || ch === "\u007f") { if (buf) { buf = buf.slice(0, -1); process.stdout.write("\b \b"); } continue; }
        if (ch >= " ") { buf += ch; process.stdout.write(hidden ? "*" : ch); }
      }
    };
    process.stdout.write(question);
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on("data", on);
  });
}

let key = (process.env.ELEVENLABS_API_KEY || "").trim();
if (!key && fs.existsSync(KEYFILE)) key = fs.readFileSync(KEYFILE, "utf8").trim();
if (!key) {
  key = await ask("\nElevenLabs-API-Schluessel einfuegen (Rechtsklick) und Enter:\n> ", true);
  if (!key) { console.error("Kein Schluessel."); process.exit(1); }
  const save = await ask("Auf diesem PC fuer spaetere Videos merken (ausserhalb des Projekts)? j/n: ", false);
  if (/^j/i.test(save)) { fs.writeFileSync(KEYFILE, key); console.log("Gemerkt."); }
}

const out = path.join(dir, "assets", "voice", "eleven");
fs.mkdirSync(out, { recursive: true });
for (const [name, id] of Object.entries(voices)) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${id}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: "eleven_v4", voice_settings: { stability: 0.3, similarity_boost: 0.75 } }),
  });
  if (!res.ok) { console.error(`${name}: Fehler ${res.status} ${(await res.text()).slice(0, 200)}`); continue; }
  fs.writeFileSync(path.join(out, `${name}.mp3`), Buffer.from(await res.arrayBuffer()));
  console.log(`${name}: fertig`);
}
console.log("\nAlles fertig. Du kannst das Fenster schliessen.");
