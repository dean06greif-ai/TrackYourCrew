import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, ArrowRight, ArrowLeft, Check, Lightning, TrendUp, UsersThree, Microphone, HandTap } from "@phosphor-icons/react";
import { useAuth } from "../contexts/AuthContext";
import { useI18n } from "../i18n";
import { InviteBox } from "./CrewRequests";
import { TOUR_STEPS, placeCard, TOUR_PAD as PAD, TOUR_GAP as GAP, TOUR_EDGE as EDGE } from "../lib/tour";

// Rahmen (4 px) liegt mittig auf der Kante des Ziels und überdeckt so dessen eigenen Rand.
const HEADER = 84; // feste Kopfzeile im Dashboard: Ziele nicht darunter schieben
const CARD_GUESS = 230; // Höhe der Erklärkarte, bevor sie gemessen ist
const NEON = "#CCFF00";

// Finger, der zweimal tippt (Karte umdrehen).
function DoubleTap({ rect }) {
  return (
    <motion.div
      aria-hidden
      className="absolute pointer-events-none"
      style={{ left: rect.left + rect.width / 2 - 28, top: rect.top + Math.min(rect.height / 2, 160) - 28 }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      data-testid="tour-doubletap"
    >
      <motion.span
        className="absolute left-1 top-1 w-12 h-12 rounded-full border-2 border-white"
        animate={{ scale: [0.6, 1.5, 0.6, 1.5, 0.6], opacity: [0, 0.9, 0, 0.9, 0] }}
        transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 0.8, times: [0, 0.2, 0.4, 0.6, 1] }}
      />
      <motion.span
        className="block text-white drop-shadow-[0_0_10px_rgba(0,0,0,0.9)]"
        animate={{ y: [0, 6, 0, 6, 0], scale: [1, 0.9, 1, 0.9, 1] }}
        transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 0.8, times: [0, 0.2, 0.4, 0.6, 1] }}
      >
        <HandTap size={56} weight="fill" />
      </motion.span>
    </motion.div>
  );
}

// Tutorial auf der echten Seite: hebt ein Element mit EINEM weißen Rahmen hervor, der Rest ist
// abgedunkelt. Reine Runde durch die App – weiter/zurück mit den Pfeilen (auch ←/→, Esc beendet),
// nichts muss man selbst tun. Klicks gehen ganz normal an die Seite durch.
export default function GuidedTour({ step, onStep, onEnd, onNeed }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const cfg = TOUR_STEPS[step];
  const welcome = cfg?.id === "welcome";
  const [rect, setRect] = useState(null);
  // Erst zeigen, wenn die Seite zur Ruhe gekommen ist (Formular geöffnet, fertig gescrollt) –
  // sonst springen Rahmen und Karte beim Weiterklicken hin und her (Dean 2026-11-30).
  const [settled, setSettled] = useState(false);
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  const cardRef = useRef(null);
  const [cardH, setCardH] = useState(0);
  const cardHRef = useRef(0);
  const total = TOUR_STEPS.length;
  const onNeedRef = useRef(onNeed);
  onNeedRef.current = onNeed;
  const last = step === total - 1;

  // Beenden/Fertig: alles schließen, was die Tour geöffnet hat (Formular, Crew, umgedrehte Karte).
  const finish = useCallback(() => { onNeedRef.current?.("end"); onEnd(); }, [onEnd]);
  const next = useCallback(() => (last ? finish() : onStep(step + 1)), [last, finish, onStep, step]);
  const back = useCallback(() => { if (step > 0) onStep(step - 1); }, [onStep, step]);
  // Ziel öffnen lassen, suchen, so ins Bild holen, dass auch die Erklärkarte Platz hat, laufend vermessen.
  useEffect(() => {
    if (!cfg) return undefined;
    let scrolled = false;
    let timer = 0;
    let lastKey = "";
    let same = 0;
    let shown = false;
    const started = Date.now();
    setSettled(!cfg.target);
    if (cfg.needs) onNeedRef.current?.(cfg.needs);
    const measure = () => {
      if (!cfg.target) { setRect(null); return; }
      const els = [...document.querySelectorAll(`[data-tour="${cfg.target}"]`)];
      const el = els.find((e) => e.getClientRects().length && e.getBoundingClientRect().width > 0);
      if (el) {
        if (!scrolled) {
          scrolled = true;
          const r0 = el.getBoundingClientRect();
          const docTop = r0.top + window.scrollY;
          if (docTop < HEADER) {
            window.scrollTo({ top: 0, behavior: "smooth" });
          } else {
            const need = r0.height + GAP + (cardHRef.current || CARD_GUESS);
            const room = window.innerHeight - HEADER - EDGE;
            // passt Ziel + Karte untereinander: mittig; sonst Ziel nach oben (Karte daneben/darunter)
            const want = need <= room ? HEADER + (room - need) / 2 : HEADER;
            window.scrollTo({ top: Math.max(0, docTop - want), behavior: "smooth" });
          }
        }
        let r = el.getBoundingClientRect();
        // Teile, die über das Ziel hinausragen (z. B. „DU“-Abzeichen), mit in den Rahmen nehmen
        el.querySelectorAll("[data-tour-extend]").forEach((x) => {
          const b = x.getBoundingClientRect();
          if (!b.width) return;
          const left = Math.min(r.left, b.left);
          const top = Math.min(r.top, b.top);
          r = { left, top, width: Math.max(r.left + r.width, b.left + b.width) - left, height: Math.max(r.top + r.height, b.top + b.height) - top };
        });
        const key = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
        same = key === lastKey ? same + 1 : 0;
        if (key !== lastKey) {
          lastKey = key;
          if (shown) setRect({ left: r.left, top: r.top, width: r.width, height: r.height });
        }
        // 3 gleiche Messungen hintereinander (~0,45 s) = Seite steht -> jetzt einblenden
        if (!shown && (same >= 2 || Date.now() - started > 2500)) {
          shown = true;
          setRect({ left: r.left, top: r.top, width: r.width, height: r.height });
          setSettled(true);
        }
      } else if (lastKey !== "none") {
        lastKey = "none";
        same = 0;
        if (shown) setRect(null);
      }
      timer = window.setTimeout(measure, 150);
    };
    measure();
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    // Vorführung „doppelt tippen“: nach zwei Tipps dreht sich die Karte um, beim Verlassen zurück.
    let demoTimer = 0;
    if (cfg.demo === "doubletap") demoTimer = window.setTimeout(() => onNeedRef.current?.("card-back"), 2600);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(demoTimer);
      window.removeEventListener("resize", onResize);
      if (cfg.demo === "doubletap") onNeedRef.current?.("card-front");
    };
  }, [cfg]);

  // Tastatur: → weiter, ← zurück, Esc beenden (nicht während man tippt).
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "");
      if (e.key === "Escape") finish();
      else if (!typing && e.key === "ArrowRight") next();
      else if (!typing && e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back, finish]);

  useLayoutEffect(() => {
    if (cardRef.current) {
      const h = cardRef.current.getBoundingClientRect().height;
      cardHRef.current = h;
      setCardH(h);
    }
  }, [step, rect, vp]);

  if (!cfg) return null;

  const cardW = Math.min(welcome ? 400 : 340, vp.w - 2 * EDGE);
  const spot = settled && rect && { left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 };
  const pos = placeCard(spot, { w: cardW, h: cardH || CARD_GUESS }, vp);

  return createPortal(
    // Ganz oben, auch über den Hinweis-Meldungen (sonner), damit nichts die Erklärung verdeckt.
    <div className="fixed inset-0 pointer-events-none" style={{ zIndex: 2147483000 }} data-testid="guided-tour">
      <AnimatePresence>
        {spot ? (
          <motion.div
            key={`spot-${step}`}
            initial={{ opacity: 0, ...spot }}
            animate={{ opacity: 1, ...spot }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="absolute border-4 border-white"
            style={{ boxShadow: "0 0 0 9999px rgba(0,0,0,0.68), 0 0 18px 2px rgba(255,255,255,0.6)" }}
            data-testid="tour-spotlight"
          />
        ) : (
          <motion.div key="dim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/60" />
        )}
      </AnimatePresence>

      {spot && cfg.demo === "doubletap" && <DoubleTap rect={rect} />}

      <motion.div
        ref={cardRef}
        key={step}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="absolute pointer-events-auto bg-[#0E0E0E] border border-[#CCFF00] shadow-[0_10px_40px_rgba(0,0,0,0.7)] p-4"
        style={{ width: cardW, left: pos.left, top: Math.max(EDGE, pos.top), visibility: cardH && settled ? "visible" : "hidden" }}
        role="dialog"
        aria-live="polite"
        aria-label={t(`tour.${cfg.id}.title`)}
        data-testid="tour-card"
      >
        {/* Fortschritt: ein Balken je Schritt */}
        <div className="flex gap-1 mb-3" aria-hidden>
          {TOUR_STEPS.map((s, i) => (
            <span key={s.id} className="h-[3px] flex-1" style={{ background: i <= step ? NEON : "#2A2A2A" }} />
          ))}
        </div>
        <div className="flex items-start justify-between gap-3">
          <p className="text-[10px] uppercase tracking-[0.3em] leading-4" style={{ color: NEON }}>
            {t("tour.step", { n: step + 1, total })}
          </p>
          <button type="button" onClick={finish} aria-label={t("tour.end")} title={t("tour.end")} className="-mt-1 -mr-1 w-6 h-6 flex items-center justify-center text-ink-3 hover:text-white" data-testid="tour-close">
            <X size={14} weight="bold" />
          </button>
        </div>
        {welcome && <Lightning size={30} weight="fill" className="mt-2" style={{ color: NEON }} />}
        <p className={`font-anton uppercase tracking-tight text-white mt-1 ${welcome ? "text-3xl" : "text-xl"}`}>{t(`tour.${cfg.id}.title`, { name: (user?.name || "").split(" ")[0] })}</p>
        <p className="text-sm text-ink-2 leading-relaxed mt-1">{t(`tour.${cfg.id}.text`)}</p>
        {welcome && (
          <ul className="mt-3 space-y-2" data-testid="tour-welcome-points">
            {[[TrendUp, "p1"], [UsersThree, "p2"], [Microphone, "p3"]].map(([Icon, k]) => (
              <li key={k} className="flex items-start gap-2.5 text-sm text-white leading-snug">
                <Icon size={18} weight="bold" className="shrink-0 mt-0.5" style={{ color: NEON }} />
                <span>{t(`tour.welcome.${k}`)}</span>
              </li>
            ))}
          </ul>
        )}
        {/* Letzter Schritt: eigener Einladungslink zum Teilen (Dean 2026-11-30) */}
        {cfg.id === "crew" && <div className="mt-3"><InviteBox compact /></div>}
        <div className="flex items-center justify-between gap-3 mt-4">
          <button type="button" onClick={finish} className="text-[10px] uppercase tracking-widest text-ink-3 hover:text-white" data-testid="tour-end">
            {t("tour.end")}
          </button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={back}
                aria-label={t("tour.back")}
                title={t("tour.back")}
                className="w-10 h-10 flex items-center justify-center border border-[#333] text-ink-2 hover:text-white hover:border-[#555] transition-colors"
                data-testid="tour-back"
              >
                <ArrowLeft size={18} weight="bold" />
              </button>
            )}
            <button
              type="button"
              onClick={next}
              aria-label={last ? t("tour.done") : t("tour.next")}
              title={last ? t("tour.done") : t("tour.next")}
              className="h-10 min-w-10 px-3 flex items-center justify-center gap-2 bg-[#CCFF00] text-black font-bold uppercase tracking-widest text-xs hover:bg-[#D4FF33] transition-colors"
              data-testid="tour-next"
            >
              {welcome ? (<>{t("tour.go")}<ArrowRight size={18} weight="bold" /></>) : last ? (<><Check size={18} weight="bold" />{t("tour.done")}</>) : <ArrowRight size={18} weight="bold" />}
            </button>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
}
