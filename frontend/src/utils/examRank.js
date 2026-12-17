// Only the first 10 rank positions are ever given.
export const MAX_RANK = 10;

// Automatic class rank for a single exam: by percentage, among students whose
// result is complete. Equal percentages share a rank (1, 1, 3 ...) and are
// flagged as a tie. Incomplete results are not ranked, and nobody below
// position 10 gets a rank.
export const rankStudents = (students, type) => {
  const scored = (students || [])
    .filter((s) => s.totals?.[type]?.complete && s.totals[type].percentage != null)
    .sort((a, b) => b.totals[type].percentage - a.totals[type].percentage);
  const out = new Map();
  let r = 0;
  scored.forEach((s, i) => {
    if (i === 0 || s.totals[type].percentage !== scored[i - 1].totals[type].percentage) r = i + 1;
    if (r <= MAX_RANK) out.set(s, { rank: r, tie: false });
  });
  const count = new Map();
  out.forEach((v) => count.set(v.rank, (count.get(v.rank) || 0) + 1));
  out.forEach((v) => {
    v.tie = count.get(v.rank) > 1;
  });
  return out;
};

export const ordinal = (n) => {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"}`;
};

/** "1st", "1st (Tie)" or "". */
export const rankLabel = (info) => (info ? `${ordinal(info.rank)}${info.tie ? " (Tie)" : ""}` : "");

// Overall PASS needs this percentage, in every class. Subject passing marks do not decide it.
export const PASS_PERCENTAGE = 33;

/** PASS / FAIL / INCOMPLETE from the overall percentage (INCOMPLETE if absent in a scored subject). */
export const overallResult = (card, type, subjects) => {
  const rs = subjects.filter((s) => !s.gradeOnly).map((s) => card.marks?.[s.key]?.[type]?.result);
  const pct = card.totals?.[type]?.percentage;
  if (rs.includes("absent") || !card.totals?.[type]?.complete || pct === null || pct === undefined) return "INCOMPLETE";
  return Number(pct) >= (card.totals[type].passPercentage || PASS_PERCENTAGE) ? "PASS" : "FAIL";
};
