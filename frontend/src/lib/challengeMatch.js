// Welche eigene Übung darf man für eine Herausforderung wählen? (Dean 2026-12-01)
// Hat man dieselbe Übung (gleiches Icon = gleiche Übungsart), nur diese; sonst alles mit gleicher Einheit.
// Der Server prüft dieselbe Regel (accept_challenge in backend/social.py).
const norm = (u) => (u || "").trim().toLowerCase().replace(/\.$/, "");

export function challengeCandidates(myExercises, ex) {
  if (!ex) return [];
  const sameUnit = (myExercises || []).filter((e) => e.type !== "activity" && norm(e.unit) === norm(ex.unit));
  const sameEx = ex.icon ? sameUnit.filter((e) => e.icon === ex.icon) : [];
  return sameEx.length ? sameEx : sameUnit;
}
