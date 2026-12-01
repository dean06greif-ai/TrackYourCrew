// Ready-Check für Herausforderungen (Dean 2026-11-26): Wer herausgefordert wird, bekommt ein Fenster
// mit einem Balken, der in 60 Sekunden abläuft. Annehmen = verbindlich (kein Zurück), sonst verpasst.
// Seit 2026-12-01 kein Popup mehr von selbst: erst eine Meldung unten, Antippen öffnet das Fenster,
// erst dann laufen die 60 Sekunden (auch „Öffnen“ in der Challenge-Kachel, Ereignis CHALLENGE_OPEN_EVENT).
// Eigene Sounds (utils/soundEffects): Signal beim Erscheinen, Bestätigung beim Annehmen.
import { useEffect, useMemo, useRef, useState } from "react";
import { UsersThree, Check, X } from "@phosphor-icons/react";
import { toast } from "sonner";
import { api } from "../lib/api";
import { useI18n } from "../i18n";
import { formatAmount } from "../lib/amount";
import { exerciseLabel, detectExerciseKind } from "../lib/exercises";
import { avatarSrc } from "../lib/api";
import ExerciseIcon from "./ExerciseIcon";
import { useChallenges, CHALLENGES_EVENT, CHALLENGE_OPEN_EVENT } from "./Challenges";
import { VsIcon } from "./CardActions";
import { challengeCandidates } from "../lib/challengeMatch";
import { startChallengeLoop, playChallengeAccept, playChallengeDecline, playChallengeNotify, preloadChallengeSounds } from "../utils/soundEffects";

export default function ChallengeReadyCheck({ board, meId }) {
  const { t, locale } = useI18n();
  const [list] = useChallenges(!!meId);
  const handled = useRef(new Set()); // schon gezeigt und erledigt (angenommen/abgelehnt/verpasst)
  const [cur, setCur] = useState(null); // { c, deadline }
  const [now, setNow] = useState(Date.now());
  const [phase, setPhase] = useState("ask"); // ask | busy | accepted
  const [pick, setPick] = useState("");

  // App wieder sichtbar (Dean 2026-11-29): neu laden, erst dann starten die 60 Sekunden
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState === "visible");
  useEffect(() => {
    const h = () => {
      const v = document.visibilityState === "visible";
      setVisible(v);
      if (v) window.dispatchEvent(new Event(CHALLENGES_EVENT));
    };
    document.addEventListener("visibilitychange", h);
    return () => document.removeEventListener("visibilitychange", h);
  }, []);

  // Öffnen = dem Server „gesehen“ melden (ab jetzt laufen die 60 s) -> Fenster
  const opening = useRef(false);
  const open = (id) => {
    if (cur || opening.current) return;
    opening.current = true;
    api.post(`/challenges/${id}/seen`)
      .then(({ data }) => {
        if (data?.my_status !== "invited" || !(data.expires_in > 0)) {
          handled.current.add(id);
          window.dispatchEvent(new Event(CHALLENGES_EVENT));
          return;
        }
        setCur({ c: data, deadline: Date.now() + data.expires_in * 1000 });
        setPhase("ask");
        setPick("");
      })
      .catch(() => {}) // offline: später erneut
      .finally(() => { opening.current = false; });
  };
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const h = (e) => openRef.current(e.detail);
    window.addEventListener(CHALLENGE_OPEN_EVENT, h);
    return () => window.removeEventListener(CHALLENGE_OPEN_EVENT, h);
  }, []);

  // Offene Einladung: schon geöffnet (Frist läuft) -> Fenster wieder zeigen, sonst nur die Meldung
  const [hidden, setHidden] = useState(() => new Set()); // Meldung weggeklickt (bleibt in der Kachel)
  const invite = list?.find((x) => x.my_status === "invited" && x.expires_in > 0 && !handled.current.has(x.id)) || null;
  useEffect(() => {
    if (!cur && invite?.seen && visible) openRef.current(invite.id);
  }, [invite, cur, visible]);
  const notified = useRef(new Set());
  useEffect(() => {
    if (!invite || invite.seen || cur || notified.current.has(invite.id)) return;
    notified.current.add(invite.id);
    playChallengeNotify();
  }, [invite, cur]);

  // Sounds gleich beim Öffnen des Dashboards laden (dann startet der Sound beim Herausfordern sofort)
  useEffect(() => { preloadChallengeSounds(); }, []);

  // Sound läuft die ganze Annahme-Phase, in den letzten 10 s drängender; endet sofort danach
  const loop = useRef(null);
  const curId = cur?.c.id;
  useEffect(() => {
    if (!curId) return undefined;
    loop.current = startChallengeLoop();
    return () => { loop.current?.stop(); loop.current = null; };
  }, [curId]);

  // Balken: 10× pro Sekunde, bei 0 -> verpasst
  useEffect(() => {
    if (!cur || phase === "accepted") return undefined;
    const iv = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(iv);
  }, [cur, phase]);
  const left = cur ? Math.max(0, cur.deadline - now) : 0;
  useEffect(() => { loop.current?.setUrgent(left > 0 && left < 10000); }, [left]);
  useEffect(() => {
    if (!cur || phase !== "ask" || left > 0) return;
    handled.current.add(cur.c.id);
    playChallengeDecline();
    const from = cur.c.participants.find((p) => p.user_id === cur.c.creator_id)?.name || "";
    toast(t("chal.rc.missed", { name: from }), { id: `rc-missed-${cur.c.id}`, duration: 4000 });
    setCur(null);
    window.dispatchEvent(new Event(CHALLENGES_EVENT));
  }, [left, cur, phase, t]);

  // Passende eigene Übung (gleiche Einheit, am liebsten gleiche Art)
  const c = cur?.c;
  const myExercises = useMemo(() => ((board?.users || []).find((u) => u.user_id === meId)?.exercises || []).filter((e) => e.type !== "activity" && !e.paused), [board, meId]);
  const candidates = useMemo(() => challengeCandidates(myExercises, c?.ex), [myExercises, c]);
  const kind = c?.ex ? detectExerciseKind(c.ex.name) : null;
  const preferred = candidates.find((e) => kind && detectExerciseKind(e.name) === kind) || candidates[0];
  const chosen = pick || preferred?.key || "";

  if (!c) {
    if (!invite || invite.seen || hidden.has(invite.id)) return null;
    const by = invite.participants.find((p) => p.user_id === invite.creator_id)?.name || "";
    return (
      <div className="fixed inset-x-0 bottom-4 z-[55] flex justify-center px-4 pointer-events-none" data-testid="challenge-notice">
        <div className="pointer-events-auto w-full max-w-md flex items-center gap-3 border border-[#CCFF00]/60 bg-[#0B0B0B]/95 backdrop-blur px-3 py-2.5 shadow-[0_0_40px_rgba(204,255,0,0.15)] animate-[rc-notice_.3s_ease-out]">
          <span>{invite.kind === "team" ? <UsersThree size={22} weight="bold" className="text-[#CCFF00]" /> : <VsIcon size={28} state="open" />}</span>
          <button type="button" onClick={() => open(invite.id)} className="flex-1 min-w-0 text-left" data-testid="challenge-notice-open">
            <p className="text-sm text-white leading-tight truncate">{t("chal.live.created", { name: by })}</p>
            <p className="text-[10px] uppercase tracking-widest text-ink-3 mt-0.5 truncate">
              {invite.ex ? `${exerciseLabel(invite.ex)} · ` : ""}{t("chal.notice.tap")}
            </p>
          </button>
          <button type="button" onClick={() => open(invite.id)} className="bg-[#CCFF00] text-black font-bold uppercase tracking-widest text-[11px] px-3 py-2 hover:bg-[#D4FF33]">
            {t("chal.open")}
          </button>
          <button type="button" aria-label={t("common.close")} onClick={() => setHidden((s) => new Set(s).add(invite.id))} className="text-ink-3 hover:text-white p-1" data-testid="challenge-notice-hide">
            <X size={14} weight="bold" />
          </button>
        </div>
      </div>
    );
  }
  const from = c.participants.find((p) => p.user_id === c.creator_id)?.name || "";
  const total = (c.accept_seconds || 60) * 1000;
  const pct = Math.max(0, Math.min(100, (left / total) * 100));
  const urgent = left < 10000;
  // Farbton: 75 (Neon-Gelbgrün) bei vollem Balken -> 0 (Rot) am Ende
  const barHue = Math.round(75 * Math.min(1, pct / 70));

  const close = () => {
    handled.current.add(c.id);
    setCur(null);
    window.dispatchEvent(new Event(CHALLENGES_EVENT));
  };
  const accept = async () => {
    if (!chosen || phase !== "ask") return;
    setPhase("busy");
    loop.current?.stop();
    try {
      await api.post(`/challenges/${c.id}/accept`, { to_key: chosen });
      playChallengeAccept();
      setPhase("accepted");
      window.setTimeout(close, 1400);
    } catch (e) {
      toast.error(e.response?.data?.detail || t("common.error"), { duration: 3000 });
      close();
    }
  };
  const decline = async () => {
    loop.current?.stop();
    playChallengeDecline();
    setPhase("busy");
    try { await api.post(`/challenges/${c.id}/decline`); } catch { /* egal: verfällt sonst */ }
    close();
  };

  // Wer gegen wen (Dean 2026-11-30: übersichtlicher und smarter): Bild/Name + Stand dieser Woche
  const users = board?.users || [];
  const creator = users.find((u) => u.user_id === c.creator_id);
  const me = users.find((u) => u.user_id === meId);
  const theirVal = Number(creator?.values?.[c.ex?.key]) || 0;
  const myVal = Number(me?.values?.[chosen]) || 0;
  const unit = c.ex?.unit || "";
  // als Funktion, nicht als Komponente: sonst würde das Bild bei jedem Tick neu eingesetzt
  const avatar = (u, label, val) => (
    <div className="flex flex-col items-center min-w-0 flex-1">
      {u?.picture ? (
        <img src={avatarSrc(u.picture)} alt="" className="w-16 h-16 object-cover border-2 border-[#333]" />
      ) : (
        <div className="w-16 h-16 border-2 border-[#333] bg-[#141414] flex items-center justify-center font-anton text-2xl">{(u?.name || "?").charAt(0).toUpperCase()}</div>
      )}
      <p className="mt-2 font-anton text-lg leading-tight truncate max-w-full">{label}</p>
      {c.ex && <p className="text-xs text-ink-2 tabular-nums">{formatAmount(val, unit, locale)}</p>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" data-testid="ready-check">
      <div className="w-full max-w-md border border-[#CCFF00]/60 bg-[#0B0B0B] shadow-[0_0_60px_rgba(204,255,0,0.15)]" role="dialog" aria-modal="true">
        <div className="p-5 text-center">
          <p className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.35em] text-[#CCFF00]">
            {phase === "accepted" ? <Check size={12} weight="bold" /> : c.kind === "team" ? <UsersThree size={12} weight="fill" /> : <VsIcon size={16} state="open" />}
            {t(c.kind === "team" ? "chal.rc.kickerTeam" : "chal.rc.kickerDuel")}
          </p>
          <h2 className="font-anton text-3xl leading-tight tracking-tight mt-3">
            {phase === "accepted" ? t("chal.rc.accepted") : t("chal.live.created", { name: from })}
          </h2>
          {c.ex && (
            <p className="mt-2 font-anton text-lg tracking-tight flex items-center justify-center gap-2" style={{ color: c.ex.color }}>
              <ExerciseIcon icon={c.ex.icon} size={18} /> {exerciseLabel(c.ex)}
            </p>
          )}

          {/* Du gegen sie bzw. ihr zusammen – mit dem Stand dieser Woche */}
          <div className="mt-5 flex items-center gap-3" data-testid="rc-versus">
            {avatar(creator, from, theirVal)}
            {c.kind === "team"
              ? <span className="font-anton text-2xl text-[#CCFF00] shrink-0">+</span>
              : <span className="shrink-0"><VsIcon size={52} state={phase === "accepted" ? "active" : "open"} /></span>}
            {avatar(me, t("chal.rc.you"), myVal)}
          </div>
          <p className="mt-3 text-[10px] uppercase tracking-widest text-ink-3">{t("chal.rc.thisWeek")}</p>
          <p className="mt-2 text-sm text-ink-2">
            {c.kind === "team" && c.ex
              ? t("chal.rc.teamRule", { target: formatAmount(c.target, unit, locale) })
              : t("chal.rc.duelRule")}
          </p>

          {phase !== "accepted" && candidates.length > 1 && (
            <div className="mt-4">
              <p className="text-[10px] uppercase tracking-widest text-ink-3 mb-2">{t("chal.rc.pick")}</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {candidates.map((e) => (
                  <button key={e.key} type="button" onClick={() => setPick(e.key)}
                    className={`px-2.5 py-1.5 text-xs border ${chosen === e.key ? "border-[#CCFF00] text-[#CCFF00]" : "border-[#333] text-ink-2"}`}
                    data-testid={`rc-pick-${e.key}`}>
                    {exerciseLabel(e)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {phase !== "accepted" && !candidates.length && <p className="mt-4 text-xs text-[#FF8800]">{t("chal.noMatch")}</p>}
        </div>

        {phase !== "accepted" && (
          <>
            {/* ablaufender Balken als Zündschnur (Dean 2026-12-01: Abbrennen im Balken, kein Punkt):
                vorne der noch frische Teil (Neon -> Rot, Lichtschimmer), an der Kante glüht er weiß-orange,
                dahinter bleibt ein verkohlter Rest mit nachglimmender Glut; in den letzten 10 s pulsiert er */}
            <div className="relative h-2.5 bg-[#141414] overflow-visible" data-testid="rc-bar">
              {/* verkohlter Rest */}
              <div
                aria-hidden
                className="absolute inset-y-0 right-0"
                style={{
                  left: `${pct}%`,
                  transition: "left 100ms linear",
                  background: "linear-gradient(90deg, rgba(255,110,20,.85) 0, #6b2a0c 5px, #2a150b 22px, #1a120e 60px, #151210 100%)",
                }}
              >
                <span
                  className="absolute inset-0"
                  style={{
                    backgroundImage: "radial-gradient(circle at 30% 40%, rgba(255,90,0,.55) 0 1px, transparent 1.6px), radial-gradient(circle at 75% 70%, rgba(255,140,40,.4) 0 0.8px, transparent 1.4px)",
                    backgroundSize: "11px 100%, 17px 100%",
                    maskImage: "linear-gradient(90deg, #000 0, rgba(0,0,0,.6) 40px, transparent 140px)",
                    WebkitMaskImage: "linear-gradient(90deg, #000 0, rgba(0,0,0,.6) 40px, transparent 140px)",
                    animation: "rc-ember 1.3s ease-in-out infinite",
                  }}
                />
              </div>
              {/* frischer Teil */}
              <div
                className="relative h-full transition-[width] duration-100 ease-linear overflow-hidden"
                style={{
                  width: `${pct}%`,
                  background: `linear-gradient(90deg, hsl(${barHue} 100% 35%), hsl(${barHue} 100% 50%))`,
                  boxShadow: `0 0 14px hsl(${barHue} 100% 50% / .6)`,
                  animation: urgent ? "rc-urgent 0.5s ease-in-out infinite" : undefined,
                }}
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 w-1/3"
                  style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,.5), transparent)", animation: `rc-shimmer ${urgent ? 0.7 : 1.6}s linear infinite` }}
                />
                {/* die Hitze frisst sich von der Kante in den Balken */}
                <span
                  aria-hidden
                  className="absolute inset-y-0 right-0 w-8"
                  style={{ background: "linear-gradient(90deg, transparent, rgba(255,170,60,.85) 60%, #fff6e0)", animation: "rc-flicker 0.14s steps(2) infinite" }}
                />
              </div>
              {/* glühende Kante mit Funken */}
              {pct > 0 && (
                <span aria-hidden className="absolute -inset-y-0.5 pointer-events-none" style={{ left: `${pct}%`, transition: "left 100ms linear" }}>
                  <span
                    className="absolute inset-y-0 -left-px w-[2px] bg-white"
                    style={{ boxShadow: "0 0 6px 2px rgba(255,230,180,.95), 0 0 16px 5px rgba(255,120,0,.6)", animation: "rc-flicker 0.12s steps(2) infinite" }}
                  />
                  {[0, 1, 2].map((n) => (
                    <span
                      key={n}
                      className="absolute top-1/2 left-0 w-[3px] h-[3px] rounded-full bg-[#FFE7B0]"
                      style={{ boxShadow: "0 0 4px 1px rgba(255,170,60,.9)", animation: `rc-sparkfly-${n % 2} ${0.5 + n * 0.15}s ease-out ${n * 0.17}s infinite` }}
                    />
                  ))}
                </span>
              )}
            </div>
            <div className="p-4 flex items-center gap-3">
              <button type="button" onClick={decline} disabled={phase !== "ask"}
                className="border border-[#333] text-ink-2 hover:text-white hover:border-[#555] uppercase tracking-widest text-[11px] px-4 py-3" data-testid="rc-decline">
                {t("chal.decline")}
              </button>
              <button type="button" onClick={accept} disabled={phase !== "ask" || !chosen}
                className="flex-1 bg-[#CCFF00] text-black font-bold uppercase tracking-[0.2em] text-sm py-3 hover:bg-[#D4FF33] glow-lime disabled:opacity-50 tabular-nums" data-testid="rc-accept">
                {t("chal.accept")} · {Math.ceil(left / 1000)}
              </button>
            </div>
            <p className="px-4 pb-4 -mt-1 text-[10px] text-ink-3 text-center">{t("chal.rc.binding")}</p>
          </>
        )}
      </div>
    </div>
  );
}
