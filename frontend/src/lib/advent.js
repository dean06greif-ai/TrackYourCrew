// Fitness-Adventskalender (Dean 2026-12-01): gleiche Anordnung und Farben wie in den Advent-Videos
// (promo/advent/make_day.py, LAYOUT/LOOK_FIXED). Aufgaben und Stand kommen vom Server (GET /advent).

// Tag -> [Spalte, Zeile, Breite, Höhe] im Raster 6 x 7
export const ADVENT_LAYOUT = {
  7: [0, 0, 1, 1], 12: [1, 0, 2, 1], 2: [3, 0, 1, 1], 19: [4, 0, 2, 2],
  8: [0, 1, 1, 1], 24: [1, 1, 2, 3], 5: [3, 1, 1, 1],
  9: [0, 2, 1, 1], 14: [3, 2, 1, 1], 18: [4, 2, 2, 1],
  22: [0, 3, 1, 2], 15: [3, 3, 1, 1], 3: [4, 3, 1, 1], 13: [5, 3, 1, 2],
  17: [1, 4, 2, 2], 4: [3, 4, 1, 1], 1: [4, 4, 1, 1],
  11: [0, 5, 1, 1], 16: [3, 5, 1, 1], 23: [4, 5, 2, 1],
  6: [0, 6, 1, 1], 21: [1, 6, 1, 1], 20: [2, 6, 2, 1], 10: [4, 6, 2, 1],
};
export const ADVENT_ARCH = new Set([22, 13, 24]);

const COLORS = ["red", "green", "cream"];
const PATTERNS = ["ribbon", "stripes", "dots", "snow", "plain"];
const LOOK_FIXED = { 1: ["red", "dots"], 4: ["green", "snow"], 14: ["cream", "snow"], 15: ["green", "ribbon"], 8: ["red", "stripes"], 11: ["green", "plain"], 7: ["green", "dots"] };

export function doorLook(n) {
  if (LOOK_FIXED[n]) return LOOK_FIXED[n];
  const [c, r] = ADVENT_LAYOUT[n];
  return [COLORS[(c + r * 2 + n) % 3], PATTERNS[(n * 7) % 5]];
}

// Teil der Aufgabe -> Icon der Website
export const ADVENT_ICONS = {
  pushups: "pushup", pullups: "pullup", squats: "squat", situps: "situp", run: "run", gym: "gym", burpees: "fullbody",
  lunges: "lower", plank: "plank", bike: "bike", swim: "swim", jumprope: "jump", pushday: "pushday",
};

// Schnell-Knöpfe zum Eintragen je Einheit
export function quickSteps(unit) {
  if (unit === "km") return [1, 2.5, 5];
  if (unit === "m") return [50, 100, 250];
  if (unit === "min") return [0.5, 1, 2];
  return [5, 10, 20];
}

// Menge anzeigen: Zeit als m:ss, sonst Zahl + Einheit
export function formatAdvent(value, unit) {
  const v = Number(value) || 0;
  if (unit === "min") {
    const m = Math.floor(v);
    const s = Math.round((v - m) * 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  }
  const n = Number.isInteger(v) ? String(v) : v.toFixed(1);
  return unit && unit !== "x" ? `${n} ${unit}` : n;
}

export const isAdventSeason = (d = new Date()) => d.getMonth() === 11;

// Letzter Stand vom Server (das Geschenk lädt ihn schon), damit das Fenster sofort in voller Höhe aufgeht
export const adventCache = { data: null };
