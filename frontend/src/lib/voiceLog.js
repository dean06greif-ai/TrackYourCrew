// Fortschritt per Sprache (Dean 2026-11-26): „heute bin ich 10 km gelaufen und 50 Liegestütze“
// -> [{key, amount, day, mode}]. Reine Funktionen (kein React/Browser), getestet in voiceLog.test.js.
//
// Erkennt je Satzteil (getrennt an „und/and/y/et“, Komma, „dann“):
//  - Zahl: Ziffern („10“, „5,5“), Zahlwörter (zehn, fünfundzwanzig, twenty five, veinticinco …),
//    „einhalb/and a half/y medio/et demi“
//  - Einheit: km, m, Minuten, Sekunden, Stunden (in die Einheit der Übung umgerechnet)
//  - Übung: Name der eigenen Übung, Übungsart (detectExerciseKind) oder Verb („gelaufen“, „ran“, „couru“);
//    ohne Übung, aber mit Einheit: die einzige passende Übung (z. B. einzige km-Übung)
//  - Tag: heute (Standard), gestern, vorgestern, Wochentag (nur bis heute)
//  - „insgesamt / in total / en total / au total“ = Wochensumme setzen statt dazuzählen
// Ende-Wörter („das war's“, „fertig“, „that's it“ …) beenden die Aufnahme.
import { detectExerciseKind, normalizeName, exerciseLabel } from "./exercises";
import { parseUnit } from "./ranks";
import { learnedAliases } from "./voiceAlias";
import { learnedNumbers } from "./voiceNumbers";

const strip = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

// ── Ende-Wörter ─────────────────────────────────────────────────────────
const DONE = /\b(das wars?|das war es|das war's|fertig|ende|aus jetzt|thats it|that's it|that is it|done|finished|im done|i'm done|eso es todo|eso es|listo|terminado|ya esta|c'?est tout|c'?est fini|fini|termine)\b/;
export function isDone(text) {
  return DONE.test(strip(text).replace(/[’`]/g, "'"));
}
export function stripDone(text) {
  return strip(text).replace(/[’`]/g, "'").replace(DONE, " ").trim();
}

// ── Zahlwörter ──────────────────────────────────────────────────────────
const DE = { null: 0, ein: 1, eins: 1, eine: 1, einen: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwolf: 12, dreizehn: 13, vierzehn: 14, funfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19 };
const DE_TENS = { zwanzig: 20, dreissig: 30, vierzig: 40, funfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
const EN = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000 };
const ES = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, veintiun: 21, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100,
  doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500,
  seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900, mil: 1000 };
const FR = { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, cents: 100, mille: 1000 };

// Deutsches Zahlwort (auch zusammengesetzt: fünfundzwanzig, hundertfünfzig, zweihundert)
function deWord(w) {
  if (w in DE) return DE[w];
  if (w in DE_TENS) return DE_TENS[w];
  let m = w.match(/^(.*?)tausend(.*)$/);
  if (m) {
    const t = m[1] ? deWord(m[1]) : 1;
    const r = m[2] ? deWord(m[2]) : 0;
    return t != null && r != null ? t * 1000 + r : null;
  }
  m = w.match(/^(.*?)hundert(.*)$/);
  if (m) {
    const h = m[1] ? deWord(m[1]) : 1;
    const r = m[2] ? deWord(m[2]) : 0;
    return h != null && r != null ? h * 100 + r : null;
  }
  m = w.match(/^(ein|zwei|drei|vier|funf|sechs|sieben|acht|neun)und(zwanzig|dreissig|vierzig|funfzig|sechzig|siebzig|achtzig|neunzig)$/);
  if (m) return DE[m[1]] + DE_TENS[m[2]];
  return null;
}

function wordValue(w) {
  if (w in EN && w !== "a" && w !== "an") return EN[w];
  if (w in ES) return ES[w];
  if (w in FR) return FR[w];
  const d = deWord(w);
  if (d != null) return d;
  // twenty-five / forty-two
  if (/^[a-z]+-[a-z]+$/.test(w)) {
    const [t, u] = w.split("-");
    if (EN[t] >= 20 && EN[t] % 10 === 0 && EN[u] >= 1 && EN[u] < 10) return EN[t] + EN[u];
  }
  // vingt-cinq / soixante-dix / quatre-vingt(s)
  if (w.includes("-")) {
    const parts = w.split("-").map((p) => (p === "vingts" ? "vingt" : p));
    if (parts.every((p) => p in FR || p === "et")) {
      let total = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p === "et") continue;
        if (p === "vingt" && i > 0 && FR[parts[i - 1]] < 10) total = total - FR[parts[i - 1]] + FR[parts[i - 1]] * 20;
        else total += FR[p];
      }
      return total;
    }
  }
  return null;
}

// Wörter -> Ziffern: "zehn km" -> "10 km", "twenty five" -> "25", "treinta y cinco" -> "35",
// "fünf komma fünf" -> "5.5", "zehneinhalb"/"ten and a half" -> "10.5"
export function wordsToDigits(text) {
  let s = ` ${strip(text)} `;
  s = s.replace(/(\d)\s*,\s*(\d)/g, "$1.$2"); // 5,5 -> 5.5
  // Satzzeichen weg (außer Dezimalpunkt, Doppelpunkt in Zeiten, Bindestrich in vingt-cinq)
  s = s.replace(/[!?;„“"()]/g, " ").replace(/\.(?!\d)/g, " ").replace(/(\D),|,(\D)/g, "$1 $2");
  // Uhrzeit-Schreibweise: 1:30 -> 90 Sekunden, 1:02:30 -> 3750 Sekunden
  s = s.replace(/\b(\d+):(\d{2}):(\d{2})\b/g, (m, h, mi, se) => ` ${Number(h) * 3600 + Number(mi) * 60 + Number(se)} sekunden `);
  s = s.replace(/\b(\d+):(\d{2})\b/g, (m, mi, se) => ` ${Number(mi) * 60 + Number(se)} sekunden `);
  // zusammengeschrieben: 5km, 10min, 30s, 5k (Laufen: k = km)
  s = s.replace(/\b(\d+(?:\.\d+)?)(km|kms|k|m|mi|min|mins|s|sek|sec|h|std)\b/g, "$1 $2").replace(/\b(\d+(?:\.\d+)?) k\b/g, "$1 km");
  // halbe Angaben: „ein halber Kilometer“, „half an hour“, „media hora“, „une demi-heure“
  s = s.replace(/\b(eine?n?|1)?\s*halbe?[nrs]?\s+(stunde|kilometer|km|meile|minute)\b/g, (m, a, u) => ` 0.5 ${u} `);
  s = s.replace(/\bhalf (an?|one) (hour|kilometer|kilometre|km|mile|minute)\b/g, (m, a, u) => ` 0.5 ${u} `);
  s = s.replace(/\b(un |una )?(medio|media) (hora|kilometro|km|milla|minuto)\b/g, (m, a, b, u) => ` 0.5 ${u} `);
  s = s.replace(/\b(une? )?demi[- ]?(heure|kilometre|km|minute)\b/g, (m, a, u) => ` 0.5 ${u} `);
  s = s.replace(/\bviertelstunde\b|\b(a )?quarter (of an|an) hour\b/g, " 15 minuten ");
  // „a/an/one minute“, „a hundred“: a/an = 1 nur vor Einheit oder hundert/tausend
  s = s.replace(/\b(an?)\s+(hundred|thousand|hour|minute|second|kilometer|kilometre|mile|km)\b/g, (m, a, w) => ` 1 ${w} `);
  s = s.replace(/\b(\w+)einhalb\b/g, (m, w) => { const v = wordValue(w); return v != null ? ` ${v}.5 ` : m; });
  s = s.replace(/\banderthalb\b|\beineinhalb\b/g, " 1.5 ").replace(/\bhalbe? stunde\b/g, " 30 minuten ");
  const toks = s.split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const v = wordValue(toks[i]);
    if (v == null) { out.push(toks[i]); continue; }
    let total = v;
    let j = i + 1;
    // twenty five / treinta y cinco / one hundred fifty / ciento cincuenta
    while (j < toks.length) {
      const nx = toks[j];
      if ((nx === "y" || nx === "and" || nx === "et") && j + 1 < toks.length && wordValue(toks[j + 1]) != null && wordValue(toks[j + 1]) < 10 && total >= 20 && total % 10 === 0) {
        total += wordValue(toks[j + 1]);
        j += 2;
        continue;
      }
      // one hundred and twenty / cent et un
      if ((nx === "and" || nx === "und" || nx === "et") && total >= 100 && total % 100 === 0 && j + 1 < toks.length && wordValue(toks[j + 1]) != null && wordValue(toks[j + 1]) < 100) {
        total += wordValue(toks[j + 1]);
        j += 2;
        continue;
      }
      // soixante et onze
      if (nx === "et" && (total === 60 || total === 80) && j + 1 < toks.length && wordValue(toks[j + 1]) >= 1 && wordValue(toks[j + 1]) < 20) {
        total += wordValue(toks[j + 1]);
        j += 2;
        continue;
      }
      const nv = wordValue(nx);
      if (nv == null) break;
      if (nv === 1000 && total < 1000) { total *= 1000; j += 1; continue; }
      if (total >= 1000 && total % 1000 === 0 && nv < 1000) { total += nv; j += 1; continue; }
      if (nv === 100 && total < 10) { total *= 100; j += 1; continue; }
      // französisch ohne Bindestrich: quatre vingt (dix), soixante dix, dix sept
      if (total === 4 && nv === 20) { total = 80; j += 1; continue; }
      if ((total === 60 || total === 80) && nv >= 10 && nv < 20) { total += nv; j += 1; continue; }
      if (total === 10 && nv >= 7 && nv <= 9 && /^(sept|huit|neuf)$/.test(nx)) { total += nv; j += 1; continue; }
      if (total >= 20 && total % 10 === 0 && nv < 10) { total += nv; j += 1; continue; }
      if (total >= 100 && total % 100 === 0 && nv < 100) { total += nv; j += 1; continue; }
      break;
    }
    out.push(String(total));
    i = j - 1;
  }
  s = out.join(" ");
  s = s.replace(/(\d+)\s+(komma|point|coma|punto|virgule)\s+(\d+)/g, "$1.$3");
  s = s.replace(/(\d+)\s+(and a half|y medio|y media|et demi|et demie)/g, (m, n) => `${Number(n) + 0.5}`);
  return combineAmounts(s).trim();
}

// ── Verhörer bei englischen Namen (Dean 2026-11-29: deutsch eingestellt -> „Push Tan“ statt „Push Day“) ──
// Nur für Wörter, die in den EIGENEN Übungsnamen vorkommen.
const HEARD_AS = {
  push: "push|pusch|puch|busch|bush|posch",
  pull: "pull|pul|puhl|poul|pool|paul|pohl|pol|bull|buhl|full",
  leg: "leg|läg|lag|lek|lack|leck|lak|black|bleck|bleg",
  legs: "legs|läks|lags|leks|lecks|lex",
  upper: "upper|apper|aper",
  lower: "lower|loher|lowa",
  body: "body|bodi|buddy|botti",
  core: "core|kor|koa|chor",
  run: "run|ran|rann",
  gym: "gym|jim|dschim|tschim",
};
// „Day“, „Training“, „Workout“ meinen dasselbe (und werden oft als „Tag“/„Tan“ gehört)
const SESSION = "day|dey|dei|dee|deh|tag|tan|tay|thai|training|trainig|trening|traning|workout|work[\\s-]?out|w[oö]rk[ao]ut|session";
const SESSION_WORD = /^(day|training|workout|session|tag)$/;
// Verhörer, die keine normalen Wörter sind: gelten auch ohne „Day/Training“ dahinter
const ALONE = { push: "pusch|puch|posch", pull: "puhl|poul|pohl", leg: "läg|lek|lak" };
const escapeRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const replaceWords = (text, pattern, name) => text.replace(new RegExp(`(?<![\\p{L}])(?:${pattern})(?![\\p{L}])`, "giu"), name);
const nameParts = (name) => String(name || "").split(/[\s-]+/).filter(Boolean).flatMap((w) => {
  // auch zusammengeschriebene Namen („Pushday“, „Legday“) in Wörter zerlegen
  const m = w.toLowerCase().match(/^(push|pull|leg|legs|upper|lower|core|gym)(day|training)$/);
  return m ? [m[1], m[2]] : [w];
});
export function fixHeardNames(text, exercises) {
  let out = String(text || "");
  const named = (exercises || []).map((e) => ({ name: String(e.name || ""), parts: nameParts(e.name) }));
  // 1) mehrteilige Namen zuerst („Push Day“, „Pull Training“)
  for (const { name, parts } of named) {
    if (parts.length < 2 || !parts.some((w) => HEARD_AS[w.toLowerCase()])) continue;
    const pattern = parts.map((w) => {
      const l = w.toLowerCase();
      return `(?:${HEARD_AS[l] || (SESSION_WORD.test(l) ? SESSION : escapeRe(w))})`;
    }).join("[\\s-]*");
    out = replaceWords(out, pattern, name);
  }
  // 2) einteilige Namen („Pull“, „Leg“): mit „Day/Training“ dahinter jeder Verhörer, allein nur eindeutige
  const taken = new Set(named.filter((x) => x.parts.length > 1).map((x) => x.parts[0].toLowerCase()));
  for (const { name, parts } of named) {
    const l = parts[0]?.toLowerCase();
    if (parts.length !== 1 || !HEARD_AS[l] || taken.has(l)) continue;
    out = replaceWords(out, `(?:${HEARD_AS[l]})[\\s-]*(?:${SESSION})`, name);
    if (ALONE[l]) out = replaceWords(out, ALONE[l], name);
  }
  // 3) Aufzählung („Push, Pool und Black Day“): steht schon ein Name da, zählen auch die mehrdeutigen
  // Verhörer der anderen Übungen (Dean 2026-11-29)
  const single = named.filter((x) => x.parts.length === 1 && HEARD_AS[x.parts[0].toLowerCase()]);
  if (single.some((x) => new RegExp(`(?<![\\p{L}])${escapeRe(x.name)}(?![\\p{L}])`, "iu").test(out))) {
    for (const { name, parts } of single) out = replaceWords(out, HEARD_AS[parts[0].toLowerCase()], name);
  }
  return out;
}

// Der Browser liefert bis zu 3 Vorschläge: den nehmen, mit dem sich am meisten zuordnen lässt
// (deutsch eingestellt steht „Pull“ oft erst im zweiten Vorschlag). Nur bei echtem Vorteil wechseln.
export function pickTranscript(texts, exercises) {
  const list = (texts || []).filter(Boolean);
  if (list.length < 2) return list[0] || "";
  const score = (t) => {
    const r = parseVoiceLog(t, exercises || [], 6, {});
    return r.items.length * 2 + r.ambiguous.length - r.unknown.length * 0.5;
  };
  let best = list[0];
  let top = score(best);
  for (const t of list.slice(1)) {
    const v = score(t);
    if (v > top) { best = t; top = v; }
  }
  return best;
}

// Anzeige „Gehört: …“ mit Ziffern statt Zahlwörtern (Dean 2026-11-27): nur Zahlwörter ersetzen,
// der Rest bleibt wie gesprochen (Groß-/Kleinschreibung, Satzzeichen). Ein einzelnes „ein/eine/a/un“
// bleibt ein Wort (Artikel).
const ARTICLE = /^(ein|eine|einen|einem|einer|a|an|one|un|una|uno|une)$/;
const JOIN = /^(y|and|und|et)$/;
// Anzeige des Gehörten: Satz- und Wortgruppen-Anfang groß (Dean 2026-11-30). Nur für die Anzeige,
// ausgewertet wird der rohe Text. capFirst: erster Buchstabe eines Stücks; capitalizeSpeech: Anfang + nach . ! ?
export const capFirst = (text) => String(text || "").replace(/^([\s„"'(]*)(\p{Ll})/u, (m, pre, ch) => pre + ch.toUpperCase());
// Neues Stück an bisherigen Text hängen: groß nur, wenn damit ein Satz beginnt (Anfang oder nach . ! ?)
export const joinSpeech = (prev, chunk) => {
  const p = String(prev || "").trim();
  const c = String(chunk || "").trim();
  if (!c) return p;
  return !p || /[.!?]$/.test(p) ? `${p} ${capFirst(c)}`.trim() : `${p} ${c}`;
};
export const capitalizeSpeech = (text) =>
  capFirst(text).replace(/([.!?]\s+[„"'(]*)(\p{Ll})/gu, (m, pre, ch) => pre + ch.toUpperCase());

export function spokenDigits(text) {
  const parts = String(text || "").split(/(\s+)/);
  const clean = (w) => strip(w).replace(/[.,!?;:„“"()]/g, "");
  const isNum = (w) => !!clean(w) && wordValue(clean(w)) != null;
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p || /^\s+$/.test(p) || !isNum(p)) { out.push(p); continue; }
    const run = [p];
    let j = i + 1;
    while (j + 1 < parts.length) {
      const nx = parts[j + 1];
      if (isNum(nx) || (JOIN.test(clean(nx)) && j + 3 < parts.length && isNum(parts[j + 3]))) { run.push(nx); j += 2; } else break;
    }
    if (run.length === 1 && ARTICLE.test(clean(p))) { out.push(p); continue; }
    const conv = wordsToDigits(run.join(" "));
    if (/^\d/.test(conv)) {
      const tail = (run[run.length - 1].match(/[.,!?;:]+$/) || [""])[0];
      out.push(conv + tail);
      i = j - 1;
    } else out.push(p);
  }
  return out.join("");
}

// ── Einheiten im gesprochenen Text ───────────────────────────────────────
const SPOKEN_UNITS = [
  { re: /^(km|kilometer|kilometern|kilometers|kilometres|kilometros|kilometre|kilometro|kms|k)$/, kind: "distance", toBase: 1 },
  { re: /^(m|meter|metern|meters|metres|metros|metre)$/, kind: "distance", toBase: 0.001 },
  { re: /^(mi|meilen|meile|miles|mile)$/, kind: "distance", toBase: 1.609344 },
  { re: /^(h|std|stunde|stunden|hour|hours|hr|hrs|hora|horas|heure|heures)$/, kind: "time", toBase: 3600 },
  { re: /^(min|mins|minute|minuten|minutes|minutos|minuto|mn)$/, kind: "time", toBase: 60 },
  { re: /^(s|sek|sec|secs|sekunde|sekunden|second|seconds|segundo|segundos|seconde|secondes)$/, kind: "time", toBase: 1 },
];
const H = "h|std|stunde|stunden|hour|hours|hr|hrs|hora|horas|heure|heures";
const MI = "min|mins|minute|minuten|minutes|minuto|minutos|mn";
const SE = "s|sek|sec|secs|sekunde|sekunden|second|seconds|segundo|segundos|seconde|secondes";
const AND = "(?:und|and|y|et)\\s+";
// „1 Stunde 20 (Minuten)“, „1 Minute (und) 30 (Sekunden)“, „5 km (und) 300 m“ -> eine Menge
export function combineAmounts(s) {
  const n = "(\\d+(?:\\.\\d+)?)";
  s = s.replace(new RegExp(`${n}\\s+(?:${H})\\s+(?:${AND})?(\\d+)(?:\\s+(?:${MI}))?\\b`, "g"), (m, h, mi) => ` ${Number(h) * 60 + Number(mi)} minuten `);
  s = s.replace(new RegExp(`${n}\\s+(?:${MI})\\s+(?:${AND})?(\\d+)(?:\\s+(?:${SE}))?(?=\\s|$)`, "g"), (m, mi, se) => ` ${Math.round(Number(mi) * 60 + Number(se))} sekunden `);
  s = s.replace(new RegExp(`${n}\\s+(?:km|kilometer|kilometern|kilometers|kilometres|kilometros)\\s+(?:${AND})?(\\d+)\\s+(?:m|meter|metern|meters|metres|metros)\\b`, "g"), (m, k, me) => ` ${Math.round((Number(k) + Number(me) / 1000) * 1000) / 1000} km `);
  return s.replace(/\s+/g, " ");
}

function spokenUnit(tok) {
  return SPOKEN_UNITS.find((u) => u.re.test(tok)) || null;
}

// Verben/Wörter, die die Übungserkennung (Namen) nicht kennt
const VERB_KIND = [
  { kind: "lauf", re: /^(ran|run|runs|running|jogged|jog|jogging|gerannt|gejoggt|joggen|gejogged|rennen|corri|corrido|corriendo|carrera|couru|courir|course|footing)$/ },
  { kind: "gehen", re: /^(walked|walk|walking|gegangen|spaziert|spazieren|camine|caminado|caminar|marche|marcher)$/ },
  { kind: "rad", re: /^(biked|bike|cycled|cycling|ride|rode|geradelt|radeln|radgefahren|fahrrad|bici|bicicleta|velo|pedale)$/ },
  { kind: "schwimm", re: /^(swam|swim|swimming|geschwommen|schwimmen|nade|nadado|nadar|nage|nager)$/ },
  { kind: "liege", re: /^(pushups?|push|pompes?|liegestutz)$/ },
  { kind: "klimm", re: /^(pullups?|chinups?|klimmzug|tractions?|dominadas?)$/ },
  { kind: "gym", re: /^(salle|gimnasio|gimnasios|gym|fitness|fitnessstudio|muckibude)$/ },
];

// ── Tage ────────────────────────────────────────────────────────────────
const DAYS = [
  /^(montag|monday|lunes|lundi)$/, /^(dienstag|tuesday|martes|mardi)$/, /^(mittwoch|wednesday|miercoles|mercredi)$/,
  /^(donnerstag|thursday|jueves|jeudi)$/, /^(freitag|friday|viernes|vendredi)$/, /^(samstag|sonnabend|saturday|sabado|samedi)$/,
  /^(sonntag|sunday|domingo|dimanche)$/,
];
// ── Mehrere Tage (Dean 2026-11-29: „Freitag und Sonntag“, „jeden Tag“ hakte nur einen ab) ──
const DAY_WORD = "(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lunes|martes|miercoles|jueves|viernes|sabado|domingo|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|vorgestern|gestern|heute|heut|yesterday|today|anteayer|ayer|hoy|avant-hier|hier|aujourd'?hui)s?";
// „Freitag und Sonntag“, „Montag, Dienstag und am Freitag“ zusammenhalten, damit „und“ den Satz nicht teilt
const DAY_LIST = new RegExp(`\\b(${DAY_WORD})\\s*(?:,|\\bund\\b|\\band\\b|\\by\\b|\\bet\\b|\\bsowie\\b|&)\\s*(?:(?:am|on|el|le|auch|also)\\s+)?(?=${DAY_WORD}\\b)`);
function joinDays(s) {
  let out = s;
  while (DAY_LIST.test(out)) out = out.replace(DAY_LIST, "$1 ");
  return out;
}
const EVERY_DAY = /\b(jeden tag|an jedem tag|jedem tag|alle tage|an allen tagen|taglich|die ganze woche|every ?day|each day|daily|all week|cada dia|todos los dias|toda la semana|chaque jour|tous les jours|toute la semaine)\b/;
const EXCEPT = /\b(ausser|bis auf|except|but not|excepto|salvo|menos|sauf)\b/;
const RANGE_WORD = /^(bis|to|through|thru|until|till|a|hasta|au|jusqu'?au?|jusque)$/;
const weekdayOf = (w) => DAYS.findIndex((re) => re.test(String(w || "").replace(/s$/, "")) || re.test(w || ""));
// -> { days: [0..today], mentioned: true, wenn überhaupt ein Tag genannt wurde (auch ein künftiger) }
function daysIn(toks, today) {
  const text = toks.join(" ");
  const ex = text.search(EXCEPT);
  const before = ex >= 0 ? text.slice(0, ex) : text;
  const after = ex >= 0 ? text.slice(ex) : "";
  const pick = (part) => {
    const set = new Set();
    let mentioned = false;
    const words = part.split(/\s+/).filter(Boolean);
    if (EVERY_DAY.test(part)) { mentioned = true; for (let d = 0; d <= today; d++) set.add(d); }
    if (/day before yesterday/.test(part)) { mentioned = true; set.add(Math.max(0, today - 2)); }
    words.forEach((w, i) => {
      if (/^(vorgestern|anteayer|avant-hier)$/.test(w)) { mentioned = true; set.add(Math.max(0, today - 2)); }
      else if (/^(gestern|yesterday|ayer|hier)$/.test(w) && !/before/.test(words[i - 1] || "")) { mentioned = true; set.add(Math.max(0, today - 1)); }
      else if (/^(heute|heut|today|tonight|hoy|aujourd'?hui)$/.test(w)) { mentioned = true; set.add(today); }
      const d = weekdayOf(w);
      if (d < 0) return;
      mentioned = true;
      // „von Montag bis Freitag“
      let j = i - 1;
      if (RANGE_WORD.test(words[j] || "")) {
        j -= 1;
        while (j >= 0 && /^(zum|am|el|le|on)$/.test(words[j])) j -= 1;
        const from = weekdayOf(words[j]);
        if (from >= 0 && from <= d) for (let k = from; k <= Math.min(d, today); k++) set.add(k);
      }
      if (d <= today) set.add(d);
    });
    return { set, mentioned };
  };
  const inc = pick(before);
  if (after) {
    const out = pick(after);
    // „außer Mittwoch“ ohne „jeden Tag“ davor: alle bisherigen Tage außer den genannten
    if (!inc.set.size && out.set.size) for (let d = 0; d <= today; d++) inc.set.add(d);
    out.set.forEach((d) => inc.set.delete(d));
    inc.mentioned = inc.mentioned || out.mentioned;
  }
  return { days: [...inc.set].sort((a, b) => a - b), mentioned: inc.mentioned };
}

// „keine Liegestütze“ / „no push-ups“ = 0 (Dean 2026-11-27)
const NONE = /\b(no|none|zero|keine|keinen|kein|null|ningun|ninguna|ningunos|ningunas|cero|aucun|aucune|pas de|pas d'|zero)\b/;
// „lösch alles von heute“ (nur ein Tag; die ganze Woche per Sprache nicht – Dean 2026-11-27)
const DELETE = /\b(delete|clear|remove|reset|erase|losch|losche|loschen|geloscht|entfern|entferne|entfernen|zurucksetzen|setz \w+ zuruck|borra|borrar|elimina|eliminar|supprime|supprimer|efface|effacer)\b/;
const WEEK = /\b(woche|week|semana|semaine)\b/;
const ALL = /\b(alles|alle|all|everything|todo|todos|tout|tous)\b/;

const ADD = /\b(noch|nochmal|weitere|weiteren|zusatzlich|dazu|extra|mehr|another|more|additional|plus|otra|otras|otro|otros|mas|encore|de plus|supplementaires?)\b/;
const TOTAL = /\b(insgesamt|gesamt|in total|total|en total|au total|in summe)\b/;

// Wurde die Übung mit ihrem eigenen Namen genannt (stärker als nur die Art, z. B. „Klimmzüge“ ↔ Aktivität „Pull“)?
// Nur ganze Wörter zählen (1–3 aufeinanderfolgende): „gelaufen“ nennt nicht die Aktivität „Laufen“.
function namedIn(segment, ex) {
  const n = normalizeName(ex?.name);
  if (!ex || n.length < 3) return false;
  const words = String(segment || "").split(/\s+/).map((w) => normalizeName(w)).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    let joined = "";
    for (let k = i; k < Math.min(words.length, i + 3); k++) {
      joined += words[k];
      if (joined === n) return true;
    }
  }
  return false;
}

// ── „Übung 1“, „zweite Übung“, „Übung Rot“, „die rote Übung“ (Dean 2026-11-29) ──
// Nummer = Reihenfolge in den Einstellungen (Übungen und Aktivitäten je für sich gezählt).
const EX_WORD = "(?:ubung|uebung|exercise|ejercicio|exercice|aktivitat|activity|actividad|activite)";
const ACT_WORD = /^(aktivitat|activity|actividad|activite)/;
const ORDINALS = [
  /^(erste[nrs]?|first|1st|primer[oa]?|premiere?)$/, /^(zweite[nrs]?|second|2nd|segund[oa]|deuxieme)$/,
  /^(dritte[nrs]?|third|3rd|tercer[oa]?|troisieme)$/, /^(vierte[nrs]?|fourth|4th|cuart[oa]|quatrieme)$/,
  /^(funfte[nrs]?|fifth|5th|quint[oa]|cinquieme)$/, /^(sechste[nrs]?|sixth|6th|sext[oa]|sixieme)$/,
  /^(siebte[nrs]?|seventh|7th|septim[oa]|septieme)$/,
];
// Farbwörter -> Farben der Palette (Reihenfolge = Vorzug, falls mehrere passen)
const COLOR_WORDS = [
  { re: /^(rot|rote[nrs]?|red|roj[oa]|rouge)$/, colors: ["#FF3B30"] },
  { re: /^(gelb|gelbe[nrs]?|yellow|amarill[oa]|jaune|lime|limette|neongelb|neon)$/, colors: ["#CCFF00"] },
  { re: /^(grun|grune[nrs]?|green|verde|vert|verte)$/, colors: ["#22FF77", "#CCFF00"] },
  { re: /^(blau|blaue[nrs]?|blue|azul|bleue?|turkis|turkise[nrs]?|cyan|turquoise|hellblau)$/, colors: ["#00F0FF"] },
  { re: /^(orange|orangene[nrs]?|naranja)$/, colors: ["#FF8800"] },
  { re: /^(lila|violett|violette[nrs]?|purple|violet|morad[oa])$/, colors: ["#A855F7"] },
  { re: /^(pink|pinke[nrs]?|rosa|rose|magenta)$/, colors: ["#FF1493"] },
];
// -> { ex (oder null, wenn es die Nummer/Farbe nicht gibt), rest (Satz ohne die Angabe) } oder null
function explicitRef(segment, exercises) {
  const words = segment.split(/\s+/).filter(Boolean);
  const isEx = (w) => new RegExp(`^${EX_WORD}(e|en|s)?$`).test(w || "");
  const listFor = (w) => exercises.filter((e) => (e.type === "activity") === ACT_WORD.test(w));
  for (let i = 0; i < words.length; i++) {
    if (!isEx(words[i])) continue;
    const list = listFor(words[i]);
    let j = i + 1;
    if (/^(nummer|number|numero|nr\.?|no)$/.test(words[j] || "")) j += 1;
    const cut = (from, to) => [...words.slice(0, from), ...words.slice(to + 1)].join(" ");
    const after = words[j] || "";
    const byColor = (c) => c.colors.map((hex) => exercises.find((e) => String(e.color || "").toUpperCase() === hex)).find(Boolean) || null;
    // Erst was davor steht („die erste Übung 3 km“, „die rote Übung 5“): dann ist die Zahl danach die Menge
    const ord = ORDINALS.findIndex((re) => re.test(words[i - 1] || ""));
    if (ord >= 0) return { ex: list[ord] || null, rest: cut(i - 1, i) };
    const beforeColor = COLOR_WORDS.find((c) => c.re.test(words[i - 1] || ""));
    if (beforeColor) return { ex: byColor(beforeColor), rest: cut(i - 1, i) };
    // „Übung 2“ (nur 1–7, sonst ist die Zahl eine Menge), „Übung Rot“
    if (/^[1-7]$/.test(after)) return { ex: list[Number(after) - 1] || null, rest: cut(i, j) };
    const afterColor = COLOR_WORDS.find((c) => c.re.test(after));
    if (afterColor) return { ex: byColor(afterColor), rest: cut(i, j) };
  }
  return null;
}

// Teilwörter: „200 Züge“ -> Klimmzüge, „Stütze“ -> Liegestütze. Nur gegen die eigenen Übungen,
// mindestens 4 Zeichen, Wortanfang oder -ende, und nur wenn genau eine Übung passt.
function partialHits(toks, exercises) {
  const words = toks.map((t) => normalizeName(t)).filter((w, i) => w.length >= 4 && !NOT_NAME.test(toks[i]) && !spokenUnit(toks[i]));
  const hits = new Set();
  for (const w of words) {
    for (const e of exercises) {
      const n = normalizeName(e.name);
      if (n.length > w.length && w.length >= n.length * 0.4 && (n.endsWith(w) || n.startsWith(w))) hits.add(e);
    }
  }
  return [...hits];
}
function partialExercise(toks, exercises) {
  const hits = partialHits(toks, exercises);
  return hits.length === 1 ? hits[0] : null;
}

// Eine Übung des Nutzers zu einer Art/einem Namen finden
function findExercise(segment, toks, exercises) {
  const ns = normalizeName(segment);
  // 0) Zusammengesetzte Übung: „Handstand … Liegestütze“ ist HSPU, nie normale Liegestütze
  if (detectExerciseKind(segment) === "hspu") {
    const hs = exercises.filter((e) => detectExerciseKind(e.name) === "hspu");
    return hs.find((e) => !e.variant) || hs[0] || null;
  }
  // 1) eigener Name (z. B. „Kniebeugen“, „Plank“)
  // Einzahl/Mehrzahl zählt mit („3 Sprint“ = Übung „Sprints“, Dean 2026-12-06: ging sonst als Art „Laufen“ an den Lauf)
  const stem = (w) => w.replace(/(en|e|n|s)$/, "");
  const said = (toks || []).map((t) => normalizeName(t)).filter((t) => t.length >= 4).map(stem);
  const byName = exercises.filter((e) => {
    const n = normalizeName(e.name);
    return n.length >= 3 && (ns.includes(n) || (n.length >= 4 && said.includes(stem(n))));
  });
  if (byName.length === 1) return byName[0];
  // 2) Übungsart aus dem Satz (Namen) oder einem Verb
  let kind = detectExerciseKind(segment);
  if (!kind) kind = VERB_KIND.find((v) => toks.some((t) => v.re.test(t)))?.kind || null;
  if (kind) {
    const byKind = exercises.filter((e) => detectExerciseKind(e.name) === kind);
    if (byKind.length >= 1) return byKind.find((e) => !e.variant) || byKind[0];
  }
  // 3) Teilwort („Züge“), 4) unscharf: klingt fast wie eine der EIGENEN Übungen („Klim Züge“)
  return partialExercise(toks, exercises) || fuzzyExercise(toks, exercises);
}

// ── Unscharfe Zuordnung (Dean 2026-11-26) ───────────────────────────────
// Nur gegen die aktuellen Übungen des Nutzers, nie gegen eine allgemeine Liste. Verglichen werden
// 1–3 aufeinanderfolgende Wörter (zusammengezogen) mit Name/Anzeigename per Editierabstand.
function lev(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}
const NOT_NAME = /^(\d+(\.\d+)?|heute|gestern|vorgestern|today|yesterday|hoy|ayer|noch|insgesamt|gemacht|habe|hab|ich|bin|war|did|done|have|i|hice|he|fait|j'?ai|und|and|mal|times|veces|fois)$/;
export function fuzzyScore(spoken, name) {
  const a = normalizeName(spoken);
  const b = normalizeName(name);
  if (a.length < 3 || b.length < 4) return 0;
  return 1 - lev(a, b) / Math.max(a.length, b.length);
}
function fuzzyScores(toks, exercises) {
  const words = toks.filter((t) => t && !NOT_NAME.test(t) && !spokenUnit(t));
  const windows = [];
  for (let i = 0; i < words.length; i++) {
    for (let n = 1; n <= 3 && i + n <= words.length; n++) windows.push(words.slice(i, i + n).join(""));
  }
  if (!windows.length) return [];
  return exercises.map((e) => {
    const names = [e.name, exerciseLabel(e)].filter(Boolean);
    let best = 0;
    for (const w of windows) for (const nm of names) best = Math.max(best, fuzzyScore(w, nm));
    return { e, best };
  }).sort((x, y) => y.best - x.best);
}
function fuzzyExercise(toks, exercises) {
  const scored = fuzzyScores(toks, exercises);
  const top = scored[0];
  if (!top || top.best < 0.7) return null;
  // eindeutig: die zweitbeste Übung muss klar schlechter passen
  if (scored[1] && top.best - scored[1].best < 0.1) return null;
  return top.e;
}

// Für das Dashboard-Mikro: welche der Übungen wird im Satz genannt? (oder null)
export function findSpokenExercise(text, exercises) {
  const seg = wordsToDigits(fixHeardNames(text, exercises)); // „Übung eins“ -> „ubung 1“
  const ref = explicitRef(seg, exercises);
  if (ref) return ref.ex;
  return findExercise(seg, seg.split(/\s+/).filter(Boolean), exercises);
}

/**
 * @param {string} text            gesprochener Text
 * @param {Array}  exercises       eigene Übungen [{key, name, unit, variant}]
 * @param {number} today           Wochentag 0 (Mo) … 6 (So)
 * mode: "add" (dazu), "day" (Tagesstand), "set" (Wochensumme)
 * @returns {{items: Array<{key, amount, day, mode}>, unknown: string[], done: boolean}}
 */
// ── Nachfragen (Dean 2026-11-29): nur wenn wirklich unklar ──
// Begriffe aus dem Satzteil, die eine Übung meinen könnten (ohne Zahlen, Einheiten, Tage, Füllwörter)
const NOISE = /^(ich|habe|hab|hatte|gemacht|geschafft|getan|war|bin|und|noch|mal|heute|heut|gestern|vorgestern|insgesamt|wiederholungen|wdh|stuck|satz|satze|reps?|sets?|times|did|done|i|have|had|today|yesterday|he|hecho|hoy|ayer|fait|ai|j'?ai|aujourd'?hui|hier|the|die|der|das|den|dem|ein|eine|einen|am|im|in|an|mit|with|of|of the|de|la|el|le|un|une|ubung|ubungen|exercise|exercice|ejercicio)$/;
export function nameWords(toks) {
  return toks.filter((t) => t && !/^\d/.test(t) && !NOISE.test(t) && !spokenUnit(t) && weekdayOf(t) < 0).slice(0, 3);
}
const WEAK = 0.5; // ähnlich genug, um zu fragen (unter 0.7 würde nichts eingetragen)
function candidatesFor(toks, list, su) {
  const words = nameWords(toks);
  if (words.length) {
    const parts = partialHits(words, list);           // „Züge“ bei Klimmzügen und Latzügen
    if (parts.length >= 2) return parts.slice(0, 3);
    const scored = fuzzyScores(words, list);
    const close = scored.filter((x) => x.best >= WEAK && scored[0].best - x.best < 0.15);
    if (close.length) return close.slice(0, 3).map((x) => x.e);
  }
  if (su) {                                           // „5 km“ bei mehreren Strecken-Übungen
    const fitting = list.filter((e) => (parseUnit(e.unit) || {}).kind === su.kind);
    if (fitting.length >= 2) return fitting.slice(0, 3);
  }
  return [];
}

// Menge in die Einheit der Übung umrechnen und als Einträge je Tag liefern
function entriesFor(ex, { amount: raw, su, days, mode }) {
  const eu = parseUnit(ex.unit) || {};
  let amount = su && eu.kind === su.kind && eu.toBase ? (raw * su.toBase) / eu.toBase : raw;
  amount = eu.kind === "distance" ? Math.round(amount * 100) / 100 : Math.round(amount * 10) / 10;
  if (!(amount >= 0)) return [];
  if (amount === 0) return days.map((day) => ({ key: ex.key, amount: 0, day, mode: "day" }));
  return (mode === "set" ? days.slice(0, 1) : days).map((day) => ({ key: ex.key, amount, day, mode }));
}
export const resolveAmbiguous = (amb, ex) => entriesFor(ex, amb);
// gleiche Art von Menge (Wiederholungen, Strecke, Zeit …)
const sameKind = (a, b) => (parseUnit(a?.unit) || {}).kind === (parseUnit(b?.unit) || {}).kind;

const NUMBER = /^\d+(\.\d+)?$/;
// Die Kommas sind nach wordsToDigits weg: „10 Klimmzüge, 20 Liegestütze“ steht in einem Satzteil.
// Nur trennen, wenn jeder Teil eine eigene Übung nennt – „5 km in 30 Minuten“ bleibt zusammen.
function splitAmounts(seg, exercises) {
  const toks = seg.split(/\s+/).filter(Boolean);
  const nums = toks.map((t, i) => (NUMBER.test(t) ? i : -1)).filter((i) => i >= 0);
  if (nums.length < 2) return [seg];
  const list = exercises.filter((e) => e.type !== "activity");
  const find = (part) => findExercise(part.join(" "), part, list);
  // „Liegestütze 20 Klimmzüge 10“ (Name zuerst) wird hinter der Zahl getrennt, sonst davor
  const nameFirst = !!find(toks.slice(0, nums[0]));
  const cuts = nameFirst
    ? nums.slice(0, -1).map((i) => i + (spokenUnit(toks[i + 1] || "") ? 2 : 1))
    : nums.slice(1);
  const parts = [0, ...cuts].map((from, i) => toks.slice(from, cuts[i] ?? toks.length));
  const found = parts.map(find);
  return found.every((ex, i) => ex && ex !== found[i - 1]) ? parts.map((p) => p.join(" ")) : [seg];
}

// ── Selbstkorrektur im Satz (Dean 2026-12-05) ──────────────────────────
// „20 Liegestütze, nein ich meinte 10“, „15 … Mist, nein 10“, „10 km, actually 5“ -> der neue Wert gilt.
// Starke Wörter (nein, ich meinte, I mean …) dürfen auch die Übung wechseln („20 Liegestütze, nein 10 Klimmzüge“),
// schwache (Moment, warte, Schimpfwörter …) nur die Zahl: „20 Liegestütze, Moment, 10 Klimmzüge“ sind zwei Einträge.
// Nennt die Korrektur eine Übung, die vorher schon eine Zahl hatte, wird genau diese korrigiert.
const STRONG = [
  "nein ich meinte", "nein ich meine", "ich meinte", "ich meine", "ich mein", "besser gesagt", "oder besser", "ach nein", "nein", "nee", "quatsch", "korrektur", "falsch", "sorry",
  "doch nur", "doch nicht", "sondern", "stimmt nicht", "das stimmt nicht", "war falsch", "falsch gesagt", "vertan", "ich hab mich vertan", "ich habe mich vertan",
  "verzahlt", "ich hab mich verzahlt", "ich habe mich verzahlt", "korrigiere", "korrigier", "nicht ganz",
  "no i mean", "no i meant", "i mean", "i meant", "i said", "scratch that", "make that", "make it", "correction", "rather", "nope", "no", "no wait", "my bad", "wrong",
  "not quite", "i misspoke", "let me correct that", "oh no",
  "no quiero decir", "quiero decir", "queria decir", "mejor dicho", "mas bien", "o sea", "digo", "perdon", "corrijo", "sino", "me equivoque", "me he equivocado", "no espera", "error",
  "non je veux dire", "je veux dire", "je voulais dire", "plutot", "pardon", "non", "je me suis trompe", "non attends", "erreur", "mais non",
].map((p) => p.split(" "));
// „doch/nur/only …“ (Dean 2026-12-06: „bin 10 km gelaufen, ne, bin doch nur 3 gelaufen“)
// „ne“ ist schwach: auch Artikel („dann ne halbe Stunde Plank“)
const WEAK_MARK = ["ne", "moment", "warte", "eigentlich", "doch", "nur", "bloss", "eher", "upps", "hups", "huch",
  "wait", "actually", "hold on", "only", "just", "espera", "en realidad", "solo", "solamente", "attends", "en fait", "enfin", "en vrai", "seulement", "juste"].map((p) => p.split(" "));
const SWEAR = /^(mist|scheisse|scheiss|verdammt|kacke|mann|menno|shit|fuck|damn|dammit|crap|oops|ups|hoppla|mierda|joder|hostia|ostia|merde|putain|zut|mince)$/;
const MARKS = [...STRONG.map((w) => ({ w, strong: true })), ...WEAK_MARK.map((w) => ({ w, strong: false }))].sort((a, b) => b.w.length - a.w.length);
const SEP = /^(und|and|y|et|dann|then|plus|ausserdem|\|)$/;

export function applyCorrections(text, exercises = []) {
  return correct(text, exercises).text;
}
function correct(text, exercises = []) {
  // „nicht 10, sondern 3“ / „not 10 but 3“ / „no 10 sino 3“ / „pas 10 mais 3“
  const src = ` ${String(text || "")} `.replace(/ (nicht|not|no|pas) \d+(?:\.\d+)? (sondern|but|sino|mais) /g, " nein ");
  const words = src.split(/\s+/).filter(Boolean);
  let toks = [];
  for (let i = 0; i < words.length;) {
    const m = MARKS.find((x) => x.w.every((w, k) => words[i + k] === w));
    if (m) { toks.push({ mark: true, strong: m.strong, orig: words.slice(i, i + m.w.length) }); i += m.w.length; continue; }
    toks.push(SWEAR.test(words[i]) ? { mark: true, strong: false, orig: [words[i]] } : { t: words[i] });
    i += 1;
  }
  if (!toks.some((x) => x.mark)) return { text: String(text || ""), changed: false };
  let changed = src.trim() !== String(text || "").trim();
  const plain = (x) => x && !x.mark && !SEP.test(x.t) && !NUMBER.test(x.t);
  const list = (exercises || []).filter((e) => e.type !== "activity");
  const exIn = (ws) => (ws.length ? findExercise(ws.join(" "), ws, list) : null);
  // Wörter, die zu der Zahl an Stelle k gehören (dahinter bis zum nächsten Trenner; Name zuerst: davor)
  const around = (k, stop) => {
    let e = k + 1;
    while (e < stop && plain(toks[e])) e += 1;
    let b = k;
    while (b > 0 && plain(toks[b - 1])) b -= 1;
    return { end: e, after: toks.slice(k + 1, e).map((x) => x.t), before: toks.slice(b, k).map((x) => x.t) };
  };
  let i = 0;
  while (i < toks.length) {
    if (!toks[i].mark) { i += 1; continue; }
    let j = i;
    let strong = false;
    while (j < toks.length && toks[j].mark) { strong = strong || toks[j].strong; j += 1; }
    const prefix = [];
    let n = j;
    while (plain(toks[n]) || toks[n]?.t === "|") { if (toks[n].t !== "|") prefix.push(toks[n].t); n += 1; } // „nein … | 3 km“
    const prev = toks.slice(0, i).map((x, k) => (!x.mark && NUMBER.test(x.t) ? k : -1)).filter((k) => k >= 0);
    // keine Korrektur: keine neue Zahl, keine alte Zahl, oder „Moment, ich hab noch 10 …“
    if (!toks[n] || toks[n].mark || !NUMBER.test(toks[n].t) || !prev.length || prefix.length > 2 || ADD.test(prefix.join(" "))) { i = j; continue; }
    let e = n + 1;
    const tail = [];
    while (plain(toks[e])) { tail.push(toks[e].t); e += 1; }
    const tailEx = exIn(tail);
    const tailUnit = tail.map((w) => spokenUnit(w)).find(Boolean);
    const tailNames = !!tailEx || !!tailUnit;
    let k = prev[prev.length - 1];
    // andere Art von Menge („10 km …, nur 30 Minuten“): keine Korrektur, sondern etwas Neues
    if (!tailEx && tailUnit) {
      const a = around(k, i);
      const oldEx = exIn(a.after) || exIn(a.before);
      const oldUnit = a.after.map((w) => spokenUnit(w)).find(Boolean);
      const oldKind = oldUnit ? oldUnit.kind : oldEx ? (parseUnit(oldEx.unit) || {}).kind : null;
      if (oldKind && oldKind !== tailUnit.kind) { i = j; continue; }
    }
    if (tailEx) {
      const same = [...prev].reverse().find((p) => { const a = around(p, i); return exIn(a.after) === tailEx || exIn(a.before) === tailEx; });
      if (same != null) k = same;
      else {
        const lastEx = exIn(around(k, i).after) || exIn(around(k, i).before);
        if (lastEx && lastEx !== tailEx && !strong) { i = j; continue; } // „…, Moment, 10 Klimmzüge“ = neuer Eintrag
      }
    }
    const { end, after } = around(k, i);
    const repl = [...prefix, toks[n].t, ...(tailNames ? tail : [...after, ...tail])].map((t) => ({ t }));
    const between = toks.slice(end, i).filter((x) => !x.mark);
    toks = [...toks.slice(0, k), ...repl, ...between, ...toks.slice(e)];
    i = k + repl.length + between.length;
    changed = true;
  }
  return { text: toks.flatMap((x) => (x.mark ? x.orig : [x.t])).join(" "), changed };
}

// ── Zahlen, die als Wort ankommen (Dean 2026-12-05) ─────────────────────
// Typische Verhörer, nur direkt vor einer Übung oder Einheit und nur, wenn im Satzteil sonst keine Zahl steht.
// Dazu die gelernten Wörter (lib/voiceNumbers).
const HEARD_NUM = {
  sex: 6, secks: 6, zex: 6, frei: 3, zahne: 10, sehn: 10, elfen: 11, fier: 4, funf: 5, fumf: 5, zwanzich: 20, dreissich: 30, vierzich: 40, funfzich: 50,
  for: 4, fore: 4, to: 2, too: 2, tu: 2, ate: 8, won: 1, tree: 3, free: 3, fife: 5, sicks: 6, tin: 10, twelf: 12,
  ces: 6, dose: 12, tress: 3,
  dis: 10, cette: 7, set: 7, sis: 6, sank: 5, nef: 9, cens: 100,
};
function numberWord(toks, exercises, words) {
  if (toks.some((t) => NUMBER.test(t))) return null;
  for (let i = 0; i < toks.length - 1; i++) {
    const v = words?.[toks[i]] ?? HEARD_NUM[toks[i]];
    if (v == null) continue;
    const rest = toks.slice(i + 1);
    if (spokenUnit(rest[0]) || findExercise(rest.join(" "), rest, exercises)) return { i, value: v };
  }
  return null;
}
// Gelernte Zahl-Verhörer („50“ statt „15“) ersetzen; merkt sich, was ursprünglich gehört wurde
function applyNumberFixes(text, fixes, heardOf) {
  if (!fixes || !Object.keys(fixes).length) return text;
  return text.split(" ").map((t) => {
    if (!NUMBER.test(t) || fixes[String(Number(t))] == null) return t;
    const to = String(fixes[String(Number(t))]);
    heardOf[to] = Number(t);
    return to;
  }).join(" ");
}

// Mehrere Sätze sammeln (Dean 2026-12-05): neues Endergebnis an das bisher Gehörte hängen. Manche Browser
// (Android) liefern den ganzen bisherigen Text erneut: dann nichts doppelt zählen.
const normSpeech = (s) => strip(s).replace(/[.,!?;:„“"'|]/g, " ").replace(/\s+/g, " ").trim();
// newSentence: nach einer echten Pause (SENTENCE_GAP_MS) oder nach einem schon eingetragenen Satz. Sonst sind es nur
// Stücke desselben Satzes (Chrome/Groq liefern einen Satz oft in mehreren Endergebnissen, Dean 2026-12-06:
// „ne, bin doch nur 3 gelaufen“ kam als „ne“ + „bin doch nur 3 gelaufen“ und die Korrektur ging verloren)
export const SENTENCE_GAP_MS = 2500;
export function appendSpeech(prev, chunk, newSentence = false) {
  const p = String(prev || "").trim();
  const c = String(chunk || "").trim();
  if (!c) return p;
  if (!p) return c;
  const np = normSpeech(p);
  const nc = normSpeech(c);
  // ganzer Text noch einmal, mit neuem Ende (Android). Ein einzeln wiederholter Satz zählt dagegen
  // („10 Klimmzüge“ … „10 Klimmzüge“ = zwei Sätze), sonst ginge ein bewusster zweiter Satz verloren
  if (nc.startsWith(`${np} `)) return c;
  return newSentence ? `${p} | ${c}` : `${p} ${c}`; // „|“ trennt Sätze: Aufzählungs-Zahlen gelten nicht darüber hinaus
}

// Gelernte Verhörer (lib/voiceAlias) durch den Übungsnamen ersetzen
function applyAliases(text, exercises, aliases) {
  let out = String(text || "");
  for (const [phrase, key] of Object.entries(aliases || {})) {
    const ex = exercises.find((e) => e.key === key);
    if (!ex) continue;
    const pat = phrase.split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
    out = strip(out).replace(new RegExp(`(?<![\\p{L}])${pat}(?![\\p{L}])`, "gu"), ex.name);
  }
  return out;
}

export function parseVoiceLog(spoken, exercises, today = 0, aliases = learnedAliases(), numbers = learnedNumbers()) {
  const text = applyAliases(fixHeardNames(spoken, exercises), exercises, aliases);
  const done = isDone(text);
  const heardOf = {}; // gelernte Zahl -> ursprünglich gehörte
  const fixed0 = correct(wordsToDigits(stripDone(text)), exercises);
  const clean0 = applyNumberFixes(fixed0.text, numbers?.fixes, heardOf);
  const globalToks = clean0.split(/\s+/);
  const globalDays = daysIn(globalToks, today);
  const globalDay = globalDays.days.length ? globalDays.days[0] : null;
  // Löschen: Tag (Standard heute) auf 0 – für eine genannte Übung oder alle; ganze Woche wird abgelehnt
  if (DELETE.test(clean0)) {
    if (WEEK.test(clean0) && globalDay == null) return { items: [], unknown: [], done, refused: "week" };
    const days = globalDays.days.length ? globalDays.days : [today];
    const named = ALL.test(clean0) ? null : findExercise(clean0, globalToks, exercises);
    const list = named ? [named] : exercises;
    return { items: days.flatMap((day) => list.map((e) => ({ key: e.key, amount: 0, day, mode: "day", clear: true }))), unknown: [], done, clear: true };
  }
  // si: Satz (durch „|“ getrennt, lib appendSpeech) – Zahlen einer Aufzählung gelten nur im selben Satz
  const segments = joinDays(clean0).split(/\s*\|\s*/).flatMap((sentence, si) => sentence
    .split(/\s*(?:,|;|\bund\b|\band\b|\bdann\b|\bthen\b|\by\b|\bet\b|\bplus\b|\bausserdem\b)\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    // segDays: Tag vor der Aufzählung gilt auch für die abgetrennten Teile
    .flatMap((x) => {
      const segDays = daysIn(x.split(/\s+/), today);
      return splitAmounts(x, exercises).map((seg) => ({ seg, segDays, si }));
    }));
  const items = [];
  const unknown = [];
  const ambiguous = [];
  const amounts = []; // Zahlen der Reihe nach (für Aufzählungen)
  const bare = [];    // Namen ohne eigene Zahl
  const heard = [];   // je Eintrag die gehörte Zahl (zum Lernen in der Prüfen-Ansicht)
  const nonAct = exercises.filter((e) => e.type !== "activity");
  for (const part of segments) {
    let { seg } = part;
    const { segDays, si } = part;
    const ref = explicitRef(seg, exercises);
    if (ref && !ref.ex) { unknown.push(seg); continue; } // „Übung 6“ / „Übung Lila“ gibt es nicht
    let toks = (ref ? ref.rest : seg).split(/\s+/).filter(Boolean);
    // „sex Liegestütze“ = 6 (typische und gelernte Verhörer, nur ohne andere Zahl im Satzteil)
    const nw = numberWord(toks, nonAct, numbers?.words);
    if (nw) {
      toks = toks.map((t, i) => (i === nw.i ? String(nw.value) : t));
      if (!ref) seg = toks.join(" ");
    }
    const numIdx = toks.findIndex((t) => /^\d+(\.\d+)?$/.test(t));
    // Aktivität (z. B. „heute war ich im Gym“): keine Zahl nötig, der Tag gilt als erledigt.
    // Passt auch eine Übung: die mit ihrem Namen genannte gewinnt, sonst mit Zahl die Übung
    // (Dean 2026-11-27: „10 Klimmzüge“ ging an die Aktivität „Pull“, weil beides Art „Klimmzug“ ist)
    // Aktivität: per Art/Name, sonst die erste, deren Name im Satzteil steht („Push Pull Leg“ – Split-Tage
    // haben seit 2026-11-30 eigene Arten, „pull“ allein wäre sonst Klimmzüge)
    const acts = exercises.filter((e) => e.type === "activity");
    let actEx = ref ? (ref.ex.type === "activity" ? ref.ex : null) : (findExercise(seg, toks, acts) || acts.find((e) => namedIn(seg, e)) || null);
    if (actEx && !ref) {
      const exHit = findExercise(seg, toks, exercises.filter((e) => e.type !== "activity"));
      if (exHit) {
        // Zahl + passende Einheit (z. B. „5 km“ zur Übung in km) -> immer die Übung
        const su0 = numIdx >= 0 ? (spokenUnit(toks[numIdx + 1] || "") || toks.map(spokenUnit).find(Boolean)) : null;
        const unitFits = su0 && (parseUnit(exHit.unit) || {}).kind === su0.kind;
        if (unitFits || namedIn(seg, exHit) || (numIdx >= 0 && !namedIn(seg, actEx))) actEx = null;
      }
    }
    // Tage dieses Satzteils, sonst die des ganzen Satzes, sonst heute
    const own = daysIn(toks, today);
    const named = own.mentioned ? own : segDays.mentioned ? segDays : globalDays;
    const days = named.days.length ? named.days : [today]; // nur künftige Tage genannt -> wie bisher heute
    if (actEx) {
      // Aufzählung ohne „und“ („Push Pull Leg“): alle genannten Aktivitäten
      const all = [actEx, ...exercises.filter((e) => e.type === "activity" && e !== actEx && namedIn(seg, e))];
      // Zahl gesagt („3 Sprints“), aber Aktivität = 1× pro Tag: Tag erledigt, die Zahl nicht stillschweigend schlucken
      const said = numIdx >= 0 && Number(toks[numIdx]) > 1 && !spokenUnit(toks[numIdx + 1] || "") ? Number(toks[numIdx]) : null; // „2 Stunden Gym“ ist keine Anzahl
      for (const a of all) for (const day of days) {
        if (!items.some((it) => it.key === a.key && it.day === day)) items.push({ key: a.key, amount: 1, day, mode: "add", ...(said ? { said } : {}) });
      }
      continue;
    }
    // „keine Liegestütze“ ohne Zahl im Satzteil = 0
    const none = numIdx < 0 && NONE.test(seg);
    if (numIdx < 0 && !none) {
      // „10 Klimmzüge, Liegestütze und HSPU“: Name ohne Zahl -> Zahl aus der Aufzählung
      const named2 = exercises.filter((e) => e.type !== "activity" && namedIn(seg, e));
      const one = named2.length ? named2 : [ref?.ex || findExercise(seg, toks, exercises.filter((e) => e.type !== "activity"))].filter(Boolean);
      if (one.length) {
        // ein Wort, das keine Übung ist, steht davor („zwanzich Liegestütze“): ist vermutlich die Zahl -> nachfragen
        const left = nameWords(toks).filter((w) => !findExercise(w, [w], nonAct) && !VERB_KIND.some((v) => v.re.test(w)));
        const word = one.length === 1 && left.length === 1 ? left[0] : null;
        bare.push({ at: amounts.length, list: one, own: daysIn(toks, today), word, days, mode: named.days.length ? "day" : "add", si });
      }
      continue;
    }
    let amount = none ? 0 : Number(toks[numIdx]);
    // Einheit direkt hinter der Zahl (oder irgendwo im Satzteil)
    const su = spokenUnit(toks[numIdx + 1] || "") || toks.map(spokenUnit).find(Boolean) || null;
    let ex = ref ? ref.ex : findExercise(seg, toks, exercises.filter((e) => e.type !== "activity"));
    // Zusammengesetzt erkannt, aber keine solche Übung -> nicht über die Einheit raten
    if (!ex && su && detectExerciseKind(seg) !== "hspu") {
      const fitting = exercises.filter((e) => e.type !== "activity" && (parseUnit(e.unit) || {}).kind === su.kind);
      if (fitting.length === 1) ex = fitting[0];
    }
    // „insgesamt 120“ = Wochensumme; „heute/gestern … 10 gemacht“ = Stand dieses Tages (Dean 2026-11-26:
    // genau sein, nicht addieren); „noch/weitere 10“ oder ohne Tagesangabe = dazuzählen
    // Mehrere Tage: an jedem dieser Tage diese Menge; Wochensumme gibt es nur einmal
    const mode = TOTAL.test(seg) ? "set" : named.days.length && !ADD.test(seg) ? "day" : "add";
    if (!ex) {
      // Nachfragen nur mit Zahl, nicht bei Nummer/Farbe/Handstand und nur mit plausiblen Kandidaten
      const cand = !ref && amount > 0 && detectExerciseKind(seg) !== "hspu"
        ? candidatesFor(toks, exercises.filter((e) => e.type !== "activity"), su) : [];
      const words = nameWords(toks);
      // label: so wie gesprochen (mit Umlauten), phrase: normalisiert (zum Lernen)
      const said = String(spoken || "").split(/\s+/).map((o) => o.replace(/^[„“"'.,!?;:]+|[“"'.,!?;:]+$/g, ""));
      const label = words.map((w) => said.find((o) => strip(o) === w) || w).join(" ");
      if (cand.length) ambiguous.push({ phrase: words.join(" "), label, candidates: cand.map((e) => e.key), amount, su, days, mode });
      else unknown.push(seg);
      continue;
    }
    // weitere im selben Teil genannte Übungen („10 Klimmzüge Liegestütze“) bekommen dieselbe Zahl
    const oneNumber = toks.filter((t) => NUMBER.test(t)).length === 1;
    const also = oneNumber ? exercises.filter((e) => e !== ex && e.type !== "activity" && namedIn(seg, e) && namedIn(seg, ex) && sameKind(e, ex)) : [];
    amounts.push({ amount, su, days, mode, kindOf: ex, si });
    const eu0 = parseUnit(ex.unit) || {};
    const conv = !!(su && eu0.toBase && su.toBase !== eu0.toBase);
    for (const day of (mode === "set" ? days.slice(0, 1) : days)) {
      heard.push({ key: ex.key, day, said: heardOf[String(amount)] ?? amount, fixed: heardOf[String(amount)] != null, conv });
    }
    for (const entry of [ex, ...also].flatMap((e) => entriesFor(e, { amount, su, days, mode }))) {
      const prev = items.find((it) => it.key === entry.key && it.day === entry.day && it.mode === entry.mode);
      if (!prev) items.push(entry);
      else if (entry.amount > 0) prev.amount += entry.amount;
    }
  }
  // Aufzählung auflösen: Zahl davor, sonst danach – nur bei gleicher Art (Wiederholungen nicht auf km)
  for (const b of bare) {
    const src = [amounts[b.at - 1], amounts[b.at]].find((a) => a && a.si === b.si);
    if (!src) {
      if (b.word) {
        const said = String(spoken || "").split(/\s+/).map((o) => o.replace(/^[„“"'.,!?;:]+|[“"'.,!?;:]+$/g, ""));
        const label = said.find((o) => strip(o) === b.word) || b.word;
        ambiguous.push({ phrase: b.word, label, word: b.word, needNumber: true, candidates: [b.list[0].key], amount: null, su: null, days: b.days, mode: b.mode });
      }
      continue;
    }
    for (const e of b.list) {
      if (!sameKind(e, src.kindOf)) continue;
      const days = b.own.mentioned && b.own.days.length ? b.own.days : src.days;
      for (const entry of entriesFor(e, { ...src, days })) {
        if (!items.some((it) => it.key === entry.key && it.day === entry.day)) items.push(entry);
      }
    }
  }
  return { items, unknown, ambiguous, done, heard, corrected: fixed0.changed };
}

// Genau eine Zahl, keine Übung, keine Einheit, kein Tag? -> die Zahl, sonst null
function bareNumber(chunk, exercises) {
  const toks = wordsToDigits(stripDone(String(chunk || ""))).split(/\s+/).filter((t) => t && t !== "|");
  const nums = toks.filter((t) => NUMBER.test(t));
  if (nums.length !== 1 || toks.some((t) => spokenUnit(t)) || daysIn(toks, 0).mentioned) return null;
  const list = exercises.filter((e) => e.type !== "activity");
  if (findExercise(toks.join(" "), toks, list) || exercises.some((e) => namedIn(toks.join(" "), e))) return null;
  if (toks.length > 8) return null; // langer Satz ohne Übung: lieber nichts raten
  return Number(nums[0]);
}

// Korrektur eines schon eingetragenen Satzes (Dean 2026-12-06): „bin 10 km gelaufen“ ist schon gespeichert,
// dann „ne, bin doch nur 3 gelaufen“. Statt 3 dazuzuzählen: Unterschied zum vorher Eingetragenen.
// -> null (keine Korrektur) oder { items, ambiguous, text, all }: items = was jetzt noch zu tun ist
//    (Dazuzählen mit Differenz, fix: true, to: neuer Wert), all = Einträge des ganzen Texts (zum Merken)
const sigOf = (it) => `${it.key}|${it.day}|${it.mode}`;
export function correctionDiff(prevText, chunk, exercises, today = 0, aliases = learnedAliases(), numbers = learnedNumbers()) {
  if (!String(prevText || "").trim() || !String(chunk || "").trim()) return null;
  const text = appendSpeech(prevText, chunk, true);
  const before = parseVoiceLog(prevText, exercises, today, aliases, numbers);
  let after = parseVoiceLog(text, exercises, today, aliases, numbers);
  // „corrected“ kann schon aus dem alten Text stammen („10 km, ne doch nur 3“): zählt nur, wenn sich etwas ändert
  const unchanged = after.items.length === before.items.length
    && after.items.every((it, i) => sigOf(it) === sigOf(before.items[i]) && it.amount === before.items[i].amount);
  if (!after.corrected || unchanged) {
    // nackte Zahl gleich nach einem Spracheintrag („3“, „es waren nur 3“, kein Korrekturwort verstanden, Dean 2026-12-06):
    // ohne Übung und ohne Einheit kann sie nur den letzten Eintrag meinen. Eine Übung: korrigieren; mehrere: nachfragen
    const bare = bareNumber(chunk, exercises);
    if (bare == null) return null;
    const last = before.items.filter((it) => it.amount > 0 && exercises.find((e) => e.key === it.key && e.type !== "activity"));
    const keys = [...new Set(last.map((it) => it.key))];
    if (!keys.length) return null;
    if (keys.length > 1) {
      const it0 = last[last.length - 1];
      return { items: [], ambiguous: [{ phrase: `#fix-${bare}`, label: "", candidates: keys, amount: bare, su: null, days: [it0.day], mode: "add",
        replace: Object.fromEntries(last.map((it) => [it.key, it.amount])) }], text, all: before.items };
    }
    after = parseVoiceLog(appendSpeech(prevText, `nein ${bare}`, true), exercises, today, aliases, numbers);
    if (!after.corrected) return null;
  }
  // ohne Korrektur wäre es: altes + neues getrennt (Dazuzählen summiert, Tagesstand/Summe: das spätere gilt)
  const plain = {};
  for (const it of [...before.items, ...parseVoiceLog(chunk, exercises, today, aliases, numbers).items]) {
    const k = sigOf(it);
    plain[k] = it.mode === "add" && plain[k] ? plain[k] + it.amount : it.amount;
  }
  const same = after.items.length === Object.keys(plain).length && after.items.every((it) => plain[sigOf(it)] === it.amount);
  if (same) return null;
  const old = Object.fromEntries(before.items.map((it) => [sigOf(it), it]));
  const items = [];
  for (const it of after.items) {
    const o = old[sigOf(it)];
    if (it.mode !== "add") { if (!o || o.amount !== it.amount) items.push(it); continue; }
    const delta = Math.round((it.amount - (o ? o.amount : 0)) * 100) / 100;
    if (delta) items.push({ ...it, amount: delta, fix: true, to: it.amount });
  }
  // vorher genannt, jetzt nicht mehr („20 Liegestütze“ -> „nein, 10 Klimmzüge“): zurücknehmen
  for (const o of before.items) {
    if (o.mode === "add" && o.amount > 0 && !after.items.some((it) => sigOf(it) === sigOf(o))) items.push({ ...o, amount: -o.amount, fix: true, to: 0 });
  }
  const seen = new Set(before.ambiguous.map((a) => a.phrase));
  return { items, ambiguous: after.ambiguous.filter((a) => !seen.has(a.phrase)), text, all: after.items };
}
