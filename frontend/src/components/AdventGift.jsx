// Schwebendes Geschenk rechts unter der Kopfzeile (Dean 2026-12-01): öffnet den Adventskalender.
// Wippt leicht; der Punkt zeigt, dass das heutige Türchen noch nicht abgehakt ist.
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useI18n } from "../i18n";
import { api } from "../lib/api";

export function GiftArt({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="gift-box" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6c5bc4" /><stop offset="1" stopColor="#2f2763" /></linearGradient>
        <linearGradient id="gift-lid" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8473d8" /><stop offset="1" stopColor="#3d3380" /></linearGradient>
        <linearGradient id="gift-rib" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffb347" /><stop offset=".5" stopColor="#ff6a2b" /><stop offset="1" stopColor="#b8221b" /></linearGradient>
      </defs>
      <rect x="12" y="29" width="40" height="27" rx="3" fill="url(#gift-box)" />
      <rect x="9" y="21" width="46" height="11" rx="3" fill="url(#gift-lid)" />
      <rect x="28.5" y="21" width="7" height="35" fill="url(#gift-rib)" />
      <rect x="9" y="24.5" width="46" height="4" fill="url(#gift-rib)" opacity=".85" />
      <path d="M32 21 C26 11 15 11 17 18 C18.5 22 27 22 32 21 Z" fill="url(#gift-rib)" />
      <path d="M32 21 C38 11 49 11 47 18 C45.5 22 37 22 32 21 Z" fill="url(#gift-rib)" />
      <circle cx="32" cy="21" r="3.6" fill="#ff8a3a" />
      <path d="M13 30 h38" stroke="#000" strokeOpacity=".25" strokeWidth="1.5" />
    </svg>
  );
}

export default function AdventGift({ onOpen }) {
  const { t } = useI18n();
  // Punkt, solange das heutige Türchen noch nicht abgehakt ist (neu geladen, wenn der Kalender zugeht)
  const [dot, setDot] = useState(false);
  useEffect(() => {
    let alive = true;
    api.get("/advent").then(({ data }) => {
      const d = (data?.days || []).find((x) => x.day === data.today);
      if (alive) setDot(!!(data?.active && d && !d.done));
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return (
    <motion.button
      type="button"
      onClick={onOpen}
      aria-label={t("advent.button")}
      title={t("advent.button")}
      data-testid="open-advent"
      className="fixed right-4 md:right-6 top-[84px] md:top-[92px] z-30 w-14 h-14 rounded-full bg-[#26262b]/90 border border-white/10 shadow-[0_8px_24px_rgba(0,0,0,.55)] flex items-center justify-center"
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1, y: [0, -5, 0], rotate: [0, -3, 3, 0] }}
      transition={{ opacity: { duration: 0.3 }, scale: { duration: 0.3 }, y: { duration: 2.6, repeat: Infinity, ease: "easeInOut" }, rotate: { duration: 2.6, repeat: Infinity, ease: "easeInOut" } }}
      whileTap={{ scale: 0.9 }}
    >
      <GiftArt size={36} />
      {dot && <span className="absolute top-1 right-1 w-3 h-3 rounded-full bg-[#CCFF00] border-2 border-[#26262b]" />}
    </motion.button>
  );
}
