import { challengeCandidates } from "./challengeMatch";

const mine = [
  { key: "a", name: "Liegestütze", icon: "pushup", unit: "" },
  { key: "b", name: "Klimmzüge", icon: "pullup", unit: "" },
  { key: "c", name: "Lauf", icon: "run", unit: "km" },
  { key: "d", name: "Gym", icon: "gym", unit: "×", type: "activity" },
];

describe("Herausforderung: passende eigene Übung", () => {
  test("gleiche Übung vorhanden -> nur diese", () => {
    expect(challengeCandidates(mine, { icon: "pushup", unit: "" }).map((e) => e.key)).toEqual(["a"]);
  });
  test("keine gleiche Übung -> alles mit gleicher Einheit (ohne Aktivitäten)", () => {
    expect(challengeCandidates(mine, { icon: "squat", unit: "" }).map((e) => e.key)).toEqual(["a", "b"]);
  });
  test("ohne Herausforderung nichts", () => {
    expect(challengeCandidates(mine, null)).toEqual([]);
  });
});
