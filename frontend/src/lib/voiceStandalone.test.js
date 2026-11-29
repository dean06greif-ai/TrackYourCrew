// Home-Bildschirm-App am iPhone: Erkennung hört nur einmal pro App-Start (Dean 2026-11-29)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const made = [];
class FakeRec {
  constructor() { made.push(this); }
  start() {}
  stop() { this.onend?.(); }
  abort() {}
}
const say = (r, text) => r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal: true })] });

async function hub({ vendor, standalone, maxTouchPoints = 0 }) {
  made.length = 0;
  vi.resetModules();
  vi.stubGlobal("navigator", { vendor, standalone, maxTouchPoints, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } });
  vi.stubGlobal("window", { SpeechRecognition: FakeRec, isSecureContext: true, setTimeout, clearTimeout, dispatchEvent: () => {} });
  return import("./voiceHub");
}
const IOS_APP = { vendor: "Apple Computer, Inc.", standalone: true };

describe("Erkennung in der Web-App am iPhone", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("die eine Runde hört dauerhaft zu und startet danach nicht taub neu", async () => {
    const { joinVoice } = await hub(IOS_APP);
    const heard = [];
    const errors = [];
    joinVoice({ onResult: (texts, fin) => fin && heard.push(texts[0]), onError: (c) => errors.push(c) }, "de");
    expect(made[0].continuous).toBe(true);
    say(made[0], "zehn Liegestütze");
    made[0].onend();
    vi.advanceTimersByTime(300);
    expect(heard).toEqual(["zehn Liegestütze"]);
    expect(made).toHaveLength(1);
    expect(errors).toEqual(["stopped"]);
  });

  it("hört eine spätere Runde nichts, kommt der Hinweis statt Stille", async () => {
    const { joinVoice } = await hub(IOS_APP);
    const leave = joinVoice({}, "de");
    say(made[0], "zehn Liegestütze");
    leave();
    vi.advanceTimersByTime(500);
    const errors = [];
    joinVoice({ onError: (c) => errors.push(c) }, "de");
    vi.advanceTimersByTime(6100);
    expect(errors).toEqual(["ios-once"]);
  });

  it("die erste Runde darf still sein (kein Hinweis)", async () => {
    const { joinVoice } = await hub(IOS_APP);
    const errors = [];
    joinVoice({ onError: (c) => errors.push(c) }, "de");
    vi.advanceTimersByTime(7000);
    expect(errors).toEqual([]);
  });

  it("lädt nach dem Spracheintrag neu, wenn nichts offen ist – sonst nicht", async () => {
    for (const idle of [true, false]) {
      const { joinVoice, setVoiceReloadGuard } = await hub(IOS_APP);
      const reload = vi.fn();
      window.location = { reload };
      setVoiceReloadGuard(() => idle);
      const leave = joinVoice({}, "de");
      say(made[0], "zehn Liegestütze");
      leave();
      vi.advanceTimersByTime(11000);
      expect(reload).toHaveBeenCalledTimes(idle ? 1 : 0);
    }
  });

  it("erneutes Antippen vor dem Neuladen: sofort neu laden statt taub starten", async () => {
    const { joinVoice, kickVoice, setVoiceReloadGuard } = await hub(IOS_APP);
    const reload = vi.fn();
    const store = {};
    window.location = { reload };
    window.sessionStorage = { setItem: (k, v) => { store[k] = v; } };
    setVoiceReloadGuard(() => true);
    const leave = joinVoice({}, "de");
    say(made[0], "zehn Liegestütze");
    leave();
    vi.advanceTimersByTime(1000);
    kickVoice("de");
    expect(reload).toHaveBeenCalledTimes(1);
    expect(store.tyc_voice_resume).toBe("1");
    expect(made).toHaveLength(1);
  });

  it("gilt auch im iPhone-Browser (nicht nur Home-Bildschirm-App)", async () => {
    const { joinVoice } = await hub({ vendor: "Apple Computer, Inc.", standalone: false, maxTouchPoints: 5 });
    const errors = [];
    joinVoice({ onError: (c) => errors.push(c) }, "de");
    say(made[0], "zehn Liegestütze");
    made[0].onend();
    vi.advanceTimersByTime(300);
    expect(made).toHaveLength(1);
    expect(errors).toEqual(["stopped"]);
  });

  it("Safari am Mac startet nach dem Satz weiter neu", async () => {
    const { joinVoice } = await hub({ vendor: "Apple Computer, Inc.", standalone: false });
    joinVoice({}, "de");
    await vi.advanceTimersByTimeAsync(0);
    say(made[0], "zehn Liegestütze");
    made[0].onend();
    vi.advanceTimersByTime(300);
    expect(made).toHaveLength(2);
    expect(made[1].continuous).toBe(true);
  });
});
