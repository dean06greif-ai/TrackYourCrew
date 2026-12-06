// Fortschritt per Sprache eintragen (Dean 2026-11-26): Mikro-Knopf im Eintrage-Formular.
// Sprechen („heute 10 km gelaufen und 50 Liegestütze … das war's“) -> erkannte Einträge zum
// Prüfen (einzeln entfernbar) -> „Eintragen“ addiert sie und speichert wie gewohnt.
// Aufnahme endet bei einem Ende-Wort, nach 2,5 s Stille (wenn schon etwas erkannt ist) oder per Knopf;
// danach wird direkt eingetragen (Einstellung „Erst bestätigen“: vorher prüfen).
import { useCallback, useEffect, useRef, useState } from "react";
import { Microphone, X, Check } from "@phosphor-icons/react";
import { useI18n } from "../i18n";
import { toast } from "sonner";
import { parseVoiceLog, isDone, joinSpeech, capitalizeSpeech } from "../lib/voiceLog";
import { matchVoiceCommand } from "../lib/stopwatch";
import { useMicEnabled } from "../lib/mic";
import { useVoiceChannel, useSilenceTimeout, cleanSpeech, mentionsStopwatch, kickVoice, useVoiceState, afterQuiet, setGlobalVoice, recentVoice, rememberVoice, micOffAfterEntry } from "../lib/voiceHub";
import { exerciseLabel } from "../lib/exercises";
import { formatAmount } from "../lib/amount";
import ExerciseIcon from "./ExerciseIcon";
import { spokenDigits, fixHeardNames, resolveAmbiguous, pickTranscript, appendSpeech, correctionDiff, SENTENCE_GAP_MS } from "../lib/voiceLog";
import { learnAlias } from "../lib/voiceAlias";
import { learnNumberFix, forgetNumberFix, learnNumberWord } from "../lib/voiceNumbers";

const SpeechRec = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const SILENCE_MS = 2000; // Pause, nach der ausgewertet wird (war 1,4 s; Dean 2026-12-06: „ne, doch nur 3“ gleich danach soll noch mit rein)
const PANEL_TIMEOUT_MS = 30000; // Eintragen per Sprache: nach 30 s Stille aus (Dean 2026-11-26)

export function VoiceLogButton({ active, onClick }) {
  const { t, lang } = useI18n();
  const allowed = useMicEnabled();
  if (!allowed) return null;
  return (
    <button
      type="button"
      onClick={(e) => { if (!active) kickVoice(lang); onClick(e); }}
      aria-pressed={active}
      title={t("voice.button")}
      aria-label={t("voice.button")}
      data-testid="voice-log-button"
      className={`w-7 h-7 flex items-center justify-center transition-colors focus:outline-none ${active ? "text-black bg-[#FF3B30]" : "text-[#CCFF00] [@media(hover:hover)]:hover:bg-[#CCFF00]/15 active:bg-[#CCFF00]/15"}`}
    >
      <Microphone size={18} weight={active ? "fill" : "bold"} className={active ? "animate-pulse" : ""} />
    </button>
  );
}

// autoApply: „fertig“ bzw. Stille trägt direkt ein (Standard); sonst erst Prüfen-Ansicht („Erst bestätigen“).
// initialItems: schon erkannte Einträge (vom Dashboard-Mikro) -> gleich in der Prüfen-Ansicht.
// Hört bis 30 s Stille zu, dann onTimeout (bzw. onClose).
export function VoiceLogPanel({ exercises, todayIdx, dayNames, onApply, onClose, onTimeout, autoApply = false, initialItems = null, initialAmbiguous = null, initialText = "" }) {
  const { t, lang, locale } = useI18n();
  const [phase, setPhase] = useState(initialItems ? "review" : "listening"); // listening | review | error
  const [heard, setHeard] = useState(initialText || "");
  const voiceState = useVoiceState();
  const [items, setItems] = useState(initialItems || []);
  const [unknown, setUnknown] = useState([]);
  const [ask, setAsk] = useState(initialAmbiguous || []); // unklare Einträge -> „Welche Übung?“
  const [error, setError] = useState("");
  const finalRef = useRef(initialText || ""); // ausgewertet wird immer alles Gesagte (auch Korrekturen über Sätze hinweg)
  const shownRef = useRef(initialText || ""); // dasselbe für die Anzeige (Satzanfang groß)
  const rememberRef = useRef(null);
  // neuer Satz nach echter Pause (sonst nur ein weiteres Stück desselben Satzes)
  const lastFinalRef = useRef(0);
  const gap = () => { const now = Date.now(); const g = now - lastFinalRef.current > SENTENCE_GAP_MS; lastFinalRef.current = now; return g; }; // Korrektur eines schon eingetragenen Satzes: { text, all } zum Merken
  const silenceRef = useRef(0);
  const stoppedRef = useRef(!!initialItems);
  // Prüfen-Ansicht hört weiter zu (Dean 2026-12-05): weitere Sätze kommen dazu statt verloren zu gehen.
  // base: schon vorhandene Einträge (vom Dashboard-Mikro), picked: per Nachfrage gewählt, removed/edited: von Hand geändert
  const [listenMore, setListenMore] = useState(true);
  const review = useRef({ base: initialText ? [] : initialItems || [], baseAsk: initialAmbiguous || [], picked: [], answered: new Set(), removed: new Set(), edited: {}, heard: [] });
  const [editing, setEditing] = useState(""); // Eintrag (key|day|mode), dessen Menge gerade geändert wird
  const [howMany, setHowMany] = useState({}); // Nachfrage „Wie viele?“: Eingabe je Index

  // Eintragen + merken, was gesagt wurde (ein gleich danach gesagtes „ne, nur 3“ korrigiert dann statt zu addieren)
  const applyNow = (list) => {
    const m = rememberRef.current;
    if (m) rememberVoice(appendSpeech(m.text, finalRef.current, true), m.all);
    else if (finalRef.current.trim()) rememberVoice(finalRef.current, list);
    applyRef.current(list);
    micOffAfterEntry(); // eingetragen -> Dashboard-Mikro aus, Korrektur dann per neuem Antippen (recentVoice, 20 s)
  };
  const evaluate = useCallback((text) => parseVoiceLog(text, exercises, todayIdx), [exercises, todayIdx]);
  // Erkennung läuft unabhängig von Board-Aktualisierungen (neue exercises-Liste) weiter
  const evalRef = useRef(evaluate);
  evalRef.current = evaluate;
  const applyRef = useRef(onApply);
  applyRef.current = onApply;

  const finish = useCallback((text) => {
    if (stoppedRef.current) return;
    stoppedRef.current = true;
    window.clearTimeout(silenceRef.current);
    if (text) finalRef.current = text;
    // korrigiert das Gesagte den gerade eingetragenen Satz („ne, nur 3“)? Dann nur den Unterschied eintragen
    const rv = recentVoice();
    const fix = rv && correctionDiff(rv.text, finalRef.current, exercises, todayIdx);
    if (fix) {
      rememberRef.current = { text: fix.text, all: fix.all };
      review.current.base = fix.items;
      review.current.baseAsk = fix.ambiguous;
      finalRef.current = "";
      setItems(fix.items);
      setUnknown([]);
      setAsk(fix.ambiguous);
      if (autoApply && fix.items.length && !fix.ambiguous.length) { applyNow(fix.items); return; }
      setPhase("review");
      return;
    }
    const r = evalRef.current(finalRef.current);
    review.current.heard = r.heard || [];
    setItems(r.items);
    setUnknown(r.unknown);
    setAsk(r.ambiguous || []);
    if (r.refused === "week") toast.error(t("voice.weekRefused"), { id: "voice-refused", duration: 4000 });
    // Löschen nie direkt, immer erst prüfen
    // Unklar -> erst nachfragen, nicht schon eintragen
    if (autoApply && r.items.length && !r.clear && !r.ambiguous?.length) { applyNow(r.items); return; }
    setPhase("review");
  }, [autoApply, t, exercises, todayIdx]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(silenceRef.current), []);

  const listening = (phase === "listening" || (phase === "review" && listenMore)) && !!SpeechRec;
  // in der Prüfen-Ansicht nur das Mikro aus, die Einträge bleiben stehen
  const bump = useSilenceTimeout(listening, PANEL_TIMEOUT_MS, () => {
    if (phase === "review") { setListenMore(false); setGlobalVoice(false); } else (onTimeout || onClose)?.();
  });
  const sig = (it) => `${it.key}|${it.day}|${it.mode}`;
  // Prüfen-Ansicht: alles Gehörte neu auswerten (auch Korrekturen wie „nein, 10“) und mit den Handänderungen mischen
  const reviewUpdate = (text) => {
    const v = review.current;
    const r = evalRef.current(text);
    v.heard = r.heard || [];
    const fresh = [...v.base, ...r.items].filter((it) => !v.removed.has(sig(it)))
      .map((it) => (v.edited[sig(it)] != null ? { ...it, amount: v.edited[sig(it)] } : it));
    setItems([...fresh, ...v.picked.filter((x) => !fresh.some((f) => sig(f) === sig(x)))]);
    setUnknown(r.unknown);
    setAsk([...v.baseAsk, ...(r.ambiguous || [])].filter((a) => !v.answered.has(a.phrase)));
  };
  useEffect(() => { if (!SpeechRec) { setError("unsupported"); setPhase("error"); } }, []);
  useVoiceChannel(listening, lang, (texts, isFinal) => {
    bump();
    const tr = cleanSpeech(pickTranscript(texts, exercises));
    const inReview = stoppedRef.current;
    // Stoppuhr-Befehle regelt das Dashboard-Mikro bzw. die Stoppuhr selbst; „trag ein“ beendet die Aufnahme
    const cmd = tr && !/\d/.test(tr) && !isDone(tr) ? matchVoiceCommand(tr) : null;
    if (cmd === "save" && isFinal && !inReview && finalRef.current.trim()) { finish(); return; }
    if (!tr || mentionsStopwatch(tr) || cmd) return;
    if (isFinal) shownRef.current = joinSpeech(shownRef.current, tr);
    if (inReview) {
      // weitere Sätze in der Prüfen-Ansicht: dazunehmen (Anzeige läuft auch beim Zwischenergebnis mit)
      if (!isFinal) { setHeard(joinSpeech(shownRef.current, tr)); return; }
      finalRef.current = appendSpeech(finalRef.current, tr, gap());
      setHeard(shownRef.current);
      reviewUpdate(finalRef.current);
      return;
    }
    if (isFinal) finalRef.current = appendSpeech(finalRef.current, tr, gap());
    const all = `${finalRef.current} ${isFinal ? "" : tr}`.trim();
    // Anzeige: Satzanfang groß (ausgewertet wird `all`)
    setHeard(isFinal ? shownRef.current : joinSpeech(shownRef.current, tr));
    const r = evalRef.current(all);
    setItems(r.items);
    if (r.done) { finish(all); return; }
    // Stille abwarten: nur wenn schon etwas Brauchbares erkannt wurde
    // erst bei echter Ruhe auswerten (spricht man weiter oder rechnet der Server noch, wird gewartet)
    window.clearTimeout(silenceRef.current);
    if (r.items.length || r.refused || r.ambiguous?.length || (recentVoice() && /\d/.test(all))) afterQuiet(silenceRef, SILENCE_MS, () => finish(isFinal ? undefined : all));
  }, (code) => {
    // Safari beendet manchmal still: dann einfach auswerten, was schon gehört wurde
    if (code === "stopped") { if (stoppedRef.current) setListenMore(false); else finish(); return; }
    if (stoppedRef.current) { setListenMore(false); return; } // Prüfen-Ansicht bleibt
    stoppedRef.current = true;
    setError(code);
    setPhase("error");
  });

  const byKey = Object.fromEntries(exercises.map((e) => [e.key, e]));
  const pick = (ai, ex, amount) => {
    const a = ask[ai];
    // nackte Zahl nach einem Eintrag mit mehreren Übungen („3“): die gewählte wird korrigiert, nicht erhöht
    const got = a.replace
      ? a.days.map((day) => ({ key: ex.key, day, mode: "add", amount: Math.round((a.amount - (a.replace[ex.key] || 0)) * 100) / 100, fix: true, to: a.amount }))
      : resolveAmbiguous(amount != null ? { ...a, amount } : a, ex);
    const next = [...items, ...got];
    if (a.needNumber) learnNumberWord(a.word, amount); // „sex Liegestütze“ -> nach zweimal gilt „sex“ als 6
    else if (!a.replace) learnAlias(a.phrase, ex.key);
    review.current.picked.push(...got);
    review.current.answered.add(a.phrase);
    const rest = ask.filter((_, i) => i !== ai);
    setItems(next);
    setAsk(rest);
    if (!rest.length && autoApply) applyNow(next); // „Erst bestätigen“ aus -> direkt eintragen
  };
  const dismiss = (ai) => {
    review.current.answered.add(ask[ai].phrase);
    setAsk((l) => l.filter((_, i) => i !== ai));
  };
  const removeItem = (idx) => {
    review.current.removed.add(sig(items[idx]));
    setItems((l) => l.filter((_, i) => i !== idx));
  };
  // Menge von Hand ändern: die App lernt, wie Zahlen bei diesem Nutzer falsch ankommen (lib/voiceNumbers)
  const editAmount = (s0, raw) => {
    if (editing !== s0) return;
    setEditing("");
    const it = items.find((x) => sig(x) === s0);
    const v = Math.round(Number(String(raw).replace(",", ".")) * 100) / 100;
    if (!it || !(v >= 0) || v === it.amount) return;
    const h = review.current.heard.find((x) => x.key === it.key && x.day === it.day);
    if (h && !h.conv) {
      if (h.fixed && v === h.said) forgetNumberFix(h.said);
      else learnNumberFix(h.said, v);
    }
    review.current.edited[sig(it)] = v;
    setItems((l) => l.map((x) => (sig(x) === s0 ? { ...x, amount: v } : x)));
  };
  const chip = (it, idx, removable) => {
    const ex = byKey[it.key];
    if (!ex) return null;
    return (
      <span key={`${it.key}-${it.day}-${idx}`} className="inline-flex items-center gap-1.5 border border-[#333] bg-[#0A0A0A] pl-2 pr-1 py-1 text-xs" data-testid="voice-item">
        <span className="w-2 h-2 shrink-0" style={{ background: ex.color || "#CCFF00" }} />
        <span className="text-white">{exerciseLabel(ex)}</span>
        {removable && ex.type !== "activity" && editing === sig(it) ? (
          <input type="text" inputMode="decimal" autoFocus defaultValue={String(it.amount).replace(".", locale?.startsWith("en") ? "." : ",")}
            onBlur={(e) => editAmount(sig(it), e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") editAmount(sig(it), e.currentTarget.value); if (e.key === "Escape") setEditing(""); }}
            aria-label={t("voice.editAmount")} data-testid="voice-item-input"
            className="w-14 bg-black border border-[#CCFF00] text-[#CCFF00] font-bold text-xs px-1 py-0 focus:outline-none" />
        ) : removable && ex.type !== "activity" ? (
          <button type="button" onClick={() => setEditing(sig(it))} title={t("voice.editAmount")} aria-label={t("voice.editAmount")} data-testid="voice-item-amount"
            className="text-[#CCFF00] font-bold underline decoration-dotted decoration-[#CCFF00]/50 underline-offset-2">
            {`${it.mode === "add" ? (it.amount < 0 ? "−" : "+") : "="}${formatAmount(Math.abs(it.amount), ex.unit, locale)}`}
          </button>
        ) : (
          <span className="text-[#CCFF00] font-bold">{ex.type === "activity" ? "✓" : `${it.mode === "add" ? (it.amount < 0 ? "−" : "+") : "="}${formatAmount(Math.abs(it.amount), ex.unit, locale)}`}</span>
        )}
        {(it.day !== todayIdx || it.mode === "day") && <span className="text-ink-3">· {dayNames[it.day]}</span>}
        {removable && (
          <button type="button" onClick={() => removeItem(idx)} className="ml-0.5 p-0.5 text-ink-3 hover:text-white" aria-label={t("common.remove")} data-testid="voice-item-remove">
            <X size={12} weight="bold" />
          </button>
        )}
      </span>
    );
  };

  return (
    <div className="border border-[#333] bg-[#0E0E0E] p-3 space-y-2" data-testid="voice-panel">
      {phase === "listening" && (
        <>
          <div className="flex items-center gap-2">
            <span className="relative flex w-2.5 h-2.5"><span className="absolute inline-flex w-full h-full rounded-full bg-[#FF3B30] opacity-75 animate-ping" /><span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-[#FF3B30]" /></span>
            <p className="text-[10px] uppercase tracking-widest text-ink-2 flex-1">{t("voice.listening")}</p>
            <button type="button" onClick={() => finish()} className="text-[10px] uppercase tracking-widest text-[#CCFF00] hover:text-white" data-testid="voice-stop">{t("voice.stop")}</button>
            <button type="button" onClick={onClose} className="p-1 text-ink-3 hover:text-white" aria-label={t("common.cancel")} data-testid="voice-cancel"><X size={14} weight="bold" /></button>
          </div>
          <p className="text-xs text-ink-3 leading-relaxed">
            {heard && <span className="text-ink-2">{t("common.quote", { text: capitalizeSpeech(spokenDigits(fixHeardNames(heard, exercises))) })} </span>}
            {voiceState === "working" ? <span className="text-[#CCFF00] animate-pulse">{t("voice.stateWorking")}</span>
              : !heard && voiceState === "speech" ? <span className="animate-pulse">{t("voice.stateSpeech")}</span>
              : !heard && t("voice.sayIt")}
          </p>
          {items.length > 0 && <div className="flex flex-wrap gap-1.5">{items.map((it, i) => chip(it, i, false))}</div>}
        </>
      )}
      {phase === "review" && (
        <>
          {/* Nur wenn wirklich unklar (Dean 2026-11-29): antippen, die App merkt es sich nach zweimal */}
          {ask.map((a, ai) => a.needNumber ? (
            // „zwanzich Liegestütze“: Zahl nicht verstanden -> nachfragen; die App merkt sich das Wort nach zweimal
            <form key={`${a.phrase}-${ai}`} onSubmit={(e) => { e.preventDefault(); const v = Number(String(howMany[ai] ?? "").replace(",", ".")); if (v > 0 && byKey[a.candidates[0]]) pick(ai, byKey[a.candidates[0]], v); }}
              className="border border-[#FFD700]/40 bg-[#FFD700]/[0.05] p-2.5" data-testid="voice-ask-number">
              <p className="text-[11px] text-ink-2 mb-2">
                {t("voice.howMany", { name: byKey[a.candidates[0]] ? exerciseLabel(byKey[a.candidates[0]]) : "", text: a.label })}
              </p>
              <div className="flex items-center gap-1.5">
                <input type="text" inputMode="decimal" autoFocus value={howMany[ai] ?? ""} onChange={(e) => setHowMany((m) => ({ ...m, [ai]: e.target.value }))}
                  aria-label={t("voice.editAmount")} data-testid="voice-ask-number-input"
                  className="w-20 bg-black border border-[#333] focus:border-[#CCFF00] text-white text-xs px-2 py-1.5 focus:outline-none" />
                <button type="submit" className="border border-[#333] hover:border-[#CCFF00] px-2.5 py-1.5 text-xs text-white" data-testid="voice-ask-number-ok">
                  <Check size={12} weight="bold" />
                </button>
                <button type="button" onClick={() => dismiss(ai)} className="px-2 py-1.5 text-[10px] uppercase tracking-widest text-ink-3 hover:text-white">
                  {t("voice.skip")}
                </button>
              </div>
            </form>
          ) : (
            <div key={`${a.phrase}-${ai}`} className="border border-[#FFD700]/40 bg-[#FFD700]/[0.05] p-2.5" data-testid="voice-ask">
              <p className="text-[11px] text-ink-2 mb-2">
                {t("voice.which", { text: `${formatAmount(a.amount, "", locale)} ${a.label || ""}`.trim() })}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {a.candidates.map((k) => byKey[k] && (
                  <button key={k} type="button" onClick={() => pick(ai, byKey[k])} data-testid={`voice-ask-${k}`}
                    className="flex items-center gap-1.5 border border-[#333] hover:border-[#CCFF00] px-2.5 py-1.5 text-xs text-white">
                    <span className="w-2 h-2 shrink-0" style={{ background: byKey[k].color || "#CCFF00" }} />{exerciseLabel(byKey[k])}
                  </button>
                ))}
                <button type="button" onClick={() => dismiss(ai)} className="px-2 py-1.5 text-[10px] uppercase tracking-widest text-ink-3 hover:text-white" data-testid="voice-ask-none">
                  {t("voice.none")}
                </button>
              </div>
            </div>
          ))}
          {heard && <p className="text-xs text-ink-3 leading-relaxed">{t("common.quote", { text: capitalizeSpeech(spokenDigits(fixHeardNames(heard, exercises))) })}</p>}
          {items.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">{items.map((it, i) => chip(it, i, true))}</div>
          ) : !ask.length && (
            <p className="text-xs text-ink-2" data-testid="voice-nothing">{t("voice.nothing")}</p>
          )}
          {unknown.length > 0 && <p className="text-[10px] text-ink-3">{t("voice.unknown", { text: unknown.join(", ") })}</p>}
          <div className="flex items-center gap-2 pt-1">
            {items.length > 0 && (
              <button type="button" onClick={() => applyNow(items)} className="bg-[#CCFF00] text-black font-bold uppercase tracking-widest text-[11px] px-3 py-2 flex items-center gap-1.5 hover:bg-[#D4FF33]" data-testid="voice-apply">
                <Check size={14} weight="bold" /> {t("voice.apply")}
              </button>
            )}
            <button type="button" onClick={onClose} className="border border-[#333] text-ink-2 hover:text-white uppercase tracking-widest text-[11px] px-3 py-2" data-testid="voice-discard">{t("voice.discard")}</button>
          </div>
        </>
      )}
      {phase === "error" && (
        <div className="flex items-center gap-2">
          <p className="text-xs text-[#FF3B30] flex-1">{t(`sw.err.${error === "unsupported" ? "generic" : error}`)}</p>
          <button type="button" onClick={onClose} className="p-1 text-ink-3 hover:text-white" aria-label={t("common.cancel")}><X size={14} weight="bold" /></button>
        </div>
      )}
    </div>
  );
}

// Rückmeldung nach dem Speichern per Sprache (Dean 2026-11-26): unter „Fortschritt gespeichert“ steht je
// Eintrag, was passiert ist – auch wenn sich nichts geändert hat („heute schon 10 drin“).
// rows: [{key, day, kind: add|day|set|same|done|doneSame, amount, from}]
export function VoiceSaved({ rows, exercises, todayIdx, dayNames, t, locale }) {
  const byKey = Object.fromEntries(exercises.map((e) => [e.key, e]));
  const dayLabel = (d) => (d === todayIdx ? t("voice.fbToday") : d === todayIdx - 1 ? t("voice.fbYesterday") : dayNames[d]);
  return (
    <ul className="mt-1 space-y-1" data-testid="voice-saved">
      {rows.map((r, i) => {
        const ex = byKey[r.key];
        if (!ex) return null;
        const name = exerciseLabel(ex);
        const v = formatAmount(r.amount, ex.unit, locale);
        const vars = { day: dayLabel(r.day), name, v, from: formatAmount(r.from || 0, ex.unit, locale), n: r.said || "" };
        const same = r.kind === "same" || r.kind === "doneSame";
        return (
          <li key={i} className={`flex items-center gap-1.5 text-xs ${same ? "opacity-60" : ""}`} data-testid={`voice-saved-${r.kind}`}>
            <span style={{ color: ex.color || "#CCFF00" }} className="shrink-0 flex"><ExerciseIcon icon={ex.icon} size={14} /></span>
            <span>{t(`voice.fb.${r.kind}`, vars)}</span>
          </li>
        );
      })}
    </ul>
  );
}
