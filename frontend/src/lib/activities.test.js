import { activityStats } from "./activities";

describe("activityStats", () => {
  test("Top-Tage, Wochen geschafft und Serie", () => {
    const r = activityStats({
      by_weekday: [3, 0, 1, 0, 3, 0, 0],
      history: [
        { week: 1, goal: 2, value: 2, status: "completed" },
        { week: 2, goal: 2, value: 1, status: "missed" },
        { week: 3, goal: 2, value: 0, status: "paused" },
        { week: 4, goal: 2, value: 2, status: "completed" },
        { week: 5, goal: 2, value: 1, status: "current" },
      ],
    });
    expect(r.total).toBe(7);
    expect(r.topDays).toEqual([0, 4]);
    expect([r.weeksMet, r.weeksPast, r.streak]).toEqual([2, 3, 1]);
  });
  test("ohne Daten", () => {
    expect(activityStats({})).toMatchObject({ total: 0, topDays: [], streak: 0 });
  });
});
