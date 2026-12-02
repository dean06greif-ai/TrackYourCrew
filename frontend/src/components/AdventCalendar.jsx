// Fitness-Adventskalender (Dean 2026-12-01), nur im Dezember über den Geschenk-Knopf oben.
// Türchen von heute und früher gehen auf. Drin: Aufgabe des Tages mit Stand (20/30), Eintragen direkt im
// Türchen, „Fertig“ hakt ab, sobald das Ziel erreicht ist. Verpasste Türchen: doppelte Menge (Nachholen).
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Check } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "../lib/api";
import { useI18n } from "../i18n";
import { useAuth } from "../contexts/AuthContext";
import ExerciseIcon from "./ExerciseIcon";
import { ADVENT_LAYOUT, ADVENT_ARCH, ADVENT_ICONS, doorLook, formatAdvent, adventCache } from "../lib/advent";

const FACE = {
  red: "linear-gradient(160deg, #a8262f, #7a161d)",
  green: "linear-gradient(160deg, #2c6e3e, #1a4627)",
  cream: "linear-gradient(160deg, #f4e8cc, #e0cb9c)",
};
const BACK = { red: "#6a1218", green: "#163d26", cream: "#c9b385" }; // Rückseite: einfarbig
const PATTERN = {
  stripes: (c) => `repeating-linear-gradient(45deg, ${c === "cream" ? "rgba(168,38,47,.12)" : "rgba(255,255,255,.09)"} 0 8px, transparent 8px 18px)`,
  dots: (c) => `radial-gradient(circle, ${c === "cream" ? "rgba(168,38,47,.25)" : "rgba(255,255,255,.22)"} 1.6px, transparent 2.2px) 0 0 / 14px 14px`,
};

// Türchen 24 = Finale (Dean 2026-12-02: „noch nen Tick fancier“): Samtrot, goldener Innenrahmen im Bogen,
// goldene 24 mit Glanz, der regelmäßig darüberläuft, Stern obendrauf, kleines Funkeln (ohne Schrift, Dean 2026-12-02).
const GOLD_TEXT = { backgroundImage: "linear-gradient(175deg, #fff6cf 0%, #f7d16a 38%, #d9a23a 62%, #fff0b0 80%, #b9852b 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" };
const Twinkle = ({ style, delay, size = 9 }) => (
  <motion.svg viewBox="0 0 10 10" width={size} height={size} className="absolute pointer-events-none" style={style}
    animate={{ opacity: [0, 1, 0], scale: [0.3, 1, 0.3], rotate: [0, 45, 90] }} transition={{ duration: 2.2, repeat: Infinity, delay, ease: "easeInOut" }}>
    <path d="M5 0 Q5.6 4.4 10 5 Q5.6 5.6 5 10 Q4.4 5.6 0 5 Q4.4 4.4 5 0Z" fill="#fff3c4" />
  </motion.svg>
);
function FinaleFace({ radius, live }) {
  const inner = "calc(50% - 6px) calc(50% - 6px) 5px 5px / 24px 24px 5px 5px";
  return (
    <span className="absolute inset-0 overflow-hidden" style={{ borderRadius: radius, background: "radial-gradient(ellipse at 50% 30%, #c4303a 0%, #8f1a23 48%, #5a0d13 100%)" }} data-testid="advent-finale">
      {/* feines Samt-Muster */}
      <span className="absolute inset-0 opacity-40" style={{ background: "repeating-linear-gradient(135deg, rgba(255,255,255,.05) 0 2px, transparent 2px 6px)" }} />
      {/* goldener Innenrahmen im Bogen */}
      <span className="absolute inset-[5px] border-[1.5px] border-[#e9c46a]/80" style={{ borderRadius: inner, boxShadow: "inset 0 0 18px rgba(0,0,0,.35)" }} />
      <span className="absolute inset-[9px] border border-[#e9c46a]/30" style={{ borderRadius: inner }} />
      {/* Inhalt */}
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.svg viewBox="0 0 24 24" width="22" height="22" className="mb-1 drop-shadow-[0_0_6px_rgba(255,214,102,.8)]"
          animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}>
          <defs><linearGradient id="fin-star" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff6cf" /><stop offset="1" stopColor="#d9a23a" /></linearGradient></defs>
          <path d="M12 1.8l2.9 6.4 7 .7-5.3 4.7 1.5 6.9L12 17l-6.1 3.5 1.5-6.9L2.1 8.9l7-.7z" fill="url(#fin-star)" stroke="#a8781f" strokeWidth=".6" />
        </motion.svg>
        <span className="font-anton leading-none text-6xl" style={{ ...GOLD_TEXT, filter: "drop-shadow(0 2px 0 rgba(60,8,12,.55)) drop-shadow(0 0 10px rgba(255,200,90,.25))" }}>24</span>
      </span>
      {/* Glanz, der alle paar Sekunden schräg darüberläuft */}
      {live && (<>
      <motion.span className="absolute inset-y-0 w-1/2 pointer-events-none"
        style={{ background: "linear-gradient(100deg, transparent 0%, rgba(255,240,200,.0) 30%, rgba(255,240,200,.32) 50%, rgba(255,240,200,0) 70%, transparent 100%)", left: 0 }}
        initial={{ x: "-120%" }} animate={{ x: ["-120%", "260%"] }} transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 3.2, delay: 0.6, ease: "easeInOut" }} />
      <Twinkle style={{ left: "16%", top: "22%" }} delay={0} />
      <Twinkle style={{ right: "15%", top: "34%" }} delay={0.8} size={7} />
      <Twinkle style={{ left: "22%", bottom: "16%" }} delay={1.5} size={7} />
      <Twinkle style={{ right: "20%", bottom: "24%" }} delay={0.4} size={8} />
      </>)}
    </span>
  );
}

// Icon + Anzahl im offenen Türchen wie im Video (Dean 2026-12-02): mittig, Größe wächst mit dem Türchen
// (Container-Einheiten), Icon in voller Farbe (halbtransparent sähe man die Überlappungen der Striche).
// done: erledigtes Türchen wie im Video (Zahl mit Neon-Schimmer, Inhalt etwas tiefer, oben Platz für Nummer + Haken)
// Größen in cq-Einheiten beziehen sich auf den umgebenden Rahmen (Türchen), deshalb steckt Inside immer in einem
// Rahmen mit containerType (Dean 2026-12-03: offenes Türchen sah sonst gestreckt aus). Offen und erledigt gleich angeordnet.
// prefix (z. B. „×“) hängt links vor der Zahl, ohne mitzuzählen: die Zahl selbst steht mittig (Dean 2026-12-03)
const Inside = ({ icon, text, prefix = "", color, textColor, done = false }) => (
  <span className="absolute inset-0" style={{ containerType: "size" }}>
  <span className="absolute inset-0 flex flex-col items-center justify-center" style={{ gap: "2cqmin", paddingTop: "9cqh" }}>
    <span className="block [&_svg]:w-full [&_svg]:h-full [&>span]:block [&>span]:w-full [&>span]:h-full" style={{ width: "52cqmin", height: "52cqmin", color }}>
      <ExerciseIcon icon={icon} size={40} />
    </span>
    {text && <span className="font-anton leading-none tabular-nums whitespace-nowrap" style={{ fontSize: `clamp(8px, min(27cqmin, ${Math.round(160 / Math.max(3, text.length + prefix.length))}cqw), 26px)`, color: textColor || color, textShadow: done ? "0 0 8px rgba(204,255,0,.45)" : undefined }}>
      <span className="relative">{prefix && <span className="absolute right-full">{prefix}</span>}{text}</span></span>}
  </span>
  </span>
);

// Nikolausmütze (Dean 2026-12-03, Variante A): über die rechte obere Ecke gestülpt, Spitze hängt seitlich mit Bommel
// herunter, weicher Schatten aufs Türchen. Hängt an der Tür und schwingt beim Öffnen mit (Dean 2026-12-03).
// Nur am 6.12. auf Türchen 6.
const NikoHat = () => (
  <svg viewBox="0 0 80 84" className="absolute pointer-events-none z-10" aria-hidden="true"
    style={{ width: "58%", right: "-19%", top: 0, transform: "translateY(-46%)", overflow: "visible", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }} data-testid="advent-niko-hat">
    <defs>
      <linearGradient id="nh-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5d67" /><stop offset=".5" stopColor="#d42a35" /><stop offset="1" stopColor="#8a1219" /></linearGradient>
      <radialGradient id="nh-fur" cx=".4" cy=".3" r=".9"><stop offset="0" stopColor="#ffffff" /><stop offset=".65" stopColor="#f1ebe2" /><stop offset="1" stopColor="#cdc3b5" /></radialGradient>
      <filter id="nh-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4" /></filter>
    </defs>
    <ellipse cx="32" cy="42" rx="27" ry="5.5" fill="#000" opacity=".38" filter="url(#nh-blur)" />
    <path d="M8 34 C12 14 30 3 50 6 C64 8 72 20 72 36 C72 48 70 58 74 66 C66 64 63 54 62 44 C61 36 57 31 50 30 Z" fill="url(#nh-red)" />
    <path d="M50 30 C57 31 61 36 62 44 C63 54 66 64 74 66 C70 58 70 46 68 38 C66 30 60 26 50 26 Z" fill="#000" opacity=".2" />
    <path d="M20 18 C30 9 44 7 56 10" stroke="#fff" strokeWidth="2.2" fill="none" opacity=".35" strokeLinecap="round" />
    <path d="M3 33 Q8 28 14 31 Q20 27 26 30 Q32 26 38 29 Q44 26 50 29 Q56 27 60 31 Q64 35 60 40 Q56 44 50 41 Q44 45 38 41 Q32 45 26 41 Q20 45 14 41 Q8 44 4 40 Q0 37 3 33 Z" fill="url(#nh-fur)" />
    <path d="M6 39 Q32 35 58 39" stroke="#b9ae9f" strokeWidth="1" fill="none" opacity=".5" />
    <circle cx="74" cy="71" r="7" fill="url(#nh-fur)" />
    <circle cx="72" cy="69" r="2.2" fill="#fff" opacity=".8" />
  </svg>
);

// Dezenter Schneefall im Fenster wie im Video (Dean 2026-12-03). Reine CSS-Animation (transform, läuft auf der
// Grafikkarte), feste Werte je Flocke (kein Zufall bei jedem Neuzeichnen), Klicks gehen durch.
const FLAKES = Array.from({ length: 22 }, (_, i) => {
  const r = (k) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  return { left: r(1) * 100, size: 1.6 + r(2) * 2.2, dur: 9 + r(3) * 9, delay: -r(4) * 18, drift: (r(5) - 0.5) * 40, op: 0.25 + r(6) * 0.4 };
});
const Snowfall = () => (
  <div className="absolute inset-0 pointer-events-none overflow-hidden z-[1]" aria-hidden="true" data-testid="advent-snow">
    <style>{`@keyframes tyc-snow { from { transform: translate3d(0, -12px, 0); } to { transform: translate3d(var(--dx), 760px, 0); } }`}</style>
    {FLAKES.map((f, i) => (
      <span key={i} className="absolute top-0 rounded-full bg-white"
        style={{ left: `${f.left}%`, width: f.size, height: f.size, opacity: f.op, "--dx": `${f.drift}px`,
          animation: `tyc-snow ${f.dur}s linear ${f.delay}s infinite`, willChange: "transform" }} />
    ))}
  </div>
);

const Door = memo(function Door({ n, state, isToday, opened, onOpen, live, hat }) {
  const [col, pat] = doorLook(n);
  const [c, r, cs, rs] = ADVENT_LAYOUT[n];
  const radius = ADVENT_ARCH.has(n) ? "50% 50% 8px 8px / 30px 30px 8px 8px" : "8px";
  const grid = { gridColumn: `${c + 1} / span ${cs}`, gridRow: `${r + 1} / span ${rs}`, borderRadius: radius };
  const big = rs > 1; // nur hohe Türchen bekommen die große Zahl (breite, flache passen sonst nicht)
  if (state?.done) {
    const part = state.parts[0];
    return (
      <button type="button" onClick={() => onOpen(n)} style={{ ...grid, containerType: "size" }} data-testid={`advent-door-${n}`}
        className="relative border-2 border-[#d6ae56]/45 bg-[radial-gradient(circle_at_50%_42%,#3d2614,#1b100a_70%)] shadow-[inset_0_6px_14px_rgba(0,0,0,.75)]">
        <Inside done icon={ADVENT_ICONS[part.id] || "pushup"} color="#e3d8c2" textColor="#CCFF00"
          text={part.unit === "x" ? "" : part.unit ? formatAdvent(part.amount, part.unit) : formatAdvent(part.amount, "")}
          prefix={part.unit && part.unit !== "x" ? "" : "×"} />
        {/* Nummer und Haken klein in den Ecken, mit dem Türchen skaliert (wie im Video) */}
        <span className="absolute font-anton leading-none text-[#fff3dc]/40" style={{ left: "7cqw", top: "6cqh", fontSize: "clamp(8px, 17cqmin, 16px)" }}>{n}</span>
        <Check weight="bold" className="absolute text-[#CCFF00] drop-shadow-[0_0_4px_rgba(204,255,0,.7)]" style={{ right: "6cqw", top: "6cqh", width: "clamp(9px, 19cqmin, 18px)", height: "clamp(9px, 19cqmin, 18px)" }} />
      </button>
    );
  }
  const unlocked = state?.unlocked;
  const cream = col === "cream";
  const part = state?.parts?.[0];
  // Türchen richtig öffnen (Dean 2026-12-01): Vorderseite schwingt an der linken Kante auf, Rückseite einfarbig,
  // dahinter Licht mit Icon und Stand. Bleibt offen (gemerkt), bis es abgehakt ist.
  return (
    <motion.button type="button" onClick={() => onOpen(n)} style={{ ...grid, perspective: 600, zIndex: opened ? 5 : hat ? 3 : 1 }} data-testid={`advent-door-${n}`}
      className="relative">
      {isToday && (<>
        <span className="absolute inset-0 pointer-events-none" style={{ borderRadius: radius, boxShadow: "0 0 0 2px #CCFF00, 0 0 8px rgba(204,255,0,.4)" }} />
        <motion.span className="absolute inset-0 pointer-events-none" style={{ borderRadius: radius, boxShadow: "0 0 22px rgba(204,255,0,.9)" }}
          initial={{ opacity: 0 }} animate={live ? { opacity: [0, 1] } : { opacity: 0 }} transition={live ? { duration: 1.1, repeat: Infinity, repeatType: "reverse" } : { duration: 0 }} />
      </>)}
      {unlocked && (
        <span className="absolute inset-0 overflow-hidden"
          style={{ borderRadius: radius, background: "radial-gradient(circle at 50% 55%, #fff9d6 0, #ffd36b 24%, #ff8a00 62%, #4a1d00 100%)" }}>
          {opened && part && (
            <Inside icon={ADVENT_ICONS[part.id] || "pushup"} color="#3a1a00"
              text={part.unit === "x" ? "" : `${formatAdvent(part.value, part.unit === "min" ? "min" : "")}/${formatAdvent(part.amount, part.unit === "min" ? "min" : "")}`} />
          )}
        </span>
      )}
      <motion.span className="absolute inset-0" style={{ transformOrigin: "0% 50%", transformStyle: "preserve-3d", borderRadius: radius }}
        initial={false} animate={{ rotateY: opened ? -105 : 0 }} transition={{ duration: 0.65, ease: [0.3, 1.4, 0.5, 1] }}>
        <span className={`absolute inset-0 flex items-center justify-center border-2 border-[#d6ae56]/75 overflow-hidden`}
          style={{ background: FACE[col], borderRadius: radius, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>
          {PATTERN[pat] && <span className="absolute inset-0" style={{ background: PATTERN[pat](col) }} />}
          {pat === "snow" && (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"
              className={`absolute ${cream ? "text-[#a8262f]/55" : "text-white/55"}`} style={{ right: "7%", top: "8%", width: "17%", aspectRatio: "1" }}>
              <path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2" />
            </svg>
          )}
          {pat === "ribbon" && (<><span className="absolute top-0 bottom-0 left-[20%] w-2 -ml-1 bg-gradient-to-r from-[#b8893a] via-[#f1cf7a] to-[#b8893a]" />
            <span className="absolute left-0 right-0 top-[24%] h-2 -mt-1 bg-gradient-to-b from-[#b8893a] via-[#f1cf7a] to-[#b8893a]" /></>)}
          {n === 24 ? <FinaleFace radius={radius} live={live} /> : (
          <span className={`relative font-anton leading-none ${big ? "text-5xl" : "text-2xl"} ${cream ? "text-[#9b1c24]" : "text-[#fff3dc]"} drop-shadow-[0_2px_0_rgba(0,0,0,.25)]`}>{n}</span>)}
        </span>
        <span className="absolute inset-0 border-2 border-black/20" style={{ background: BACK[col], borderRadius: radius, transform: "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }} />
        {hat && <NikoHat />}
      </motion.span>
    </motion.button>
  );
});

function DoorDetail({ state, onClose, onChange }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  // Eingabe wie beim Fortschritt (Dean 2026-12-01): − Zahl +, dann Speichern; so lässt sich auch verringern
  const [draft, setDraft] = useState({});
  useEffect(() => { setDraft({}); }, [state.day]);
  const valOf = (i) => (draft[i] === undefined || draft[i] === "" ? state.parts[i].value : draft[i]);
  const stepOf = (unit) => (unit === "km" || unit === "min" ? 0.5 : unit === "m" ? 50 : 5);
  const save = async (i) => {
    if (busy || draft[i] === undefined || draft[i] === "") return;
    const v = Math.max(0, Number(valOf(i)) || 0);
    setBusy(true);
    try {
      const { data } = await api.post(`/advent/${state.day}/set`, { part: i, value: v });
      onChange(data, !!state.parts[i].exercise_key);
      setDraft((d) => { const n = { ...d }; delete n[i]; return n; });
    } catch (e) {
      toast.error(e.response?.data?.detail || t("common.error"), { duration: 2500 });
    } finally {
      setBusy(false);
    }
  };
  const add = async (i, amount) => {
    if (!(amount > 0) || busy) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/advent/${state.day}/add`, { part: i, amount });
      onChange(data, !!state.parts[i].exercise_key);
    } catch (e) {
      toast.error(e.response?.data?.detail || t("common.error"), { duration: 2500 });
    } finally {
      setBusy(false);
    }
  };
  const finish = async () => {
    setBusy(true);
    try {
      const { data } = await api.post(`/advent/${state.day}/done`);
      onChange(data, false);
      toast.success(t("advent.doneToast", { n: state.day }), { duration: 2500 });
    } catch (e) {
      toast.error(e.response?.data?.detail || t("common.error"), { duration: 2500 });
    } finally {
      setBusy(false);
    }
  };
  return (
    <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.22 }}
      className="relative bg-[#0E0E0E] border-t lg:border-t-0 border-[#CCFF00]/60 px-4 py-2.5" data-testid="advent-detail">
      <div className="flex items-center justify-between gap-3">
        <p className="shrink-0 whitespace-nowrap text-[10px] uppercase tracking-[0.3em] text-[#CCFF00]">{t("advent.door", { n: state.day })}</p>
        {!state.done && <p className="min-w-0 text-right text-[10px] leading-tight text-ink-3">{state.parts.some((p) => p.exercise_key) ? t("advent.counts") : t("advent.onlyHere")}</p>}
        {onClose && <button type="button" onClick={onClose} aria-label={t("common.close")} className="text-ink-3 hover:text-white -mr-1 p-1"><X size={16} /></button>}
      </div>
      {state.late && !state.done && <p className="text-[11px] text-[#FF8800] leading-snug">{t("advent.late")}</p>}
      <div className="mt-2 space-y-3">
        {state.parts.map((p, i) => {
          const pct = Math.min(100, (p.value / (p.amount || 1)) * 100);
          const reached = p.value >= p.amount - 1e-9;
          return (
            <div key={i} data-testid={`advent-part-${i}`}>
              <div className="flex items-center gap-3">
                <span className="text-white"><ExerciseIcon icon={ADVENT_ICONS[p.id] || "pushup"} size={24} /></span>
                <div className="flex-1 min-w-0">
                  <p className="font-anton text-xl leading-none tracking-tight uppercase">{p.unit === "x" ? t(`advent.ex.${p.id}`) : `${formatAdvent(p.amount, p.unit)} ${t(`advent.ex.${p.id}`)}`}</p>
                </div>
                <p className={`font-anton text-xl tabular-nums ${reached ? "text-[#CCFF00]" : "text-white"}`} data-testid={`advent-value-${i}`}>
                  {p.unit === "x" ? (reached ? "✓" : "0/1") : p.unit === "min" ? `${formatAdvent(p.value, "min")}/${formatAdvent(p.amount, "min")}` : `${formatAdvent(p.value, "")}/${formatAdvent(p.amount, p.unit)}`}
                </p>
              </div>
              <div className="mt-1.5 h-1.5 bg-[#1A1A1A] overflow-hidden"><div className="h-full bg-[#CCFF00] transition-[width] duration-300" style={{ width: `${pct}%` }} /></div>
              {!state.done && (
                p.unit === "x" ? (
                  !reached && <button type="button" disabled={busy} onClick={() => add(i, 1)} className="mt-2 border border-[#333] px-3 py-1.5 text-xs uppercase tracking-widest hover:border-[#CCFF00] hover:text-[#CCFF00]" data-testid={`advent-did-${i}`}>{t("advent.didIt")}</button>
                ) : (
                  <div className="mt-2 flex items-center gap-1.5">
                    <button type="button" disabled={busy} onClick={() => setDraft((d) => ({ ...d, [i]: Math.max(0, +(valOf(i) - stepOf(p.unit)).toFixed(2)) }))}
                      aria-label="−" className="w-9 h-9 border border-[#333] flex items-center justify-center text-lg hover:border-[#CCFF00] hover:text-[#CCFF00]" data-testid={`advent-minus-${i}`}>−</button>
                    <input type="number" inputMode="decimal" min="0" step={stepOf(p.unit)} value={draft[i] ?? ""} placeholder={formatAdvent(p.value, "")}
                      onChange={(e) => setDraft((d) => ({ ...d, [i]: e.target.value === "" ? "" : Number(e.target.value) }))}
                      onKeyDown={(e) => e.key === "Enter" && save(i)}
                      className="w-0 flex-1 h-9 bg-[#0A0A0A] border border-[#333] px-2 text-center font-anton text-lg text-white tabular-nums placeholder:text-ink-3 focus:outline-none focus:border-[#CCFF00]" data-testid={`advent-input-${i}`} />
                    <button type="button" disabled={busy} onClick={() => setDraft((d) => ({ ...d, [i]: +((Number(valOf(i)) || 0) + stepOf(p.unit)).toFixed(2) }))}
                      aria-label="+" className="w-9 h-9 border border-[#333] flex items-center justify-center text-lg hover:border-[#CCFF00] hover:text-[#CCFF00]" data-testid={`advent-plus-${i}`}>+</button>
                    <button type="button" disabled={busy || draft[i] === undefined || draft[i] === "" || Number(draft[i]) === p.value} onClick={() => save(i)}
                      className="h-9 border border-[#CCFF00] text-[#CCFF00] px-3 text-[11px] uppercase tracking-widest disabled:opacity-30" data-testid={`advent-save-${i}`}>{t("advent.save")}</button>
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2.5">
        {state.done ? (
          <p className="flex items-center gap-2 text-[#CCFF00] font-anton text-lg"><Check size={18} weight="bold" /> {t("advent.done")}</p>
        ) : (
          <button type="button" disabled={busy || !state.complete} onClick={finish} className="w-full bg-[#CCFF00] text-black font-bold uppercase tracking-widest text-xs py-2.5 hover:bg-[#D4FF33] disabled:opacity-40" data-testid="advent-finish">
            {state.complete ? t("advent.markDone") : t("advent.notYet")}
          </button>
        )}
      </div>
    </motion.div>
  );
}

const OPEN_KEY = `tyc_advent_open_${new Date().getFullYear()}`;
const SEL_KEY = `tyc_advent_sel_${new Date().getFullYear()}`; // zuletzt aktives Türchen (bleibt offen)

export default function AdventCalendar({ open, onClose, onProgress }) {
  const { t } = useI18n();
  const [data, setDataRaw] = useState(() => adventCache.data);
  const setData = useCallback((v) => setDataRaw((x) => {
    let n = typeof v === "function" ? v(x) : v;
    if (x?.days && n?.days && n !== x) {
      const old = Object.fromEntries(x.days.map((d) => [d.day, d]));
      const days = n.days.map((d) => (old[d.day] && JSON.stringify(old[d.day]) === JSON.stringify(d) ? old[d.day] : d));
      const same = JSON.stringify({ ...x, days: null }) === JSON.stringify({ ...n, days: null }) && days.every((d, i) => d === x.days[i]) && days.length === x.days.length;
      n = same ? x : { ...n, days };
    }
    adventCache.data = n;
    return n;
  }), []);
  const [sel, setSelRaw] = useState(() => { try { return Number(localStorage.getItem(SEL_KEY)) || null; } catch { return null; } });
  const setSel = (n) => { setSelRaw(n); try { localStorage.setItem(SEL_KEY, String(n || "")); } catch { /* egal */ } };
  const [opened, setOpened] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || "[]")); } catch { return new Set(); }
  });
  // Admin (Dean 2026-12-03): eigenen Kalender zurücksetzen (Server-Stand + geöffnete Türchen auf diesem Gerät).
  // Text nur Deutsch, wie die anderen Admin-Werkzeuge.
  const { user } = useAuth();
  const resetMine = async () => {
    if (!window.confirm("Deinen Kalender-Stand zurücksetzen? Abgehakte Türchen und Einträge nur im Türchen werden gelöscht. Normale Übungseinträge bleiben.")) return;
    try {
      await api.post("/advent/reset");
      try { localStorage.removeItem(OPEN_KEY); localStorage.removeItem(SEL_KEY); } catch { /* egal */ }
      setOpened(new Set());
      setSelRaw(null);
      await load();
      toast.success("Kalender zurückgesetzt", { duration: 2000 });
    } catch (e) {
      toast.error(e.response?.data?.detail || "Fehler", { duration: 2500 });
    }
  };
  const load = useCallback(async () => {
    try {
      const { data: d } = await api.get("/advent");
      setData(d);
    } catch {
      setData((x) => x || { active: false, days: [] });
    }
  }, [setData]);
  // Mit vorgeladenem Stand erst nach der Öffnen-Animation neu laden (sonst ruckelt es beim Aufgehen)
  useEffect(() => {
    if (!open) return undefined;
    const id = window.setTimeout(load, adventCache.data ? 520 : 0);
    return () => window.clearTimeout(id);
  }, [open, load]);
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);

  const byDay = Object.fromEntries((data?.days || []).map((d) => [d.day, d]));
  const openRef = useRef(null);
  const onOpenDoor = useCallback((n) => openRef.current?.(n), []);
  const done = (data?.days || []).filter((d) => d.done).length;
  const openDoor = (n) => {
    const s = byDay[n];
    if (!s?.unlocked) {
      toast(t("advent.locked", { n }), { id: "advent-locked", duration: 2000 });
      return;
    }
    if (s.done || opened.has(n)) { setSel(n); return; }
    const next = new Set(opened).add(n);
    setOpened(next);
    try { localStorage.setItem(OPEN_KEY, JSON.stringify([...next])); } catch { /* egal */ }
    window.setTimeout(() => setSel(n), 700); // erst aufschwingen lassen
  };
  // Unten immer das aktive Türchen (Dean 2026-12-01): offen und noch nicht abgehakt. Heute zuerst, dann die
  // zum Nachholen (neueste zuerst). Mehrere -> Reiter zum Wechseln. Ein abgehaktes kann man anschauen.
  const activeList = (data?.days || []).filter((d) => d.unlocked && !d.done && opened.has(d.day))
    .map((d) => d.day).sort((a, b) => (a === data.today ? -1 : b === data.today ? 1 : b - a));
  const selOk = sel && byDay[sel] && (opened.has(sel) || byDay[sel].done);
  const current = selOk ? sel : activeList[0] || null;
  const todayState = byDay[data?.today];
  // Ursprung der Animation = Mitte des Geschenks (relativ zum Fenster, das mittig sitzt)
  const boxRef = useRef(null);

  // Vorab berechnet, solange das Fenster unsichtbar ist (beim Öffnen kein erzwungenes Layout mehr)
  useLayoutEffect(() => {
    if (open) return undefined;
    const place = () => {
      const gift = document.querySelector('[data-testid="open-advent"]');
      const box = boxRef.current;
      if (!gift || !box) return;
      const g = gift.getBoundingClientRect();
      // Größe ohne Skalierung: offsetWidth/Height, Lage: Fenster ist zentriert
      const w = box.offsetWidth, h = box.offsetHeight;
      const left = (window.innerWidth - w) / 2, top = (window.innerHeight - h) / 2;
      box.style.transformOrigin = `${g.left + g.width / 2 - left}px ${g.top + g.height / 2 - top}px`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, data]);
  // Funkeln/Leuchten erst, wenn das Fenster ganz offen ist
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!open) { setSettled(false); return undefined; }
    const id = window.setTimeout(() => setSettled(true), 460);
    return () => window.clearTimeout(id);
  }, [open]);
  openRef.current = openDoor;
  const onChange = (state, countsForCard) => {
    setData((d) => ({ ...d, days: d.days.map((x) => (x.day === state.day ? state : x)) }));
    if (countsForCard) onProgress?.();
  };

  return (
    <>
        {/* reine CSS-Übergänge (transform/opacity laufen auf der Grafikkarte, kein Neuzeichnen je Bild) */}
        <div inert={!open} style={{ pointerEvents: open ? "auto" : "none", opacity: open ? 1 : 0, transition: `opacity ${open ? 300 : 320}ms ease`, zIndex: 70, willChange: "opacity" }} aria-hidden={!open}
          className="fixed inset-0 bg-black/85 flex items-center justify-center p-3" onClick={onClose} data-testid={open ? "advent-calendar" : "advent-calendar-closed"}>
          {/* wächst aus dem Geschenk oben rechts heraus (Dean 2026-12-01) */}
          <div ref={boxRef} className="relative w-full max-w-md lg:w-auto lg:max-w-none max-h-[96vh] bg-[radial-gradient(ellipse_at_50%_30%,#2e1709,#150b06_55%,#0A0A0A)] border border-[#CCFF00]/40 overflow-x-hidden overflow-y-auto scrollbar-dark flex flex-col [&>*]:shrink-0"
            // will-change nur während des Aufgehens: sonst behält der Browser das Bild aus der Mini-Größe und die Türchen
            // wirken pixelig, bis man heranzoomt (Dean 2026-12-03)
            style={{ willChange: open && !settled ? "transform, opacity" : "auto", transform: open ? "scale(1)" : "scale(0.06)", opacity: open ? 1 : 0,
              transition: open ? "transform 420ms cubic-bezier(.16,1,.3,1), opacity 140ms ease" : "transform 280ms cubic-bezier(.5,0,.75,0), opacity 200ms ease 80ms" }}
            onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t("advent.title")}>
            <div className="flex items-start justify-between px-5 pt-5">
              <div>
                <p className="text-[10px] uppercase tracking-[0.35em] text-[#CCFF00]">★ {t("advent.title")} ★</p>
                <p className="font-anton text-3xl tracking-tight mt-1">{data?.active ? t("advent.progress", { n: done }) : t("advent.title")}</p>
                {user?.is_admin && data?.active && (
                  <button type="button" onClick={resetMine} className="mt-1 text-[10px] uppercase tracking-widest text-ink-3 underline underline-offset-2 hover:text-[#FF8800]" data-testid="advent-reset">Zurücksetzen (Admin)</button>
                )}
              </div>
              <button type="button" onClick={onClose} aria-label={t("common.close")} className="text-ink-3 hover:text-white p-1" data-testid="advent-close"><X size={20} /></button>
            </div>
            {settled && <Snowfall />}
            {data && !data.active && <p className="px-5 mt-6 text-sm text-ink-2">{t("advent.inactive")}</p>}
            {/* Desktop (Dean 2026-12-03): alles auf einen Blick, Kalender links (Größe nach Fensterhöhe), Text/Eingabe rechts */}
            <div className="lg:flex lg:items-stretch">
            {data?.active && (
              // Kalender in fester Größe, darunter ein fester Bereich für die Eingabe (Dean 2026-12-01: nichts verschieben/quetschen)
              <div className="px-4 pt-3 pb-3 lg:w-[min(34rem,calc((96vh-130px)*0.97))] lg:shrink-0">
                <div className="grid gap-1.5 w-full" style={{ aspectRatio: "770 / 790", gridTemplateColumns: "repeat(6, 1fr)", gridTemplateRows: "repeat(7, 1fr)" }}>
                  {Object.keys(ADVENT_LAYOUT).map(Number).map((n) => (
                    <Door key={n} n={n} state={byDay[n]} isToday={n === data.today && !byDay[n]?.done} opened={opened.has(n)} onOpen={onOpenDoor} live={(n === 24 || n === data.today) && settled} hat={n === 6 && data.today === 6} />
                  ))}
                </div>
              </div>
            )}
            {data?.active && (
              <div className="min-h-[168px] flex flex-col justify-end lg:w-80 lg:justify-center lg:border-l lg:border-[#222] lg:pb-3">
                <AnimatePresence mode="wait">
                  {current ? (
                    <DoorDetail key={current} state={byDay[current]} onChange={onChange} />
                  ) : opened.size === 0 && done === 0 ? (
                    <motion.div key="intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      className="border-t lg:border-t-0 border-[#222] px-5 py-3 min-h-[168px] flex flex-col justify-center" data-testid="advent-intro">
                      {/* Text von Dean (2026-12-03) */}
                      <p className="font-anton text-2xl tracking-tight leading-tight">{t("advent.introTitle")}</p>
                      <p className="mt-2 text-sm text-ink-2 leading-snug">{t("advent.introText")}</p>
                      <p className="mt-2 text-sm text-white/90 leading-snug">{t("advent.introMissed")}</p>
                      <button type="button" onClick={() => onOpenDoor(data.today)} data-testid="advent-intro-start"
                        className="mt-3 self-start text-[11px] uppercase tracking-[0.25em] text-[#CCFF00] hover:text-white">{t("advent.introStart")}</button>
                    </motion.div>
                  ) : (
                    <motion.div key="rest" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      className="border-t lg:border-t-0 border-[#222] px-5 py-4 min-h-[168px] flex flex-col justify-center text-center" data-testid="advent-rest">
                      {todayState?.done ? (<>
                        <p className="font-anton text-2xl tracking-tight text-[#CCFF00]">{t("advent.todayDone")}</p>
                        <p className="mt-2 text-sm text-ink-2">{data.today >= 24 ? t("advent.merry") : t("advent.tomorrow", { n: data.today + 1 })}</p>
                      </>) : (
                        <p className="text-xs uppercase tracking-[0.25em] text-ink-3">{t("advent.hint")}</p>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
            </div>
          </div>
        </div>
    </>
  );
}
