import { learnAlias, learnedAliases } from "./voiceAlias";

const store = {};
globalThis.window = { localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } } };

test("erst nach zweimal derselben Wahl, bei Wechsel neu zählen", () => {
  learnAlias("zuge", "pull");
  expect(learnedAliases()).toEqual({});
  learnAlias("zuge", "lat");
  expect(learnedAliases()).toEqual({});
  learnAlias("zuge", "lat");
  expect(learnedAliases()).toEqual({ zuge: "lat" });
  learnAlias("ab", "x"); // zu kurz
  expect(learnedAliases()).toEqual({ zuge: "lat" });
});
