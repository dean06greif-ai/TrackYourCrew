import { weekRows, weekText } from "./weekShare";

const me = {
  user_id: "private-id", handle: "SECRET", name: "Private", invite: { code: "private-code" },
  exercises: [{ key: "a", name: "Lauf", unit: "km", goal: 5 }, { key: "b", name: "Plank", unit: "s", goal: 60 },
    { key: "c", name: "Gym", unit: "×", type: "activity", goal: 3 }],
  values: { a: 2.5, b: 90, c: 2, hidden: 30 }
};

it("only exports selected results, no account fields or invite link", () => {
  const rows = weekRows(me, "de-DE");
  expect(weekText("Meine Woche 2", rows.slice(0, 1))).toBe("Meine Woche 2\nLauf · 2,5 km\nhttps://weekup.fit");
  expect(rows.map(r => r.value)).toEqual(["2,5 km", "1:30 min", "2 ×"]);
  expect(rows.map(r => r.progress)).toEqual([0.5, 1, 2/3]);
});
it("omits empty and invalid entries", () => {
  expect(weekRows({ ...me, values: { a: 0, b: -1, c: NaN } }, "en-GB")).toEqual([]);
  expect(weekRows(null, "en-GB")).toEqual([]);
});
