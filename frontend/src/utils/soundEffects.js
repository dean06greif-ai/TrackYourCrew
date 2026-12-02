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
function bell(ctx, out, f, t0, dur, vol, attack = 0.02) {
  // zwei leicht verstimmte Sinus-Töne = sanftes Schweben
  [0, 2.5].forEach((det) => voice(ctx, out, { type: "sine", f0: f + det, t0, dur, vol: vol / 2, attack }));
  voice(ctx, out, { type: "sine", f0: f * 2.01, t0, dur: dur * 0.4, vol: vol * 0.12, attack });
}

// Tiefe Trommel (Taiko-artig): Sinus-Bauch + gedämpftes Rauschen für das Fell
function drum(ctx, out, t0, vol, pitch = 92) {
  voice(ctx, out, { f0: pitch, f1: pitch * 0.6, t0, dur: 0.7, vol: vol * 0.8, attack: 0.004 });
  voice(ctx, out, { type: "triangle", f0: pitch * 2.1, f1: pitch * 1.3, t0, dur: 0.35, vol: vol * 0.45, attack: 0.003 });
  voice(ctx, out, { type: "sine", f0: pitch * 3.6, f1: pitch * 2.4, t0, dur: 0.18, vol: vol * 0.18, attack: 0.002 });
  softNoise(ctx, out, t0, 0.22, vol * 0.5, 2600, 300);
}
// gehaltener Ton mit langsamem Ein-/Ausblenden (Fläche)
function pad(ctx, out, f, t0, dur, vol) {
  [0, 1.8].forEach((det) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f + det, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol / 2, t0 + dur * 0.35);
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  });
}

// Herausforderung: Schleife für die ganze Annahme-Phase (Dean 2026-11-26). Klangwelt wie das Vorbild
// (tiefe Trommeln, Brummen, warme Töne in D), eigener Rhythmus. setUrgent(true) = letzte Sekunden dichter.
// Bewusst leise gemischt. Rückgabe: { stop(), setUrgent(bool) }.
const LOOP_S = 3.2;
const NOTE = { D2: 73.42, A2: 110, D3: 146.83, G3: 196, A3: 220, D4: 293.66, F4: 349.23, A4: 440, D5: 587.33, F5: 698.46 };
function challengeBar(ctx, out, t, n, urgent) {
  // Trommeln: Schlag – Nachschlag … Doppel – (leise)
  drum(ctx, out, t, 0.55);
  drum(ctx, out, t + 0.34, 0.32, 84);
  drum(ctx, out, t + 1.2, 0.45);
  drum(ctx, out, t + 1.42, 0.3, 80);
  drum(ctx, out, t + 2.3, 0.22, 76);
  if (urgent) [0.8, 1.8, 2.6, 2.95].forEach((d) => drum(ctx, out, t + d, 0.22, 100));
  // Brummen + Fläche: abwechselnd D und G
  pad(ctx, out, NOTE.D2, t, LOOP_S + 0.4, 0.1);
  pad(ctx, out, n % 2 ? NOTE.G3 : NOTE.D3, t + 0.1, LOOP_S, 0.07);
  pad(ctx, out, NOTE.A3, t + 0.2, LOOP_S, 0.04);
  // warme Glocken-Töne oben, jeder zweite Takt
  if (n % 2 === 0) {
    bell(ctx, out, NOTE.D4, t + 0.02, 2.2, 0.18, 0.03);
    bell(ctx, out, NOTE.F5, t + 0.05, 1.8, 0.3, 0.05);
    bell(ctx, out, 1174.66, t + 0.06, 1.2, 0.12, 0.05); // Glanz oben
  } else {
    bell(ctx, out, NOTE.A3, t + 1.2, 1.8, 0.1, 0.03);
    bell(ctx, out, NOTE.D5, t + 1.22, 1.5, 0.24, 0.04);
    bell(ctx, out, 1396.91, t + 1.25, 0.9, 0.08, 0.05);
  }
  if (urgent) bell(ctx, out, NOTE.D5, t + 2.6, 0.5, 0.05, 0.01);
}


// Für Hörproben: Schleife für `seconds` vorab einplanen (z. B. OfflineAudioContext)
export function renderChallengeLoop(ctx, seconds, urgentFrom = Infinity) {
  const out = ctx.createGain();
  out.gain.value = 0.5;
  out.connect(ctx.destination);
  let t = 0.05;
  for (let n = 0; t < seconds; n++) {
    const urgent = t >= urgentFrom;
    challengeBar(ctx, out, t, n, urgent);
    t += urgent ? LOOP_S * 0.85 : LOOP_S;
  }
}

// Meldung „X fordert dich heraus“ (Dean 2026-12-01): kurzes, helles Doppel-Pling
export function playChallengeNotify() {
  if (!soundEffects.ensureRunning()) return;
  const ctx = soundEffects.audioContext;
  const now = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = 0.16;
  out.connect(ctx.destination);
  bell(ctx, out, NOTE.A4, now, 0.7, 0.3, 0.005);
  bell(ctx, out, NOTE.D5, now + 0.12, 0.9, 0.3, 0.005);
}

// Kurzer Einzel-Sound beim Erscheinen (für Stellen ohne Schleife)
export function playChallengePop() {
  const loop = startChallengeLoop();
  window.setTimeout(() => loop.stop(), 1600);
}

// Angenommen: tiefer Schlag + warmer Ton D4 mit Quinte, kurz
function synthChallengeAccept() {
  if (!soundEffects.ensureRunning()) return;
  const ctx = soundEffects.audioContext;
  const now = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = 0.15; // dezent
  out.connect(ctx.destination);
  voice(ctx, out, { f0: 64, f1: 44, t0: now, dur: 0.9, vol: 1.1, attack: 0.004 }); // tiefer Schlag
  voice(ctx, out, { type: "triangle", f0: 130, f1: 90, t0: now, dur: 0.3, vol: 0.25, attack: 0.003 });
  softNoise(ctx, out, now, 0.28, 1.6, 3200, 7500, "highpass"); // heller Anschlag
  bell(ctx, out, NOTE.D4, now + 0.01, 1.3, 0.3, 0.01);
  bell(ctx, out, NOTE.A4, now + 0.1, 1.1, 0.1, 0.01);
}


// ── Herausforderung mit den Sounds von Deans Kumpel (public/sounds/, Dean 2026-11-26) ─────
// Einmal laden + dekodieren; fehlen sie (offline, alter Cache), springen die erzeugten Sounds ein.
// hum = nur das tiefe Brummen als nahtlose Schleife (WAV, damit beim Wiederholen keine Lücke entsteht).
// ?v= bei jeder Änderung einer Datei hochzählen (sonst liefert der Service-Worker die alte aus dem Speicher)
const SFX = { accept: "/sounds/challenge-accept.mp3?v=3" };
const sfxBuffers = {};
let sfxLoading = null;
export function preloadChallengeSounds() {
  if (sfxLoading) return sfxLoading;
  // Stiller Hilfs-Kontext nur zum Dekodieren: der echte Audio-Kontext entsteht erst beim ersten Antippen (iOS)
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = Off ? new Off(1, 1, 44100) : null;
  if (!ctx || typeof fetch !== "function") return Promise.resolve();
  sfxLoading = Promise.all(Object.entries(SFX).map(async ([k, url]) => {
    try {
      const data = await (await fetch(url)).arrayBuffer();
      sfxBuffers[k] = await new Promise((res, rej) => {
        const p = ctx.decodeAudioData(data, res, rej); // Safari kennt nur die Rückruf-Form
        if (p && p.catch) p.catch(rej);
      });
    } catch { /* dann eben der erzeugte Sound */ }
  }));
  return sfxLoading;
}
function playBuffer(ctx, buf, out, t) {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(out);
  src.start(t);
  return src;
}

// ── Zündschnur (Dean 2026-11-30): Warten = brennende Zündschnur, Ablehnen = sie erlischt ─────────
// Passend zum Balken, der weiß glühend abbrennt. Keine Melodie: Zischen, Knistern, tiefes Brummen.
let noiseBuf = null;
function getNoise(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const len = ctx.sampleRate * 2;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
// einzelnes Knistern: sehr kurzer, heller Rausch-Knack
function crackle(ctx, out, t, vol) {
  const src = ctx.createBufferSource();
  src.buffer = getNoise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 5000 + Math.random() * 3000;
  const g = ctx.createGain();
  const dur = 0.0015 + Math.random() * 0.004;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol * (0.4 + Math.random() * 0.6), t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 1.5, dur + 0.02);
}
// dumpfer Herzschlag (letzte Sekunden)
function thump(ctx, out, t, vol) {
  voice(ctx, out, { f0: 70, f1: 46, t0: t, dur: 0.28, vol, attack: 0.004 });
  voice(ctx, out, { f0: 64, f1: 44, t0: t + 0.18, dur: 0.24, vol: vol * 0.6, attack: 0.004 });
}

function synthFuseLoop() {
  if (!soundEffects.ensureRunning()) return { stop() {}, setUrgent() {} };
  const ctx = soundEffects.audioContext;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, ctx.currentTime);
  out.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 0.3); // sanft einblenden
  out.connect(ctx.destination);

  // Zischen: Rauschen durch Bandpass, Lautstärke flackert unregelmäßig
  const hiss = ctx.createBufferSource();
  hiss.buffer = getNoise(ctx);
  hiss.loop = true;
  const hf = ctx.createBiquadFilter();
  hf.type = "highpass";
  hf.frequency.value = 5500;
  const hf2 = ctx.createBiquadFilter(); // obere Spitze etwas betonen (Wunderkerze)
  hf2.type = "peaking";
  hf2.frequency.value = 8500;
  hf2.Q.value = 1.4;
  hf2.gain.value = 6;
  const hg = ctx.createGain();
  hg.gain.value = 0.11;
  // schnelles Flirren: Lautstärke zittert mit ~38 Hz
  const fizz = ctx.createOscillator();
  fizz.type = "triangle";
  fizz.frequency.value = 38;
  const fizzDepth = ctx.createGain();
  fizzDepth.gain.value = 0.035;
  fizz.connect(fizzDepth).connect(hg.gain);
  fizz.start();
  hiss.connect(hf).connect(hf2).connect(hg).connect(out);
  hiss.start();

  // tiefes Brummen darunter (wie bisher die Spannung), atmet langsam
  const hum = ctx.createGain();
  hum.gain.value = 0.06;
  hum.connect(out);
  const oscs = [55, 82.4, 110.3].map((f, i) => {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.value = [1, 0.45, 0.2][i];
    o.connect(g).connect(hum);
    o.start();
    return o;
  });
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.22;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain).connect(hum.gain);
  lfo.start();

  let urgent = false;
  let next = ctx.currentTime + 0.05;
  let beat = ctx.currentTime + 0.1;
  const plan = () => {
    const until = ctx.currentTime + 0.35;
    // Knistern: unregelmäßig, in den letzten Sekunden dichter und lauter
    while (next < until) {
      crackle(ctx, out, next, urgent ? 0.5 : 0.35);
      next += (urgent ? 0.05 : 0.09) + Math.random() * (urgent ? 0.1 : 0.22);
    }
    // Zischen gleichmäßig, in den letzten Sekunden lauter und schneller flirrend
    hg.gain.setTargetAtTime(urgent ? 0.15 : 0.11, ctx.currentTime, 0.2);
    fizz.frequency.setTargetAtTime(urgent ? 52 : 38, ctx.currentTime, 0.2);
    if (urgent) {
      while (beat < until) { thump(ctx, out, beat, 0.32); beat += 0.75; }
    } else beat = ctx.currentTime + 0.1;
  };
  plan();
  const iv = window.setInterval(plan, 120);
  return {
    setUrgent(v) { urgent = !!v; },
    stop(fade = 0.12) {
      window.clearInterval(iv);
      try {
        const now = ctx.currentTime;
        out.gain.cancelScheduledValues(now);
        out.gain.setValueAtTime(out.gain.value, now);
        out.gain.setTargetAtTime(0, now, fade);
        window.setTimeout(() => {
          try { hiss.stop(); fizz.stop(); lfo.stop(); oscs.forEach((o) => o.stop()); out.disconnect(); } catch { /* egal */ }
        }, fade * 6000 + 200);
      } catch { /* egal */ }
    },
  };
}

// Abgelehnt/verpasst: Zündschnur erlischt – Zischen fällt ab („pffff“), weicher tiefer Schlag
function synthFuseOut() {
  if (!soundEffects.ensureRunning()) return;
  const ctx = soundEffects.audioContext;
  const now = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = 0.6;
  out.connect(ctx.destination);
  const src = ctx.createBufferSource();
  src.buffer = getNoise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.Q.value = 2;
  f.frequency.setValueAtTime(11000, now);
  f.frequency.exponentialRampToValueAtTime(300, now + 0.7);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.16, now + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
  src.connect(f).connect(g).connect(out);
  src.start(now, 0, 1);
  // zwei letzte Knackser, dann Stille
  crackle(ctx, out, now + 0.05, 0.3);
  crackle(ctx, out, now + 0.18, 0.18);
  // weicher, tiefer Schlag + Ton, der nach unten wegsackt
  voice(ctx, out, { f0: 92, f1: 48, t0: now + 0.08, dur: 0.7, vol: 0.38, attack: 0.005 });
  voice(ctx, out, { type: "triangle", f0: 180, f1: 70, t0: now + 0.1, dur: 0.45, vol: 0.06, attack: 0.01 });
}

// Läuft die ganze Annahme-Phase: brennende Zündschnur (erzeugt). Rückgabe { stop(), setUrgent() }.
export function startChallengeLoop() {
  return synthFuseLoop();
}

export function playChallengeAccept() {
  if (!sfxBuffers.accept) return synthChallengeAccept();
  if (!soundEffects.ensureRunning()) return;
  const ctx = soundEffects.audioContext;
  playBuffer(ctx, sfxBuffers.accept, ctx.destination, ctx.currentTime + 0.06);
}

export function playChallengeDecline() {
  synthFuseOut();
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
// Rauschen mit weicherem Klang: rosa (gleichmäßig warm) bzw. braun (tief, wie Grollen)
function colorNoise(ctx, kind) {
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11; }
  }
  return buf;
}
function noiseSrc(ctx, kind) {
  const s = ctx.createBufferSource();
  s.buffer = colorNoise(ctx, kind);
  s.loop = true;
  return s;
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
function filmHeart(ctx, out, t, vol) {
  [[0, 1], [0.24, 0.72]].forEach(([dt, k]) => {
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
// hohe, zitternde Streicher (Thriller-Spannung): zwei eng beieinanderliegende Töne mit schnellem Tremolo
function tensionStrings(ctx, out, vol) {
  const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1100; bp.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = 0.0001;
  const trem = ctx.createOscillator(); trem.frequency.value = 11; const tg = ctx.createGain(); tg.gain.value = 0;
  trem.connect(tg).connect(g.gain); trem.start();
  bp.connect(g).connect(out);
  const oscs = [880, 932.3].map((f) => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(bp); o.start(); return o; });
  g.gain.linearRampToValueAtTime(vol, ctx.currentTime + 8);
  return { nodes: [...oscs, trem], gain: g, tremGain: tg };
}
function heartLoop(ctx, out, slow, fast, vol, extra) {
  let urgent = false;
  let next = ctx.currentTime + 0.15;
  let i = 0;
  const id = window.setInterval(() => {
    while (next < ctx.currentTime + 0.5) {
      filmHeart(ctx, out, next, urgent ? vol * 1.2 : vol);
      extra?.(next, urgent, i++);
      next += urgent ? fast : slow;
    }
  }, 100);
  return { id, setUrgent: (u) => { urgent = u; } };
}

const PULS_VARIANTS = {
  pulsFilm: {
    name: "Puls Film",
    hint: "langsamer, tiefer Herzschlag mit dunkler Fläche darunter, wie im Thriller",
    ...shortSounds,
    loop() {
      if (!soundEffects.ensureRunning()) return { stop() {}, setUrgent() {} };
      const ctx = soundEffects.audioContext; const out = master(ctx, 0.0001); fadeIn(ctx, out, 0.26);
      const room = roomEcho(ctx, out);
      const dr = tensionDrone(ctx, out, [36.7, 55, 73.4], 0.05, 360);
      const hl = heartLoop(ctx, room, 0.95, 0.62, 0.85);
      return sustained(ctx, out, dr.oscs, [hl.id], (u) => {
        hl.setUrgent(u); const n = ctx.currentTime;
        dr.gain.gain.setTargetAtTime(u ? 0.09 : 0.05, n, 0.6); dr.lp.frequency.setTargetAtTime(u ? 700 : 360, n, 0.8);
      });
    },
  },
  pulsStreicher: {
    name: "Puls + Streicher",
    hint: "Herzschlag mit leise zitternden hohen Streichern, die langsam anschwellen",
    ...shortSounds,
    loop() {
      if (!soundEffects.ensureRunning()) return { stop() {}, setUrgent() {} };
      const ctx = soundEffects.audioContext; const out = master(ctx, 0.0001); fadeIn(ctx, out, 0.24);
      const room = roomEcho(ctx, out, 0.27, 0.25);
      const st = tensionStrings(ctx, out, 0.035);
      st.tremGain.gain.value = 0.012;
      const hl = heartLoop(ctx, room, 0.9, 0.58, 0.8);
      return sustained(ctx, out, st.nodes, [hl.id], (u) => {
        hl.setUrgent(u); const n = ctx.currentTime;
        st.gain.gain.setTargetAtTime(u ? 0.06 : 0.035, n, 0.5); st.tremGain.gain.setTargetAtTime(u ? 0.025 : 0.012, n, 0.5);
      });
    },
  },
  pulsTief: {
    name: "Puls tief + Hall",
    hint: "ganz langsam und dumpf mit großem Raum-Echo, darunter ein tiefes Brummen",
    ...shortSounds,
    loop() {
      if (!soundEffects.ensureRunning()) return { stop() {}, setUrgent() {} };
      const ctx = soundEffects.audioContext; const out = master(ctx, 0.0001); fadeIn(ctx, out, 0.28);
      const room = roomEcho(ctx, out, 0.38, 0.42);
      const dr = tensionDrone(ctx, out, [27.5, 41.2], 0.07, 220);
      const hl = heartLoop(ctx, room, 1.15, 0.72, 0.95);
      return sustained(ctx, out, dr.oscs, [hl.id], (u) => {
        hl.setUrgent(u); dr.gain.gain.setTargetAtTime(u ? 0.11 : 0.07, ctx.currentTime, 0.6);
      });
    },
  },
  pulsUhr: {
    name: "Puls + Uhr",
    hint: "Herzschlag, dazwischen ein leises Ticken wie ein Countdown",
    ...shortSounds,
    loop() {
      if (!soundEffects.ensureRunning()) return { stop() {}, setUrgent() {} };
      const ctx = soundEffects.audioContext; const out = master(ctx, 0.0001); fadeIn(ctx, out, 0.24);
      const room = roomEcho(ctx, out, 0.29, 0.22);
      const dr = tensionDrone(ctx, out, [55, 82.4], 0.035, 300);
      const tickAt = (t, f, v) => {
        voice(ctx, out, { type: "sine", f0: f, f1: f * 0.7, t0: t, dur: 0.06, vol: v, attack: 0.001 });
        voice(ctx, out, { type: "triangle", f0: f * 2.4, t0: t, dur: 0.025, vol: v * 0.25, attack: 0.001 });
      };
      const hl = heartLoop(ctx, room, 1.0, 0.6, 0.8, (t, urgent) => {
        const step = urgent ? 0.6 : 1.0;
        tickAt(t + step * 0.5, 1500, urgent ? 0.22 : 0.16);
      });
      return sustained(ctx, out, dr.oscs, [hl.id], (u) => { hl.setUrgent(u); dr.gain.gain.setTargetAtTime(u ? 0.06 : 0.035, ctx.currentTime, 0.6); });
    },
  },
};

export const CHALLENGE_VARIANTS = {
  ...PULS_VARIANTS,
  spannung: {
    name: "Spannung",
    hint: "durchgehende Fläche, wird über die Wartezeit langsam heller und dichter",
    ...shortSounds,
    loop() {
      if (!soundEffects.ensureRunning()) return { stop() {}, setUrgent() {} };
      const ctx = soundEffects.audioContext; const out = master(ctx, 0.0001); fadeIn(ctx, out, 0.16);
      const t = ctx.currentTime;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 3;
      lp.frequency.setValueAtTime(260, t); lp.frequency.exponentialRampToValueAtTime(1600, t + 55);
      const trem = ctx.createGain(); trem.gain.value = 1;
      lp.connect(trem).connect(out);
      const oscs = [146.83, 147.6, 220, 293.66].map((f, i) => {
        const o = ctx.createOscillator(); o.type = i < 2 ? "sawtooth" : "triangle"; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.value = [0.3, 0.3, 0.18, 0.12][i]; o.connect(g).connect(lp); o.start(); return o;
      });
      const sub = ctx.createOscillator(); sub.frequency.value = 73.4;
      const sg = ctx.createGain(); sg.gain.value = 0.35; sub.connect(sg).connect(out); sub.start();
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.25;
      const lg = ctx.createGain(); lg.gain.value = 0.18; lfo.connect(lg).connect(trem.gain); lfo.start();
      return sustained(ctx, out, [...oscs, sub, lfo], [], (u) => {
        const n = ctx.currentTime;
        lfo.frequency.setTargetAtTime(u ? 7 : 0.25, n, 0.3); lg.gain.setTargetAtTime(u ? 0.35 : 0.18, n, 0.3);
        lp.frequency.cancelScheduledValues(n); lp.frequency.setTargetAtTime(u ? 2600 : 1200, n, 0.8);
        oscs.forEach((o) => o.detune.setTargetAtTime(u ? 100 : 0, n, 1.2)); // einen Halbton nach oben ziehen
      });
    },
  },
  funken: {
    name: "Funken",
    hint: "neue Zündschnur: warmes Brennen mit weichem Knistern, ohne schrilles Zischen",
    ...shortSounds,
    loop() {
      if (!soundEffects.ensureRunning()) return { stop() {}, setUrgent() {} };
      const ctx = soundEffects.audioContext; const out = master(ctx, 0.0001); fadeIn(ctx, out, 0.5);
      // Brennen: rosa Rauschen, Bandpass in der Mitte, Lautstärke wandert unregelmäßig (lebendig statt gleichförmig)
      const burn = noiseSrc(ctx, "pink");
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 0.6;
      const bg = ctx.createGain(); bg.gain.value = 0.22;
      burn.connect(bp).connect(bg).connect(out); burn.start();
      // tiefes Grollen darunter
      const rum = noiseSrc(ctx, "brown");
      const rl = ctx.createBiquadFilter(); rl.type = "lowpass"; rl.frequency.value = 180;
      const rg = ctx.createGain(); rg.gain.value = 0.5;
      rum.connect(rl).connect(rg).connect(out); rum.start();
      let urgent = false;
      const wander = window.setInterval(() => {
        const n = ctx.currentTime;
        bg.gain.setTargetAtTime((urgent ? 0.3 : 0.18) + Math.random() * 0.1, n, 0.06);
        bp.frequency.setTargetAtTime((urgent ? 2400 : 1600) + Math.random() * 600, n, 0.1);
        // weiches Knistern: kurze, gedämpfte Knackser (Tiefpass, nicht spitz)
        const k = urgent ? 3 : 1 + (Math.random() < 0.5 ? 1 : 0);
        for (let i = 0; i < k; i++) {
          const at = n + Math.random() * 0.12;
          softNoise(ctx, out, at, 0.025 + Math.random() * 0.03, (urgent ? 0.5 : 0.32) * (0.5 + Math.random()), 3800, 900);
        }
      }, 120);
      return sustained(ctx, out, [burn, rum], [wander], (u) => { urgent = u; rg.gain.setTargetAtTime(u ? 0.8 : 0.5, ctx.currentTime, 0.3); });
    },
  },
  flaeche: {
    name: "Fläche",
    hint: "warmer Akkord, der langsam atmet; am Ende kommt ein Spannungston dazu",
    ...shortSounds,
    loop() {
      if (!soundEffects.ensureRunning()) return { stop() {}, setUrgent() {} };
      const ctx = soundEffects.audioContext; const out = master(ctx, 0.0001); fadeIn(ctx, out, 0.2);
      const freqs = [73.42, 146.83, 220, 293.66, 369.99];
      const nodes = [];
      freqs.forEach((f, i) => {
        [0, 3].forEach((det) => {
          const o = ctx.createOscillator(); o.type = i === 0 ? "sine" : "triangle"; o.frequency.value = f + det * (i ? 1 : 0.3);
          const g = ctx.createGain(); g.gain.value = (i === 0 ? 0.5 : 0.16) / 2;
          // jede Stimme atmet in eigenem Tempo
          const l = ctx.createOscillator(); l.frequency.value = 0.08 + i * 0.037;
          const lg = ctx.createGain(); lg.gain.value = g.gain.value * 0.6;
          l.connect(lg).connect(g.gain); o.connect(g).connect(out); o.start(); l.start(); nodes.push(o, l);
        });
      });
      const tension = ctx.createOscillator(); tension.type = "triangle"; tension.frequency.value = 415.3; // Gis = Spannung
      const tg = ctx.createGain(); tg.gain.value = 0.0001; tension.connect(tg).connect(out); tension.start(); nodes.push(tension);
      const trem = ctx.createOscillator(); trem.frequency.value = 6;
      const trg = ctx.createGain(); trg.gain.value = 0; trem.connect(trg).connect(tg.gain); trem.start(); nodes.push(trem);
      return sustained(ctx, out, nodes, [], (u) => {
        const n = ctx.currentTime;
        tg.gain.setTargetAtTime(u ? 0.07 : 0.0001, n, 0.4); trg.gain.setTargetAtTime(u ? 0.04 : 0, n, 0.4);
      });
    },
  },
};
