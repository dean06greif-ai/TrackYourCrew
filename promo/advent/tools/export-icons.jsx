// Exportiert die Übungs-Icons der Website (frontend/src/components/ExerciseIcon.jsx) als SVG-Dateien,
// damit die Advent-Videos genau dieselben Figuren zeigen. Aufruf: node promo/advent/tools/export-icons.mjs
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import ExerciseIcon, { ICON_KEYS } from "../../../frontend/src/components/ExerciseIcon.jsx";

const out = process.argv[2];
process.env.NODE_ENV = "production";
for (const k of ICON_KEYS) {
  const html = renderToStaticMarkup(<ExerciseIcon icon={k} size={256} />);
  const svg = html.replace(/^<span[^>]*>/, "").replace(/<\/span>$/, "");
  fs.writeFileSync(`${out}/${k}.svg`, svg);
}
console.log(ICON_KEYS.length, "Icons");
