// Split-Tage als Aktivitäten erkennen, Übungen bleiben Übungen (Dean 2026-11-30)
import { detectExerciseKind, iconForExercise } from "./exercises";
import { ICON_KEYS } from "../components/ExerciseIcon";

describe("Split-Tage", () => {
  test.each([
    ["Push", "pushday"], ["Push Day", "pushday"], ["Pushday", "pushday"], ["Push-Tag", "pushday"],
    ["Pull", "pullday"], ["Pull Day", "pullday"],
    ["Leg", "legday"], ["Leg Day", "legday"], ["Legs", "legday"], ["Beine", "legday"], ["Beintag", "legday"],
    ["Upper", "upper"], ["Upper Body", "upper"], ["Oberkörper", "upper"],
    ["Lower", "lower"], ["Unterkörper", "lower"], ["Lower Body", "lower"],
    ["Ganzkörper", "fullbody"], ["Full Body", "fullbody"],
  ])("%s -> %s", (name, kind) => expect(detectExerciseKind(name)).toBe(kind));

  test.each([
    ["Push-ups", "liege"], ["Pushups", "liege"], ["Liegestütze", "liege"],
    ["Pull-ups", "klimm"], ["Klimmzüge", "klimm"], ["Kniebeugen", "squat"],
  ])("Übung bleibt Übung: %s -> %s", (name, kind) => expect(detectExerciseKind(name)).toBe(kind));

  test("jedes Split-Icon gibt es", () => {
    for (const n of ["Push Day", "Pull Day", "Leg Day", "Oberkörper", "Unterkörper", "Ganzkörper"]) {
      expect(ICON_KEYS).toContain(iconForExercise(n));
    }
  });
});
