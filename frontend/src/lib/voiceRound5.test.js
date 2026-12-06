// Runde 5 der Spracheingabe (Dean 2026-12-06, iPhone-Test): Fragezeichen raus, Groq-Antworten in Sprechreihenfolge,
// Musik pausiert fürs Mikro und bleibt nach fremder Unterbrechung aus, im Hintergrund ohne Training kein Ton.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("./usage", () => ({ track: () => {} }));
const posts = [];
vi.mock("./api", () => ({
  api: {
    get: () => Promise.resolve({ data: { available: true } }),
    post: () => new Promise((resolve, reject) => { posts.push({ resolve, reject }); }),
  },
}));

// kleines Fenster-Double: Ereignisse + Timer (Timer kommen von vi.useFakeTimers)
const listeners = {};
const fakeWindow = () => ({
  addEventListener: (k, fn) => { (listeners[k] ||= []).push(fn); },
  removeEventListener: (k, fn) => { listeners[k] = (listeners[k] || []).filter((f) => f !== fn); },
  dispatchEvent: (e) => { (listeners[e.type] || []).forEach((fn) => fn(e)); return true; },
  setTimeout: (...a) => globalThis.setTimeout(...a),
  clearTimeout: (t) => globalThis.clearTimeout(t),
  setInterval: (...a) => globalThis.setInterval(...a),
  clearInterval: (t) => globalThis.clearInterval(t),
  localStorage: { getItem: () => null, setItem: () => {} },
});

beforeEach(() => {
  for (const k of Object.keys(listeners)) delete listeners[k];
  vi.useFakeTimers();
  vi.stubGlobal("window", fakeWindow());
  vi.stubGlobal("document", { hidden: false, addEventListener: () => {} });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("Fragezeichen (Groq macht Aussagen zu Fragen)", () => {
  it("fliegen raus, auch ¿ am Anfang", async () => {
    const { dropQuestion } = await import("./voiceHub");
    expect(dropQuestion("7 Klimmzüge?")).toBe("7 Klimmzüge");
    expect(dropQuestion("¿10 flexiones?")).toBe("10 flexiones");
    expect(dropQuestion("Nein? Nur 3?")).toBe("Nein Nur 3");
    expect(dropQuestion("20 pompes ?")).toBe("20 pompes");
  });
});

describe("Groq: Antworten in Sprechreihenfolge", () => {
  it("die schnellere zweite Antwort wartet auf die erste", async () => {
    posts.length = 0;
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [] }) } });
    class Rec {
      constructor() { this.state = "inactive"; this.mimeType = "audio/mp4"; }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob([new Uint8Array(3000)]) }); this.onstop?.(); }
    }
    window.MediaRecorder = Rec;
    vi.stubGlobal("MediaRecorder", Rec);
    const { startServerSession } = await import("./voiceServer");
    const got = [];
    const stop = startServerSession({ lang: "de", onText: (t) => got.push(t), onError: (e) => got.push(`!${e}`) });
    await vi.advanceTimersByTimeAsync(20200); // ohne Pegel: Satz endet nach der Höchstdauer
    await vi.advanceTimersByTimeAsync(20200);
    expect(posts.length).toBe(2);
    posts[1].resolve({ data: { text: "nein nur 3" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(got).toEqual([]); // erst der erste Satz
    posts[0].resolve({ data: { text: "10 km gelaufen" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(got).toEqual(["10 km gelaufen", "nein nur 3"]);
    stop();
  });
});

describe("Musik und Mikro", () => {
  // Audio-Double: play/pause lösen Ereignisse aus wie im Browser
  class FakeAudio {
    constructor() { this.paused = true; this.ended = false; this.src = ""; this.currentTime = 0; this.ev = {}; }
    addEventListener(k, fn) { (this.ev[k] ||= []).push(fn); }
    fire(k) { (this.ev[k] || []).forEach((fn) => fn()); }
    play() { this.paused = false; this.fire("play"); return Promise.resolve(); }
    pause() { if (this.paused) return; this.paused = true; this.fire("pause"); }
  }
  let audio = null;
  const setup = async () => {
    vi.resetModules();
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("Audio", class extends FakeAudio { constructor() { super(); audio = this; } });
    vi.stubGlobal("fetch", () => Promise.resolve({ json: () => ({ playlists: [{ id: "a", file: "/music/a.mp3", duration: 100, tracks: [{ title: "x", artist: "y", start: 0, end: 100 }] }] }) }));
    const m = await import("./musicPlayer");
    await m.play();
    return m;
  };
  const mic = (on) => window.dispatchEvent({ type: "tyc:mic", detail: on });

  it("Mikro an: Musik pausiert, Mikro aus: läuft weiter", async () => {
    await setup();
    expect(audio.paused).toBe(false);
    mic(true);
    expect(audio.paused).toBe(true);
    mic(false);
    await vi.advanceTimersByTimeAsync(700);
    expect(audio.paused).toBe(false);
  });

  it("kurzer Mikro-Neustart lässt die Musik nicht anspringen", async () => {
    await setup();
    mic(true);
    mic(false);
    mic(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(audio.paused).toBe(true);
  });

  it("von außen angehalten bleibt aus, auch wenn das Handy von selbst fortsetzt", async () => {
    const m = await setup();
    audio.pause(); // andere App spielt Ton
    expect(audio.paused).toBe(true);
    audio.play(); // Handy setzt nach dem fremden Ton von selbst fort
    expect(audio.paused).toBe(true);
    await m.play(); // eigener Druck auf Play geht
    expect(audio.paused).toBe(false);
  });

  it("selbst auf Pause gedrückt, während das Mikro hört: danach bleibt sie aus", async () => {
    const m = await setup();
    mic(true);
    m.pause();
    mic(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(audio.paused).toBe(true);
  });

  it("Lied zu Ende zählt nicht als fremde Pause", async () => {
    await setup();
    audio.ended = true;
    audio.pause();
    audio.ended = false;
    audio.play();
    expect(audio.paused).toBe(false);
  });

  it("im Workout pausiert das Mikro die Musik nicht", async () => {
    await setup();
    const { markTraining } = await import("./audioSession");
    markTraining("workout", true);
    mic(true);
    expect(audio.paused).toBe(false);
    markTraining("workout", false);
  });
});

describe("Hintergrund ohne Training: still", () => {
  it("quietInBackground nur versteckt und ohne Training", async () => {
    const { quietInBackground, markTraining } = await import("./audioSession");
    expect(quietInBackground()).toBe(false);
    document.hidden = true;
    expect(quietInBackground()).toBe(true);
    markTraining("sw-1", true);
    expect(quietInBackground()).toBe(false);
    markTraining("sw-1", false);
    expect(quietInBackground()).toBe(true);
  });
});

describe("Mikro aus nach dem Eintragen (Dean 2026-12-06)", () => {
  const load = async () => { vi.resetModules(); return import("./voiceHub"); };
  it("geht nach kurzer Ruhe aus", async () => {
    const h = await load();
    h.setGlobalVoice(true);
    h.micOffAfterEntry();
    await vi.advanceTimersByTimeAsync(h.OFF_AFTER_ENTRY_MS + 50);
    expect(h.isGlobalVoice()).toBe(false);
  });
  it("spricht er noch / rechnet der Server: bleibt an, bis es fertig ist", async () => {
    const h = await load();
    h.setGlobalVoice(true);
    h._setVoiceStateForTest("working");
    h.micOffAfterEntry();
    await vi.advanceTimersByTimeAsync(3000);
    expect(h.isGlobalVoice()).toBe(true);
    h._setVoiceStateForTest("listening");
    await vi.advanceTimersByTimeAsync(400);
    expect(h.isGlobalVoice()).toBe(false);
  });
  it("kommt nach dem Eintrag noch ein Satz, bleibt es an (der Satz wird mitgenommen)", async () => {
    const h = await load();
    h.setGlobalVoice(true);
    h.micOffAfterEntry();
    await vi.advanceTimersByTimeAsync(100);
    h._heardForTest();
    await vi.advanceTimersByTimeAsync(2000);
    expect(h.isGlobalVoice()).toBe(true);
  });
  it("Workout/Stoppuhr läuft: bleibt an", async () => {
    const h = await load();
    h.setGlobalVoice(true);
    window.__tycWorkoutRun = true;
    h.micOffAfterEntry();
    await vi.advanceTimersByTimeAsync(2000);
    expect(h.isGlobalVoice()).toBe(true);
  });
});

describe("Korrektur nach erneutem Antippen, wenn der Eintrag schon eine Korrektur hatte", () => {
  it("„10 km, ne doch nur 3“ eingetragen, dann „5“: auf 5 korrigiert (+2)", async () => {
    window.localStorage = { getItem: () => null, setItem: () => {} };
    const { correctionDiff } = await import("./voiceLog");
    const ex = [{ key: "ex1", name: "Lauf", unit: "km" }, { key: "ex2", name: "Liegestütze", unit: "Wdh" }];
    const fix = correctionDiff("10 km gelaufen | ne doch nur 3", "5", ex, 6);
    expect(fix.items).toEqual([{ key: "ex1", amount: 2, day: 6, mode: "add", fix: true, to: 5 }]);
  });
});
