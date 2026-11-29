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

const server = { ready: false, sessions: [] };
async function hub({ vendor, standalone, maxTouchPoints = 0 }) {
  made.length = 0;
  vi.resetModules();
  server.sessions = [];
  vi.doMock("./voiceServer", () => ({
    prefetchServerVoice: () => null,
    serverVoiceReady: () => server.ready,
    startServerSession: (opts) => { const s = { ...opts, stopped: false }; server.sessions.push(s); return () => { s.stopped = true; }; },
  }));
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

  it("mit Server-Erkennung: erst iPhone-Erkennung, danach eigene Aufnahme, beliebig oft", async () => {
    server.ready = true;
    try {
      const { joinVoice, kickVoice } = await hub(IOS_APP);
      // erstes Mal: die schnelle iPhone-Erkennung
      const first = [];
      kickVoice("de");
      const leave0 = joinVoice({ onResult: (t, fin) => fin && first.push(t[0]) }, "de");
      await vi.advanceTimersByTimeAsync(0);
      expect(made).toHaveLength(1);
      expect(server.sessions).toHaveLength(0);
      say(made[0], "fünf Kniebeugen");
      expect(first).toEqual(["fünf Kniebeugen"]);
      leave0();
      vi.advanceTimersByTime(3000);
      // danach jedes Mal der Server
      for (const text of ["zehn Liegestütze", "zwanzig Klimmzüge"]) {
        const heard = [];
        kickVoice("de");
        const leave = joinVoice({ onResult: (t, fin) => fin && heard.push(t[0]) }, "de");
        const sess = server.sessions[server.sessions.length - 1];
        expect(sess.lang).toBe("de");
        sess.onText(text);
        expect(heard).toEqual([text]);
        leave();
        vi.advanceTimersByTime(3000);
        expect(sess.stopped).toBe(true);
      }
      expect(made).toHaveLength(1); // die Browser-Erkennung nur beim ersten Mal
    } finally { server.ready = false; }
  });

  it("endet die erste Runde von selbst, geht es nahtlos mit dem Server weiter", async () => {
    server.ready = true;
    try {
      const { joinVoice } = await hub(IOS_APP);
      const heard = [];
      joinVoice({ onResult: (t, fin) => fin && heard.push(t[0]), onError: () => heard.push("FEHLER") }, "de");
      await vi.advanceTimersByTimeAsync(0);
      say(made[0], "fünf Kniebeugen");
      made[0].onend();
      vi.advanceTimersByTime(300);
      expect(server.sessions).toHaveLength(1);
      server.sessions[0].onText("zehn Liegestütze");
      expect(heard).toEqual(["fünf Kniebeugen", "zehn Liegestütze"]);
    } finally { server.ready = false; }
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
