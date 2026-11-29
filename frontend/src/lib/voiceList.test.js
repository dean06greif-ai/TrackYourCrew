// Aufzählungen (Dean 2026-11-29)
import { parseVoiceLog } from "./voiceLog";

const L = [
  { key: "liege", name: "Liegestütze", unit: "" },
  { key: "klimm", name: "Klimmzüge", unit: "" },
  { key: "hspu", name: "HSPU", unit: "" },
  { key: "lauf", name: "Lauf", unit: "km" },
  { key: "push", name: "Push", unit: "×", type: "activity" },
  { key: "pull", name: "Pull", unit: "×", type: "activity" },
  { key: "leg", name: "Leg", unit: "×", type: "activity" },
];
const r = (say) => parseVoiceLog(say, L, 6, {}).items.map((i) => `${i.key}:${i.amount}`).sort();

describe("Aufzählungen", () => {
  test.each([
    ["Ich hatte heute einen Push Pool und Black Day", ["leg:1", "pull:1", "push:1"]],
    ["heute Push Pull und Leg Day", ["leg:1", "pull:1", "push:1"]],
    ["heute Push, Pull, Leg", ["leg:1", "pull:1", "push:1"]],
    ["habe heute 10 Klimmzüge, Liegestütze und HSPU gemacht", ["hspu:10", "klimm:10", "liege:10"]],
    ["habe heute 10 Klimmzüge und Liegestütze gemacht", ["klimm:10", "liege:10"]],
    ["Klimmzüge und Liegestütze je 15", ["klimm:15", "liege:15"]],
    ["10 Klimmzüge Liegestütze", ["klimm:10", "liege:10"]],
    ["10 Klimmzüge und 20 Liegestütze", ["klimm:10", "liege:20"]],
    ["10 Klimmzüge, 20 Liegestütze und HSPU", ["hspu:20", "klimm:10", "liege:20"]],
    ["heute 30 Liegestütze und Pull Day", ["liege:30", "pull:1"]],
    ["10 Klimmzüge, 20 Liegestütze, 5 HSPU", ["hspu:5", "klimm:10", "liege:20"]],
    ["Liegestütze 20, Klimmzüge 10", ["klimm:10", "liege:20"]],
    ["Lauf 5 km Liegestütze 30", ["lauf:5", "liege:30"]],
    ["5 km Lauf in 30 Minuten", ["lauf:5"]],
  ])("%s", (say, want) => expect(r(say)).toEqual(want));

  test("Wiederholungen werden nicht auf Kilometer übertragen", () => {
    expect(r("10 Klimmzüge und Lauf")).toEqual(["klimm:10"]);
  });

  test("der Tag vor der Aufzählung gilt für alle", () => {
    const items = parseVoiceLog("gestern 10 Klimmzüge, 20 Liegestütze", L, 6, {}).items;
    expect(items.map((i) => `${i.key}:${i.amount}:${i.day}`)).toEqual(["klimm:10:5", "liege:20:5"]);
  });

  test("Namen ohne jede Zahl tragen nichts ein", () => {
    expect(r("Klimmzüge und Liegestütze")).toEqual([]);
  });
});
