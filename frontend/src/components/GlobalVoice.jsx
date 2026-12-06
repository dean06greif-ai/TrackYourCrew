// Dashboard-Mikro neben „Fortschritt eintragen“ (Dean 2026-11-26).
// An = auch Eintragen- und Stoppuhr-Mikro gelten als an (eine gemeinsame Erkennung, lib/voiceHub).
// Formular zu: „heute 10 km gelaufen … fertig“ trägt direkt ein (oder öffnet die Prüfen-Ansicht bei
// „Erst bestätigen“). Immer: „starte die Stoppuhr (für Plank)“ – fehlt bei mehreren Stoppuhr-Übungen
// der Name, fragt die Gerätestimme „Für welche Übung?“. Geht nach 10 s Stille aus.
import { useEffect, useRef } from "react";
import { Microphone, MicrophoneSlash } from "@phosphor-icons/react";
import { useI18n } from "../i18n";
import { quietInBackground } from "../lib/audioSession";
import { useMicEnabled } from "../lib/mic";
import { speechLang, isTimeUnit } from "../lib/stopwatch";
import { parseVoiceLog, findSpokenExercise, pickTranscript, joinSpeech, appendSpeech, correctionDiff, SENTENCE_GAP_MS } from "../lib/voiceLog";
import { isActivity } from "../lib/activities";
import { toast } from "sonner";
import {
  useVoiceChannel, useSilenceTimeout, useGlobalVoice, setGlobalVoice, cleanSpeech, routeStopwatch, SW_EVENT, kickVoice, prepareVoice, stopwatchWins, afterQuiet, recentVoice } from "../lib/voiceHub";

const GLOBAL_TIMEOUT_MS = 10000;
const QUIET_MS = 900;
const SILENCE_MS = 2000; // Pause, nach der ausgewertet wird (war 1,4 s; Dean 2026-12-06: „ne, doch nur 3“ gleich danach soll noch mit rein)
const ASK_MS = 8000;

export function GlobalMicButton({ className = "" }) {
  const { t, lang } = useI18n();
  const allowed = useMicEnabled();
  const on = useGlobalVoice();
  if (!allowed) return null;
  return (
    <button
      type="button"
      onClick={(e) => { if (!on) kickVoice(lang); setGlobalVoice(!on); e.currentTarget.blur(); }}
      aria-pressed={on}
      title={on ? t("voice.globalOff") : t("voice.globalOn")}
      aria-label={on ? t("voice.globalOff") : t("voice.globalOn")}
      data-testid="global-mic"
      className={`shrink-0 w-12 md:w-14 flex items-center justify-center border transition-colors focus:outline-none ${on ? "border-[#FF3B30] text-[#FF3B30] bg-[#FF3B30]/10" : "border-[#333] text-ink-2 [@media(hover:hover)]:hover:text-[#CCFF00] [@media(hover:hover)]:hover:border-[#CCFF00]/60"} ${className}`}
    >
      {on ? <Microphone size={20} weight="fill" className="animate-pulse" /> : <MicrophoneSlash size={20} weight="bold" />}
    </button>
  );
}

function sayDevice(text, lang) {
  if (quietInBackground()) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang(lang);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch { /* ohne Stimme: Hinweis steht trotzdem im Toast */ }
}

/**
 * exercises: eigene Übungen; formOpen: Eintrage-Formular offen (dann trägt das Formular-Mikro ein);
 * panelOpen: Formular-Mikro läuft (dann zählt dessen 30-s-Grenze statt der 10 s);
 * openForm(): Formular öffnen (für die Stoppuhr); onItems(items): erkannte Einträge (Formular zu);
 * onHeard(text): Anzeige; onAsk(text): Rückfrage anzeigen.
 */
export function useGlobalVoiceRouter({ exercises, todayIdx, formOpen, panelOpen, openForm, onItems, onHeard, onAsk }) {
  const { t, lang } = useI18n();
  const on = useGlobalVoice();
  const allowed = useMicEnabled();
  useEffect(() => { if (!allowed && on) setGlobalVoice(false); }, [allowed, on]);
  const st = useRef({ buf: "", quiet: 0, silence: { current: 0 }, ask: null, askTimer: 0, last: "", said: "" });
  const props = useRef({});
  props.current = { exercises, todayIdx, formOpen, panelOpen, openForm, onItems, onHeard, onAsk };
  const off = () => setGlobalVoice(false);
  useEffect(() => { prepareVoice(); }, []); // iPhone: schon wissen, ob der Server erkennt
  const bump = useSilenceTimeout(on && !panelOpen, GLOBAL_TIMEOUT_MS, off);
  useEffect(() => {
    if (on) return undefined;
    const v = st.current;
    v.buf = ""; v.ask = null; v.said = "";
    window.clearTimeout(v.quiet); window.clearTimeout(v.silence.current); window.clearTimeout(v.askTimer);
    return undefined;
  }, [on]);

  const swList = () => (props.current.exercises || []).filter((e) => !isActivity(e) && isTimeUnit(e.unit) && !e.paused);
  const fire = (cmd, key) => {
    const p = props.current;
    const send = () => window.dispatchEvent(new CustomEvent(SW_EVENT, { detail: key ? { cmd, key } : { cmd, active: true } }));
    if (key && !p.formOpen) { p.openForm?.(); window.setTimeout(send, 450); } else send();
  };

  // ganzen Satz auswerten (Endergebnis oder Sprechpause)
  const decide = (raw, isFinal) => {
    const v = st.current;
    const text = cleanSpeech(raw);
    if (!text || (text === v.last && !isFinal)) return;
    const p = props.current;
    // sieht nach Eintrag aus (Zahl oder erkannte Übung) bzw. läuft schon ein Eintrag: dann ist „nochmal/weiter/warte“ kein Stoppuhr-Befehl
    const logLike = /\d/.test(text) || parseVoiceLog(text, p.exercises || [], p.todayIdx).items.length > 0;
    const swCtx = { buffered: !!v.buf, logLike };
    if (text === v.last && stopwatchWins(routeStopwatch(text, swList(), findSpokenExercise), swCtx)) return; // nach Pause schon erledigt
    v.last = text;
    window.setTimeout(() => { if (v.last === text) v.last = ""; }, 1500);
    const list = swList();
    if (v.ask) {
      const ex = findSpokenExercise(text, list);
      if (ex) {
        const cmd = v.ask;
        v.ask = null;
        window.clearTimeout(v.askTimer);
        props.current.onAsk?.("");
        fire(cmd, ex.key);
        return;
      }
    }
    const flush = () => {
      window.clearTimeout(v.silence.current);
      const said = v.buf;
      v.buf = "";
      const ex = props.current.exercises || [];
      // korrigiert der Satz den gerade eingetragenen („ne, nur 3“)? Dann nur der Unterschied
      const rv = recentVoice();
      const fix = rv && correctionDiff(rv.text, said, ex, props.current.todayIdx);
      if (fix) {
        if (fix.items.length || fix.ambiguous.length) props.current.onItems?.(fix.items, fix.ambiguous, { text: fix.text, fix: true, all: fix.all });
        return;
      }
      const res = parseVoiceLog(said, ex, props.current.todayIdx);
      if (res.refused === "week") toast.error(t("voice.weekRefused"), { id: "voice-refused", duration: 4000 });
      if (res.items.length || res.ambiguous?.length) props.current.onItems?.(res.items, res.ambiguous, { text: said });
    };
    const route = routeStopwatch(text, list, findSpokenExercise);
    // „… trag ein“ / „stopp“ nach einem Eintrag: Eintrag abschließen statt verwerfen
    if (route?.active && v.buf && !logLike && (route.cmd === "save" || route.cmd === "stop")) {
      if (isFinal && !p.panelOpen) flush();
      return;
    }
    if (stopwatchWins(route, swCtx)) {
      if (route.ask) {
        v.ask = route.cmd;
        const q = t("voice.whichExercise");
        props.current.onAsk?.(q);
        sayDevice(q, lang);
        window.clearTimeout(v.askTimer);
        v.askTimer = window.setTimeout(() => { v.ask = null; props.current.onAsk?.(""); }, ASK_MS);
      } else fire(route.cmd, route.key);
      return;
    }
    // Einträge nur aus Endergebnissen (sonst zählt ein Satz doppelt). Hört das Formular-Mikro gerade zu, trägt es ein;
    // sonst (auch bei offenem Formular nach einem Eintrag) dieses Mikro, damit weitere Sätze nicht verloren gehen
    if (!isFinal || p.panelOpen) return;
    const now = Date.now();
    v.buf = appendSpeech(v.buf, text, now - (v.lastFinal || 0) > SENTENCE_GAP_MS);
    v.lastFinal = now;
    const r = parseVoiceLog(v.buf, p.exercises || [], p.todayIdx);
    window.clearTimeout(v.silence.current);
    // mehrere Sätze sammeln: erst auswerten, wenn wirklich Ruhe ist (auch der Server fertig)
    if (r.done) flush();
    // gleich nach einem Spracheintrag auch ohne Übung („ah ne, es waren doch nur 3“): kann eine Korrektur sein
    else if (r.items.length || r.refused || r.ambiguous?.length || (recentVoice() && /\d/.test(v.buf))) afterQuiet(v.silence, SILENCE_MS, flush);
  };

  useVoiceChannel(on, lang, (texts, isFinal) => {
    bump();
    const v = st.current;
    const best = pickTranscript(texts, props.current.exercises);
    const shown = cleanSpeech(best);
    // Anzeige: der ganze bisher erkannte Text (alle fertigen Sätze + laufendes Zwischenergebnis, Dean 2026-12-06),
    // Satzanfang groß; neu erst beim nächsten Einschalten
    if (shown) props.current.onHeard?.(joinSpeech(v.said, shown));
    if (isFinal && shown) v.said = joinSpeech(v.said, shown);
    window.clearTimeout(v.quiet);
    if (isFinal) decide(best, true);
    else v.quiet = window.setTimeout(() => decide(best, false), QUIET_MS);
  }, (code) => {
    off();
    // Fehler verständlich melden (z. B. Vivaldi/Brave ohne Spracherkennung, Mikro nicht erlaubt)
    if (code !== "stopped") {
      const known = ["insecure", "not-allowed", "not-allowed-retry", "service-not-allowed", "audio-capture", "network", "language-not-supported", "ios-once", "server-limit"];
      toast.error(t(`sw.err.${known.includes(code) ? code : "generic"}`), { id: "voice-error", duration: code === "ios-once" ? 10000 : 6000 });
    }
  });
  return on;
}
