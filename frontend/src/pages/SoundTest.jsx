// Sound-Testseite (Dean 2026-11-30): alle Effekt-Sounds der App einzeln abspielen, z. B. am iPhone prüfen,
// ob sie richtig klingen und laut genug sind. Text nur Deutsch (wie /mikrotest), erreichbar über die Einstellungen.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Play, Stop } from "@phosphor-icons/react";
import {
  playWeekDoneSound, playWeekFailedSound, startChallengeLoop, playChallengePop,
  playChallengeAccept, playChallengeDecline, preloadChallengeSounds, CHALLENGE_VARIANTS, whenAudioReady, audioStatus, restartAudio,
} from "../utils/soundEffects";

// Kurzer Ton wie in Stoppuhr und Intervall-Timer (dort lokal erzeugt)
let beepCtx = null;
function beep(freq, dur = 0.15, vol = 0.25) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    beepCtx = beepCtx || new Ctx();
    if (beepCtx.state !== "running") beepCtx.resume();
    const o = beepCtx.createOscillator();
    const g = beepCtx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, beepCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, beepCtx.currentTime + dur);
    o.connect(g).connect(beepCtx.destination);
    o.start();
    o.stop(beepCtx.currentTime + dur + 0.02);
  } catch { /* kein Ton möglich */ }
}

const GROUPS = [
  {
    title: "Wochen-Animationen (Karte)",
    items: [
      { id: "done", name: "Woche geschafft", hint: "Streak steigt, Karte leuchtet", play: playWeekDoneSound },
      { id: "failed", name: "Woche verfehlt", hint: "nach dem ersten Antippen", play: playWeekFailedSound },
    ],
  },
  {
    title: "Herausforderung (bisher: Zündschnur)",
    items: [
      { id: "pop", name: "Einladung erscheint", hint: "einmal", play: playChallengePop },
      { id: "loop", name: "Warten auf Antwort (Zündschnur)", hint: "läuft, bis du Stopp drückst", loop: true },
      { id: "urgent", name: "Letzte 10 Sekunden", hint: "dichteres Knistern + Herzschlag, Stopp zum Beenden", loop: true, urgent: true },
      { id: "accept", name: "Angenommen", play: playChallengeAccept },
      { id: "decline", name: "Abgelehnt / abgelaufen (Zündschnur erlischt)", play: playChallengeDecline },
    ],
  },
  // Neue Varianten zum Vergleichen (Dean 2026-12-03)
  ...Object.entries(CHALLENGE_VARIANTS).map(([key, v]) => ({
    title: `Herausforderung neu: ${v.name} (${v.hint})`,
    items: [
      { id: `${key}-notify`, name: "Einladung erscheint", play: v.notify },
      { id: `${key}-loop`, name: "Warten auf Antwort", hint: "läuft, bis du Stopp drückst", loop: true, start: v.loop },
      { id: `${key}-urgent`, name: "Letzte 10 Sekunden", hint: "Stopp zum Beenden", loop: true, urgent: true, start: v.loop },
      { id: `${key}-accept`, name: "Angenommen", play: v.accept },
      { id: `${key}-decline`, name: "Abgelehnt / abgelaufen", play: v.decline },
    ],
  })),
  {
    title: "Stoppuhr & Intervall-Timer",
    items: [
      { id: "count", name: "Countdown-Tick", play: () => beep(660, 0.1) },
      { id: "goal", name: "Ziel erreicht", play: () => beep(990, 0.3) },
      { id: "phase", name: "Neue Phase (Arbeit/Pause)", play: () => beep(1200, 0.25) },
      { id: "last", name: "Letzte Sekunden", play: () => beep(880, 0.1) },
      { id: "end", name: "Training fertig", play: () => { beep(990, 0.4); setTimeout(() => beep(1200, 0.25), 450); } },
    ],
  },
];

export default function SoundTest() {
  const [playing, setPlaying] = useState(null);
  const [looping, setLooping] = useState(null); // id der laufenden Schleife
  const loopRef = useRef(null);
  const timer = useRef(0);
  // Ton-Zustand zur Fehlersuche (Dean 2026-12-03: Ton am iPhone plötzlich weg)
  const [status, setStatus] = useState(audioStatus());
  useEffect(() => {
    const id = window.setInterval(() => setStatus(audioStatus()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    preloadChallengeSounds();
    return () => { loopRef.current?.stop(); clearTimeout(timer.current); };
  }, []);

  const run = (item) => {
    if (item.loop) {
      const was = looping;
      loopRef.current?.stop();
      loopRef.current = null;
      setLooping(null);
      if (was === item.id) return;
      setLooping(item.id);
      // erst spielen, wenn der Ton bereit ist (sonst bleibt der erste Tipp am iPhone stumm)
      whenAudioReady(() => {
        loopRef.current?.stop();
        loopRef.current = (item.start || startChallengeLoop)();
        if (item.urgent) loopRef.current.setUrgent(true);
      });
      return;
    }
    whenAudioReady(() => { try { item.play(); } catch { /* egal */ } });
    setPlaying(item.id);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setPlaying(null), 1200);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white" data-testid="sound-test">
      <div className="max-w-xl mx-auto px-4 py-8">
        <Link to="/settings" className="inline-flex items-center gap-2 text-ink-2 hover:text-white text-xs uppercase tracking-widest">
          <ArrowLeft size={16} weight="bold" /> Zurück
        </Link>
        <h1 className="font-anton text-4xl tracking-tight mt-6">Sound-Test</h1>
        <p className="text-sm text-ink-2 mt-2 leading-relaxed">
          Tippe einen Sound an und hör, ob er richtig klingt. Am iPhone: Stummschalter aus und Lautstärke hoch.
        </p>
        <div className="mt-6 border border-[#222] bg-[#121212] p-4 flex items-center justify-between gap-3" data-testid="sound-status">
          <p className="text-xs text-ink-2 leading-relaxed">
            Ton: <span className={status.state === "running" ? "text-[#CCFF00]" : "text-[#FF8800]"}>{status.state === "running" ? "bereit" : status.state}</span>
            <span className="block text-ink-3">Audio-Sitzung: {status.session}</span>
          </p>
          <button type="button" onClick={() => { restartAudio(); setStatus(audioStatus()); }}
            className="shrink-0 border border-[#CCFF00]/60 text-[#CCFF00] px-3 py-2 text-[11px] uppercase tracking-widest" data-testid="sound-restart">Ton neu starten</button>
        </div>
        {GROUPS.map((g) => (
          <section key={g.title} className="mt-8">
            <p className="text-[10px] uppercase tracking-[0.3em] text-[#CCFF00] mb-3">{g.title}</p>
            <div className="space-y-2">
              {g.items.map((it) => {
                const active = it.loop ? looping === it.id : playing === it.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => run(it)}
                    className={`w-full flex items-center gap-4 border p-4 text-left transition-colors ${active ? "border-[#CCFF00] bg-[#CCFF00]/[0.06]" : "border-[#222] bg-[#121212] hover:border-[#444]"}`}
                    data-testid={`sound-${it.id}`}
                  >
                    <span className={`w-10 h-10 shrink-0 flex items-center justify-center border ${active ? "border-[#CCFF00] text-[#CCFF00]" : "border-[#333] text-ink-2"}`}>
                      {it.loop && looping === it.id ? <Stop size={16} weight="fill" /> : <Play size={16} weight="fill" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-anton text-lg leading-tight">{it.name}</span>
                      {it.hint && <span className="block text-xs text-ink-3 mt-0.5">{it.hint}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
