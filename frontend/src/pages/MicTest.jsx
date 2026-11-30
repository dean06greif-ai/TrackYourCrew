// Mikro-Testseite (Dean 2026-11-29, aufgeräumt 2026-11-30): Fehlersuche fürs Mikro, Text nur Deutsch.
// Übrig sind die zwei Tests, die noch etwas aussagen: kommt Ton an (eigene Aufnahme) und wie schnell/richtig
// erkennt Groq. Die Versuche mit der iPhone-Erkennung (iOS 27 hört dort nur einmal) stehen in der Git-Historie.
// Nichts wird gespeichert; das Protokoll verlässt das Gerät nur über „Kopieren“.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { startServerSession } from "../lib/voiceServer";

function deviceInfo() {
  return [
    `Home-Bildschirm-App: ${navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)").matches ? "ja" : "nein"}`,
    `Sichere Verbindung: ${window.isSecureContext ? "ja" : "nein"}`,
    `Sprache: ${navigator.language}`,
    `Gerät: ${navigator.userAgent}`,
  ];
}

export default function MicTest() {
  const [lines, setLines] = useState(deviceInfo);
  const [busy, setBusy] = useState(false);
  const [clip, setClip] = useState(null); // letzte Aufnahme zum Anhören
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

  // Kommt Ton an? 3 Aufnahmen à 3 s, je mit neuem Mikro-Zugriff: Pegel + Größe, die letzte zum Anhören.
  const record = async () => {
    begin("Mikro-Test: in allen drei Runden sprechen");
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

  // Erkennung über den Server (Groq), genau wie die App am iPhone – mit Zeiten
  const serverTest = () => {
    begin("Groq-Test: einen Satz sagen, dann kurz still sein");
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
        <p className="text-sm text-ink-2 leading-relaxed">„Mikro“: in allen drei Runden sprechen, danach anhören. „Groq“: einen Satz sagen, kurz still sein. Am Schluss „Kopieren“ und mir den Text schicken.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={btn} disabled={busy} data-testid="mic-test-record" onClick={record}>Mikro (3×)</button>
          <button type="button" className={btn} disabled={busy} data-testid="mic-test-groq" onClick={serverTest}>Groq</button>
        </div>
        {clip && <audio controls src={clip} className="w-full" data-testid="mic-test-clip" />}
        <button type="button" onClick={copy} className="w-full bg-[#CCFF00] text-black font-bold py-3 text-xs uppercase tracking-widest" data-testid="mic-test-copy">Kopieren</button>
        <pre className="text-[11px] leading-relaxed whitespace-pre-wrap break-words border border-[#222] bg-[#121212] p-3" data-testid="mic-test-log">{lines.join("\n")}</pre>
      </div>
    </div>
  );
}
