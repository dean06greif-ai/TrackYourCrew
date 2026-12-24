import { exerciseLabel } from "./exercises";
import { formatAmount } from "./amount";

export function weekRows(me, locale) {
  return (me?.exercises || []).flatMap(ex => {
    const value = Number(me.values?.[ex.key]);
    if (!Number.isFinite(value) || value <= 0) return [];
    return [{
      key: ex.key, label: exerciseLabel(ex), color: ex.color || "#CCFF00",
      value: formatAmount(value, ex.unit, locale),
      progress: ex.goal > 0 ? Math.min(value / ex.goal, 1) : 0,
    }];
  });
}

export function weekText(title, rows) {
  return [title, ...rows.map(r => r.label + " · " + r.value), "https://weekup.fit"].join("\n");
}

// The preview and exported file come from the same pixels. No profile or invite data.
export function paintWeek(canvas, title, rows, prompt) {
  const c = canvas.getContext("2d");
  const lime = "#CCFF00";
  function label(text, x, y, size, width, color, right = false, body = false) {
    c.fillStyle = color;
    c.textAlign = right ? "right" : "left";
    c.font = body ? "800 " + size + "px Manrope, sans-serif" : size + "px Anton, sans-serif";
    c.fillText(text, x, y, width);
  }
  c.fillStyle = "#0A0A0A";
  c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = lime;
  c.fillRect(72, 72, 66, 12);
  label("Week", 72, 168, 68, 250, "white");
  label("Up", 72 + c.measureText("Week").width, 168, 68, 120, lime);
  label(title.toUpperCase(), 72, 310, 116, 936, "white");
  const step = 765 / rows.length;
  rows.forEach((r, i) => {
    const y = 344 + i * step + step * 0.65;
    if (rows.length <= 3) {
      const size = Math.min(236, step * 0.42);
      label(r.label, 72, y - size - 10, 48, 936, "#EEEEEE", false, true);
      label(r.value, 72, y + 8, size, 936, r.color);
    } else {
      label(r.label, 72, y, 44, 500, "#EEEEEE", false, true);
      label(r.value, 1008, y, Math.min(92, step * 0.52), 398, r.color, true);
    }
    c.fillStyle = "#292929";
    c.fillRect(72, y + 26, 936, 10);
    c.fillStyle = r.color;
    c.fillRect(72, y + 26, 936 * r.progress, 10);
  });
  label(prompt, 72, 1196, 40, 936, "#EEEEEE", false, true);
  label("weekup.fit", 72, 1272, 55, 420, lime, false, true);
  c.fillStyle = lime;
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    const x = 746 + 42 * i;
    c.moveTo(x, 1280); c.lineTo(x + 32, 1216); c.lineTo(x + 58, 1216); c.lineTo(x + 26, 1280);
    c.fill();
  }
}
