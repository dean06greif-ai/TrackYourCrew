import { describe, expect, it } from "vitest";
import { isOwnDevice } from "./visits";

const store = (data) => ({ getItem: (k) => data[k] ?? null });

describe("isOwnDevice", () => {
  it("zählt fremde Besucher", () => {
    expect(isOwnDevice("weekup.fit", store({}))).toBe(false);
  });
  it("lokaler Testbetrieb zählt nicht", () => {
    expect(isOwnDevice("localhost", store({}))).toBe(true);
    expect(isOwnDevice("127.0.0.1", store({}))).toBe(true);
  });
  it("Gerät mit früherem Login zählt nicht", () => {
    expect(isOwnDevice("weekup.fit", store({ tyc_member: "1" }))).toBe(true);
    expect(isOwnDevice("weekup.fit", store({ tracker_session_token: "x" }))).toBe(true);
  });
});
