// Mikro-Testseite (Dean 2026-11-29: Home-Bildschirm-App am iPhone „taub“). Zeigt roh, was das Gerät meldet,
// ohne die gemeinsame Erkennung der App. Fehlersuche, Text nur Deutsch. Nichts wird gespeichert oder gesendet;
// das Protokoll verlässt das Gerät nur über „Kopieren“.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const EVENTS = ["start", "audiostart", "soundstart", "speechstart", "speechend", "soundend", "audioend", "nomatch", "result", "error", "end"];

function deviceInfo() {
  return [
    `Home-Bildschirm-App: ${navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches ? "ja" : "nein"}`,
    `Spracherkennung vorhanden: ${SR() ? "ja" : "nein"}`,
    `Audio-Sitzung: ${navigator.audioSession ? navigator.audioSession.type : "nicht vorhanden"}`,
    `Sichere Verbindung: ${window.isSecureContext ? "ja" : "nein"}`,
    `Sprache: ${navigator.language}`,
    `Gerät: ${navigator.userAgent}`,
  ];
}

export default function MicTest() {
  const [lines, setLines] = useState(deviceInfo);
  const [busy, setBusy] = useState(false);
  const stopRef = useRef(null);
  const zero = useRef(0);
  const log = (text) => setLines((l) => [...l, `${((Date.now() - zero.current) / 1000).toFixed(1)}s  ${text}`]);

  useEffect(() => {
    navigator.permissions?.query({ name: "microphone" })
      .then((p) => setLines((l) => [...l, `Mikro-Freigabe: ${p.state}`]))
      .catch(() => {});
    return () => stopRef.current?.();
  }, []);

  const begin = (title) => {
    stopRef.current?.();
    zero.current = Date.now();
    setBusy(true);
    setLines((l) => [...l, "", `── ${title} ──`]);
  };
  const finish = () => { stopRef.current = null; setBusy(false); };

  // muss direkt im Antippen starten (Safari)
  // rounds > 1: nach dem Ende von selbst (ohne Antippen) neu starten – genau wie die App (Test 5)
  const recognise = (title, { continuous, recording, rounds = 1, unlock = false }) => {
    begin(title);
    const Rec = SR();
    if (!Rec) { log("keine Spracherkennung"); finish(); return; }
    if (navigator.audioSession) navigator.audioSession.type = recording ? "play-and-record" : "auto";
    const run = (round) => {
      const tag = rounds > 1 ? `[${round}] ` : "";
      try {
        const r = new Rec();
        r.lang = "de-DE";
        r.continuous = continuous;
        r.interimResults = true;
        let timer = 0;
        EVENTS.forEach((name) => {
          r[`on${name}`] = (e) => {
            if (name === "result") log(`${tag}result: ${Array.from(e.results).map((x) => x[0].transcript).join(" | ")}`);
            else if (name === "error") log(`${tag}error: ${e.error} ${e.message || ""}`);
            else log(`${tag}${name}`);
            if (name !== "end") return;
            window.clearTimeout(timer);
            if (round < rounds) { window.setTimeout(() => go(round + 1), 250); return; }
            if (navigator.audioSession) navigator.audioSession.type = "auto";
            finish();
          };
        });
        timer = window.setTimeout(() => { log(`${tag}(10 s um, stoppe)`); r.stop(); }, 10000);
        stopRef.current = () => { window.clearTimeout(timer); r.onend = null; r.abort(); finish(); };
        r.start();
        log(`${tag}start() aufgerufen`);
      } catch (e) {
        log(`${tag}Ausnahme: ${e.name} ${e.message}`);
        finish();
      }
    };
    // Test 6: vor jedem Start kurz eine stumme Tonspur abspielen + anhalten, dann erst die Erkennung
    const go = (round) => {
      if (!unlock) { run(round); return; }
      const a = new Audio("/sounds/silence.mp3");
      let done = false;
      const next = () => { if (done) return; done = true; a.pause(); a.src = ""; run(round); };
      // erst anhalten, wenn sie wirklich spielt (sonst bricht das Laden ab); spätestens nach 1,5 s weiter
      a.play().then(() => { log(`[${round}] stumme Tonspur läuft`); window.setTimeout(next, 300); },
        (e) => { log(`[${round}] Tonspur ging nicht: ${e.name}`); next(); });
      window.setTimeout(next, 1500);
    };
    go(1);
  };

  // Kommt überhaupt Ton an? (ohne Spracherkennung)
  const level = async () => {
    begin("Pegel: 5 Sekunden laut sprechen");
    let stream;
    let ctx;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctx(); // vor dem Warten anlegen (Safari: nur im Antippen)
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const track = stream.getAudioTracks()[0];
      log(`Spur: ${track.label || "ohne Name"}, stumm=${track.muted}, ${track.readyState}`);
      const an = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(an);
      await ctx.resume();
      const data = new Uint8Array(an.fftSize);
      let peak = 0;
      const end = Date.now() + 5000;
      while (Date.now() < end) {
        await new Promise((done) => window.setTimeout(done, 100));
        an.getByteTimeDomainData(data);
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
      }
      log(`höchster Pegel: ${peak} von 128 (${ctx.state})`);
    } catch (e) {
      log(`Ausnahme: ${e.name} ${e.message}`);
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
      finish();
    }
  };

  const copy = () => navigator.clipboard?.writeText(lines.join("\n")).then(() => log("kopiert"), () => log("Kopieren ging nicht"));
  const btn = "border border-[#333] hover:border-[#CCFF00] px-4 py-3 text-xs uppercase tracking-widest text-white disabled:opacity-40";

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white px-4 py-6" data-testid="mic-test">
      <div className="max-w-xl mx-auto space-y-4">
        <Link to="/settings" className="text-xs uppercase tracking-widest text-ink-2 hover:text-[#CCFF00]">← Zurück</Link>
        <h1 className="font-anton text-3xl tracking-tight uppercase">Mikro-Test</h1>
        <p className="text-sm text-ink-2 leading-relaxed">Tippe einen Test an, sag „zehn Liegestütze“ und warte, bis „end“ erscheint. Bei 5: einen Satz sagen, warten bis „[2] start“ kommt, dann einen zweiten Satz. Am Schluss „Kopieren“ und mir den Text schicken.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btn} disabled={busy} data-testid="mic-test-1" onClick={() => recognise("1 · Erkennung", { continuous: true, recording: false })}>1 · Erkennung</button>
          <button type="button" className={btn} disabled={busy} onClick={() => recognise("2 · Ein Satz", { continuous: false, recording: false })}>2 · Ein Satz</button>
          <button type="button" className={btn} disabled={busy} onClick={() => recognise("3 · Aufnahme-Modus", { continuous: true, recording: true })}>3 · Aufnahme-Modus</button>
          <button type="button" className={btn} disabled={busy} data-testid="mic-test-4" onClick={level}>4 · Pegel</button>
          <button type="button" className={`${btn} col-span-2`} disabled={busy} data-testid="mic-test-5" onClick={() => recognise("5 · Zwei Sätze (wie die App)", { continuous: false, recording: false, rounds: 2 })}>5 · Zwei Sätze (wie die App)</button>
          <button type="button" className={`${btn} col-span-2`} disabled={busy} data-testid="mic-test-6" onClick={() => recognise("6 · Zwei Sätze mit Trick", { continuous: false, recording: false, rounds: 2, unlock: true })}>6 · Zwei Sätze mit Trick</button>
        </div>
        <button type="button" onClick={copy} className="w-full bg-[#CCFF00] text-black font-bold py-3 text-xs uppercase tracking-widest" data-testid="mic-test-copy">Kopieren</button>
        <pre className="text-[11px] leading-relaxed whitespace-pre-wrap break-words border border-[#222] bg-[#121212] p-3" data-testid="mic-test-log">{lines.join("\n")}</pre>
      </div>
    </div>
  );
}
