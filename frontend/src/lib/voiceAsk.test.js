// Nachfragen nur bei wirklicher Unsicherheit + Lernen (Dean 2026-11-29)
import { parseVoiceLog, resolveAmbiguous } from "./voiceLog";

const L = [
  { key: "lauf", name: "Lauf", unit: "km" },
  { key: "push", name: "Liegestütze", unit: "" },
  { key: "pull", name: "Klimmzüge", unit: "" },
  { key: "lat", name: "Latzüge", unit: "" },
  { key: "rad", name: "Radfahren", unit: "km" },
];
const p = (say, list = L, aliases = {}) => parseVoiceLog(say, list, 2, aliases);

describe("fragt nur, wenn wirklich unklar", () => {
  test("Teilwort passt zu zwei Übungen", () => {
    const r = p("ich habe 10 Züge gemacht");
    expect(r.items).toEqual([]);
    expect(r.ambiguous).toHaveLength(1);
    expect(r.ambiguous[0].candidates.sort()).toEqual(["lat", "pull"]);
    expect([r.ambiguous[0].label, r.ambiguous[0].phrase]).toEqual(["Züge", "zuge"]);
    expect(resolveAmbiguous(r.ambiguous[0], L[2])).toEqual([{ key: "pull", amount: 10, day: 2, mode: "add" }]);
  });

  test("nur Einheit, zwei Strecken-Übungen; Umrechnung nach der Wahl", () => {
    const r = p("heute 5 km");
    expect(r.ambiguous[0].candidates.sort()).toEqual(["lauf", "rad"]);
    expect(resolveAmbiguous(r.ambiguous[0], L[4])).toEqual([{ key: "rad", amount: 5, day: 2, mode: "day" }]);
  });

  test.each([
    "20 Liegestütze",
    "200 Klimmzüge",
    "5 km gelaufen",
    "ich habe 20 Klim Züge gemacht",
  ])("eindeutig -> keine Nachfrage: %s", (say) => {
    const r = p(say);
    expect(r.ambiguous).toEqual([]);
    expect(r.items).toHaveLength(1);
  });

  test.each([
    "ich bin 20 Jahre alt",
    "10 Handstand Liegestütze",
    "5 mal Übung 9",
    "Liegestütze",
    "20",
  ])("Unsinn oder ohne Kandidaten -> nichts fragen: %s", (say) => {
    expect(p(say).ambiguous).toEqual([]);
  });
});

describe("gelernte Begriffe", () => {
  test("gelernter Begriff zählt als die Übung, ohne Nachfrage", () => {
    const r = p("10 Züge", L, { zuge: "lat" });
    expect(r.ambiguous).toEqual([]);
    expect(r.items.map((i) => i.key)).toEqual(["lat"]);
  });

  test("gelernte Übung gelöscht -> wieder fragen", () => {
    expect(p("10 Züge", L, { zuge: "weg" }).ambiguous).toHaveLength(1);
  });
});
