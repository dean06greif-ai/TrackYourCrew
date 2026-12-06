import { quietInBackground } from "../lib/audioSession";
// Sound Effects Manager – Week Done (Streak-Up) & Week Failed
// Mobile-optimiert: AudioContext wird LAZY beim ersten User-Gesture erzeugt
// (iOS Safari blockt AudioContext-Creation vor jeder Interaktion komplett).

// iPhone-Audio-Sitzung: bleibt sie nach einer Ansage auf „transient“/„ambient“ hängen, klingen Effekte nicht
// (oder nur bei ausgeschaltetem Stummschalter). Ohne laufende Ansage/Musik zurück auf „auto“.
function resetStuckAudioSession(force = false) {
  try {
    const s = typeof navigator !== 'undefined' && navigator.audioSession;
    if (!s) return;
    const busy = !force && (window.__tycMusicPlaying || window.__tycLockAudio || window.__tycDucking);
    if (!busy && (s.type === 'transient' || s.type === 'ambient' || s.type === 'transient-solo')) s.type = 'auto';
  } catch { /* egal */ }
}

class SoundEffects {
  constructor() {
    this.audioContext = null;
    this.unlocked = false;
    this.readyCallbacks = [];
    // KEIN initAudioContext() hier – iOS würde sonst blockieren.
    this.installUnlockListeners();
  }

  // Context wird beim ersten Klick/Touch erzeugt + entsperrt
  ensureContext() {
    // Geschlossener Kontext (z. B. vom System beendet) ist tot -> neu anlegen
    if (this.audioContext && this.audioContext.state === 'closed') this.audioContext = null;
    if (this.audioContext) return this.audioContext;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.audioContext = new Ctx();
    } catch (e) {
      console.warn('Web Audio API not supported:', e);
      return null;
    }
    return this.audioContext;
  }

  installUnlockListeners() {
    if (typeof window === 'undefined') return;

    const unlock = () => {
      // 1) Context jetzt (innerhalb des Gesture-Callbacks) erzeugen
      const ctx = this.ensureContext();
      if (!ctx) return;

      // 2) iOS-Trick: KURZER, SYNCHRONER AudioBufferSourceNode mit
      //    leerem Buffer – das ist die zuverlässigste Methode, den
      //    Context auf iOS endgültig zu entsperren.
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        if (typeof source.start === 'function') source.start(0);
        else if (typeof source.noteOn === 'function') source.noteOn(0);
      } catch (e) { /* ignore */ }

      // 3) Resume falls pausiert oder (iPhone) unterbrochen, danach wartende Sounds auslösen
      if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
        ctx.resume().then(() => this.flushReady()).catch(() => {});
      } else {
        this.flushReady();
      }

      if (this.unlocked) return;
      this.unlocked = true;

      // Listener cleanup
      window.removeEventListener('click', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
      window.removeEventListener('touchend', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('pointerdown', unlock, true);
    };

    // passive:false bei touchstart, damit es ggf. synchronen Audio-Trigger zulässt
    window.addEventListener('click', unlock, true);
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('touchend', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('pointerdown', unlock, true);

    // Bei Tab-Wechsel, Anruf oder fremder Musik setzt iOS den Context auf "interrupted" (oder "suspended").
    // Beim Zurückkommen und bei JEDEM weiteren Antippen wieder aufwecken (Dean 2026-12-03: plötzlich gar kein
    // Ton mehr; vorher wurde nur "suspended" geweckt und nach dem ersten Antippen nie wieder nachgesehen).
    // Selbstheilung (Dean 2026-12-03: „Sound geht wieder nicht“): lässt sich der Kontext nach einem Antippen
    // nicht wecken (iPhone hängt in "interrupted"), beim NÄCHSTEN Antippen komplett neu anlegen. Ein neuer
    // Kontext darf nur innerhalb einer Berührung entstehen, darum nicht sofort.
    const wake = (fromGesture = true) => {
      resetStuckAudioSession();
      if (fromGesture && this.needsRecreate) { this.recreate(); return; }
      const c = this.audioContext;
      if (!c) return;
      if (c.state === 'closed') { this.audioContext = null; return; }
      if (c.state !== 'running' && typeof c.resume === 'function') {
        c.resume().then(() => this.flushReady()).catch(() => {});
        window.setTimeout(() => {
          if (this.audioContext === c && c.state !== 'running') this.needsRecreate = true;
        }, 400);
      }
    };
    this.wake = wake;
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(false); });
    window.addEventListener('pointerdown', wake, { capture: true, passive: true });
    window.addEventListener('touchend', wake, { capture: true, passive: true });
    window.addEventListener('keydown', wake, true);
  }

  // Kontext wegwerfen und innerhalb der aktuellen Berührung neu anlegen + entsperren
  recreate() {
    this.needsRecreate = false;
    const old = this.audioContext;
    this.audioContext = null;
    try { old?.close(); } catch { /* egal */ }
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, 22050);
      src.connect(ctx.destination);
      src.start(0);
    } catch { /* egal */ }
    if (ctx.state !== 'running') ctx.resume().then(() => this.flushReady()).catch(() => {});
    else this.flushReady();
  }

  isReady() {
    return !!this.audioContext && this.audioContext.state === 'running';
  }

  // Führt fn aus, sobald Ton abgespielt werden darf (sofort, wenn schon möglich,
  // sonst beim ersten Antippen/Klicken). So passt der Ton zur Animation.
  whenReady(fn) {
    if (this.isReady()) fn();
    else this.readyCallbacks.push(fn);
  }

  flushReady() {
    const cbs = this.readyCallbacks.splice(0);
    cbs.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
  }

  ensureRunning() {
    if (quietInBackground()) return false; // im Hintergrund ohne Training kein Ton
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state !== 'running' && typeof ctx.resume === 'function') {
      ctx.resume().catch(() => {});
      // Resume ist asynchron. Wenn wir true zurückgaeben wuerden, wuerden die
      // Play-Funktionen Oszillatoren auf einem noch suspendierten Context
      // schedulen. Sobald der Context spaeter durch ein User-Gesture
      // (z. B. Klick auf "Fortschritt eintragen") entsperrt wird, wuerden
      // diese nachtraeglich abgespielt -> Geister-Sound beim Klick, obwohl
      // die Woche geschafft war. Daher hier explizit false.
      return false;
    }
    return ctx.state === 'running';
  }

  // 🎮 MODERNER ACHIEVEMENT SOUND - Game Level-Up Style
  playWeekDoneSound() {
    if (!this.ensureRunning()) return;
    const ctx = this.audioContext;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);

    // 1. Bass-Punch
    const kick = ctx.createOscillator();
    const kickGain = ctx.createGain();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(140, now);
    kick.frequency.exponentialRampToValueAtTime(45, now + 0.13);
    kickGain.gain.setValueAtTime(0.0, now);
    kickGain.gain.linearRampToValueAtTime(0.55, now + 0.005);
    kickGain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
    kick.connect(kickGain).connect(master);
    kick.start(now);
    kick.stop(now + 0.2);

    // 2. Rising Sweep
    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    const sweepFilter = ctx.createBiquadFilter();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(180, now);
    sweep.frequency.exponentialRampToValueAtTime(1800, now + 0.22);
    sweepFilter.type = 'lowpass';
    sweepFilter.frequency.setValueAtTime(800, now);
    sweepFilter.frequency.exponentialRampToValueAtTime(4000, now + 0.22);
    sweepFilter.Q.value = 6;
    sweepGain.gain.setValueAtTime(0.0, now);
    sweepGain.gain.linearRampToValueAtTime(0.22, now + 0.05);
    sweepGain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);
    sweep.connect(sweepFilter).connect(sweepGain).connect(master);
    sweep.start(now);
    sweep.stop(now + 0.3);

    // 3. Major Chord Stab (C5, E5, G5, C6) - Triumph
    const chordStart = now + 0.12;
    [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t0 = chordStart + i * 0.018;
      g.gain.setValueAtTime(0.0, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      osc.connect(g).connect(master);
      osc.start(t0);
      osc.stop(t0 + 0.6);

      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      osc2.type = 'sawtooth';
      osc2.frequency.value = freq;
      filt.type = 'lowpass';
      filt.frequency.value = 2500;
      g2.gain.setValueAtTime(0.0, t0);
      g2.gain.linearRampToValueAtTime(0.06, t0 + 0.012);
      g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45);
      osc2.connect(filt).connect(g2).connect(master);
      osc2.start(t0);
      osc2.stop(t0 + 0.5);
    });

    // 4. Sparkle Top
    const sparkleStart = now + 0.25;
    [2093, 2637, 3136, 4186].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t0 = sparkleStart + i * 0.04;
      g.gain.setValueAtTime(0.0, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      osc.connect(g).connect(master);
      osc.start(t0);
      osc.stop(t0 + 0.4);
    });

    // 5. Sub Tail
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(80, now + 0.12);
    sub.frequency.exponentialRampToValueAtTime(55, now + 0.6);
    subGain.gain.setValueAtTime(0.0, now + 0.12);
    subGain.gain.linearRampToValueAtTime(0.25, now + 0.14);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    sub.connect(subGain).connect(master);
    sub.start(now + 0.12);
    sub.stop(now + 0.7);
  }

  // 💀 DRAMATISCHER FAILED SOUND - "Game Over / Try Again" Style
  // Inverses Pendant zum Done-Sound:
  //  1. Crash-Impact (Distortion + Sub-Boom)   - t=0,    direkter Schlag
  //  2. Falling Sweep (Absturz)                - t=0,    Saw fällt
  //  3. Minor Chord Stab (C5, Eb5, G5)         - t=0.08, düster
  //  4. Dark Sub-Drone (Bedrohung)             - t=0,    tiefer Drone
  //  5. Distorted Buzzer Tail (Versagen)       - t=0.45, krachiger Schluss
  playWeekFailedSound() {
    if (!this.ensureRunning()) return;
    const ctx = this.audioContext;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(ctx.destination);

    // === 1. CRASH IMPACT (Sofortiger Schlag) ==========================
    // Noise-Burst gefiltert + Sub-Boom = "Crash"
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseData.length; i++) {
      noiseData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / noiseData.length, 1.5);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const noiseFilt = ctx.createBiquadFilter();
    noiseFilt.type = 'bandpass';
    noiseFilt.frequency.setValueAtTime(800, now);
    noiseFilt.frequency.exponentialRampToValueAtTime(150, now + 0.25);
    noiseFilt.Q.value = 0.8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0, now);
    noiseGain.gain.linearRampToValueAtTime(0.35, now + 0.005);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    noise.connect(noiseFilt).connect(noiseGain).connect(master);
    noise.start(now);
    noise.stop(now + 0.3);

    // Sub-Boom (tiefer Aufprall)
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(110, now);
    boom.frequency.exponentialRampToValueAtTime(35, now + 0.2);
    boomGain.gain.setValueAtTime(0.0, now);
    boomGain.gain.linearRampToValueAtTime(0.6, now + 0.005);
    boomGain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);
    boom.connect(boomGain).connect(master);
    boom.start(now);
    boom.stop(now + 0.3);

    // === 2. FALLING SWEEP (Absturz, gespiegelt zum Done-Sweep) ========
    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    const sweepFilter = ctx.createBiquadFilter();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(1200, now);
    sweep.frequency.exponentialRampToValueAtTime(120, now + 0.5);
    sweepFilter.type = 'lowpass';
    sweepFilter.frequency.setValueAtTime(3500, now);
    sweepFilter.frequency.exponentialRampToValueAtTime(500, now + 0.5);
    sweepFilter.Q.value = 8;
    sweepGain.gain.setValueAtTime(0.0, now);
    sweepGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    sweepGain.gain.exponentialRampToValueAtTime(0.01, now + 0.55);
    sweep.connect(sweepFilter).connect(sweepGain).connect(master);
    sweep.start(now);
    sweep.stop(now + 0.6);

    // === 3. MINOR CHORD STAB (C5, Eb5, G5) - Düstere Harmonie =========
    const chordStart = now + 0.08;
    [523.25, 622.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      // Leichtes Detune nach unten = "krank" / "schief"
      osc.detune.value = -8;
      const t0 = chordStart + i * 0.025;
      g.gain.setValueAtTime(0.0, t0);
      g.gain.linearRampToValueAtTime(0.16, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.7);
      osc.connect(g).connect(master);
      osc.start(t0);
      osc.stop(t0 + 0.75);

      // Saw-Layer für mehr Aggression
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      osc2.type = 'sawtooth';
      osc2.frequency.value = freq;
      osc2.detune.value = -8;
      filt.type = 'lowpass';
      filt.frequency.value = 1500;
      g2.gain.setValueAtTime(0.0, t0);
      g2.gain.linearRampToValueAtTime(0.07, t0 + 0.015);
      g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      osc2.connect(filt).connect(g2).connect(master);
      osc2.start(t0);
      osc2.stop(t0 + 0.6);
    });

    // === 4. DARK SUB-DRONE (Bedrohliche Wärme) ========================
    const drone = ctx.createOscillator();
    const droneGain = ctx.createGain();
    drone.type = 'sine';
    drone.frequency.setValueAtTime(65, now);
    drone.frequency.exponentialRampToValueAtTime(40, now + 0.9);
    droneGain.gain.setValueAtTime(0.0, now);
    droneGain.gain.linearRampToValueAtTime(0.3, now + 0.05);
    droneGain.gain.linearRampToValueAtTime(0.18, now + 0.5);
    droneGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    drone.connect(droneGain).connect(master);
    drone.start(now);
    drone.stop(now + 1.05);

    // === 5. DISTORTED BUZZER TAIL (Krachiger Schluss) =================
    const buzzer = ctx.createOscillator();
    const buzzerGain = ctx.createGain();
    const buzzerFilt = ctx.createBiquadFilter();
    buzzer.type = 'square';
    buzzer.frequency.setValueAtTime(95, now + 0.45);
    buzzer.frequency.linearRampToValueAtTime(70, now + 0.95);
    buzzerFilt.type = 'lowpass';
    buzzerFilt.frequency.value = 1200;
    buzzerFilt.Q.value = 3;
    buzzerGain.gain.setValueAtTime(0.0, now + 0.45);
    buzzerGain.gain.linearRampToValueAtTime(0.22, now + 0.48);
    buzzerGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    buzzer.connect(buzzerFilt).connect(buzzerGain).connect(master);
    buzzer.start(now + 0.45);
    buzzer.stop(now + 1.05);
  }
}

// Singleton
const soundEffects = new SoundEffects();

// SESSION-Tracking für Failed (1× pro Woche)
const SOUND_STORAGE_KEY = 'tracker_sound_played_session';

function getSoundPlayedData() {
  try {
    const data = sessionStorage.getItem(SOUND_STORAGE_KEY);
    return data ? JSON.parse(data) : {};
  } catch (e) {
    console.warn('Failed to read sound tracking data:', e);
    return {};
  }
}

function setSoundPlayedData(data) {
  try {
    sessionStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Failed to save sound tracking data:', e);
  }
}

export function shouldPlayWeekFailedSound(userId, weekNumber) {
  const key = `failed_${userId}_${weekNumber}`;
  const data = getSoundPlayedData();
  return !data[key];
}

export function markWeekFailedSoundPlayed(userId, weekNumber) {
  const key = `failed_${userId}_${weekNumber}`;
  const data = getSoundPlayedData();
  data[key] = Date.now();
  setSoundPlayedData(data);
}

export function playWeekDoneSound() {
  soundEffects.playWeekDoneSound();
}

export function playWeekFailedSound() {
  soundEffects.playWeekFailedSound();
}

export function whenAudioReady(fn) {
  soundEffects.whenReady(fn);
}

// Für die Sound-Testseite: Zustand anzeigen und den Ton von Hand neu starten (im Antippen aufrufen)
export function audioStatus() {
  const c = soundEffects.audioContext;
  let session = "-";
  try { session = navigator.audioSession?.type || "-"; } catch { /* egal */ }
  return { state: c ? c.state : "noch keiner", session, rate: c ? c.sampleRate : 0 };
}
export function restartAudio() {
  resetStuckAudioSession(true);
  soundEffects.recreate();
}

// ── Herausforderung (Ready-Check, Dean 2026-11-26) ───────────────────────
// Eigene Sounds (keine fremden Aufnahmen): erzeugt mit Web Audio.
function voice(ctx, out, { type = "sine", f0, f1, t0, dur, vol, attack = 0.01 }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.6);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(out);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

// Klangwelt (Dean 2026-11-26, nach Vorbild „tief, warm, lang ausklingend“, aber eigene Töne):
// weicher, dumpfer Schlag + zwei warme, leicht schwebende Töne. Bewusst leise (dezent auch bei voller Lautstärke).
function softNoise(ctx, out, t0, dur, vol, fFrom, fTo, type = "lowpass") {
  const len = Math.ceil(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(fFrom, t0);
  f.frequency.exponentialRampToValueAtTime(fTo, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t0);
  src.stop(t0 + dur);
}




// ── Neue Herausforderungs-Sounds zum Vergleichen (Dean 2026-12-03: die Zündschnur ist zu laut, nervig, billig) ──
// Drei Varianten, alle leise gemischt, ohne Rauschen/Knistern. Jede: notify(), loop() -> { stop(), setUrgent() },
// accept(), decline(). Ausgewählt wird später eine davon; vorerst nur auf der Sound-Testseite.
const NOTE2 = { D4: 293.66, Fs4: 369.99, A4: 440, B4: 493.88, D5: 587.33, E5: 659.25, Fs5: 739.99, A5: 880, B5: 987.77, D6: 1174.66 };

function master(ctx, vol) {
  const out = ctx.createGain();
  out.gain.value = vol;
  // sanfter Tiefpass: nimmt die Schärfe, klingt wärmer (gegen „billig“)
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 5200;
  out.connect(lp).connect(ctx.destination);
  return out;
}
// weich angeschlagener Ton (wie ein Glockenspiel/Celesta): Grundton + leise Obertöne, kurzer Anschlag, langes Ausklingen
function pluck(ctx, out, f, t0, dur, vol) {
  voice(ctx, out, { type: "sine", f0: f, t0, dur, vol, attack: 0.006 });
  voice(ctx, out, { type: "sine", f0: f * 2.0, t0, dur: dur * 0.5, vol: vol * 0.22, attack: 0.004 });
  voice(ctx, out, { type: "sine", f0: f * 3.01, t0, dur: dur * 0.25, vol: vol * 0.08, attack: 0.003 });
}
// Dauerklang-Hülle: stoppt alles sauber mit kurzem Ausblenden
function sustained(ctx, out, nodes, timers, onUrgent) {
  return {
    setUrgent(v) { onUrgent(!!v); },
    stop() {
      timers.forEach((id) => window.clearInterval(id));
      const t = ctx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setTargetAtTime(0.0001, t, 0.12);
      window.setTimeout(() => {
        nodes.forEach((n) => { try { n.stop(); } catch { /* egal */ } });
        try { out.disconnect(); } catch { /* egal */ }
      }, 900);
    },
  };
}
function fadeIn(ctx, out, vol) {
  out.gain.setValueAtTime(0.0001, ctx.currentTime);
  out.gain.linearRampToValueAtTime(vol, ctx.currentTime + 0.6);
}

// Gemeinsame kurze Sounds (Einladung, Angenommen, Abgelehnt) für alle Dauerklang-Varianten
const shortSounds = {
  notify() {
    if (!soundEffects.ensureRunning()) return;
    const ctx = soundEffects.audioContext; const out = master(ctx, 0.18); const t = ctx.currentTime;
    pluck(ctx, out, NOTE2.A4, t, 0.9, 0.5); pluck(ctx, out, NOTE2.D5, t + 0.14, 1.1, 0.5);
  },
  accept() {
    if (!soundEffects.ensureRunning()) return;
    const ctx = soundEffects.audioContext; const out = master(ctx, 0.17); const t = ctx.currentTime;
    voice(ctx, out, { f0: 70, f1: 45, t0: t, dur: 0.7, vol: 0.9, attack: 0.005 });
    [NOTE2.D4, NOTE2.Fs4, NOTE2.A4, NOTE2.D5].forEach((f, k) => pluck(ctx, out, f, t + k * 0.045, 1.6, 0.42));
  },
  decline() {
    if (!soundEffects.ensureRunning()) return;
    const ctx = soundEffects.audioContext; const out = master(ctx, 0.15); const t = ctx.currentTime;
    pluck(ctx, out, NOTE2.A4, t, 0.7, 0.45); pluck(ctx, out, NOTE2.Fs4, t + 0.16, 0.9, 0.4);
  },
};

// Zweite Runde (Dean 2026-12-03): durchgehender Klang wie die Zündschnur, nur hochwertiger; dazu Puls schneller
// Film-Herzschlag (Dean 2026-12-03: „wie in angespannten Szenen im Film“): tief, dumpf, mit weichem Schlag im Bauch
function filmHeart(ctx, out, t, vol, gap = 0.24, second = 0.72) {
  [[0, 1], [gap, second]].forEach(([dt, k]) => {
    const t0 = t + dt;
    voice(ctx, out, { f0: 58, f1: 36, t0, dur: 0.42, vol: vol * k, attack: 0.006 });
    voice(ctx, out, { f0: 96, f1: 60, t0, dur: 0.16, vol: vol * k * 0.35, attack: 0.004 });
    softNoise(ctx, out, t0, 0.12, vol * k * 0.5, 420, 90); // weicher „Fell“-Anteil, kein Klick
  });
}
// Echo für den großen Raum (Kino): Verzögerung mit Rückkopplung, dumpf gefiltert
function roomEcho(ctx, dest, time = 0.31, fb = 0.32) {
  const inp = ctx.createGain();
  const d = ctx.createDelay(1); d.delayTime.value = time;
  const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 700;
  const g = ctx.createGain(); g.gain.value = fb;
  inp.connect(dest); inp.connect(d); d.connect(f).connect(g).connect(d); g.connect(dest);
  return inp;
}
// tiefe Spannungs-Fläche (wie Celli/Bässe im Thriller), schwillt langsam an
function tensionDrone(ctx, out, freqs, vol, cutoff = 420) {
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = cutoff; lp.Q.value = 1.2;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.linearRampToValueAtTime(vol, ctx.currentTime + 6);
  lp.connect(g).connect(out);
  const oscs = freqs.map((f, i) => {
    const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = i % 2 ? 7 : -7;
    o.connect(lp); o.start(); return o;
  });
  return { oscs, gain: g, lp };
}
// Herzschlag-Schleife. setUrgent(true) (letzte Sekunden): innerhalb von ~4 s rücken die Schläge so zusammen, dass der
// Abstand im Doppelschlag gleich dem Abstand zwischen den Doppelschlägen ist -> gleichmäßig „Schlag, Schlag, Schlag“
// (Dean 2026-12-03), danach wird es noch etwas schneller.
function heartLoop(ctx, out, slow, gap, vol) {
  let urgentAt = null;
  let next = ctx.currentTime + 0.15;
  const lerp = (a, b, p) => a + (b - a) * p;
  const id = window.setInterval(() => {
    while (next < ctx.currentTime + 0.5) {
      const p = urgentAt == null ? 0 : Math.min(1, Math.max(0, (next - urgentAt) / 4));
      const p2 = urgentAt == null ? 0 : Math.min(1, Math.max(0, (next - urgentAt - 4) / 5));
      const even = lerp(0.5, 0.36, p2);                  // gleichmäßiger Abstand am Ende, wird noch etwas kürzer
      const step = lerp(slow, even * 2, p);              // Zeit für einen Doppelschlag
      const g = lerp(gap, step / 2, p);                  // zweiter Schlag wandert in die Mitte
      filmHeart(ctx, out, next, vol * (1 + 0.2 * p), g, lerp(0.72, 0.95, p));
      next += step;
    }
  }, 100);
  return { id, setUrgent: (u) => { urgentAt = u ? (urgentAt ?? ctx.currentTime) : null; } };
}

// Herausforderung (Dean 2026-12-03, gewählt: „Puls A“): tiefer Film-Herzschlag alle 1,3 s mit dunkler Fläche darunter,
// am Ende gleichmäßig und schneller (siehe heartLoop). Ersetzt die Zündschnur.
function challengePulse() {
  if (!soundEffects.ensureRunning()) return { stop() {}, setUrgent() {} };
  const ctx = soundEffects.audioContext; const out = master(ctx, 0.0001); fadeIn(ctx, out, 0.24);
  const room = roomEcho(ctx, out, 0.29, 0.22);
  const dr = tensionDrone(ctx, out, [55, 82.4], 0.035, 300);
  const hl = heartLoop(ctx, room, 1.3, 0.34, 0.8);
  return sustained(ctx, out, dr.oscs, [hl.id], (u) => { hl.setUrgent(u); dr.gain.gain.setTargetAtTime(u ? 0.06 : 0.035, ctx.currentTime, 0.6); });
}

// Öffentliche Namen bleiben gleich (ChallengeReadyCheck, Sound-Test)
export function startChallengeLoop() { return challengePulse(); }
export function playChallengeNotify() { shortSounds.notify(); }
export function playChallengePop() { shortSounds.notify(); }
export function playChallengeAccept() { shortSounds.accept(); }
export function playChallengeDecline() { shortSounds.decline(); }
export function preloadChallengeSounds() { return Promise.resolve(); } // nichts mehr zu laden (alles erzeugt)
