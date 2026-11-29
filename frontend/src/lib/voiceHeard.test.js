// Eingedeutschte englische Wörter (Dean 2026-11-29: deutsch eingestellt, Aktivitäten „Push“, „Pull“, „Leg“)
import { parseVoiceLog, fixHeardNames, pickTranscript } from "./voiceLog";

const L = [
  { key: "liege", name: "Liegestütze", unit: "" },
  { key: "klimm", name: "Klimmzüge", unit: "" },
  { key: "hspu", name: "HSPU", unit: "" },
  { key: "push", name: "Push", unit: "×", type: "activity" },
  { key: "pull", name: "Pull", unit: "×", type: "activity" },
  { key: "leg", name: "Leg", unit: "×", type: "activity" },
];
const keys = (say) => parseVoiceLog(say, L, 2, {}).items.map((i) => i.key);

describe("Verhörer bei einteiligen Namen", () => {
  test.each([
    ["heute Pull Training gemacht", "pull"],
    ["heute Pool Training", "pull"],
    ["ich hatte Paul Training", "pull"],
    ["Puhl Training", "pull"],
    ["heute Pultraining", "pull"],
    ["heute Leg Day", "leg"],
    ["heute Lack Day", "leg"],
    ["Leck Tag gehabt", "leg"],
    ["ich hatte lag day", "leg"],
    ["heute Legday", "leg"],
    ["Pusch Day", "push"],
    ["Push Tag", "push"],
    ["Busch Training", "push"],
    ["heute Push Workout", "push"],
    ["heute war ich bei Pull", "pull"],
  ])("%s", (say, key) => expect(keys(say)).toEqual([key]));

  test("mehrere Tage und mehrere auf einmal", () => {
    expect(parseVoiceLog("Montag Pool Training und Dienstag Lack Day", L, 2, {}).items.map((i) => [i.key, i.day])).toEqual([["pull", 0], ["leg", 1]]);
  });

  test.each([
    "ich lag im Bett",
    "wir waren am Pool",
    "Paul ist da",
    "heute ist ein schöner Tag",
    "der Busch",
  ])("normale Wörter bleiben: %s", (say) => {
    expect(fixHeardNames(say, L)).toBe(say);
  });

  test("Zahl mit Übung bleibt Übung", () => {
    expect(keys("habe 10 Klimmzüge gemacht")).toEqual(["klimm"]);
    expect(keys("20 Liegestütze")).toEqual(["liege"]);
  });

  test("Namen mit Training/Day sind austauschbar", () => {
    const list = [{ key: "pd", name: "Pull Day", unit: "×", type: "activity" }];
    expect(parseVoiceLog("heute Pool Training", list, 2, {}).items.map((i) => i.key)).toEqual(["pd"]);
  });
});

describe("Vorschläge des Browsers", () => {
  test("der zuordenbare Vorschlag gewinnt", () => {
    expect(pickTranscript(["heute Bürotraining", "heute Pull Training"], L)).toBe("heute Pull Training");
  });
  test("ohne Vorteil bleibt der erste", () => {
    expect(pickTranscript(["20 Liegestütze", "30 Liegestütze"], L)).toBe("20 Liegestütze");
    expect(pickTranscript(["hallo", "halo"], L)).toBe("hallo");
    expect(pickTranscript([], L)).toBe("");
  });
});
