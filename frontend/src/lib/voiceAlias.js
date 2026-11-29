// Die App lernt Verhörer (Dean 2026-11-29): Wählt man bei der Nachfrage zweimal dieselbe Übung für
// denselben gehörten Begriff, gilt er künftig als diese Übung. Wählt man einmal etwas anderes, wird neu
// gezählt (der Begriff ist dann wirklich mehrdeutig und es wird weiter gefragt). Nur auf diesem Gerät.
const KEY = "tyc_voice_alias"; // { "<begriff>": { key, n } }
export const LEARN_AFTER = 2;

const read = () => { try { return JSON.parse(window.localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
const write = (v) => { try { window.localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* egal */ } };

export function learnAlias(phrase, key) {
  const p = String(phrase || "").trim().toLowerCase();
  if (p.length < 3 || !key) return;
  const all = read();
  all[p] = all[p]?.key === key ? { key, n: all[p].n + 1 } : { key, n: 1 };
  write(all);
}

// -> { "<begriff>": "<übungs-key>" } nur die sicher gelernten
export function learnedAliases() {
  return Object.fromEntries(Object.entries(read()).filter(([, v]) => v?.n >= LEARN_AFTER).map(([p, v]) => [p, v.key]));
}
