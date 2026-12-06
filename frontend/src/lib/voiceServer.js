// Spracheingabe über den Server (Dean 2026-11-29).
// Am iPhone (iOS 27) hört die Spracherkennung des Browsers nur einmal pro Seitenaufruf, eine eigene Aufnahme
// klappt dagegen beliebig oft (Test 7 auf /mikrotest). Darum nimmt die App dort selbst auf: Sprechpause erkannt
// -> Aufnahme an den Server (backend/transcribe.py, Groq) -> Text zurück. Nichts wird gespeichert.
// api wird erst bei Bedarf geladen (hält voiceHub ohne Abhängigkeiten testbar).

let status = null;   // null = unbekannt, true/false = Server-Erkennung eingerichtet?
let loading = null;
const loadApi = () => import("./api").then((m) => m.api);

export function prefetchServerVoice() {
  if (status !== null || loading) return loading;
  loading = loadApi()
    .then((api) => api.get("/voice/server"))
    .then((r) => { status = !!r.data?.available; }, () => { status = null; })
    .finally(() => { loading = null; });
  return loading;
}
export const serverVoiceReady = () => status === true;

async function transcribe(blob, lang) {
  const api = await loadApi();
  const r = await api.post(`/voice/transcribe?lang=${encodeURIComponent(lang)}`, blob, {
    headers: { "Content-Type": blob.type || "audio/mp4" },
    timeout: 25000,
  });
  return String(r.data?.text || "").trim();
}
const errorCode = (e) => {
  const st = e?.response?.status;
  if (st === 429) return "server-limit";
  return "network";
};

const QUIET_END_MS = 700;    // so lange still nach dem Sprechen = Satz zu Ende (Dean 2026-11-30: schneller)
const MAX_ROUND_MS = 20000;  // eine Aufnahme höchstens
const IDLE_ROUND_MS = 8000;  // nichts gesagt: verwerfen und neu (spart das Gratis-Kontingent)

// Startet eine Sitzung: hört, bis stop() kommt, und schickt jeden Satz zum Server.
// MUSS direkt im Antippen aufgerufen werden (Safari: AudioContext nur dann). Gibt stop() zurück.
// onState("listening" | "speech" | "working"): was gerade passiert – fürs Anzeigen statt eines Beispieltexts
export function startServerSession({ lang, onText, onError, onSent, onState }) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = Ctx ? new Ctx() : null;
  let stopped = false;
  let stream = null;
  let rec = null;
  let timer = 0;
  let pending = 0;        // Sätze, die gerade beim Server sind
  let speakingNow = false;
  const queue = [];        // Sätze in Sprechreihenfolge, bis ihre Antwort da ist
  const flushQueue = () => {
    while (queue.length && queue[0].done) {
      const q = queue.shift();
      if (stopped) continue;
      if (q.err) onError(errorCode(q.err));
      else if (q.text) onText(q.text);
    }
  };
  const report = () => onState?.(pending > 0 ? "working" : speakingNow ? "speech" : "listening");

  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    try { if (rec && rec.state !== "inactive") rec.stop(); } catch { /* egal */ }
    stream?.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
  };

  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true }); // ohne Filter: so klang es in Test 7 sauber
    } catch (e) {
      if (!stopped) onError(e?.name === "NotFoundError" ? "audio-capture" : "not-allowed");
      return;
    }
    if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
    if (!window.MediaRecorder) { onError("unsupported"); return; }
    const an = ctx?.createAnalyser();
    if (an) { ctx.createMediaStreamSource(stream).connect(an); ctx.resume().catch(() => {}); }
    const data = an ? new Uint8Array(an.fftSize) : null;
    const level = () => {
      if (!an) return 100; // ohne Pegel: alles gilt als Sprechen, Ende nur über die Höchstdauer
      an.getByteTimeDomainData(data);
      let p = 0;
      for (const v of data) p = Math.max(p, Math.abs(v - 128));
      return p;
    };

    const round = () => {
      if (stopped) return;
      const chunks = [];
      const r = new MediaRecorder(stream);
      rec = r;
      let speech = false;
      speakingNow = false;
      report();
      let quietSince = 0;
      let noise = 4;
      const started = Date.now();
      r.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      r.onstop = () => {
        const blob = new Blob(chunks, { type: r.mimeType || "audio/mp4" });
        if (stopped) return;
        round(); // gleich weiter zuhören, während der Server rechnet
        if (speech && blob.size > 1000) {
          onSent?.(blob.size, r.mimeType);
          pending += 1;
          report();
          // Antworten können sich überholen (kurzer Satz schneller fertig): in Sprechreihenfolge weitergeben,
          // sonst kommt die Korrektur vor dem Satz, den sie korrigiert (Dean 2026-12-06)
          const slot = { done: false, text: "", err: null };
          queue.push(slot);
          const done = () => { pending -= 1; slot.done = true; flushQueue(); if (!stopped) report(); };
          transcribe(blob, lang).then((t) => { slot.text = t; done(); }, (e) => { slot.err = e; done(); });
        }
      };
      r.start(250); // Stücke laufend sammeln: beim Satzende ist die Aufnahme sofort fertig
      timer = window.setInterval(() => {
        const now = Date.now();
        const l = level();
        if (!speech && now - started < 400) { noise = Math.max(noise, Math.min(l, 20)); return; } // Grundrauschen
        if (l > Math.max(12, noise * 2)) {
          if (!speech) { speech = true; speakingNow = true; report(); }
          quietSince = 0;
        } else if (speech && !quietSince) quietSince = now;
        const ended = speech && quietSince && now - quietSince > QUIET_END_MS;
        if (ended || now - started > MAX_ROUND_MS || (!speech && now - started > IDLE_ROUND_MS)) {
          window.clearInterval(timer);
          try { r.stop(); } catch { /* egal */ }
        }
      }, 100);
    };
    round();
  })();

  return stop;
}

export const _setServerVoiceForTest = (v) => { status = v; };
