// Posenblatt der RepNinja-Puppe als statische HTML-Seite (node promo/repninja/make_sheet.mjs)
import { writeFileSync } from "node:fs";
import { drawPuppet, POSES } from "./puppet.js";

const W = 1800, H = 1100, R = 52;
const names = [["stand", "STEHEN"], ["crossed", "ARME VERSCHRÄNKT"], ["flex", "BIZEPS"], ["hips", "HÄNDE IN DIE HÜFTE"], ["victory", "JUBELN"], ["sideStand", "SEITE"]];
let svg = "";
names.forEach(([k, label], i) => {
  const cx = 150 + i * 300, hipY = 520;
  svg += drawPuppet(POSES[k], { R, origin: [cx, hipY] });
  svg += `<text x="${cx}" y="${hipY + 4.4 * R}" fill="#CCFF00" font-family="Arial" font-weight="700" font-size="22" letter-spacing="3" text-anchor="middle">${label}</text>`;
});
// Mimik
const faces = [["angry", "BÖSE"], ["happy", "FROH"], ["closed", "ZU"], ["surprised", "ÜBERRASCHT"], ["tired", "MÜDE"]];
faces.forEach(([e, label], i) => {
  const cx = 300 + i * 300, hipY = 1180;
  svg += drawPuppet({ eyes: e, sweat: e === "tired" }, { R: 70, origin: [cx, hipY] }).replace('<g class="repninja">', `<g class="repninja" clip-path="url(#top)">`);
  svg += `<text x="${cx}" y="1075" fill="#888" font-family="Arial" font-weight="700" font-size="20" letter-spacing="3" text-anchor="middle">${label}</text>`;
});
const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#0B0B0B}</style></head><body>
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
<defs><clipPath id="top"><rect x="0" y="770" width="${W}" height="290"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="#0B0B0B"/>
<line x1="0" y1="760" x2="${W}" y2="760" stroke="#222" stroke-width="2"/>
${svg}
</svg></body></html>`;
writeFileSync(new URL("./sheet.html", import.meta.url), html);
console.log("ok");
