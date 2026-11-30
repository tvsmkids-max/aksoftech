import { jsPDF } from "jspdf";
import { applyPlugin } from "jspdf-autotable";
import { downloadPdf, printPdf } from "./pdfGenerator";

applyPlugin(jsPDF);

// Class-wise "Result Sheet": one A4 landscape table per class and exam, one
// row per student. Subject columns come from the class's own exam setup:
//   - subject with internal marks  -> W | I | T   (T = W + I, auto)
//   - subject without internal     -> T only
//   - grade-only subject           -> grade column "(G)", not counted
// Then OBTAINED (M.M = sum of counted maxima), PER., RANK.
// RANK is always left blank for hand entry; only the approved Annual ranks
// are ever printed by the system, and not on this sheet.
const FONT = "helvetica";
const SCHOOL = "TH. VIRENDRA SINGH MEMORIAL HIGHER SEC. SCHOOL NEPANAGAR";
const EXAM_TITLE = {
  quarterly: "QUARTERLY EXAMINATION",
  half_yearly: "HALF YEARLY EXAMINATION",
  annual: "ANNUAL EXAMINATION",
};
const INK = [15, 23, 42];
const BAND = [241, 245, 249];
const AB = "AB";

const num = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));
const show = (v) => (v === null || v === undefined ? "" : String(v));
const classLabel = (c) => `${c?.name || ""}${c?.section ? ` "${c.section}"` : ""}`.toUpperCase();

/** Students who have a published result for `type`. */
export const resultSheetStudents = (data, type) => (data?.students || []).filter((s) => !!s.totals?.[type]);

/** Column plan for the class: [{subject, cols:[{id,label}]}] */
export const resultSheetColumns = (data, type) => {
  const subjects = (data?.subjects || []).filter((s) => data.maxima?.[type]?.[s.key]);
  return subjects.map((s) => {
    const m = data.maxima[type][s.key];
    let cols;
    if (s.gradeOnly) cols = [{ id: "G", label: "(G)" }];
    else if ((m.internalMax || 0) > 0 || (m.oralMax || 0) > 0) {
      cols = [{ id: "W", label: "W" }];
      if (m.internalMax > 0) cols.push({ id: "I", label: "I" });
      if (m.oralMax > 0) cols.push({ id: "O", label: "O" });
      cols.push({ id: "T", label: "T" });
    } else cols = [{ id: "T", label: "T" }];
    return { subject: s, cols, max: s.gradeOnly ? 0 : m.max || 0 };
  });
};

// T is the stored total; fall back to W + I + O when only the parts exist.
const cellValue = (cell, colId) => {
  if (!cell) return "";
  if (cell.result === "absent") return AB;
  if (colId === "G") return cell.grade || "";
  if (colId === "W") return show(num(cell.writtenMarks) ?? (cell.internalMarks === null && cell.oralMarks === null ? num(cell.marks) : null));
  if (colId === "I") return show(num(cell.internalMarks));
  if (colId === "O") return show(num(cell.oralMarks));
  const total = num(cell.marks);
  if (total !== null) return String(total);
  const parts = [cell.writtenMarks, cell.internalMarks, cell.oralMarks].map(num);
  return parts.every((p) => p === null) ? "" : String(parts.reduce((a, p) => a + (p || 0), 0));
};

export const buildResultSheetPdf = ({ data, type, students, sessionName, blank = false }) => {
  if (!EXAM_TITLE[type]) throw new Error("Unknown exam type");
  const plan = resultSheetColumns(data, type);
  const flat = plan.flatMap((g) => g.cols.map((c) => ({ ...c, key: g.subject.key })));
  const maxTotal = plan.reduce((a, g) => a + g.max, 0);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const M = 8;

  doc.setFont(FONT, "bold");
  doc.setTextColor(...INK);
  doc.setFontSize(14);
  doc.text(SCHOOL, PW / 2, M + 6, { align: "center" });
  doc.setFontSize(10);
  doc.text(`CLASS :- ${classLabel(data.class)}`, M, M + 13);
  doc.text(`${EXAM_TITLE[type]}${sessionName ? ` ${sessionName.replace("-", " - ")}` : ""}`, PW - M, M + 13, { align: "right" });

  const head1 = [
    { content: "S. NO.", rowSpan: 2 },
    { content: "STUDENT'S NAME", rowSpan: 2 },
    ...plan.map((g) => ({
      content: `${g.subject.name.toUpperCase()}${g.subject.gradeOnly ? "\n(G)" : ""}`,
      colSpan: g.cols.length,
    })),
    { content: `OBTAINED${maxTotal ? `\n(M.M ${maxTotal})` : ""}`, rowSpan: 2 },
    { content: "PER.", rowSpan: 2 },
    { content: "RANK", rowSpan: 2 },
  ];
  const head2 = plan.flatMap((g) => g.cols.map((c) => (g.subject.gradeOnly ? "" : c.label)));
  // Grade-only columns already say (G) in the group heading.
  const rows = students.map((s, i) => {
    const t = s.totals?.[type];
    const cells = flat.map((c) => (blank ? "" : cellValue(s.marks?.[c.key]?.[type], c.id)));
    const obtained = !blank && t?.complete && t.obtained != null ? String(t.obtained) : "";
    const per = !blank && t?.complete && t.percentage != null ? Number(t.percentage).toFixed(1) : "";
    return [s.rollNumber ?? i + 1, (s.name || "").toUpperCase(), ...cells, obtained, per, ""];
  });

  const subjCols = flat.length;
  const gradeCols = flat.filter((c) => c.id === "G").length;
  const GW = 15;
  const fixed = 10 + 44 + 26 + 13 + 13 + gradeCols * GW;
  const each = Math.max(5, Math.min(11, (PW - 2 * M - fixed) / Math.max(1, subjCols - gradeCols)));
  const fs = subjCols > 24 ? 6.5 : subjCols > 16 ? 7.5 : 9;
  const styles = {};
  styles[0] = { cellWidth: 10, halign: "center" };
  styles[1] = { cellWidth: 44, halign: "left" };
  flat.forEach((c, i) => (styles[2 + i] = { cellWidth: c.id === "G" ? GW : each, halign: "center" }));
  styles[2 + subjCols] = { cellWidth: 26, halign: "center", fontStyle: "bold" };
  styles[3 + subjCols] = { cellWidth: 13, halign: "center" };
  styles[4 + subjCols] = { cellWidth: 13, halign: "center" };

  doc.autoTable({
    startY: M + 17,
    head: [head1, head2],
    body: rows,
    theme: "grid",
    margin: { left: M, right: M, bottom: 22 },
    styles: { font: FONT, fontSize: fs, cellPadding: 1.1, lineColor: INK, lineWidth: 0.2, textColor: INK, valign: "middle", minCellHeight: 7.5 },
    headStyles: { fillColor: BAND, textColor: INK, fontStyle: "bold", halign: "center", lineColor: INK, lineWidth: 0.2 },
    columnStyles: styles,
    didParseCell: (h) => {
      if (h.section === "head" && h.row.index === 1) h.cell.styles.fontSize = fs;
    },
  });

  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    const y = PH - 10;
    doc.setLineWidth(0.25);
    doc.setDrawColor(...INK);
    [M + 25, PW / 2, PW - M - 25].forEach((cx) => doc.line(cx - 28, y, cx + 28, y));
    doc.setFont(FONT, "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...INK);
    doc.text("CLASS TEACHER'S SIGN.", M + 25, y + 4, { align: "center" });
    doc.text("H.O.D SIGN", PW / 2, y + 4, { align: "center" });
    doc.text("PRINCIPAL SIGN", PW - M - 25, y + 4, { align: "center" });
  }
  return doc;
};

export const downloadResultSheetPdf = (args, filename) => downloadPdf(buildResultSheetPdf(args), filename);
export const printResultSheetPdf = (args) => printPdf(buildResultSheetPdf(args));

// ───────────────────────── Mark Sheet (all exams) ─────────────────────────
// One landscape table per class: for every subject the Quarterly (Q),
// Half Yearly (H) and Annual (A) marks side by side, then each exam's total,
// the GRAND TOTAL of the three (only when all three are complete) and PER.
// Subjects come from each exam's class setup. RANK stays blank.
const MS_TYPES = [
  ["quarterly", "Q"],
  ["half_yearly", "H"],
  ["annual", "A"],
];

export const markSheetStudents = (data) => (data?.students || []).filter((s) => MS_TYPES.some(([t]) => !!s.totals?.[t]));

export const buildMarkSheetPdf = ({ data, students, sessionName, blank = false }) => {
  const types = MS_TYPES.filter(([t]) => Object.keys(data.maxima?.[t] || {}).length > 0);
  const subjects = (data.subjects || []).filter((s) => types.some(([t]) => data.maxima?.[t]?.[s.key]));
  const maxOf = (t) => subjects.reduce((a, s) => a + (s.gradeOnly ? 0 : data.maxima?.[t]?.[s.key]?.max || 0), 0);
  const grand = types.length === 3 ? types.reduce((a, [t]) => a + maxOf(t), 0) : 0;

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const M = 8;
  doc.setFont(FONT, "bold");
  doc.setTextColor(...INK);
  doc.setFontSize(14);
  doc.text(SCHOOL, PW / 2, M + 6, { align: "center" });
  doc.setFontSize(10);
  doc.text(`CLASS :- ${classLabel(data.class)}`, M, M + 13);
  doc.text(`MARK SHEET${sessionName ? ` ${sessionName.replace("-", " - ")}` : ""}`, PW - M, M + 13, { align: "right" });

  const head1 = [
    { content: "S. NO.", rowSpan: 2 },
    { content: "STUDENT'S NAME", rowSpan: 2 },
    ...subjects.map((s) => ({ content: `${s.name.toUpperCase()}${s.gradeOnly ? "\n(G)" : ""}`, colSpan: types.length })),
    ...types.map(([t, l]) => ({ content: `${t === "quarterly" ? "QTRLY." : t === "half_yearly" ? "HALF" : "ANNUAL"}\n(M.M ${maxOf(t)})`, rowSpan: 2, _t: l })),
    ...(grand ? [{ content: `GRAND TOTAL\n(M.M ${grand})`, rowSpan: 2 }] : []),
    { content: "PER.", rowSpan: 2 },
    { content: "RANK", rowSpan: 2 },
  ];
  const head2 = subjects.flatMap(() => types.map(([, l]) => l));
  const cell = (st, s, t) => {
    const c = st.marks?.[s.key]?.[t];
    if (!data.maxima?.[t]?.[s.key]) return "-";
    if (!c) return "";
    if (c.result === "absent") return AB;
    if (s.gradeOnly) return c.grade || "";
    return show(num(c.marks));
  };
  const rows = students.map((st, i) => {
    const totals = types.map(([t]) => st.totals?.[t]);
    const per = totals.map((t) => (!blank && t?.complete && t.obtained != null ? String(t.obtained) : ""));
    const all = totals.length === 3 && totals.every((t) => t?.complete && t.obtained != null);
    const g = !blank && grand && all ? totals.reduce((a, t) => a + t.obtained, 0) : null;
    return [
      st.rollNumber ?? i + 1,
      (st.name || "").toUpperCase(),
      ...subjects.flatMap((s) => types.map(([t]) => (blank ? "" : cell(st, s, t)))),
      ...per,
      ...(grand ? [g === null ? "" : String(g)] : []),
      g === null ? "" : ((g / grand) * 100).toFixed(1),
      "",
    ];
  });

  const nSub = subjects.length * types.length;
  const fs = nSub > 27 ? 5.8 : nSub > 18 ? 7 : 8.5;
  const gradeSubs = subjects.filter((s) => s.gradeOnly).length;
  const tail = types.length * 15 + (grand ? 19 : 0) + 11 + 11;
  const each = Math.max(3.6, Math.min(9, (PW - 2 * M - 9 - 38 - tail) / Math.max(1, nSub)));
  void gradeSubs;
  const cs = { 0: { cellWidth: 9, halign: "center" }, 1: { cellWidth: 38, halign: "left" } };
  for (let i = 0; i < nSub; i += 1) cs[2 + i] = { cellWidth: each, halign: "center" };
  let k = 2 + nSub;
  types.forEach(() => (cs[k++] = { cellWidth: 15, halign: "center", fontStyle: "bold" }));
  if (grand) cs[k++] = { cellWidth: 19, halign: "center", fontStyle: "bold" };
  cs[k++] = { cellWidth: 11, halign: "center" };
  cs[k] = { cellWidth: 11, halign: "center" };

  doc.autoTable({
    startY: M + 17,
    head: [head1, head2],
    body: rows,
    theme: "grid",
    margin: { left: M, right: M, bottom: 22 },
    styles: { font: FONT, fontSize: fs, cellPadding: nSub > 27 ? 0.3 : 0.9, lineColor: INK, lineWidth: 0.2, textColor: INK, valign: "middle", minCellHeight: 7 },
    headStyles: { fillColor: BAND, textColor: INK, fontStyle: "bold", halign: "center", lineColor: INK, lineWidth: 0.2 },
    columnStyles: cs,
  });
  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    const y = PH - 10;
    doc.setLineWidth(0.25);
    doc.setDrawColor(...INK);
    [M + 25, PW / 2, PW - M - 25].forEach((cx) => doc.line(cx - 28, y, cx + 28, y));
    doc.setFont(FONT, "bold");
    doc.setFontSize(8.5);
    doc.text("CLASS TEACHER'S SIGN.", M + 25, y + 4, { align: "center" });
    doc.text("H.O.D SIGN", PW / 2, y + 4, { align: "center" });
    doc.text("PRINCIPAL SIGN", PW - M - 25, y + 4, { align: "center" });
  }
  return doc;
};

export const downloadMarkSheetPdf = (args, filename) => downloadPdf(buildMarkSheetPdf(args), filename);
export const printMarkSheetPdf = (args) => printPdf(buildMarkSheetPdf(args));
