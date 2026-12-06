import { EXAM_STATUS_LABELS, EXAM_STATUS_COLORS } from "./examConstants";

const RESULT_PHASE = ["marks_entry_in_progress", "marks_submitted", "results_prepared", "results_published"];

/**
 * What to show for an exam. The stored status only moves when EVERY class has
 * finished, so while classes are at different stages it is read from the real
 * per-class progress the server sends instead.
 */
export const examStatusView = (exam) => {
  const p = exam?.progress;
  const base = { label: EXAM_STATUS_LABELS[exam?.status] || exam?.status, color: EXAM_STATUS_COLORS[exam?.status] || "default" };
  if (!p || !p.classes || !RESULT_PHASE.includes(exam.status)) return base;
  if (p.published >= p.classes) return { label: EXAM_STATUS_LABELS.results_published, color: EXAM_STATUS_COLORS.results_published };
  if (p.published > 0) return { label: `Results published: ${p.published}/${p.classes} classes`, color: "info" };
  if (exam.status === "marks_entry_in_progress" && p.submitted > 0) return { label: `Marks submitted: ${p.submitted}/${p.classes} classes`, color: "warning" };
  return base;
};
