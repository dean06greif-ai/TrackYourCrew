// Eine gemeinsame Spracherkennung für die ganze App (Dean 2026-11-26).
// Vorher hatten Stoppuhr und Eintragen je eine eigene – die haben sich gegenseitig das Mikro weggenommen.
// Jetzt: genau EINE Erkennung, die läuft, solange mindestens ein Abnehmer angemeldet ist
// (Dashboard-Mikro, Eintrage-Formular, Stoppuhr). Jeder bekommt alles Gehörte und entscheidet selbst;
// Zeitlimits (Stille) regelt jeder Abnehmer für sich.
// Dazu: der globale Schalter (Mikro neben „Fortschritt eintragen“) und „Erst bestätigen“.
import { useEffect, useRef, useState } from "react";
import { speechLang, matchVoiceCommand } from "./stopwatch";
import { prefetchServerVoice, serverVoiceReady, startServerSession } from "./voiceServer";

const Rec = () => (typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null);

// ── Füllwörter ──────────────────────────────────────────────────────────
// Werden für Anzeige und Auswertung entfernt („Hallo, starte die Stoppuhr jetzt“ -> „starte die Stoppuhr“).
const FILLERS = new Set([
  "hallo", "hi", "hey", "he", "äh", "ähm", "ähh", "öhm", "hm", "hmm", "ah", "ahh", "oh", "also", "ok", "okay", "okey", "mal", "jetzt",
  "bitte", "ja", "so", "na", "nun", "eben", "doch", "einfach",
  "hello", "um", "uh", "uhm", "erm", "please", "now", "yeah", "well", "like",
  "hola", "eh", "pues", "bueno", "vale", "ahora", "porfa",
  "bonjour", "salut", "euh", "bah", "ben", "alors", "maintenant",
]);
// mehrteilige Füllwörter
const FILLER_PHRASES = [/\bpor favor\b/gi, /\bs'?il (te|vous) pla[iî]t\b/gi, /\bvoil[aà]\b/gi];

export function cleanSpeech(text) {
  let s = String(text || "");
  FILLER_PHRASES.forEach((re) => { s = s.replace(re, " "); });
  return s
    .split(/\s+/)
    .filter((w) => w && !FILLERS.has(w.toLowerCase().replace(/[.,!?;:„“"']/g, "")))
    .join(" ")
    .replace(/^[\s.,!?;:]+/, "")
    .trim();
}

// ── Erkennung ───────────────────────────────────────────────────────────
const subs = new Map(); // id -> { onResult(texts, isFinal), onError(code) }
let nextId = 1;
let lang = "de";
let rec = null;
let running = false;
let restartTimer = 0;
let netFails = 0;
let local = false;
let gotResult = false;   // in diesem Lauf schon etwas gehört?
let sawFinal = false;    // liefert der Browser Endergebnisse? (Safari oft nicht)
let committed = "";      // Safari: schon als „fertig“ gemeldeter Anfang des wachsenden Texts
let pending = null;      // letztes Zwischenergebnis ohne Endergebnis
let quietTimer = 0;
let kickTimer = 0;

// Apple (Safari am Mac, alle Browser am iPhone): Erkennung muss direkt im Antippen starten,
// Endergebnisse kommen oft gar nicht -> Sprechpause zählt als Satzende (Dean 2026-11-26)
const APPLE = typeof navigator !== "undefined" && /Apple/.test(navigator.vendor || "");
const SAFARI_QUIET_MS = 900;
// Home-Bildschirm-App am iPhone: die Erkennung hört nur EINMAL pro App-Start, jede weitere ist taub –
// egal ob Dauer- oder Ein-Satz-Betrieb, angetippt oder von selbst, auch mit stummer Tonspur davor
// (bekannter iOS-Fehler, Deans Tests auf /mikrotest, 2026-11-29). Darum: die eine Runde hört dauerhaft zu,
// danach kein tauber Neustart, und hört eine spätere Runde 6 s lang nichts, kommt ein klarer Hinweis.
// Dean 2026-11-29: bei ihm in JEDEM iPhone-Browser so (Safari, Chrome, Google-App), nicht nur in der Web-App
const iosWebApp = () => APPLE && (navigator.standalone === true || navigator.maxTouchPoints > 1);
let spent = false;       // Web-App: in diesem App-Start schon etwas gehört (damit ist die Erkennung verbraucht)
let restarted = false;   // läuft gerade eine von selbst (ohne Antippen) gestartete Erkennung?
let serverStop = null;   // iPhone: eigene Aufnahme + Erkennung am Server (lib/voiceServer) statt Browser-Erkennung
let onceTimer = 0;
const ONCE_MS = 6000;

// Was die Erkennung gerade macht – für die Anzeige („Ich höre zu …“, „Erkenne …“) statt eines Beispieltexts
export const VOICE_STATE_EVENT = "tyc:voice-state";
let voiceState = ""; // "" | "listening" | "speech" | "working"
function setVoiceState(st) {
  if (st === voiceState) return;
  voiceState = st;
  try { window.dispatchEvent(new Event(VOICE_STATE_EVENT)); } catch { /* egal */ }
}
// Spricht der Nutzer gerade bzw. rechnet der Server noch (iPhone/Groq)? Dann noch nicht auswerten,
// sonst geht der nächste Satz verloren (Dean 2026-12-05)
// Chrome meldet keinen Sprechbeginn, aber laufend Zwischenstücke: kam gerade eines, spricht er noch
let lastInterimAt = 0;
const INTERIM_BUSY_MS = 800;
export const voiceBusy = () => voiceState === "speech" || voiceState === "working" || Date.now() - lastInterimAt < INTERIM_BUSY_MS;
// Nach `ms` Ruhe fn() aufrufen, solange gesprochen/erkannt wird weiter warten. timer = useRef / Objekt mit .current
export function afterQuiet(timer, ms, fn) {
  window.clearTimeout(timer.current);
  const tick = () => { if (voiceBusy()) timer.current = window.setTimeout(tick, 300); else fn(); };
  timer.current = window.setTimeout(tick, ms);
}
// Zuletzt per Sprache eingetragener Text (20 s lang): ein gleich danach gesagtes „ne, nur 3“ korrigiert ihn
// statt dazuzuzählen (lib/voiceLog correctionDiff, Dean 2026-12-06)
const RECENT_MS = 20000;
let lastVoice = null;
export function rememberVoice(text, items) { lastVoice = String(text || "").trim() ? { text: String(text).trim(), items, at: Date.now() } : null; }
export function recentVoice() { return lastVoice && Date.now() - lastVoice.at < RECENT_MS ? lastVoice : null; }

export const _setVoiceStateForTest = (st) => { voiceState = st; };
export const _heardForTest = () => { lastHeardAt = Date.now(); };

export function useVoiceState() {
  const [st, setSt] = useState(voiceState);
  useEffect(() => {
    const h = () => setSt(voiceState);
    window.addEventListener(VOICE_STATE_EVENT, h);
    h();
    return () => window.removeEventListener(VOICE_STATE_EVENT, h);
  }, []);
  return st;
}

// Groq/Whisper (und manchmal Chrome) machen aus einer Aussage eine Frage („7 Klimmzüge?“, Dean 2026-12-06):
// Frage- und umgekehrte Fragezeichen fliegen raus, für Anzeige und Auswertung gleich
export const dropQuestion = (t) => String(t || "").replace(/\s*[?¿]+\s*/g, " ").replace(/\s+/g, " ").trim();
// Mikro an/aus melden: die Workout-Musik (lib/musicPlayer) pausiert solange und läuft danach weiter (Dean 2026-12-06)
let micSignal = false;
function signalMic(on) {
  if (on === micSignal) return;
  micSignal = on;
  try { window.dispatchEvent(new CustomEvent("tyc:mic", { detail: on })); } catch { /* egal */ }
}
let lastHeardAt = 0; // letztes Ergebnis (auch Zwischenstück) – fürs Ausschalten nach dem Eintragen
const emit = (fn) => { lastHeardAt = Date.now(); emitRaw(fn); };
const emitRaw = (fn) => subs.forEach((s) => { try { fn(s); } catch { /* ein Abnehmer darf die anderen nicht stören */ } });
const fail = (code) => {
  stopRec();
  // Mikro-Frage gerade abgelehnt/weggeklickt: der Browser fragt beim nächsten Tippen meist nochmal
  // -> „nochmal tippen“ statt gleich aufs Schloss-Symbol zu verweisen (Dean 2026-11-27).
  // Nur wenn die Freigabe dauerhaft gesperrt ist („denied“), bleibt der Schloss-Hinweis.
  if (code === "not-allowed" && navigator.permissions?.query) {
    navigator.permissions.query({ name: "microphone" })
      .then((p) => emitRaw((s) => s.onError?.(p.state === "denied" ? "not-allowed" : "not-allowed-retry")))
      .catch(() => emitRaw((s) => s.onError?.(code)));
    return;
  }
  emitRaw((s) => s.onError?.(code));
};

// Zwischenergebnis ohne den schon gemeldeten Anfang (Safari wiederholt den ganzen Text)
const fresh = (t) => {
  const full = String(t || "");
  if (committed && full.startsWith(committed)) return full.slice(committed.length).trim();
  return full.trim();
};
// noch offenes Zwischenergebnis als fertigen Satz melden (Safari, oder Browser endet ohne Endergebnis)
function flushPending(newSession) {
  window.clearTimeout(quietTimer);
  if (pending && pending.texts[0]) {
    const texts = pending.texts;
    committed = newSession ? "" : pending.full;
    pending = null;
    emit((s) => s.onResult?.(texts.map(dropQuestion), true));
  } else if (newSession) committed = "";
}

// Coach/Workout stellen die iPhone-Audio-Sitzung um („transient“/„ambient“) – damit kommt am Mikro nichts an
function resetAudioSession() {
  try {
    const s = typeof navigator !== "undefined" && navigator.audioSession;
    if (s && (s.type === "transient" || s.type === "ambient" || s.type === "transient-solo")) s.type = "auto";
  } catch { /* egal */ }
}

// Offene Stücke [[alt0, alt1, …], …] zu einem Text je Alternative zusammensetzen (fehlt eine Alternative: die erste)
export function joinInterim(parts) {
  const n = Math.max(...parts.map((p) => p.length), 1);
  return Array.from({ length: n }, (_, k) => parts.map((p) => (p[k] ?? p[0] ?? "").trim()).filter(Boolean).join(" "));
}

// Anzeige des Gehörten: alle fertigen Sätze + das laufende Zwischenergebnis (Dean 2026-12-06). Für jede Anzeige gleich.
// line.push(text, isFinal) -> ganzer Text; line.reset() beim Ausschalten
export function heardLine(join = (a, b) => `${a} ${b}`.trim()) {
  let done = "";
  return {
    push(text, isFinal) {
      const t = String(text || "").trim();
      if (!t) return done;
      if (isFinal) { done = join(done, t); return done; }
      return join(done, t);
    },
    reset() { done = ""; },
    get text() { return done; },
  };
}

function makeRec(SR) {
  const r = new SR();
  r.lang = speechLang(lang);
  if (local && "processLocally" in r) r.processLocally = true;
  r.continuous = true;
  r.interimResults = true;
  r.maxAlternatives = 3;
  r.onresult = (e) => {
    netFails = 0;
    gotResult = true;
    if (iosWebApp()) spent = true;
    // Chrome teilt das laufende Zwischenergebnis oft auf mehrere Stücke auf („zehn“ | „km gelaufen“):
    // die fertigen einzeln melden, alle noch offenen zusammen als EIN Zwischenergebnis (Dean 2026-12-06:
    // vorher sah man nur das letzte Wort)
    const open = [];
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      const raw = Array.from({ length: res.length || 1 }, (_, k) => res[k]?.transcript || "");
      if (res.isFinal) {
        sawFinal = true;
        window.clearTimeout(quietTimer);
        const texts = raw.map(fresh);
        pending = null;
        committed = "";
        if (texts[0]) emit((s) => s.onResult?.(texts.map(dropQuestion), true));
        continue;
      }
      open.push(raw);
    }
    if (open.length) {
      const raw = joinInterim(open);
      if (committed && !raw[0].startsWith(committed)) committed = ""; // neuer Text (Safari hat neu begonnen)
      const texts = raw.map(fresh);
      pending = { texts, full: raw[0] };
      if (texts[0]) { lastInterimAt = Date.now(); emit((s) => s.onResult?.(texts.map(dropQuestion), false)); }
      if (APPLE && !sawFinal) {
        window.clearTimeout(quietTimer);
        quietTimer = window.setTimeout(() => flushPending(false), SAFARI_QUIET_MS);
      }
    }
  };
  r.onerror = async (e) => {
    if (e.error === "network") {
      // leise neu versuchen, wenn möglich direkt am Gerät statt online
      netFails += 1;
      // „am Gerät“ erkennt schlechter und Wort für Wort (Dean 2026-11-29: „zwinken“ statt „Klimmzüge“) –
      // nur als Notlösung nach wiederholten Netzfehlern
      if (!local && netFails >= 2 && "processLocally" in r && SR.available) {
        try {
          const tag = speechLang(lang);
          let st = await SR.available({ langs: [tag], processLocally: true });
          if (st === "downloadable" && SR.install) { await SR.install({ langs: [tag], processLocally: true }); st = "available"; }
          if (st === "available") local = true;
        } catch { /* egal */ }
      }
      if (netFails >= 3) fail("network");
      return;
    }
    if (e.error === "aborted" || e.error === "no-speech") return;
    // Safari verweigert einen Neustart ohne Antippen: einfach still beenden (kein „kein Zugriff“)
    if (e.error === "not-allowed" && (gotResult || restarted)) { flushPending(true); fail("stopped"); return; }
    if (["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"].includes(e.error)) fail(e.error);
  };
  r.onend = () => {
    if (!running || rec !== r) return;
    flushPending(true); // Gesagtes nicht verlieren, wenn der Browser die Sitzung beendet
    // Browser beendet nach Pausen von selbst – weiter zuhören
    restartTimer = window.setTimeout(() => {
      if (!running || rec !== r) return;
      // Web-App am iPhone: ein Neustart wäre taub -> sauber beenden, Gehörtes ist schon gemeldet
      if (iosWebApp() && spent) {
        if (serverVoiceReady()) { rec = null; running = false; startRec(); return; } // nahtlos mit Groq weiter
        fail("stopped"); return;
      }
      restarted = true;
      // Apple: eine beendete Sitzung neu starten liefert oft keinen Ton mehr -> immer eine neue
      if (APPLE || (local && !r.processLocally) || r.lang !== speechLang(lang)) { rec = makeRec(SR); resetAudioSession(); try { rec.start(); } catch { /* egal */ } return; }
      try { r.start(); } catch { /* läuft schon */ }
    }, netFails ? 800 : 250);
  };
  return r;
}

async function startRec() {
  if (running) return;
  // iPhone mit eingerichteter Server-Erkennung: von Anfang an selbst aufnehmen. Die iPhone-Erkennung darf gar nicht
  // erst laufen: danach liefert auf der Seite auch die eigene Aufnahme nur Stille (Deans Test 4: Pegel 0 nach den
  // Erkennungstests, Test 7 ohne sie: klarer Ton; „erst iPhone, dann Groq“ war deshalb taub). Vor jedem await (Antippen).
  if (iosWebApp() && serverVoiceReady() && window.isSecureContext && navigator.mediaDevices?.getUserMedia) {
    running = true;
    signalMic(true);
    gotResult = false;
    serverStop = startServerSession({
      lang: String(lang || "de").slice(0, 2),
      onText: (text) => { gotResult = true; emit((s) => s.onResult?.([dropQuestion(text)], true)); },
      onError: (code) => fail(code),
      onState: (st) => { if (running) setVoiceState(st); },
    });
    return;
  }
  const SR = Rec();
  if (!SR) return fail("unsupported");
  if (!window.isSecureContext) return fail("insecure");
  running = true;
  signalMic(true);
  gotResult = false;
  restarted = false;
  local = false; // jedes Antippen erst wieder online versuchen
  committed = "";
  pending = null;
  if (!APPLE) {
    // Chrome & Co.: vorher nach dem Mikrofon fragen (zeigt den Erlauben-Dialog zuverlässig, Spur gleich zu).
    // Apple NICHT: dort muss start() direkt im Antippen passieren, die Erkennung fragt selbst.
    if (!navigator.mediaDevices?.getUserMedia) return fail("insecure");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((tr) => tr.stop());
    } catch (e) {
      return fail(e?.name === "NotFoundError" ? "audio-capture" : "not-allowed");
    }
    if (!running) return;
  }
  rec = makeRec(SR);
  resetAudioSession();
  setVoiceState("listening");
  try { rec.start(); } catch { /* egal */ }
  // Web-App am iPhone, Erkennung schon verbraucht: hört sie nichts, ehrlich sagen statt taub zu bleiben
  window.clearTimeout(onceTimer);
  if (iosWebApp() && spent) onceTimer = window.setTimeout(() => { if (running && !gotResult) fail("ios-once"); }, ONCE_MS);
}

function stopRec() {
  running = false;
  signalMic(false);
  setVoiceState("");
  window.clearTimeout(restartTimer);
  window.clearTimeout(onceTimer);
  window.clearTimeout(quietTimer);
  if (serverStop) { const st = serverStop; serverStop = null; st(); }
  pending = null;
  committed = "";
  const r = rec;
  rec = null;
  if (r) {
    r.onresult = r.onerror = null; // alte Sitzung meldet nichts mehr
    let ended = false;
    r.onend = () => { ended = true; };
    // sauber stoppen statt abbrechen (abort ließ Safari in der Web-App „taub“ zurück);
    // Notbremse nur, wenn sie nach 1,5 s noch nicht beendet ist
    try { r.stop(); } catch { /* egal */ }
    window.setTimeout(() => { if (!ended) { try { r.abort(); } catch { /* egal */ } } }, 1500);
  }
}

export function prepareVoice() { if (iosWebApp()) prefetchServerVoice(); }

// App in den Hintergrund (Web-App gewechselt/gesperrt): Mikro sauber beenden statt eine tote Sitzung
// zu behalten – beim nächsten Antippen startet eine frische
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && running) fail("stopped");
  });
}

// Im Klick auf einen Mikro-Knopf aufrufen: startet die Erkennung sofort (Safari verlangt das).
// Meldet sich danach kein Abnehmer an (Knopf ausgeschaltet), wird sie wieder beendet.
export function kickVoice(appLang) {
  if (appLang) lang = appLang;
  if (iosWebApp()) prefetchServerVoice();
  if (APPLE && running) stopRec(); // Apple: beim Antippen immer neu (Dean 2026-11-29)
  startRec();
  window.clearTimeout(kickTimer);
  kickTimer = window.setTimeout(() => { if (!subs.size) stopRec(); }, 2500);
}

// Anmelden: gibt die Abmelde-Funktion zurück. Sprache gilt für alle (die App hat nur eine).
let idleTimer = 0;
export function joinVoice(handlers, appLang) {
  const id = nextId++;
  if (iosWebApp()) prefetchServerVoice();
  subs.set(id, handlers);
  window.clearTimeout(idleTimer);
  if (appLang && appLang !== lang) {
    lang = appLang;
    if (rec) { try { rec.stop(); } catch { /* onend startet mit neuer Sprache */ } }
  }
  startRec();
  return () => {
    subs.delete(id);
    // kurz warten: wechselt nur der Abnehmer (z. B. Stoppuhr -> Dashboard), läuft die Erkennung weiter
    // (Safari erlaubt einen Neustart ohne Antippen oft nicht)
    window.clearTimeout(idleTimer);
    if (!subs.size) idleTimer = window.setTimeout(() => { if (!subs.size) stopRec(); }, 400);
  };
}

// React: solange `on` true ist, angemeldet. Rückrufe dürfen sich ändern, ohne neu anzumelden.
export function useVoiceChannel(on, appLang, onResult, onError) {
  const cb = useRef({ onResult, onError });
  cb.current = { onResult, onError };
  useEffect(() => {
    if (!on) return undefined;
    return joinVoice({
      onResult: (texts, fin) => cb.current.onResult?.(texts, fin),
      onError: (code) => cb.current.onError?.(code),
    }, appLang);
  }, [on, appLang]);
}

// Stille-Zeitlimit: ruft onTimeout nach `ms` ohne neues Gehörtes. bump() bei jedem Gehörten.
export function useSilenceTimeout(on, ms, onTimeout) {
  const timer = useRef(0);
  const cb = useRef(onTimeout);
  cb.current = onTimeout;
  const bump = useRef(() => {});
  // Spricht der Nutzer noch oder rechnet der Server (iPhone/Groq), nicht ausschalten: sonst ging der
  // gerade gesagte Satz verloren, z. B. die Korrektur nach einem Eintrag (Dean 2026-12-06)
  const fire = () => { if (voiceBusy()) timer.current = window.setTimeout(fire, 300); else cb.current?.(); };
  bump.current = () => {
    window.clearTimeout(timer.current);
    if (on && ms > 0) timer.current = window.setTimeout(fire, ms);
  };
  useEffect(() => {
    bump.current();
    // Sprechbeginn zählt wie ein Ergebnis: die Stille-Frist beginnt neu
    const h = () => { if (voiceBusy()) bump.current(); };
    window.addEventListener(VOICE_STATE_EVENT, h);
    return () => { window.clearTimeout(timer.current); window.removeEventListener(VOICE_STATE_EVENT, h); };
  }, [on, ms]);
  return () => bump.current();
}

// ── Schalter: globales Mikro (Dashboard) + „Erst bestätigen“ ─────────────
const GLOBAL_EVENT = "tyc:voice-global";
let globalOn = false;
export const isGlobalVoice = () => globalOn;
export function setGlobalVoice(on) {
  globalOn = !!on;
  try { window.dispatchEvent(new Event(GLOBAL_EVENT)); } catch { /* egal */ }
}
// Nach einem Spracheintrag geht das Mikro aus (Dean 2026-12-06: „nach dem eintragen aus“). Aber erst, wenn wirklich
// alles fertig ist: spricht er noch, rechnet der Server noch oder kommt danach noch etwas, bleibt es an – der neue
// Satz wird gesammelt und eingetragen, danach kommt der nächste Versuch. Läuft ein Training (Workout/Stoppuhr), bleibt es an.
export const OFF_AFTER_ENTRY_MS = 500;
const offTimer = { current: 0 };
export function micOffAfterEntry() {
  const since = Date.now();
  afterQuiet(offTimer, OFF_AFTER_ENTRY_MS, () => {
    if (lastHeardAt > since || window.__tycWorkoutRun) return;
    setGlobalVoice(false);
  });
}
export function useGlobalVoice() {
  const [on, setOn] = useState(globalOn);
  useEffect(() => {
    const h = () => setOn(globalOn);
    window.addEventListener(GLOBAL_EVENT, h);
    h();
    return () => window.removeEventListener(GLOBAL_EVENT, h);
  }, []);
  return on;
}

const CONFIRM_KEY = "tyc_voice_confirm";
const CONFIRM_EVENT = "tyc:voice-confirm";
export function voiceConfirm() {
  try { return window.localStorage.getItem(CONFIRM_KEY) === "1"; } catch { return false; }
}
export function setVoiceConfirm(on) {
  try { window.localStorage.setItem(CONFIRM_KEY, on ? "1" : "0"); } catch { /* egal */ }
  try { window.dispatchEvent(new Event(CONFIRM_EVENT)); } catch { /* egal */ }
}
export function useVoiceConfirm() {
  const [on, setOn] = useState(() => voiceConfirm());
  useEffect(() => {
    const h = () => setOn(voiceConfirm());
    window.addEventListener(CONFIRM_EVENT, h);
    return () => window.removeEventListener(CONFIRM_EVENT, h);
  }, []);
  return on;
}

// ── Stoppuhr per Sprache vom Dashboard aus ───────────────────────────────
// „starte die Stoppuhr (für Plank)“: Stoppuhr-Wort ODER Name einer Stoppuhr-Übung + Befehl.
export const SW_EVENT = "tyc:sw";
const SW_WORD = /\b(stoppuhr|stopuhr|uhr|timer|stopwatch|clock|cron[oó]metro|temporizador|reloj|chrono|chronom[eè]tre|minuteur|minuterie)\b/i;
export const mentionsStopwatch = (text) => SW_WORD.test(String(text || ""));

// Gilt ein erkannter Stoppuhr-Befehl wirklich der Stoppuhr? Ein bloßes „nochmal“, „weiter“, „warte“, „trag ein“
// mitten im Eintragen („20 Liegestütze … und nochmal 10 Klimmzüge“) gehört zum Eintrag und darf das schon
// Gehörte nicht wegwerfen (Dean 2026-12-05). Mit Stoppuhr-Wort oder Übungsname bleibt es ein Stoppuhr-Befehl.
export function stopwatchWins(route, { buffered = false, logLike = false } = {}) {
  if (!route) return false;
  if (!route.active) return true;
  return !buffered && !logLike;
}

// Entscheidet für das Dashboard-Mikro: null (kein Stoppuhr-Befehl) | {cmd, key} | {cmd, ask: true} | {cmd, active: true}
// swExercises = Übungen mit Stoppuhr (Zeit-Einheit), findEx(text, list) findet eine davon im Satz.
export function routeStopwatch(text, swExercises, findEx) {
  const cmd = matchVoiceCommand(text);
  if (!cmd || !swExercises.length) return null;
  const ex = findEx(text, swExercises);
  if (ex) return { cmd, key: ex.key };
  if (!mentionsStopwatch(text)) {
    // kurzes „stopp“/„speichern“ ohne Stoppuhr-Wort: gilt für eine laufende Stoppuhr
    return cmd === "start" ? null : { cmd, active: true };
  }
  if (swExercises.length === 1) return { cmd, key: swExercises[0].key };
  return cmd === "start" || cmd === "restart" ? { cmd, ask: true } : { cmd, active: true };
}
