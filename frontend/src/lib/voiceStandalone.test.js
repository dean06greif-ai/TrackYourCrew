// Home-Bildschirm-App am iPhone: Ein-Satz-Betrieb statt Dauerbetrieb (Dean 2026-11-29)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const made = [];
class FakeRec {
  constructor() { made.push(this); }
  start() {}
  stop() { this.onend?.(); }
  abort() {}
}

async function hub({ vendor, standalone }) {
  made.length = 0;
  vi.resetModules();
  vi.stubGlobal("navigator", { vendor, standalone, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } });
  vi.stubGlobal("window", { SpeechRecognition: FakeRec, isSecureContext: true, setTimeout, clearTimeout, dispatchEvent: () => {} });
  return import("./voiceHub");
}

describe("Erkennung in der Web-App am iPhone", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("hört Satz für Satz und startet danach neu", async () => {
    const { joinVoice } = await hub({ vendor: "Apple Computer, Inc.", standalone: true });
    const heard = [];
    const leave = joinVoice({ onResult: (texts, fin) => fin && heard.push(texts[0]) }, "de");
    expect(made[0].continuous).toBe(false);
    made[0].onresult({ resultIndex: 0, results: [Object.assign([{ transcript: "zehn Liegestütze" }], { isFinal: true })] });
    made[0].onend();
    vi.advanceTimersByTime(300);
    expect(heard).toEqual(["zehn Liegestütze"]);
    expect(made).toHaveLength(2);
    expect(made[1].continuous).toBe(false);
    leave();
  });

  it("verweigert Safari den Neustart, kommt „angehalten“ statt „kein Zugriff“", async () => {
    const { joinVoice } = await hub({ vendor: "Apple Computer, Inc.", standalone: true });
    const errors = [];
    joinVoice({ onError: (code) => errors.push(code) }, "de");
    made[0].onend();
    vi.advanceTimersByTime(300);
    await made[1].onerror({ error: "not-allowed" });
    expect(errors).toEqual(["stopped"]);
  });

  it("normales Safari und Chrome bleiben im Dauerbetrieb", async () => {
    for (const nav of [{ vendor: "Apple Computer, Inc.", standalone: false }, { vendor: "Google Inc." }]) {
      const { joinVoice } = await hub(nav);
      const leave = joinVoice({}, "de");
      await vi.advanceTimersByTimeAsync(0);
      expect(made[0].continuous).toBe(true);
      leave();
    }
  });
});
