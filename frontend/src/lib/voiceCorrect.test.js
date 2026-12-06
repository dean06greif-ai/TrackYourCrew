// Spracheingabe 2026-12-05: Selbstkorrektur (4 Sprachen), mehrere Sätze sammeln, Zahlen lernen
import { describe, test, expect, beforeEach } from "vitest";
import { parseVoiceLog, appendSpeech, resolveAmbiguous, correctionDiff } from "./voiceLog";
import { learnNumberFix, forgetNumberFix, learnNumberWord, learnedNumbers } from "./voiceNumbers";
import { stopwatchWins, routeStopwatch, afterQuiet, _setVoiceStateForTest, joinInterim, heardLine, cleanSpeech } from "./voiceHub";
import { findSpokenExercise } from "./voiceLog";
import { vi } from "vitest";

let store = {};
globalThis.window = {
  localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
  setTimeout: (...a) => globalThis.setTimeout(...a), clearTimeout: (t) => globalThis.clearTimeout(t),
  dispatchEvent: () => true,
};

const DE = [
  { key: "lauf", name: "Lauf", unit: "km" },
  { key: "push", name: "Liegestütze", unit: "" },
  { key: "pull", name: "Klimmzüge", unit: "" },
  { key: "plank", name: "Plank", unit: "Sek." },
];
const EN = [{ key: "run", name: "Running", unit: "km" }, { key: "pu", name: "Push-ups", unit: "" }, { key: "pl", name: "Pull-ups", unit: "" }];
const ES = [{ key: "fl", name: "Flexiones", unit: "" }, { key: "do", name: "Dominadas", unit: "" }];
const FR = [{ key: "po", name: "Pompes", unit: "" }, { key: "tr", name: "Tractions", unit: "" }];
const NONE = { fixes: {}, words: {} };
const p = (text, ex = DE, numbers = NONE) => parseVoiceLog(text, ex, 3, {}, numbers);
const amounts = (r) => Object.fromEntries(r.items.map((it) => [it.key, it.amount]));

describe("Selbstkorrektur im Satz", () => {
  test.each([
    ["20 Liegestütze, nein ich meinte 10", DE, { push: 10 }],
    ["15 Liegestütze … Mist, nein 10", DE, { push: 10 }],
    ["15 Liegestütze scheiße nein zehn", DE, { push: 10 }],
    ["ich habe heute zwanzig Liegestütze gemacht, ich meine zehn", DE, { push: 10 }],
    ["Liegestütze 20, nein 12", DE, { push: 12 }],
    ["10 km gelaufen, Moment, 5", DE, { lauf: 5 }],
    ["20 Liegestütze und 15 Klimmzüge, nein 10", DE, { push: 20, pull: 10 }],
    ["20 Liegestütze und 15 Klimmzüge, nein 10 Liegestütze", DE, { push: 10, pull: 15 }],
    ["20 Liegestütze, nein 10 Klimmzüge", DE, { pull: 10 }],
    ["20 push-ups, no I mean 10", EN, { pu: 10 }],
    ["twenty push ups, actually fifteen", EN, { pu: 15 }],
    ["5 km running, oops, 6", EN, { run: 6 }],
    ["30 pull-ups, sorry, 13", EN, { pl: 13 }],
    ["20 flexiones, no, quiero decir 10", ES, { fl: 10 }],
    ["veinte dominadas, mierda, mejor dicho doce", ES, { do: 12 }],
    ["20 pompes, non je veux dire 10", FR, { po: 10 }],
    ["vingt tractions, merde, plutôt quinze", FR, { tr: 15 }],
  ])("%s", (text, ex, want) => {
    expect(amounts(p(text, ex))).toEqual(want);
  });

  test("ohne neue Zahl bleibt alles, wie es war", () => {
    expect(amounts(p("20 Liegestütze und keine Klimmzüge"))).toEqual({ push: 20, pull: 0 });
    expect(amounts(p("no pull-ups today", EN))).toEqual({ pl: 0 });
  });
  test("schwaches Wort + andere Übung = neuer Eintrag, „noch“ ist keine Korrektur", () => {
    expect(amounts(p("20 Liegestütze, Moment, 10 Klimmzüge"))).toEqual({ push: 20, pull: 10 });
    expect(amounts(p("20 Liegestütze, warte, noch 10 Klimmzüge"))).toEqual({ push: 20, pull: 10 });
  });
});

describe("mehrere Sätze sammeln", () => {
  test("Sätze werden angehängt, nichts geht verloren", () => {
    let buf = "";
    for (const s of ["20 Liegestütze", "und 10 Klimmzüge", "dann noch 5 km gelaufen"]) buf = appendSpeech(buf, s);
    expect(amounts(p(buf))).toEqual({ push: 20, pull: 10, lauf: 5 });
  });
  test("Browser liefert den ganzen Text erneut", () => {
    expect(appendSpeech("20 Liegestütze", "20 Liegestütze und 10 Klimmzüge")).toBe("20 Liegestütze und 10 Klimmzüge");
    expect(appendSpeech("20 Liegestütze.", "20 liegestütze und 5 km")).toBe("20 liegestütze und 5 km");
    // bewusst wiederholter Satz zählt doppelt
    expect(amounts(p(appendSpeech("10 Klimmzüge", "10 Klimmzüge", true)))).toEqual({ pull: 20 });
  });
  test("eine Korrektur reicht nicht in den nächsten Satz hinein", () => {
    let buf = appendSpeech("", "10 Klimmzüge nein ich meinte 15");
    buf = appendSpeech(buf, "20 Liegestütze", true);
    expect(amounts(p(buf))).toEqual({ pull: 15, push: 20 });
  });
  test("Zahl aus dem vorigen Satz gilt nicht für einen neuen Satz ohne Zahl", () => {
    const r = p(appendSpeech("10 Klimmzüge", "zwanzisch Liegestütze", true));
    expect(amounts(r)).toEqual({ pull: 10 });
    expect(r.ambiguous[0]).toMatchObject({ needNumber: true, candidates: ["push"] });
    expect(amounts(p("10 Klimmzüge und Liegestütze"))).toEqual({ pull: 10, push: 10 }); // im selben Satz weiter wie bisher
  });
  test("Korrektur im nächsten Satz", () => {
    expect(amounts(p(appendSpeech("20 Liegestütze", "nein, ich meinte 10")))).toEqual({ push: 10 });
  });
  test("„nochmal / weiter / trag ein“ mitten im Eintragen wirft nichts weg", () => {
    const sw = [DE[3]];
    const route = routeStopwatch("nochmal", sw, findSpokenExercise);
    expect(route).toEqual({ cmd: "restart", active: true });
    expect(stopwatchWins(route, { buffered: true })).toBe(false);
    expect(stopwatchWins(routeStopwatch("und nochmal 10 Klimmzüge", sw, findSpokenExercise), { logLike: true })).toBe(false);
    expect(stopwatchWins(route, {})).toBe(true); // allein: weiter Stoppuhr
    expect(stopwatchWins(routeStopwatch("starte Plank", sw, findSpokenExercise), { buffered: true })).toBe(true);
  });
  test("ausgewertet wird erst, wenn nicht mehr gesprochen/erkannt wird", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const timer = { current: 0 };
    _setVoiceStateForTest("working");
    afterQuiet(timer, 1400, fn);
    vi.advanceTimersByTime(3000);
    expect(fn).not.toHaveBeenCalled();
    _setVoiceStateForTest("listening");
    vi.advanceTimersByTime(400);
    expect(fn).toHaveBeenCalledTimes(1);
    _setVoiceStateForTest("");
    vi.useRealTimers();
  });
});

describe("Zahlen lernen", () => {
  beforeEach(() => { store = {}; });

  test("Zahl-Verhörer erst nach zweimal gleicher Korrektur", () => {
    learnNumberFix(50, 15);
    expect(learnedNumbers().fixes).toEqual({});
    learnNumberFix(50, 15);
    expect(learnedNumbers().fixes).toEqual({ 50: 15 });
    const r = p("50 Liegestütze", DE, learnedNumbers());
    expect(amounts(r)).toEqual({ push: 15 });
    expect(r.heard).toEqual([{ key: "push", day: 3, said: 50, fixed: true, conv: false }]);
  });
  test("anders korrigiert = neu zählen, zurück aufs Gehörte = vergessen", () => {
    learnNumberFix(50, 15); learnNumberFix(50, 15);
    learnNumberFix(50, 16);
    expect(learnedNumbers().fixes).toEqual({});
    learnNumberFix(50, 16);
    expect(learnedNumbers().fixes).toEqual({ 50: 16 });
    forgetNumberFix(50);
    expect(learnedNumbers().fixes).toEqual({});
  });
  test("gehörte Zahl je Eintrag (mit Einheiten-Umrechnung nicht lernen)", () => {
    const r = p("20 Liegestütze und 500 m gelaufen");
    expect(r.heard).toEqual([
      { key: "push", day: 3, said: 20, fixed: false, conv: false },
      { key: "lauf", day: 3, said: 500, fixed: false, conv: true },
    ]);
  });
  test("typische Wort-Verhörer vor einer Übung", () => {
    expect(amounts(p("for push-ups", EN))).toEqual({ pu: 4 });
    expect(amounts(p("I went to the gym", EN))).toEqual({});
  });
  test("unbekanntes Wort vor der Übung -> „Wie viele?“, nach zweimal gelernt", () => {
    const r = p("zwanzisch Klimmzüge");
    expect(r.items).toEqual([]);
    expect(r.ambiguous).toHaveLength(1);
    expect(r.ambiguous[0]).toMatchObject({ needNumber: true, word: "zwanzisch", candidates: ["pull"] });
    expect(resolveAmbiguous({ ...r.ambiguous[0], amount: 20 }, DE[2])).toEqual([{ key: "pull", amount: 20, day: 3, mode: "add" }]);
    learnNumberWord("zwanzisch", 20);
    learnNumberWord("zwanzisch", 20);
    expect(learnedNumbers().words).toEqual({ zwanzisch: 20 });
    expect(amounts(p("zwanzisch Klimmzüge", DE, learnedNumbers()))).toEqual({ pull: 20 });
  });
  test("ohne fremdes Wort keine Nachfrage", () => {
    expect(p("ich habe heute Klimmzüge gemacht").ambiguous).toEqual([]);
  });
});

// Deans Live-Test 2026-12-06: „bin 10 km gelaufen“ … „ne, bin doch nur 3 gelaufen“ ergab 13 km
describe("Korrektur ersetzt statt addiert (Deans Live-Test)", () => {
  const RUN = [{ key: "lauf", name: "Lauf", unit: "km" }, { key: "push", name: "Liegestütze", unit: "" }];
  const RUN_EN = [{ key: "run", name: "Running", unit: "km" }, { key: "pu", name: "Push-ups", unit: "" }];
  const RUN_ES = [{ key: "co", name: "Correr", unit: "km" }];
  const RUN_FR = [{ key: "cr", name: "Course", unit: "km" }];
  test.each([
    ["bin 10 km gelaufen", "ne, bin doch nur 3 gelaufen", RUN, { lauf: 3 }],
    ["bin 10 km gelaufen", "ne bin nur 3 gelaufen", RUN, { lauf: 3 }],          // „doch“ fällt als Füllwort weg
    ["bin 10 km gelaufen", "nee, nur 3", RUN, { lauf: 3 }],
    ["bin 10 km gelaufen", "doch nur 3 km", RUN, { lauf: 3 }],
    ["bin 10 km gelaufen", "nicht 10 sondern 3", RUN, { lauf: 3 }],
    ["bin 10 km gelaufen", "ich hab mich vertan, 3 km", RUN, { lauf: 3 }],
    ["bin 10 km gelaufen", "stimmt nicht, 3", RUN, { lauf: 3 }],
    ["20 Liegestütze", "upps, nur 12 Liegestütze", RUN, { push: 12 }],
    ["I ran 10 km", "no wait, only 3", RUN_EN, { run: 3 }],
    ["I ran 10 km", "my bad, just 3 km", RUN_EN, { run: 3 }],
    ["20 push-ups", "not 20 but 15", RUN_EN, { pu: 15 }],
    ["corrí 10 km", "no, solo 3", RUN_ES, { co: 3 }],
    ["corrí 10 km", "me equivoqué, 3 km", RUN_ES, { co: 3 }],
    ["j'ai couru 10 km", "non, seulement 3", RUN_FR, { cr: 3 }],
    ["j'ai couru 10 km", "je me suis trompé, 3 km", RUN_FR, { cr: 3 }],
  ])("„%s“ + „%s“ im selben Durchgang", (first, second, ex, want) => {
    expect(amounts(p(appendSpeech(first, second), ex))).toEqual(want);
  });

  test("schon eingetragen: nur der Unterschied (−7 km), angezeigt als korrigiert auf 3", () => {
    const d = correctionDiff("bin 10 km gelaufen", "ne bin nur 3 gelaufen", RUN, 3, {}, NONE);
    expect(d.items).toEqual([{ key: "lauf", amount: -7, day: 3, mode: "add", fix: true, to: 3 }]);
    expect(d.all).toEqual([{ key: "lauf", amount: 3, day: 3, mode: "add" }]);
  });
  test("Übung gewechselt: alte zurücknehmen, neue dazu", () => {
    const d = correctionDiff("20 Liegestütze", "nein, 10 km gelaufen", RUN, 3, {}, NONE);
    expect(d.items).toEqual(expect.arrayContaining([
      { key: "lauf", amount: 10, day: 3, mode: "add", fix: true, to: 10 },
      { key: "push", amount: -20, day: 3, mode: "add", fix: true, to: 0 },
    ]));
  });
  test("ohne Korrektur: kein Unterschied, ganz normal dazuzählen", () => {
    expect(correctionDiff("bin 10 km gelaufen", "und 20 Liegestütze", RUN, 3, {}, NONE)).toBeNull();
    expect(correctionDiff("bin 10 km gelaufen", "nochmal 3 km", RUN, 3, {}, NONE)).toBeNull();
    expect(correctionDiff("20 Liegestütze", "nur 30 Minuten Pause", RUN, 3, {}, NONE)).toBeNull();
  });
  test("„nur“ mit anderer Übung oder anderer Einheit ist keine Korrektur", () => {
    expect(amounts(p("20 Liegestütze und nur 10 km gelaufen", RUN))).toEqual({ push: 20, lauf: 10 });
    expect(amounts(p("10 km gelaufen und dann ne halbe Stunde Plank", DE))).toEqual({ lauf: 10, plank: 1800 });
  });
  test("Tagesstand: der neue Wert gilt", () => {
    const d = correctionDiff("heute 10 km gelaufen", "ne, nur 3", RUN, 3, {}, NONE);
    expect(d.items).toEqual([{ key: "lauf", amount: 3, day: 3, mode: "day" }]);
  });
});

describe("Anzeige: ganzer erkannter Text", () => {
  test("offene Stücke werden zusammengesetzt", () => {
    expect(joinInterim([["zehn"], ["km gelaufen", "kilometer gelaufen"]])).toEqual(["zehn km gelaufen", "zehn kilometer gelaufen"]);
  });
  test("fertige Sätze + laufendes Zwischenergebnis", () => {
    const line = heardLine();
    expect(line.push("10 km gelaufen", true)).toBe("10 km gelaufen");
    expect(line.push("ne", false)).toBe("10 km gelaufen ne");
    expect(line.push("ne bin nur", false)).toBe("10 km gelaufen ne bin nur");
    expect(line.push("ne bin nur 3 gelaufen", true)).toBe("10 km gelaufen ne bin nur 3 gelaufen");
    line.reset();
    expect(line.push("hallo", false)).toBe("hallo");
  });
});

// Deans Handy-Test 2026-12-06 (2): eingetragen, Mikro an, Korrektur kam in mehreren Stücken an
describe("Korrektursatz in mehreren Stücken nach dem Eintragen", () => {
  const RUN = [{ key: "lauf", name: "Lauf", unit: "km" }, { key: "push", name: "Liegestütze", unit: "" }];
  const pieces = (list, gapAfter = []) => list.reduce((b, c, i) => appendSpeech(b, c, gapAfter.includes(i - 1)), "");
  test.each([
    [["ne,", "bin doch nur 3 gelaufen"]],              // Chrome: zwei Endergebnisse ohne Pause
    [["nein", "3 km"]],
    [["nein ich meinte", "nur", "3"]],
    [["ne bin doch", "nur 3 gelaufen"]],
  ])("Stücke %j -> korrigiert auf 3", (list) => {
    const d = correctionDiff("bin 10 km gelaufen", pieces(list), RUN, 3, {}, NONE);
    expect(d.items).toEqual([{ key: "lauf", amount: -7, day: 3, mode: "add", fix: true, to: 3 }]);
  });
  test("Groq: Pause mitten in der Korrektur („nein … | 3 km“)", () => {
    const d = correctionDiff("bin 10 km gelaufen", pieces(["nein", "3 km"], [0]), RUN, 3, {}, NONE);
    expect(d.items).toEqual([{ key: "lauf", amount: -7, day: 3, mode: "add", fix: true, to: 3 }]);
  });
  test("Stücke ohne Pause sind ein Satz, mit Pause zwei", () => {
    expect(appendSpeech("ne", "bin nur 3 gelaufen")).toBe("ne bin nur 3 gelaufen");
    expect(appendSpeech("ne", "bin nur 3 gelaufen", true)).toBe("ne | bin nur 3 gelaufen");
  });
});

// Deans Handy-Test 2026-12-06 (3): „habe heute 3 Sprint gemacht“ -> nur 1
describe("„3 Sprint“", () => {
  test("eigene Übung „Sprints“ (Mehrzahl) gewinnt vor der Art Laufen", () => {
    const L = [{ key: "lauf", name: "Lauf", unit: "km" }, { key: "sp", name: "Sprints", unit: "" }];
    expect(amounts(p("habe heute 3 Sprint gemacht", L))).toEqual({ sp: 3 });
    expect(amounts(p("habe heute 3 Sprints gemacht", [{ key: "lauf", name: "Lauf", unit: "km" }, { key: "sp", name: "Sprint", unit: "" }]))).toEqual({ sp: 3 });
  });
  test("Aktivität „Sprint“: Tag erledigt, die gesagte Zahl geht mit (für die Rückmeldung)", () => {
    const A = [{ key: "sp", name: "Sprint", unit: "×", type: "activity" }];
    expect(p("habe heute 3 Sprint gemacht", A).items).toEqual([{ key: "sp", amount: 1, day: 3, mode: "add", said: 3 }]);
    expect(p("heute Sprint gemacht", A).items).toEqual([{ key: "sp", amount: 1, day: 3, mode: "add" }]);
  });
  test("ohne eigene Sprint-Übung: Lauf in km wie bisher", () => {
    expect(amounts(p("habe heute 3 Sprint gemacht", [{ key: "lauf", name: "Lauf", unit: "km" }]))).toEqual({ lauf: 3 });
  });
});

// Deans Handy-Test 2026-12-06 (4): „ah ne, es waren doch nur 3“ -> nur die 3 kam an
describe("„ah ne, es waren doch nur 3“ nach dem Eintragen", () => {
  const RUN = [{ key: "lauf", name: "Lauf", unit: "km" }, { key: "push", name: "Liegestütze", unit: "" }, { key: "gym", name: "Gym", unit: "×", type: "activity" }];
  const fix3 = [{ key: "lauf", amount: -7, day: 3, mode: "add", fix: true, to: 3 }];
  const d = (chunk, prev = "bin 10 km gelaufen") => correctionDiff(prev, chunk, RUN, 3, {}, NONE);
  test.each([
    cleanSpeech("ah ne es waren doch nur 3"),                                  // ein Stück, Füllwörter raus
    appendSpeech(cleanSpeech("ah ne, es waren doch nur"), cleanSpeech("3")),  // Chrome: zwei Endergebnisse
    appendSpeech(cleanSpeech("ah ne, es waren doch nur"), "drei", true),      // Groq: Pause vor der Zahl
    "3",                                                                       // nur die Zahl kam an
    "drei",
    "es waren 3",
    "it was 3", "eran 3", "c'était 3",
  ])("„%s“ -> korrigiert auf 3", (chunk) => {
    expect(d(chunk).items).toEqual(fix3);
  });
  test("nackte Zahl bei mehreren Übungen: nachfragen, welche korrigiert wird", () => {
    const r = d("3", "20 Liegestütze und 10 km gelaufen");
    expect(r.items).toEqual([]);
    expect(r.ambiguous[0]).toMatchObject({ candidates: ["push", "lauf"], amount: 3, replace: { push: 20, lauf: 10 } });
  });
  test("keine Korrektur: andere Übung, Einheit, Tag, langer Satz oder nach einer Aktivität", () => {
    expect(d("3 Liegestütze")).toBeNull();
    expect(d("3 Minuten")).toBeNull();
    expect(d("gestern 3")).toBeNull();
    expect(d("3", "heute war ich im Gym")).toBeNull();
  });
});
