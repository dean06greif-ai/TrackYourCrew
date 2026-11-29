// Crew-Gesamtwertung (Plan 5, Formel von Dean freigegeben, 2026-11-24):
// 10 Punkte je geschaffter Woche + 2 Punkte je Woche der laufenden Streak.
// Pausierte Wochen sind neutral (zählen weder als geschafft noch als verfehlt,
// das erledigt schon der Server bei `streak.completed_weeks`).
export const POINTS_PER_WEEK = 10;
export const POINTS_PER_STREAK_WEEK = 2;

export function crewScore(entry) {
  const weeks = (entry?.streak?.completed_weeks || []).length;
  const streak = Number(entry?.streak?.current) || 0;
  return { weeks, streak, points: weeks * POINTS_PER_WEEK + streak * POINTS_PER_STREAK_WEEK };
}

// Rekorde der Crew (Dean 2026-11-28): je Kategorie alle absteigend sortiert, Gleichstand -> Name.
// „rate“ = Erfolgsquote in % (nur wer schon eine Woche abgeschlossen hat).
export const RECORDS = ["best", "current", "weeks", "failed", "rate"];
export function crewRecords(users) {
  const stats = (users || []).map((u) => {
    const s = u?.streak || {};
    const weeks = (s.completed_weeks || []).length;
    const failed = Number(s.failed_weeks) || 0;
    return {
      user: u,
      best: Number(s.best) || 0,
      current: Number(s.current) || 0,
      weeks,
      failed,
      rate: weeks + failed ? Math.round((weeks / (weeks + failed)) * 100) : null,
    };
  });
  return RECORDS.map((id) => ({
    id,
    rows: stats
      .filter((r) => r[id] !== null)
      .map((r) => ({ user: r.user, value: r[id] }))
      .sort((a, b) => b.value - a.value || String(a.user.name).localeCompare(String(b.user.name))),
  }));
}

// Sortiert nach Punkten, bei Gleichstand nach Streak, dann Name.
export function crewTable(users) {
  return (users || [])
    .map((u) => ({ user: u, ...crewScore(u) }))
    .sort((a, b) => b.points - a.points || b.streak - a.streak || String(a.user.name).localeCompare(String(b.user.name)));
}
