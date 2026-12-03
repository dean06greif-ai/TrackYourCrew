// RepNinja-Puppe (Dean 2026-12-03): Figur als Vektor im Code, Pose = Gelenkwinkel.
// Läuft im Browser und in HyperFrames (reines JS, gibt SVG-Text zurück).
//
// Winkel in Grad, dir(0) zeigt nach unten, dir(90) nach rechts (Bild), dir(180) nach oben.
// Maße in Kopfradien (R), Ausgabe in Pixeln über opts.R.

export const COLORS = { body: "#F6EEDC", back: "#D9D0BC", line: "#0B0B0B", neon: "#CCFF00", neonDark: "#A6D000" };

// Körpermaße in R (aus Deans Character Sheet abgeleitet: großer Kopf, langer Hals, dicke Glieder)
export const BODY = {
  torso: 2.2, neck: 0.62, shoulder: 0.4, hip: 0.25,
  upperArm: 1.1, foreArm: 1.25, hand: 0.38,
  thigh: 1.5, shin: 1.45, foot: 0.35,
  limb: 0.6, outline: 0.11,
};

const rad = (a) => (a * Math.PI) / 180;
const dir = (a) => [Math.sin(rad(a)), Math.cos(rad(a))];
const add = (p, v, s = 1) => [p[0] + v[0] * s, p[1] + v[1] * s];

// Grundpose: stehen, Arme leicht vom Körper
export const POSE_DEFAULT = {
  x: 0, y: 0, tilt: 0, neck: 0, head: 0,
  armL: [-10, -4], armR: [10, 4], legL: [-7, 5], legR: [7, -5],
  eyes: "angry", front: ["armL", "armR"], view: "front", sweat: false, mark: null,
};

// Skelett ausrechnen (alles in R, Ursprung = Hüfte)
export function skeleton(p) {
  const b = BODY;
  const hip = [p.x, p.y];
  const up = 180 + p.tilt;
  const sh = add(hip, dir(up), b.torso);
  const headC = add(sh, dir(up + p.neck), b.neck + 1);
  const side = p.view === "side" ? 0.12 : b.shoulder; // seitlich liegen die Schultern fast übereinander
  const perp = dir(p.tilt + 90);
  const shL = add(sh, perp, -side), shR = add(sh, perp, side);
  const arm = (s, [a1, a2]) => {
    const e = add(s, dir(p.tilt + a1), b.upperArm);
    return [s, e, add(e, dir(p.tilt + a1 + a2), b.foreArm)];
  };
  const hipSide = p.view === "side" ? 0.08 : b.hip;
  const leg = (h, [l1, l2]) => {
    const k = add(h, dir(l1), b.thigh);
    return [h, k, add(k, dir(l1 + l2), b.shin)];
  };
  return {
    hip, sh, headC,
    armL: arm(shL, p.armL), armR: arm(shR, p.armR),
    legL: leg([hip[0] - hipSide, hip[1]], p.legL), legR: leg([hip[0] + hipSide, hip[1]], p.legR),
  };
}

// ---------- Zeichnen ----------
const f = (n) => Math.round(n * 100) / 100;
const pts = (arr, R, o) => arr.map((q) => `${f(o[0] + q[0] * R)},${f(o[1] + q[1] * R)}`).join(" ");

function limb(chain, R, o, fill, endR) {
  const b = BODY;
  const w = b.limb * R, ol = b.outline * R * 2;
  const end = chain[chain.length - 1];
  const ex = o[0] + end[0] * R, ey = o[1] + end[1] * R;
  return `<g>
  <polyline points="${pts(chain, R, o)}" fill="none" stroke="${COLORS.line}" stroke-width="${f(w + ol)}" stroke-linecap="round" stroke-linejoin="round"/>
  ${endR ? `<circle cx="${f(ex)}" cy="${f(ey)}" r="${f(endR * R + ol / 2)}" fill="${COLORS.line}"/>` : ""}
  <polyline points="${pts(chain, R, o)}" fill="none" stroke="${fill}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"/>
  ${endR ? `<circle cx="${f(ex)}" cy="${f(ey)}" r="${f(endR * R)}" fill="${fill}"/>` : ""}
</g>`;
}

// Augen (Formen aus dem Character Sheet), Koordinaten in R relativ zur Kopfmitte
function eyes(kind, R, cx, cy, view) {
  const L = COLORS.line;
  const one = (sx, mirror) => {
    const m = mirror ? -1 : 1;
    const x = (v) => f(cx + (sx + v * m) * R), y = (v) => f(cy + v * R);
    switch (kind) {
      case "closed":
        return `<path d="M${x(-0.2)} ${y(0.22)} Q${x(0)} ${y(0.32)} ${x(0.2)} ${y(0.22)}" fill="none" stroke="${L}" stroke-width="${f(0.07 * R)}" stroke-linecap="round"/>`;
      case "happy":
        return `<path d="M${x(-0.2)} ${y(0.3)} Q${x(0)} ${y(0.1)} ${x(0.2)} ${y(0.3)}" fill="none" stroke="${L}" stroke-width="${f(0.075 * R)}" stroke-linecap="round"/>`;
      case "surprised":
        return `<ellipse cx="${x(0)}" cy="${y(0.22)}" rx="${f(0.11 * R)}" ry="${f(0.14 * R)}" fill="${L}"/>`;
      case "tired":
        return `<path d="M${x(-0.22)} ${y(0.2)} L${x(0.2)} ${y(0.2)} Q${x(0)} ${y(0.36)} ${x(-0.22)} ${y(0.2)} Z" fill="${L}"/>`;
      default: // angry: oben gerade, zur Mitte abfallend, unten rund
        return `<path d="M${x(-0.24)} ${y(0.1)} L${x(0.2)} ${y(0.24)} Q${x(-0.02)} ${y(0.42)} ${x(-0.2)} ${y(0.28)} Q${x(-0.26)} ${y(0.2)} ${x(-0.24)} ${y(0.1)} Z" fill="${L}"/>`;
    }
  };
  if (view === "side") return one(0.5, false);
  return one(-0.36, false) + one(0.36, true);
}

function headband(R, cx, cy, view, sway) {
  const L = COLORS.line, N = COLORS.neon, ol = f(BODY.outline * R * 1.6);
  const X = (v) => f(cx + v * R), Y = (v) => f(cy + v * R);
  // Enden: in der Vorderansicht rechts neben dem Kopf, seitlich hinten (links). sway bewegt die Spitzen.
  const s = view === "side" ? -1 : 1;
  const kx = view === "side" ? -0.95 : 0.95, ky = -0.22;
  const t1 = [kx + s * 0.95, ky - 0.32 + sway * 0.15], t2 = [kx + s * 0.62, ky + 0.66 + sway * 0.1];
  // Bänder: am Knoten schmal, zur Spitze breiter, Ende gerade abgeschnitten (wie in Deans Vorlage)
  const flag = (tip, w0, w1) => {
    const a = Math.atan2(tip[1] - ky, tip[0] - kx), nx = -Math.sin(a), ny = Math.cos(a);
    return `M${X(kx + nx * w0)} ${Y(ky + ny * w0)} L${X(tip[0] + nx * w1)} ${Y(tip[1] + ny * w1)} L${X(tip[0] - nx * w1)} ${Y(tip[1] - ny * w1)} L${X(kx - nx * w0)} ${Y(ky - ny * w0)} Z`;
  };
  const tails = `<path d="${flag(t2, 0.16, 0.24)}" fill="${COLORS.neonDark}" stroke="${L}" stroke-width="${ol}" stroke-linejoin="round"/>
  <path d="${flag(t1, 0.2, 0.36)}" fill="${N}" stroke="${L}" stroke-width="${ol}" stroke-linejoin="round"/>`;
  // Blitz mittig auf dem oberen Band, schräg wie das Band
  const bx = kx + (t1[0] - kx) * 0.66, by = ky + (t1[1] - ky) * 0.66;
  const ang = (Math.atan2(t1[1] - ky, t1[0] - kx) * 180) / Math.PI + (s < 0 ? 180 : 0);
  const B = [[0.07, -0.27], [-0.13, 0.04], [0.0, 0.04], [-0.07, 0.27], [0.13, -0.05], [0.0, -0.05]];
  const bolt = `<g transform="rotate(${f(ang)} ${X(bx)} ${Y(by)})"><path d="${B.map(([u, v], i) => `${i ? "L" : "M"}${X(bx + u * 0.95)} ${Y(by + v * 0.95)}`).join(" ")} Z" fill="${L}"/></g>`;
  const band = `<path d="M${X(-1.1)} ${Y(-0.5)} Q${X(0)} ${Y(-0.6)} ${X(1.1)} ${Y(-0.5)} L${X(1.1)} ${Y(0.0)} Q${X(0)} ${Y(-0.1)} ${X(-1.1)} ${Y(0.0)} Z" fill="${N}"/>
  <path d="M${X(-1.1)} ${Y(-0.5)} Q${X(0)} ${Y(-0.6)} ${X(1.1)} ${Y(-0.5)} M${X(1.1)} ${Y(0.0)} Q${X(0)} ${Y(-0.1)} ${X(-1.1)} ${Y(0.0)}" fill="none" stroke="${L}" stroke-width="${ol}"/>
  <path d="M${X(-0.6)} ${Y(-0.42)} Q${X(-0.1)} ${Y(-0.52)} ${X(0.4)} ${Y(-0.47)}" fill="none" stroke="#F4FFB8" stroke-width="${f(0.05 * R)}" stroke-linecap="round" opacity=".75"/>`;
  return { tails, band, bolt };
}

// Ganze Figur als SVG-Gruppe. opts: {R: Pixel je Kopfradius, origin: [x,y] Pixel der Hüfte, sway}
export function drawPuppet(pose, opts = {}) {
  const p = { ...POSE_DEFAULT, ...pose };
  const R = opts.R || 40, o = opts.origin || [0, 0], sway = opts.sway || 0;
  const s = skeleton(p);
  const C = COLORS, b = BODY;
  const backFill = p.view === "side" ? C.back : C.body;
  const isFront = (k) => (p.front || []).includes(k);
  const parts = [];
  // hintere Glieder zuerst
  for (const k of ["legL", "legR", "armL", "armR"]) {
    if (!isFront(k) && k.startsWith("leg")) parts.push(limb(s[k], R, o, p.view === "side" && k === "legL" ? backFill : C.body, b.foot));
  }
  for (const k of ["armL", "armR"]) if (!isFront(k)) parts.push(limb(s[k], R, o, p.view === "side" && k === "armL" ? backFill : C.body, b.hand));
  // Rumpf + Hals als ein Strich
  parts.push(limb([s.hip, s.sh, add(s.headC, dir(180 + p.tilt + p.neck), -0.8)], R, o, C.body, 0));
  const hx = o[0] + s.headC[0] * R, hy = o[1] + s.headC[1] * R;
  const hb = headband(R, hx, hy, p.view, sway);
  // Kopf (Stirnband-Enden dahinter)
  parts.push(`<g transform="rotate(${f(-(p.tilt + p.neck + p.head))} ${f(hx)} ${f(hy)})">
  ${hb.tails}${hb.bolt}
  <circle cx="${f(hx)}" cy="${f(hy)}" r="${f(R + b.outline * R)}" fill="${C.line}"/>
  <circle cx="${f(hx)}" cy="${f(hy)}" r="${f(R)}" fill="${C.body}"/>
  <path d="M${f(hx - 0.55 * R)} ${f(hy - 0.62 * R)} Q${f(hx - 0.2 * R)} ${f(hy - 0.86 * R)} ${f(hx + 0.2 * R)} ${f(hy - 0.82 * R)}" fill="none" stroke="#fff" stroke-width="${f(0.07 * R)}" stroke-linecap="round" opacity=".55"/>
  <clipPath id="hc${Math.round(hx)}_${Math.round(hy)}"><circle cx="${f(hx)}" cy="${f(hy)}" r="${f(R)}"/></clipPath>
  <g clip-path="url(#hc${Math.round(hx)}_${Math.round(hy)})">${hb.band}</g>
  <circle cx="${f(hx)}" cy="${f(hy)}" r="${f(R + b.outline * R * 0.5)}" fill="none" stroke="${C.line}" stroke-width="${f(b.outline * R)}"/>
  ${eyes(p.eyes, R * 1.22, hx, hy + 0.12 * R, p.view)}
  ${p.sweat ? `<path d="M${f(hx + 0.62 * R)} ${f(hy - 0.05 * R)} q${f(0.09 * R)} ${f(0.16 * R)} 0 ${f(0.24 * R)} q${f(-0.09 * R)} ${f(-0.08 * R)} 0 ${f(-0.24 * R)} Z" fill="#BFC7CC" stroke="${C.line}" stroke-width="${f(0.03 * R)}"/>` : ""}
</g>`);
  // vordere Glieder
  for (const k of ["legL", "legR"]) if (isFront(k)) parts.push(limb(s[k], R, o, C.body, b.foot));
  for (const k of p.front || []) if (k.startsWith("arm")) parts.push(limb(s[k], R, o, C.body, b.hand));
  return `<g class="repninja">${parts.join("\n")}</g>`;
}

// Posen-Bibliothek (Vorderansicht, sofern nicht anders angegeben)
export const POSES = {
  stand: {},
  crossed: { armL: [-20, 110], armR: [32, -124], front: ["armL", "armR"], eyes: "angry" },
  flex: { armR: [95, 88], armL: [-95, -88], eyes: "angry" },
  hips: { armR: [62, -100], armL: [-62, 100], eyes: "happy" },
  victory: { armR: [138, 12], armL: [-138, -12], eyes: "happy" },
  sideStand: { view: "side", armL: [-8, -6], armR: [8, 10], legL: [-4, 4], legR: [5, -3], front: ["armR", "legR"] },
};
