// Aktivität auf der Karte: 7 Kästchen Mo–So – gefüllt ist genau der Tag, an dem es gemacht wurde
// (Dean 2026-11-29: von links gefüllt sah es aus, als fehlte das Wochenende). Rechts „1/2“ bzw. ✓.
// Heute dezent in der Aktivitätsfarbe, kommende Tage gestrichelt. Zahl wie bei den Übungen: „0 /1“. large: Karte nur mit Aktivitäten.
import ExerciseIcon from "../ExerciseIcon";
import { exerciseLabel } from "../../lib/exercises";

// days: { "0": { key: Wert }, … } (0 = Montag). dayLabels: ["Mo", …] – nur wenn showDays.
export function ActivityRow({ activity, value, days, todayIdx, dayLabels, showDays = false, large = false }) {
  const goal = Math.max(1, Math.round(Number(activity.goal) || 1));
  const on = Array.from({ length: 7 }, (_, d) => Number(days?.[d]?.[activity.key]) > 0);
  const n = Math.max(on.filter(Boolean).length, Math.round(Number(value) || 0));
  const done = n >= goal;
  const color = activity.color || "#CCFF00";
  const slot = large ? "flex-1 max-w-[2.25rem]" : "w-[17px]";
  const box = large ? "w-6 h-6" : "w-3.5 h-3.5";

  const week = (
    <div className={`flex ${large ? "justify-between w-full" : "gap-px shrink-0"}`} data-testid={`activity-week-${activity.key}`}>
      {on.map((filled, d) => (
        <span key={d} className={`${slot} flex flex-col items-center gap-1`}>
          {(showDays || large) && <span className={`text-[9px] uppercase leading-none ${d === todayIdx ? "text-[#CCFF00] font-bold" : "text-ink-3"}`}>{dayLabels?.[d]}</span>}
          <span
            className={`${box} border ${!filled && d > todayIdx ? "border-dashed" : ""}`}
            style={{
              // heute: dezent in der Farbe der Aktivität (Dean 2026-11-29: Weiß passte nicht)
              background: filled ? color : d === todayIdx ? `${color}1A` : "transparent",
              borderColor: filled ? color : d === todayIdx ? `${color}99` : d > todayIdx ? "#262626" : "#333",
              boxShadow: filled ? `0 0 8px ${color}99` : "none",
            }}
            title={dayLabels?.[d]}
            data-on={filled ? "1" : "0"}
          />
        </span>
      ))}
    </div>
  );

  const name = (
    <span className="flex items-center gap-2 min-w-0 text-xs tracking-widest uppercase text-ink-2">
      <span style={{ color }} className="shrink-0"><ExerciseIcon icon={activity.icon} size={large ? 18 : 16} /></span>
      <span className="truncate">{exerciseLabel(activity)}</span>
    </span>
  );

  if (large) {
    return (
      <div className="space-y-2.5" data-testid={`activity-row-${activity.key}`}>
        <div className="flex items-end justify-between gap-3">
          {name}
          <span className="font-anton leading-none text-3xl shrink-0" data-testid={`activity-count-${activity.key}`}>
            <span className={done ? "text-[#00FF66]" : n > 0 ? "text-white" : "text-ink-2"}>{n}</span>
            <span className="text-ink-2 text-sm tracking-wider"> / {goal}{done ? " ✓" : ""}</span>
          </span>
        </div>
        {week}
      </div>
    );
  }
  return (
    <div className="flex items-end justify-between gap-2" data-testid={`activity-row-${activity.key}`}>
      <span className="min-w-0 flex-1 leading-none pb-px">{name}</span>
      {week}
      <span className="font-anton leading-[14px] w-8 shrink-0 text-right whitespace-nowrap" data-testid={`activity-count-${activity.key}`}>
        {done ? (
          <span className="text-base leading-[14px] text-[#00FF66]">✓</span>
        ) : (
          <>
            <span className={`text-base leading-[14px] ${n > 0 ? "text-white" : "text-ink-2"}`}>{n}</span>
            <span className="text-xs leading-[14px] text-ink-3 tracking-wider">/{goal}</span>
          </>
        )}
      </span>
    </div>
  );
}
