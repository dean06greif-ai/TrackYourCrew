// Schwebendes Geschenk rechts unter der Kopfzeile (Dean 2026-12-01): öffnet den Adventskalender.
// Ohne Kreis drumherum, rotes Weihnachtsgeschenk mit Goldschleife und Neon-Funkeln (Stil der Website).
// Der Punkt zeigt, dass das heutige Türchen noch nicht abgehakt ist.
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useI18n } from "../i18n";
import { api } from "../lib/api";
import { adventCache } from "../lib/advent";

const Sparkle = ({ x, y, s, delay }) => (
  <motion.path
    d={`M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s} Z`}
    fill="#CCFF00"
    animate={{ opacity: [0, 1, 0], scale: [0.4, 1, 0.4] }}
    style={{ transformOrigin: `${x}px ${y}px` }}
    transition={{ duration: 1.8, repeat: Infinity, delay, ease: "easeInOut" }}
  />
);

export function GiftArt({ size = 56, sparkles = true, open = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id="ag-box" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#c41f2c" /><stop offset=".55" stopColor="#e0303a" /><stop offset="1" stopColor="#8e1520" />
        </linearGradient>
        <linearGradient id="ag-lid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff5a64" /><stop offset="1" stopColor="#b81d28" />
        </linearGradient>
        <linearGradient id="ag-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2b8" /><stop offset=".45" stopColor="#f5c451" /><stop offset="1" stopColor="#a8781f" />
        </linearGradient>
        <linearGradient id="ag-gold-v" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#b8862a" /><stop offset=".5" stopColor="#ffe08a" /><stop offset="1" stopColor="#b8862a" />
        </linearGradient>
        <radialGradient id="ag-shadow" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#000" stopOpacity=".55" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="32" cy="59" rx="20" ry="3.5" fill="url(#ag-shadow)" />
      {/* Paket */}
      <rect x="13" y="31" width="38" height="25" rx="2.5" fill="url(#ag-box)" />
      <rect x="13" y="31" width="38" height="4" fill="#000" opacity=".22" />
      <rect x="28.5" y="31" width="7" height="25" fill="url(#ag-gold-v)" />
      {/* Licht aus dem offenen Paket */}
      <motion.circle cx="32" cy="30" r="9" fill="#fff3b0" initial={{ opacity: 0, scale: 0 }}
        animate={open ? { opacity: [0, 1, 0], scale: [0.2, 2.2, 3.2] } : { opacity: 0, scale: 0 }}
        style={{ transformOrigin: "32px 30px" }} transition={{ duration: 0.55, ease: "easeOut" }} />
      {/* Deckel + Schleife: klappen wie an einem Scharnier hinten links auf (bleiben sichtbar) */}
      <motion.g style={{ transformOrigin: "10px 33px", transformBox: "view-box" }} initial={false}
        animate={open ? { rotate: -72, y: -2 } : { rotate: 0, y: 0 }}
        transition={{ duration: 0.42, ease: [0.25, 1.3, 0.5, 1] }}>
      <rect x="10" y="23" width="44" height="10" rx="2.5" fill="url(#ag-lid)" />
      <rect x="12" y="24.3" width="16" height="1.6" rx=".8" fill="#fff" opacity=".35" />
      <rect x="28" y="23" width="8" height="10" fill="url(#ag-gold-v)" />
      {/* Schleife */}
      <path d="M32 23 C27 12 16 11 17.5 18.5 C18.6 23 26 23.5 32 23 Z" fill="url(#ag-gold)" />
      <path d="M32 23 C37 12 48 11 46.5 18.5 C45.4 23 38 23.5 32 23 Z" fill="url(#ag-gold)" />
      <path d="M31 22.5 C27.5 16 21.5 14.5 21 18 C21 20.5 26 22 31 22.5 Z" fill="#a8781f" opacity=".55" />
      <path d="M33 22.5 C36.5 16 42.5 14.5 43 18 C43 20.5 38 22 33 22.5 Z" fill="#a8781f" opacity=".55" />
      <path d="M30 24 L25.5 31 L28.5 30 L30.5 32.5 Z M34 24 L38.5 31 L35.5 30 L33.5 32.5 Z" fill="url(#ag-gold)" />
      <circle cx="32" cy="23" r="3.6" fill="url(#ag-gold)" stroke="#a8781f" strokeWidth=".8" />
      </motion.g>
      {sparkles && (<>
        <Sparkle x={8} y={14} s={3.2} delay={0} />
        <Sparkle x={56} y={10} s={2.6} delay={0.7} />
        <Sparkle x={57} y={40} s={2.2} delay={1.3} />
      </>)}
    </svg>
  );
}

export default function AdventGift({ onOpen, active = false }) {
  const { t } = useI18n();
  // Antippen: Deckel springt auf, Licht strahlt heraus, dann wächst das Kalender-Fenster daraus
  const [opening, setOpening] = useState(false);
  const open = () => {
    if (opening) return;
    setOpening(true);
    window.setTimeout(() => onOpen(), 30); // Fenster wächst praktisch sofort mit dem Deckel (Dean 2026-12-03: Abstand zu groß)
  };
  // Kalender wieder zu: Deckel schließt sich, Punkt neu prüfen
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!active && opening) { setOpening(false); setReload((r) => r + 1); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  // Punkt, solange das heutige Türchen noch nicht abgehakt ist (neu geladen, wenn der Kalender zugeht)
  const [dot, setDot] = useState(false);
  // iPhone-Gummiband oben (Seite wird über den Anfang gezogen): Geschenk wandert mit, damit es nie über der
  // Kopfzeile steht (Dean 2026-12-02). Eigene CSS-Eigenschaft "translate", stört die Animationen nicht.
  const btnRef = useRef(null);
  useEffect(() => {
    let raf = 0;
    const follow = () => {
      raf = 0;
      const el = btnRef.current;
      if (el) el.style.translate = window.scrollY < 0 ? `0 ${-window.scrollY}px` : "";
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(follow); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);
  // Kalender-Code schon vorladen, damit das Fenster ohne Wartezeit aus dem Geschenk wächst
  useEffect(() => { import("./AdventCalendar").catch(() => {}); }, []);
  useEffect(() => {
    let alive = true;
    api.get("/advent").then(({ data }) => {
      adventCache.data = data;
      const d = (data?.days || []).find((x) => x.day === data.today);
      if (alive) setDot(!!(data?.active && d && !d.done));
    }).catch(() => {});
    return () => { alive = false; };
  }, [reload]);
  return (
    <motion.button
      ref={btnRef}
      type="button"
      onClick={open}
      aria-label={t("advent.button")}
      title={t("advent.button")}
      data-testid="open-advent"
      className="fixed right-3 md:right-6 top-[80px] md:top-[88px] z-30 w-[46px] h-[46px] flex items-center justify-center drop-shadow-[0_0_12px_rgba(204,255,0,0.18)]"
      initial={{ opacity: 0, scale: 0.6 }}
      // Beim Öffnen: kurz größer, dann geht das Geschenk ins Fenster über (blendet aus, Fenster wächst aus seiner Mitte)
      animate={opening ? { opacity: 0, scale: 1.3, y: 0, rotate: 0 } : { opacity: 1, scale: 1, y: [0, -4, 0], rotate: [0, -4, 4, 0] }}
      transition={opening
        ? { scale: { duration: 0.3, ease: [0.16, 1, 0.3, 1] }, opacity: { duration: 0.14, delay: 0.06 }, y: { duration: 0.2 }, rotate: { duration: 0.2 } }
        : { opacity: { duration: 0.3, delay: 0.15 }, scale: { duration: 0.3 }, y: { duration: 2.6, repeat: Infinity, ease: "easeInOut" }, rotate: { duration: 2.6, repeat: Infinity, ease: "easeInOut" } }}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.9 }}
    >
      <GiftArt size={42} open={opening} />
      {dot && <span className="absolute top-[13px] right-[3px] w-2 h-2 rounded-full bg-[#CCFF00] shadow-[0_0_8px_rgba(204,255,0,0.9)]" />}
    </motion.button>
  );
}
