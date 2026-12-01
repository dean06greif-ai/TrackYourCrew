// Fitness-Adventskalender (Dean 2026-12-01), nur im Dezember über den Geschenk-Knopf oben.
// Türchen von heute und früher gehen auf. Drin: Aufgabe des Tages mit Stand (20/30), Eintragen direkt im
// Türchen, „Fertig“ hakt ab, sobald das Ziel erreicht ist. Verpasste Türchen: doppelte Menge (Nachholen).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Check } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "../lib/api";
import { useI18n } from "../i18n";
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

function Door({ n, state, isToday, opened, onOpen }) {
  const [col, pat] = doorLook(n);
  const [c, r, cs, rs] = ADVENT_LAYOUT[n];
  const radius = ADVENT_ARCH.has(n) ? "50% 50% 8px 8px / 30px 30px 8px 8px" : "8px";
  const grid = { gridColumn: `${c + 1} / span ${cs}`, gridRow: `${r + 1} / span ${rs}`, borderRadius: radius };
  const big = rs > 1; // nur hohe Türchen bekommen die große Zahl (breite, flache passen sonst nicht)
  if (state?.done) {
    const part = state.parts[0];
    return (
      <button type="button" onClick={() => onOpen(n)} style={grid} data-testid={`advent-door-${n}`}
        className="relative flex flex-col items-center justify-center gap-0.5 border-2 border-[#d6ae56]/45 bg-[radial-gradient(circle_at_50%_42%,#3d2614,#1b100a_70%)] shadow-[inset_0_6px_14px_rgba(0,0,0,.75)] overflow-hidden">
        <span className="absolute left-1.5 top-0.5 font-anton text-[11px] text-[#fff3dc]/45">{n}</span>
        <Check size={14} weight="bold" className="absolute right-1 top-1 text-[#CCFF00]" />
        <span className="text-[#fff3dc]/80"><ExerciseIcon icon={ADVENT_ICONS[part.id] || "pushup"} size={big ? 34 : 24} /></span>
        {part.unit !== "x" && (
          <span className={`font-anton leading-none text-[#CCFF00] ${big ? "text-lg" : "text-[11px]"}`}>
            {part.unit ? formatAdvent(part.amount, part.unit) : `×${formatAdvent(part.amount, "")}`}
          </span>
        )}
      </button>
    );
  }
  const unlocked = state?.unlocked;
  const cream = col === "cream";
  const part = state?.parts?.[0];
  // Türchen richtig öffnen (Dean 2026-12-01): Vorderseite schwingt an der linken Kante auf, Rückseite einfarbig,
  // dahinter Licht mit Icon und Stand. Bleibt offen (gemerkt), bis es abgehakt ist.
  return (
    <motion.button type="button" onClick={() => onOpen(n)} style={{ ...grid, perspective: 600, zIndex: opened ? 5 : 1 }} data-testid={`advent-door-${n}`}
      animate={isToday ? { boxShadow: ["0 0 0 2px #CCFF00, 0 0 8px rgba(204,255,0,.4)", "0 0 0 2px #CCFF00, 0 0 22px rgba(204,255,0,.9)"] } : {}}
      transition={isToday ? { duration: 1.1, repeat: Infinity, repeatType: "reverse" } : {}}
      className="relative">
      {unlocked && (
        <span className="absolute inset-0 overflow-hidden flex flex-col items-center justify-center gap-0.5"
          style={{ borderRadius: radius, background: "radial-gradient(circle at 50% 55%, #fff9d6 0, #ffd36b 24%, #ff8a00 62%, #4a1d00 100%)" }}>
          {opened && part && (<>
            <span className="text-[#3a1a00]"><ExerciseIcon icon={ADVENT_ICONS[part.id] || "pushup"} size={big ? 34 : 22} /></span>
            <span className={`font-anton leading-none text-[#3a1a00] tabular-nums ${big ? "text-base" : "text-[10px]"}`}>
              {part.unit === "x" ? "" : `${formatAdvent(part.value, part.unit === "min" ? "min" : "")}/${formatAdvent(part.amount, part.unit === "min" ? "min" : "")}`}
            </span>
          </>)}
        </span>
      )}
      <motion.span className="absolute inset-0" style={{ transformOrigin: "0% 50%", transformStyle: "preserve-3d", borderRadius: radius }}
        initial={false} animate={{ rotateY: opened ? -105 : 0 }} transition={{ duration: 0.65, ease: [0.3, 1.4, 0.5, 1] }}>
        <span className={`absolute inset-0 flex items-center justify-center border-2 border-[#d6ae56]/75 overflow-hidden`}
          style={{ background: FACE[col], borderRadius: radius, backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>
          {PATTERN[pat] && <span className="absolute inset-0" style={{ background: PATTERN[pat](col) }} />}
          {pat === "ribbon" && (<><span className="absolute top-0 bottom-0 left-[20%] w-2 -ml-1 bg-gradient-to-r from-[#b8893a] via-[#f1cf7a] to-[#b8893a]" />
            <span className="absolute left-0 right-0 top-[24%] h-2 -mt-1 bg-gradient-to-b from-[#b8893a] via-[#f1cf7a] to-[#b8893a]" /></>)}
          <span className={`relative font-anton leading-none ${big ? "text-5xl" : "text-2xl"} ${cream ? "text-[#9b1c24]" : "text-[#fff3dc]"} drop-shadow-[0_2px_0_rgba(0,0,0,.25)]`}>{n}</span>
          {unlocked && !isToday && <span className="absolute right-1.5 top-1.5 w-2 h-2 rounded-full bg-[#CCFF00]" />}
        </span>
        <span className="absolute inset-0 border-2 border-black/20" style={{ background: BACK[col], borderRadius: radius, transform: "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }} />
      </motion.span>
    </motion.button>
  );
}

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
      className="relative bg-[#0E0E0E] border-t border-[#CCFF00]/60 px-4 py-2.5" data-testid="advent-detail">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] uppercase tracking-[0.3em] text-[#CCFF00]">{t("advent.door", { n: state.day })} · {t("advent.date", { n: state.day })}</p>
        {!state.done && <p className="text-[10px] text-ink-3 truncate">{state.parts.some((p) => p.exercise_key) ? t("advent.counts") : t("advent.onlyHere")}</p>}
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
  const setData = useCallback((v) => setDataRaw((x) => { const n = typeof v === "function" ? v(x) : v; adventCache.data = n; return n; }), []);
  const [sel, setSelRaw] = useState(() => { try { return Number(localStorage.getItem(SEL_KEY)) || null; } catch { return null; } });
  const setSel = (n) => { setSelRaw(n); try { localStorage.setItem(SEL_KEY, String(n || "")); } catch { /* egal */ } };
  const [opened, setOpened] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || "[]")); } catch { return new Set(); }
  });
  const load = useCallback(async () => {
    try {
      const { data: d } = await api.get("/advent");
      setData(d);
    } catch {
      setData((x) => x || { active: false, days: [] });
    }
  }, [setData]);
  useEffect(() => { if (open) load(); }, [open, load]);
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);

  const byDay = Object.fromEntries((data?.days || []).map((d) => [d.day, d]));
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
  const [origin, setOrigin] = useState("calc(100% - 28px) -60px");
  useLayoutEffect(() => {
    if (!open) return;
    const gift = document.querySelector('[data-testid="open-advent"]');
    const box = boxRef.current;
    if (!gift || !box) return;
    const g = gift.getBoundingClientRect();
    // Größe ohne Skalierung: offsetWidth/Height, Lage: Fenster ist zentriert
    const w = box.offsetWidth, h = box.offsetHeight;
    const left = (window.innerWidth - w) / 2, top = (window.innerHeight - h) / 2;
    setOrigin(`${g.left + g.width / 2 - left}px ${g.top + g.height / 2 - top}px`);
  }, [open]);
  const onChange = (state, countsForCard) => {
    setData((d) => ({ ...d, days: d.days.map((x) => (x.day === state.day ? state : x)) }));
    if (countsForCard) onProgress?.();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div key="advent" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
          className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3" onClick={onClose} data-testid="advent-calendar">
          {/* wächst aus dem Geschenk oben rechts heraus (Dean 2026-12-01) */}
          <motion.div ref={boxRef} className="relative w-full max-w-md max-h-[96vh] bg-[radial-gradient(ellipse_at_50%_30%,#2e1709,#150b06_55%,#0A0A0A)] border border-[#CCFF00]/40 overflow-hidden flex flex-col"
            style={{ transformOrigin: origin }}
            initial={{ scale: 0.06, opacity: 0, borderRadius: 24 }}
            animate={{ scale: 1, opacity: 1, borderRadius: 0, transition: { duration: 0.42, ease: [0.16, 1, 0.3, 1], opacity: { duration: 0.14 } } }}
            exit={{ scale: 0.06, opacity: 0, borderRadius: 24, transition: { duration: 0.28, ease: [0.5, 0, 0.75, 0], opacity: { duration: 0.2, delay: 0.08 } } }}
            onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t("advent.title")}>
            <div className="flex items-start justify-between px-5 pt-5">
              <div>
                <p className="text-[10px] uppercase tracking-[0.35em] text-[#CCFF00]">★ {t("advent.title")} ★</p>
                <p className="font-anton text-3xl tracking-tight mt-1">{data?.active ? t("advent.progress", { n: done }) : t("advent.title")}</p>
              </div>
              <button type="button" onClick={onClose} aria-label={t("common.close")} className="text-ink-3 hover:text-white p-1" data-testid="advent-close"><X size={20} /></button>
            </div>
            {data && !data.active && <p className="px-5 mt-6 text-sm text-ink-2">{t("advent.inactive")}</p>}
            {data?.active && (
              // Kalender in fester Größe, darunter ein fester Bereich für die Eingabe (Dean 2026-12-01: nichts verschieben/quetschen)
              <div className="px-4 pt-3 pb-3">
                <div className="grid gap-1.5 w-full" style={{ aspectRatio: "770 / 690", gridTemplateColumns: "repeat(6, 1fr)", gridTemplateRows: "repeat(7, 1fr)" }}>
                  {Object.keys(ADVENT_LAYOUT).map(Number).map((n) => (
                    <Door key={n} n={n} state={byDay[n]} isToday={n === data.today && !byDay[n]?.done} opened={opened.has(n)} onOpen={openDoor} />
                  ))}
                </div>
              </div>
            )}
            {data?.active && (
              <div className="min-h-[168px] flex flex-col justify-end">
                {current && (activeList.length > 1 || !activeList.includes(current)) && (
                  <div className="flex gap-1.5 px-4 pt-2 overflow-x-auto scrollbar-dark" data-testid="advent-tabs">
                    {[...new Set([...activeList, current])].map((n) => {
                      const st = byDay[n];
                      const on = n === current;
                      return (
                        <button key={n} type="button" onClick={() => setSel(n)} data-testid={`advent-tab-${n}`}
                          className={`shrink-0 px-2.5 py-1 text-[10px] uppercase tracking-widest border ${on ? "border-[#CCFF00] text-[#CCFF00]" : "border-[#333] text-ink-2"}`}>
                          {t("advent.door", { n })}{st?.done ? " ✓" : st?.late ? ` · ${t("advent.catchUp")}` : n === data.today ? ` · ${t("advent.today")}` : ""}
                        </button>
                      );
                    })}
                  </div>
                )}
                <AnimatePresence mode="wait">
                  {current ? (
                    <DoorDetail key={current} state={byDay[current]} onChange={onChange} />
                  ) : opened.size === 0 && done === 0 ? (
                    <motion.div key="intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      className="border-t border-[#222] px-5 py-3 min-h-[168px] flex flex-col justify-center" data-testid="advent-intro">
                      <p className="font-anton text-2xl tracking-tight leading-none">{t("advent.introTitle")}</p>
                      <p className="mt-2 text-sm text-ink-2 leading-snug">{t("advent.introText")}</p>
                      <p className="mt-3 text-[11px] uppercase tracking-[0.25em] text-[#CCFF00]">{t("advent.introStart", { n: data.today })}</p>
                    </motion.div>
                  ) : (
                    <motion.div key="rest" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      className="border-t border-[#222] px-5 py-4 min-h-[168px] flex flex-col justify-center text-center" data-testid="advent-rest">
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
