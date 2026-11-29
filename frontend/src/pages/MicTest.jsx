// Mikro-Testseite (Dean 2026-11-29: Home-Bildschirm-App am iPhone „taub“). Zeigt roh, was das Gerät meldet,
// ohne die gemeinsame Erkennung der App. Fehlersuche, Text nur Deutsch. Nichts wird gespeichert oder gesendet;
// das Protokoll verlässt das Gerät nur über „Kopieren“.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { startServerSession } from "../lib/voiceServer";

const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const EVENTS = ["start", "audiostart", "soundstart", "speechstart", "speechend", "soundend", "audioend", "nomatch", "result", "error", "end"];

const KEEP = "tyc_mictest";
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
  const [lines, setLines] = useState(() => {
    // Test 10: Protokoll übersteht das Neuladen
    try {
      const saved = window.sessionStorage.getItem(KEEP);
      if (saved) { window.sessionStorage.removeItem(KEEP); return [...JSON.parse(saved), "", "── Seite neu geladen ──"]; }
    } catch { /* egal */ }
    return deviceInfo();
  });
  const [busy, setBusy] = useState(false);
  const [clip, setClip] = useState(null); // letzte Aufnahme aus Test 7 zum Anhören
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
  // gum (Test 8/9, wie die erste Version): vor jedem Start selbst das Mikro öffnen – "close" gleich wieder zu, "open" bis zum Ende offen
  const recognise = (title, { continuous, recording, rounds = 1, unlock = false, gum = null, inFrame = false }) => {
    begin(title);
    const Rec = SR();
    if (!Rec) { log("keine Spracherkennung"); finish(); return; }
    if (navigator.audioSession) navigator.audioSession.type = recording ? "play-and-record" : "auto";
    const run = (round, stream = null) => {
      const tag = rounds > 1 ? `[${round}] ` : "";
      try {
        // Test 11: Erkennung aus einem frischen, unsichtbaren Unterfenster (iframe), das danach entfernt wird
        let frame = null;
        let Ctor = Rec;
        if (inFrame) {
          frame = document.createElement("iframe");
          frame.allow = "microphone";
          frame.style.display = "none";
          document.body.appendChild(frame);
          Ctor = frame.contentWindow.webkitSpeechRecognition || frame.contentWindow.SpeechRecognition;
          log(`${tag}frisches Unterfenster: ${Ctor ? "Erkennung da" : "keine Erkennung"}`);
          if (!Ctor) { frame.remove(); finish(); return; }
        }
        const r = new Ctor();
        r.lang = "de-DE";
        r.continuous = continuous;
        r.interimResults = true;
        if (gum) r.maxAlternatives = 3; // wie die erste Version
        let timer = 0;
        EVENTS.forEach((name) => {
          r[`on${name}`] = (e) => {
            if (name === "result") log(`${tag}result: ${Array.from(e.results).map((x) => x[0].transcript).join(" | ")}`);
            else if (name === "error") log(`${tag}error: ${e.error} ${e.message || ""}`);
            else log(`${tag}${name}`);
            if (name !== "end") return;
            window.clearTimeout(timer);
            stream?.getTracks().forEach((t) => t.stop());
            if (frame) window.setTimeout(() => frame.remove(), 0);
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
      if (gum) {
        navigator.mediaDevices.getUserMedia({ audio: true }).then((st) => {
          log(`[${round}] Mikro selbst geöffnet${gum === "close" ? " und gleich wieder zu" : ", bleibt offen"}`);
          if (gum === "close") { st.getTracks().forEach((t) => t.stop()); run(round); } else run(round, st);
        }, (e) => { log(`[${round}] Mikro ging nicht: ${e.name}`); finish(); });
        return;
      }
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

  // Test 7: eigene Aufnahme (wie es eine Server-Erkennung bräuchte), 3 Runden à 3 s, jede mit neuem Mikro-Zugriff.
  // Zeigt Pegel + Größe je Runde; die letzte Aufnahme lässt sich anhören. Ganz ohne Spracherkennung des iPhones.
  const record = async () => {
    begin("7 · Eigene Aufnahme 3×: in allen drei Runden sprechen");
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx(); // im Antippen anlegen (Safari)
    try {
      for (let round = 1; round <= 3; round++) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const track = stream.getAudioTracks()[0];
        const an = ctx.createAnalyser();
        ctx.createMediaStreamSource(stream).connect(an);
        await ctx.resume();
        const chunks = [];
        const rec = window.MediaRecorder ? new MediaRecorder(stream) : null;
        if (rec) { rec.ondataavailable = (e) => e.data.size && chunks.push(e.data); rec.start(); }
        log(`[${round}] Aufnahme läuft (${track.label || "Mikro"}, stumm=${track.muted}) – sprich jetzt`);
        const data = new Uint8Array(an.fftSize);
        let peak = 0;
        const end = Date.now() + 3000;
        while (Date.now() < end) {
          await new Promise((done) => window.setTimeout(done, 100));
          an.getByteTimeDomainData(data);
          for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        }
        if (rec) await new Promise((done) => { rec.onstop = done; rec.stop(); });
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: rec?.mimeType || "audio/mp4" });
        log(`[${round}] Pegel ${peak} von 128, ${Math.round(blob.size / 1024)} KB ${rec?.mimeType || "(kein Rekorder)"}`);
        if (round === 3 && blob.size) setClip((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob); });
        await new Promise((done) => window.setTimeout(done, 1000));
      }
    } catch (e) {
      log(`Ausnahme: ${e.name} ${e.message}`);
    } finally {
      ctx.close().catch(() => {});
      finish();
    }
  };

  // Test 12: Erkennung über den Server (Groq), genau wie die App ab dem zweiten Mal – mit Zeiten
  const serverTest = () => {
    begin("12 · Groq: einen Satz sagen, dann kurz still sein");
    let sentAt = 0;
    let stop = () => {};
    const end = window.setTimeout(() => { log("(20 s um)"); stop(); finish(); }, 20000);
    stop = startServerSession({
      lang: "de",
      onSent: (size, type) => { sentAt = Date.now(); log(`Satz zu Ende erkannt, schicke ${Math.round(size / 1024)} KB ${type || ""}`); },
      onText: (text) => { log(`Text nach ${((Date.now() - sentAt) / 1000).toFixed(1)} s: ${text}`); window.clearTimeout(end); stop(); finish(); },
      onError: (code) => { log(`Fehler: ${code}`); window.clearTimeout(end); stop(); finish(); },
    });
    stopRef.current = () => { window.clearTimeout(end); stop(); finish(); };
    log("Aufnahme läuft – sprich jetzt");
  };

  const copy = () => navigator.clipboard?.writeText(lines.join("\n")).then(() => log("kopiert"), () => log("Kopieren ging nicht"));
  const btn = "border border-[#333] hover:border-[#CCFF00] px-4 py-3 text-xs uppercase tracking-widest text-white disabled:opacity-40";

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white px-4 py-6" data-testid="mic-test">
      <div className="max-w-xl mx-auto space-y-4">
        <Link to="/settings" className="text-xs uppercase tracking-widest text-ink-2 hover:text-[#CCFF00]">← Zurück</Link>
        <h1 className="font-anton text-3xl tracking-tight uppercase">Mikro-Test</h1>
        <p className="text-sm text-ink-2 leading-relaxed">Tippe einen Test an, sag „zehn Liegestütze“ und warte, bis „end“ erscheint. Bei 7: in allen drei Runden sprechen. Bei 8 und 9: in Runde [1] und [2] je einen Satz sagen (jede Runde dauert 10 s). Am Schluss „Kopieren“ und mir den Text schicken.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btn} disabled={busy} data-testid="mic-test-1" onClick={() => recognise("1 · Erkennung", { continuous: true, recording: false })}>1 · Erkennung</button>
          <button type="button" className={btn} disabled={busy} onClick={() => recognise("2 · Ein Satz", { continuous: false, recording: false })}>2 · Ein Satz</button>
          <button type="button" className={btn} disabled={busy} onClick={() => recognise("3 · Aufnahme-Modus", { continuous: true, recording: true })}>3 · Aufnahme-Modus</button>
          <button type="button" className={btn} disabled={busy} data-testid="mic-test-4" onClick={level}>4 · Pegel</button>
          <button type="button" className={`${btn} col-span-2`} disabled={busy} data-testid="mic-test-5" onClick={() => recognise("5 · Zwei Sätze (wie die App)", { continuous: false, recording: false, rounds: 2 })}>5 · Zwei Sätze (wie die App)</button>
          <button type="button" className={`${btn} col-span-2`} disabled={busy} data-testid="mic-test-6" onClick={() => recognise("6 · Zwei Sätze mit Trick", { continuous: false, recording: false, rounds: 2, unlock: true })}>6 · Zwei Sätze mit Trick</button>
          <button type="button" className={`${btn} col-span-2`} disabled={busy} data-testid="mic-test-7" onClick={record}>7 · Eigene Aufnahme 3×</button>
          <button type="button" className={`${btn} col-span-2`} disabled={busy} data-testid="mic-test-8" onClick={() => recognise("8 · Erste Version: Mikro auf/zu, dann Erkennung (2×)", { continuous: true, recording: false, rounds: 2, gum: "close" })}>8 · Erste Version (2×)</button>
          <button type="button" className={`${btn} col-span-2`} disabled={busy} data-testid="mic-test-9" onClick={() => recognise("9 · Mikro offen lassen + Erkennung (2×)", { continuous: true, recording: false, rounds: 2, gum: "open" })}>9 · Mikro offen + Erkennung (2×)</button>
          <button type="button" className={`${btn} col-span-2`} disabled={busy} data-testid="mic-test-12" onClick={serverTest}>12 · Groq (Server)</button>
          <button type="button" className={btn} disabled={busy} data-testid="mic-test-10" onClick={() => { try { window.sessionStorage.setItem(KEEP, JSON.stringify(lines)); } catch { /* egal */ } window.location.reload(); }}>10 · Seite neu laden</button>
          <button type="button" className={btn} disabled={busy} data-testid="mic-test-11" onClick={() => recognise("11 · Unterfenster (2×)", { continuous: false, recording: false, rounds: 2, inFrame: true })}>11 · Unterfenster (2×)</button>
        </div>
        {clip && <audio controls src={clip} className="w-full" data-testid="mic-test-clip" />}
        <button type="button" onClick={copy} className="w-full bg-[#CCFF00] text-black font-bold py-3 text-xs uppercase tracking-widest" data-testid="mic-test-copy">Kopieren</button>
        <pre className="text-[11px] leading-relaxed whitespace-pre-wrap break-words border border-[#222] bg-[#121212] p-3" data-testid="mic-test-log">{lines.join("\n")}</pre>
      </div>
    </div>
  );
}
