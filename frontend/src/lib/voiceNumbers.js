// Die App lernt, wie Zahlen bei diesem Nutzer ankommen (Dean 2026-12-05), wie voiceAlias für Übungsnamen.
// Zwei Arten, beide nur auf diesem Gerät, beide erst nach LEARN_AFTER gleichen Korrekturen:
//  - fixes: erkannte Zahl -> gemeinte Zahl („50“ statt „15“, typisch fünfzehn/fünfzig, fifteen/fifty).
//    Gelernt, wenn man in der Prüfen-Ansicht die Menge eines Eintrags ändert. Ändert man eine gelernte
//    Zahl wieder auf das Gehörte zurück, wird sie vergessen.
//  - words: Wort, das eine Zahl war („sex Liegestütze“ = 6). Gelernt über die Nachfrage „Wie viele?“.
const KEY = "tyc_voice_numbers"; // { fixes: { "50": { to: 15, n } }, words: { "sex": { to: 6, n } } }
export const LEARN_AFTER = 2;

const read = () => {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) || "{}") || {};
    return { fixes: v.fixes || {}, words: v.words || {} };
  } catch { return { fixes: {}, words: {} }; }
};
const write = (v) => { try { window.localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* egal */ } };
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };
const count = (map, k, to) => { map[k] = map[k]?.to === to ? { to, n: map[k].n + 1 } : { to, n: 1 }; };

export function learnNumberFix(heard, meant) {
  const h = num(heard);
  const m = num(meant);
  if (h == null || m == null || h === m) return;
  const all = read();
  count(all.fixes, String(h), m);
  write(all);
}

export function forgetNumberFix(heard) {
  const h = num(heard);
  if (h == null) return;
  const all = read();
  delete all.fixes[String(h)];
  write(all);
}

export function learnNumberWord(word, meant) {
  const w = String(word || "").trim().toLowerCase();
  const m = num(meant);
  if (w.length < 2 || /\d/.test(w) || m == null || m <= 0) return;
  const all = read();
  count(all.words, w, m);
  write(all);
}

// -> { fixes: { "50": 15 }, words: { "sex": 6 } } nur die sicher gelernten
export function learnedNumbers() {
  const all = read();
  const sure = (map) => Object.fromEntries(Object.entries(map).filter(([, v]) => v?.n >= LEARN_AFTER).map(([k, v]) => [k, v.to]));
  return { fixes: sure(all.fixes), words: sure(all.words) };
}
