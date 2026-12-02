// Teil der Nutzerkarte, ausgelagert aus UserCard.jsx (BACKLOG W1, 2026-11-25).
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useI18n } from "../../i18n";
import { RANK_COLORS } from "../../lib/ranks";
import { formatAmount } from "../../lib/amount";

// 🔺 PyramidIcon: kleines 3-Etagen-Pyramiden-Symbol als Trigger-Button neben
// dem RANK-Label. Optisch im selben Stil wie das Info-Icon auf der Vorderseite
// (dünner Rahmen, Hover-Glow, dunkler Hintergrund). Die "Etagen" sind drei
// gestapelte Trapeze, deren Breite nach oben abnimmt → klassischer Pyramiden-
// Aufbau. Farbe übernimmt die aktuelle Rang-Farbe, damit der Button visuell
// mit dem RankBadge daneben verbunden ist.
// "i"-Symbol als Vektor im selben Stil wie das Pyramiden-Symbol (gleiche
// Linienstärke, gleiche Farben, gleiche Größe) – scharf auf jedem Bildschirm.
export function InfoIcon({ color = "#888888", size = 17 }) {
  // Auf ein 17-px-Raster gezeichnet (so groß wird es auf der Karte angezeigt): 1-px-Linien liegen genau
  // auf Pixelkanten, dadurch scharf statt verwaschen (Dean 2026-12-01: Form unverändert, nur sauberer).
  return (
    <svg width={size} height={size} viewBox="0 0 17 17" style={{ display: "block" }} aria-hidden="true" shapeRendering="geometricPrecision">
      <circle cx="8.5" cy="4.2" r="1.4" fill="none" stroke={color} strokeWidth={1} />
      <path
        d="M6.5 7.5H9.5V12.5H10.5V14.5H6.5V12.5H7.5V9.5H6.5Z"
        fill="none"
        stroke={color}
        strokeWidth={1}
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function PyramidIcon({ color = "#CCFF00", active = false, size = 22 }) {
  // Schlichtes Dreieck mit zwei horizontalen Strichen im gleichen Abstand
  // (Dreiecks-Höhe in drei gleich große Segmente unterteilt, je 5 px auf ganzen Pixeln,
  // damit beim Runden nichts ungleich wird, Dean 2026-12-01). Die Striche
  // enden genau auf den Schenkeln der Pyramide, sodass die Form ruhig
  // und präzise wirkt.
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 22 22"
      style={{ display: "block", overflow: "visible" }}
      aria-hidden="true"
    >
      {/* Außen-Dreieck */}
      <polygon
        points="11,4 18.4,19 3.6,19"
        fill={active ? color : "none"}
        stroke={color}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      {/* Obere horizontale Trennlinie (Höhen-Drittel 1) */}
      <line
        x1="8.53"
        y1="9"
        x2="13.47"
        y2="9"
        stroke={color}
        strokeWidth={1.2}
        strokeLinecap="round"
      />
      {/* Untere horizontale Trennlinie (Höhen-Drittel 2) */}
      <line
        x1="6.07"
        y1="14"
        x2="15.93"
        y2="14"
        stroke={color}
        strokeWidth={1.2}
        strokeLinecap="round"
      />
    </svg>
  );
}

// 🔺 PyramidModal: schickes Overlay-Panel, das beim Klick aufs Pyramiden-
// Icon erscheint und ALLE Rang-Schwellwerte einer Übung als gestapelte
// Pyramide darstellt (F unten = breiteste Basis, S+ oben = Spitze).
// Stil identisch zum bestehenden Website-Look: #0F0F0F bg, dünne #2A2A2A-
// Rahmen, Anton-Font, je Etage Rang-Farbe + Schwellwert in der gewählten
// Einheit. Der aktuell erreichte Rang ist hervorgehoben (Glow + stärkerer
// Rahmen). Schließt per Klick außerhalb oder Klick auf das X.
// v4 (Dean 2026-11-30): erreichte Stufen gefüllt, kommende nur als Umriss, eigene Stufe mit Fortschrittsbalken
// + Wert („DU · 5,2 km“), darunter „noch X bis D“. isMe: nur auf der eigenen Karte „DU“.
export function PyramidPopup({ rank, thresholds, unit, onClose, anchorRef, accentColor = "#CCFF00", isMe = false }) {
  const { locale, t: tr } = useI18n();
  // Klick außerhalb / Escape → schließen (analog zum Info-Popup).
  // ⚠️ MUSS vor jedem early-return stehen (Rules of Hooks).
  useEffect(() => {
    const onDown = (e) => {
      if (anchorRef?.current && anchorRef.current.contains(e.target)) return;
      onClose?.();
    };
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, anchorRef]);

  // Verfügbare Breite messen: auf breiten Karten (PC) wird die Pyramide breiter,
  // die Etagenhöhe bleibt gleich (kein Verzerren der Schrift).
  const boxRef = useRef(null);
  const [boxW, setBoxW] = useState(264);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setBoxW(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sicherheitsnetz: ohne Schwellen/Rang rendern wir nichts.
  if (!rank || !thresholds || thresholds.length === 0) return null;

  // Schwellen kommen von F → S+ (aufsteigend). Für die Pyramide drehen wir um:
  // S+ oben (Spitze), F unten (Basis).
  const ordered = [...thresholds].reverse();
  const N = ordered.length;
  // Wo steht man? Index in `ordered` (0 = S+ oben); alles darunter ist erreicht.
  const curIdx = Math.max(0, ordered.findIndex((x) => x.letter === rank.letter));
  const value = Number(rank.bestGoal) || 0;
  const nextMin = rank.nextMin;
  const frac = nextMin != null && nextMin > rank.min ? Math.min(1, Math.max(0, (value - rank.min) / (nextMin - rank.min))) : 1;
  const nextColor = rank.nextLetter ? (RANK_COLORS[rank.nextLetter] || RANK_COLORS.F).color : null;

  // ── Pyramide v3: RANK-COLOR-STYLE ───────────────────────────────────────
  // Komplett überarbeitet auf Userwunsch:
  //   • S+ ist selbst die SPITZE (echtes Dreieck) – kein separates Dach mehr.
  //   • Pyramide insgesamt etwas breiter, damit sie nicht zu spitz wirkt.
  //   • Jede Etage glüht in ihrer EIGENEN Rang-Farbe (RANK_COLORS).
  //     → Wenn du oben in RANK_COLORS die Farben änderst, ändert sich
  //       die Pyramide hier automatisch mit.
  //   • Rang-Buchstabe leuchtet stark (wie bisher), der Schwellwert
  //     deutlich dezenter (kleiner, gedimmt, weniger Glow).
  //   • Der AKTUELL erreichte Rang ist stärker hervorgehoben: dickerer
  //     Stroke, kräftigerer Glow und ein leichter Fill-Hint in seiner
  //     eigenen Farbe.
  //
  // Geometrie:
  //   – Echte Pyramide: Breite wächst linear von 0 (oben, Spitze) bis
  //     BASE_W (unten, Basis F-Etage). Dadurch wird S+ automatisch zum
  //     Dreieck, ganz ohne separate Cap.
  //   – Die S+-Etage bekommt etwas mehr Höhe, damit der Buchstabe und
  //     der Schwellwert auch in der schmalen Spitze gut Platz haben.
  const PYR_W = Math.max(240, Math.min(440, Math.round(boxW))); // SVG-Breite = verfügbarer Platz
  const BASE_W = PYR_W - 20;  // Breite der UNTERSTEN Etage (F)
  const TIER_H = 26;          // Höhe je Etage (E…S)
  const TIER_H_TOP = 56;      // S+ (Dreieck) ist deutlich höher
  const GAP = 3;              // Kleine Lücke zwischen Etagen
  const PAD_Y = 10;

  // Höhe je Etage – S+ (Index 0) ist höher als die anderen.
  const tierHeight = (i) => (i === 0 ? TIER_H_TOP : TIER_H);

  // Akkumulierte Höhe aller Etagen + Gaps.
  let contentH = 0;
  for (let k = 0; k < N; k++) {
    contentH += tierHeight(k);
    if (k < N - 1) contentH += GAP;
  }
  const SVG_H = PAD_Y * 2 + contentH;
  const apexY = PAD_Y;                 // Oberkante = Spitze
  const baseY = PAD_Y + contentH;      // Unterkante = Basis
  const CENTER_X = PYR_W / 2;

  // Lineare Pyramide: Breite = 0 an Spitze, BASE_W an Basis.
  const widthAtY = (y) => {
    const frac = (y - apexY) / (baseY - apexY);
    const clamped = frac < 0 ? 0 : frac > 1 ? 1 : frac;
    return clamped * BASE_W;
  };

  // Top-Y einer Etage i.
  const rowTopY = (i) => {
    let y = apexY;
    for (let k = 0; k < i; k++) y += tierHeight(k) + GAP;
    return y;
  };

  return (
    <motion.div
      key="pyramid-popup"
      initial={{ opacity: 0, y: -4, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.96 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      className="absolute left-0 right-0 border border-[#444] bg-[#0A0A0A] shadow-[0_8px_24px_rgba(0,0,0,0.6)] z-30"
      style={{ top: 24 }}
      data-testid="pyramid-popup"
      onClick={(e) => { e.stopPropagation(); onClose?.(); }}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      {/* Kleines Dreieck oben rechts – identisch zum Info-Popup (gleicher Rand) */}
      <div
        className="absolute -top-1.5 right-2 w-2.5 h-2.5 bg-[#0A0A0A] border-l border-t border-[#444] rotate-45"
      />

      <div ref={boxRef} className="relative px-3 py-3 flex justify-center bg-[#0A0A0A]">
        <svg
          width="100%"
          height={SVG_H}
          viewBox={`0 0 ${PYR_W} ${SVG_H}`}
          preserveAspectRatio="xMidYMid meet"
          style={{ overflow: "visible", display: "block" }}
          aria-hidden="true"
        >
          {/* ── ETAGEN (jede in ihrer eigenen Rang-Farbe) ───────────────── */}
          {ordered.map((t, i) => {
            const isCurrent = t.letter === rank.letter;
            const reached = i > curIdx;     // unterhalb der eigenen Stufe
            const upcoming = i < curIdx;    // noch nicht erreicht
            // Eigene Farbe pro Rang aus RANK_COLORS → ändert sich
            // automatisch mit, wenn die Palette oben angepasst wird.
            const palette = RANK_COLORS[t.letter] || RANK_COLORS.F;
            const tierColor = palette.color;

            const y0 = rowTopY(i);
            const y1 = y0 + tierHeight(i);
            const wTop = widthAtY(y0);
            const wBot = widthAtY(y1);
            const xTopL = CENTER_X - wTop / 2;
            const xTopR = CENTER_X + wTop / 2;
            const xBotL = CENTER_X - wBot / 2;
            const xBotR = CENTER_X + wBot / 2;

            // S+ (i=0) ist ein echtes Dreieck (Top-Breite = 0):
            // Polygon nur aus Apex + Basis-Kante.
            const points = i === 0
              ? `${CENTER_X},${y0} ${xBotR},${y1} ${xBotL},${y1}`
              : `${xTopL},${y0} ${xTopR},${y0} ${xBotR},${y1} ${xBotL},${y1}`;

            // Glow pro Etage – insgesamt deutlich gedimmt im Vergleich zu
            // vorher. Alle Etagen glühen aber noch leicht. Der aktuelle
            // Rang bleibt klar hervorgehoben (etwas stärkerer Glow + Fill
            // + dickere Stroke unten), aber ohne die übertriebene Helligkeit
            // von früher.
            const glowSoft = `drop-shadow(0 0 1px ${tierColor}66)`;
            const glowStrong = `drop-shadow(0 0 2px ${tierColor}AA) drop-shadow(0 0 5px ${tierColor}55)`;

            // ── Textpositionen ────────────────────────────────────────
            // S+ (Dreieck, Spitze): Letter und Wert untereinander, beide
            // mittig – im UNTEREN Drittel der Spitze, wo sie breit genug
            // ist. Andere Etagen: Letter links, Wert rechts (wie bisher).
            const midY = (y0 + y1) / 2;
            const xLeftMid = (xTopL + xBotL) / 2;
            const xRightMid = (xTopR + xBotR) / 2;
            const padX = 8;

            // Letter & Wert für S+ (Dreieck) – mittig gestapelt
            const sLetterY = y0 + tierHeight(i) * 0.58;
            const sValueY  = y0 + tierHeight(i) * 0.84;

            return (
              <g
                key={t.letter}
                data-testid={`pyramid-tier-${t.letter}`}
                data-state={isCurrent ? "current" : reached ? "reached" : "upcoming"}
                style={{
                  filter: isCurrent ? glowStrong : upcoming ? "none" : glowSoft,
                  opacity: isCurrent ? 1 : upcoming ? 0.72 : 0.95,
                }}
              >
                {/* Erreichte Stufen leicht gefüllt, eigene Stufe stärker + Fortschrittsbalken */}
                {(reached || isCurrent) && (
                  <polygon points={points} fill={tierColor} opacity={isCurrent ? 0.12 : 0.18} />
                )}
                {isCurrent && frac > 0 && frac < 1 && (
                  <polygon
                    points={points}
                    fill={tierColor}
                    opacity={0.32}
                    style={{ clipPath: `inset(0 ${Math.round((1 - frac) * 1000) / 10}% 0 0)` }}
                    data-testid="pyramid-progress"
                  />
                )}
                <polygon
                  points={points}
                  fill="none"
                  stroke={tierColor}
                  strokeWidth={isCurrent ? 2.1 : 1.1}
                  strokeDasharray={upcoming ? "3 3" : undefined}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {/* „DU · 5,2 km“ mittig in der eigenen Stufe (nicht in der Spitze, dort ist kein Platz) */}
                {isCurrent && i > 0 && (() => {
                  // Platz zwischen Buchstabe (links) und Grenze (rechts), damit nichts verdeckt wird (Dean 2026-12-02).
                  // Breiten geschätzt: Anton ~0,55 em je Zeichen, Manrope fett mit Sperrung ~0,7 em.
                  const label = `${isMe ? `${tr("rank.you")} · ` : ""}${formatAmount(value, unit, locale)}`;
                  const left = xLeftMid + padX + t.letter.length * 13.5 * 0.62 + 6;
                  const right = xRightMid - padX - formatAmount(t.min, unit, locale).length * 8.5 * 0.5 - 6;
                  const need = label.length * 9 * 0.7;
                  const avail = right - left;
                  const fs = need <= avail ? 9 : Math.max(7, (9 * avail) / need);
                  const fits = label.length * fs * 0.7 <= avail;
                  return (
                    <text
                      x={fits ? (left + right) / 2 : xRightMid + 6}
                      y={midY}
                      fill="#FFFFFF"
                      fontSize={fits ? fs : 8}
                      textAnchor={fits ? "middle" : "start"}
                      dominantBaseline="middle"
                      style={{ fontFamily: "Manrope, sans-serif", fontWeight: 800, letterSpacing: "0.08em" }}
                      data-testid="pyramid-you"
                    >
                      {label}
                    </text>
                  );
                })()}

                {i === 0 ? (
                  <>
                    {/* S+ – Buchstabe, mittig, kräftig aber Glow gedimmt */}
                    <text
                      x={CENTER_X}
                      y={sLetterY}
                      fill={tierColor}
                      fontSize={isCurrent ? 14 : 13}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      style={{
                        fontFamily: "Anton, sans-serif",
                        letterSpacing: "0.12em",
                        textShadow: isCurrent
                          ? `0 0 4px ${tierColor}99, 0 0 8px ${tierColor}55`
                          : `0 0 2px ${tierColor}55`,
                        fontWeight: isCurrent ? 800 : 700,
                      }}
                    >
                      {t.letter}
                    </text>
                    {/* S+ – Wert, mittig darunter, sehr dezent (wie der Rand) */}
                    <text
                      x={CENTER_X}
                      y={sValueY}
                      fill={tierColor}
                      fontSize={7.5}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      style={{
                        fontFamily: "Anton, sans-serif",
                        letterSpacing: "0.04em",
                        opacity: isCurrent ? 0.55 : 0.4,
                      }}
                    >
                      {formatAmount(t.min, unit, locale)}
                    </text>
                  </>
                ) : (
                  <>
                    {/* Rang links – kräftig & klar lesbar, Glow aber gedimmt */}
                    <text
                      x={xLeftMid + padX}
                      y={midY}
                      fill={tierColor}
                      fontSize={isCurrent ? 13.5 : 12.5}
                      textAnchor="start"
                      dominantBaseline="middle"
                      style={{
                        fontFamily: "Anton, sans-serif",
                        letterSpacing: "0.12em",
                        textShadow: isCurrent
                          ? `0 0 4px ${tierColor}99, 0 0 8px ${tierColor}55`
                          : `0 0 2px ${tierColor}55`,
                        fontWeight: isCurrent ? 800 : 700,
                      }}
                    >
                      {t.letter}
                    </text>
                    {/* Wert rechts – sehr dezent (wie der Rand der Etage) */}
                    <text
                      x={xRightMid - padX}
                      y={midY}
                      fill={tierColor}
                      fontSize={8.5}
                      textAnchor="end"
                      dominantBaseline="middle"
                      style={{
                        fontFamily: "Anton, sans-serif",
                        letterSpacing: "0.04em",
                        opacity: isCurrent ? 0.55 : 0.4,
                      }}
                    >
                      {formatAmount(t.min, unit, locale)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {/* Wie weit bis zum nächsten Rang? */}
      <p className="px-3 pb-3 -mt-1 text-center text-[10px] uppercase tracking-[0.2em] text-ink-2" data-testid="pyramid-next">
        {rank.nextLetter && nextMin != null ? (
          <>
            {tr("rank.toNextPre")}{" "}
            <span className="font-bold text-white">{formatAmount(Math.max(0, nextMin - value), unit, locale)}</span>{" "}
            {tr("rank.toNextMid")}{" "}
            <span className="font-anton text-[13px] tracking-wider" style={{ color: nextColor }}>{rank.nextLetter}</span>
          </>
        ) : (
          <span style={{ color: RANK_COLORS[rank.letter]?.color }}>{tr("rank.top")}</span>
        )}
        {/* Alle Werte in der Pyramide sind Wochenwerte (Dean 2026-11-30: sonst missverständlich) */}
        <span className="block mt-1 normal-case tracking-normal text-[10px] text-ink-3" data-testid="pyramid-per-week">{tr("rank.perWeek")}</span>
      </p>
    </motion.div>
  );
}

// 🛡️ RankBadge: zwei rotierte Rahmen (wie im Referenz-Bild) mit dem
// Rang-Buchstaben in der Mitte. Komplett SVG → skaliert sauber auf Mobile
// und Desktop, kein Asset nötig.
export function RankBadge({ rank, size = 96 }) {
  if (!rank) return null;
  const { letter, color, glow } = rank;
  const half = size / 2;
  const inner = size * 0.62; // Größe des inneren rotierten Quadrats
  const outer = size * 0.78; // Größe des äußeren rotierten Quadrats
  return (
    <div
      className="relative inline-flex items-center justify-center select-none"
      style={{ width: size, height: size, filter: `drop-shadow(0 0 8px ${glow})` }}
      data-testid={`rank-badge-${letter}`}
      aria-label={`Rank ${letter}`}
      role="img"
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ overflow: "visible" }}
      >
        <defs>
          <radialGradient id={`rank-grad-${letter}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={color} stopOpacity="0.25" />
            <stop offset="60%" stopColor={color} stopOpacity="0.08" />
            <stop offset="100%" stopColor="#000" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Sanfter Farb-Halo hinter dem Badge */}
        <circle cx={half} cy={half} r={half} fill={`url(#rank-grad-${letter})`} />

        {/* Äußerer Rahmen (leicht rotiert, dunklere Akzentfarbe) */}
        <rect
          x={half - outer / 2}
          y={half - outer / 2}
          width={outer}
          height={outer}
          fill="none"
          stroke={color}
          strokeWidth={1.4}
          opacity={0.55}
          transform={`rotate(18 ${half} ${half})`}
        />

        {/* Innerer Rahmen (stärker, deutlicher rotiert) – Hauptframe */}
        <rect
          x={half - inner / 2}
          y={half - inner / 2}
          width={inner}
          height={inner}
          fill="rgba(0,0,0,0.55)"
          stroke={color}
          strokeWidth={2}
          transform={`rotate(-12 ${half} ${half})`}
        />

        {/* Rang-Buchstabe in der Mitte */}
        <text
          x={half}
          y={half + (letter === "S+" ? size * 0.085 : size * 0.105)}
          textAnchor="middle"
          fill={color}
          style={{
            fontFamily: "Anton, sans-serif",
            fontSize: letter === "S+" ? size * 0.42 : size * 0.55,
            fontWeight: 700,
            letterSpacing: "0.04em",
            paintOrder: "stroke",
          }}
          stroke="rgba(0,0,0,0.45)"
          strokeWidth={0.8}
        >
          {letter}
        </text>
      </svg>
    </div>
  );
}

