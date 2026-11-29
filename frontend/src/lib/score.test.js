import { crewRecords } from "./score";
import { crewScore, crewTable } from "./score";

const u = (name, completed, current) => ({ user_id: name, name, streak: { completed_weeks: completed, current } });

test("10 Punkte je geschaffter Woche + 2 je Woche laufender Streak", () => {
  expect(crewScore(u("a", [1, 2, 3, 5, 6], 2))).toEqual({ weeks: 5, streak: 2, points: 54 });
  expect(crewScore({})).toEqual({ weeks: 0, streak: 0, points: 0 });
});

test("Tabelle: Punkte, dann Streak, dann Name", () => {
  const rows = crewTable([u("Mia", [1, 2], 0), u("Leo", [1], 1), u("Anton", [1], 1), u("Dean", [1, 2, 3], 3)]);
  expect(rows.map((r) => r.user.name)).toEqual(["Dean", "Mia", "Anton", "Leo"]);
});

describe("crewRecords", () => {
  test("Kategorien sortiert, Quote nur mit abgeschlossenen Wochen", () => {
    const u = (name, best, current, done, failed) => ({ user_id: name, name, streak: { best, current, completed_weeks: Array(done).fill(1), failed_weeks: failed } });
    const r = Object.fromEntries(crewRecords([u("a", 2, 0, 3, 1), u("b", 5, 5, 5, 0), u("c", 0, 0, 0, 0)]).map((x) => [x.id, x.rows]));
    expect(r.best.map((x) => x.user.name)).toEqual(["b", "a", "c"]);
    expect(r.failed[0]).toMatchObject({ value: 1 });
    expect(r.rate.map((x) => [x.user.name, x.value])).toEqual([["b", 100], ["a", 75]]);
  });
});
