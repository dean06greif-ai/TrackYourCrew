import { afterEach, expect, it, vi } from "vitest";
import { pendingJoin, rememberJoin, validInvite } from "./pendingJoin";

afterEach(() => vi.unstubAllGlobals());

it("preserves case and rejects malformed codes instead of trimming them", () => {
  expect(validInvite("aBc1234DEF")).toBe(true);
  for (const code of ["", "aBc1234DEFx", "aBc-1234DEF", "aBc1234DE", null, undefined]) {
    expect(validInvite(code)).toBe(false);
  }
});

it("keeps the most recent invitation in its own tab and forgets it on decline", () => {
  const tab = new Map();
  vi.stubGlobal("sessionStorage", {
    getItem: key => tab.get(key),
    setItem: (key, value) => tab.set(key, value),
    removeItem: key => tab.delete(key),
  });
  rememberJoin("aBc1234DEF");
  expect(pendingJoin()).toBe("aBc1234DEF");
  rememberJoin("9876543210");
  expect(pendingJoin()).toBe("9876543210");
  rememberJoin(null);
  expect(pendingJoin()).toBeNull();
  rememberJoin("aBc1234DEF");
  rememberJoin("invalid");
  expect(pendingJoin()).toBeNull();
});

it("reports unavailable storage", () => {
  vi.stubGlobal("sessionStorage", null);
  expect(rememberJoin("aBc1234DEF")).toBe(false);
  expect(pendingJoin()).toBeNull();
});
