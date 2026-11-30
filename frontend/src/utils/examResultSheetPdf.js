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
const SCHOOL = "TH. VIRENDRA SINGH MEMORIAL HIGHER SEC. SCHOOL NEPANAGAR";
const EXAM_TITLE = {
  quarterly: "QUARTERLY EXAMINATION",
  half_yearly: "HALF YEARLY EXAMINATION",
  annual: "ANNUAL EXAMINATION",
};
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
  const multi = plan.some((g) => g.cols.length > 1); // needs a W/I/T sub-header row

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const M = 8;
  const TW = PW - 2 * M; // the table always spans the full page width
  const SF = "times";
  const width = (text, size, style = "bold") => {
    doc.setFont(SF, style);
    doc.setFontSize(size);
    return doc.getTextWidth(text);
  };
  const longestWord = (t) => t.split(/\s+/).reduce((a, w) => (w.length > a.length ? w : a), "");

  // Fixed columns first, then the subject columns share what is left.
  const nameTexts = students.map((x) => (x.name || "").toUpperCase());
  const nameFs = 10.5;
  const nameW = Math.min(80, Math.max(52, ...nameTexts.map((t) => width(t, nameFs, "normal") + 6)));
  const snoW = 11;
  const obtW = 26;
  const perW = 17;
  const rankW = 20;
  const subjAvail = TW - snoW - nameW - obtW - perW - rankW;

  // Header font: as large as fits, never splitting a word.
  const HFS_MAX = 11;
  const colWeight = plan.map((g) => {
    const label = g.subject.name.toUpperCase();
    const word = width(longestWord(label), 10) + 5;
    // Multi-part subjects need room for their W/I/T cells; single columns for their longest word.
    return g.cols.length > 1 ? Math.max(g.cols.length * 10, word) : Math.max(word, 18);
  });
  const sumW = colWeight.reduce((a, b) => a + b, 0);
  const groupW = colWeight.map((w) => (w / sumW) * subjAvail);
  let hfs = HFS_MAX;
  const fitsAt = (f) =>
    plan.every((g, i) => {
      const label = g.subject.name.toUpperCase();
      return width(longestWord(label), f) + 3 <= groupW[i] / 1; // each word fits its group
    });
  while (hfs > 7 && !fitsAt(hfs)) hfs -= 0.5;

  // Row height fills the page (bounded), so the sheet looks like the paper form.
  const headRows = multi ? 4 : 3;
  const headH = 8 + 8 + (multi ? 16 : 14);
  const footH = 16;
  const bodyAvail = PH - 2 * M - headH - footH;
  const n = students.length;
  const rowH = n === 0 ? 9 : n <= 24 ? Math.max(6.4, Math.min(14, bodyAvail / n)) : 7.5;
  void headRows;

  const bodyFs = flat.length > 24 || rowH < 7.5 ? 9.5 : 11;
  const head = [];
  head.push([{ content: SCHOOL, colSpan: 2 + flat.length + 3, styles: { fontSize: 17, halign: "center", minCellHeight: 10 } }]);
  head.push([
    { content: `CLASS :- ${classLabel(data.class)}`, colSpan: 2, styles: { halign: "center", fontSize: 11 } },
    { content: `${EXAM_TITLE[type]}${sessionName ? ` ${sessionName.replace("-", " - ")}` : ""}`, colSpan: flat.length, styles: { halign: "center", fontSize: 11 } },
    { content: maxTotal ? `MAX. TOTAL:- ${maxTotal}` : "", colSpan: 3, styles: { halign: "center", fontSize: 11 } },
  ]);
  const span2 = multi ? 2 : 1;
  head.push([
    { content: "S. NO.", rowSpan: span2, styles: { fontSize: hfs } },
    { content: "STUDENT'S NAME", rowSpan: span2, styles: { fontSize: hfs } },
    ...plan.map((g) => ({
      content: g.subject.name.toUpperCase() + (g.subject.gradeOnly ? "\n(G)" : ""),
      colSpan: g.cols.length,
      rowSpan: g.cols.length === 1 ? span2 : 1,
      styles: { fontSize: hfs },
    })),
    { content: `OBTAINED${maxTotal ? `\n(M.M ${maxTotal})` : ""}`, rowSpan: span2, styles: { fontSize: hfs } },
    { content: "PER.", rowSpan: span2, styles: { fontSize: hfs } },
    { content: "RANK", rowSpan: span2, styles: { fontSize: hfs } },
  ]);
  if (multi) {
    head.push(plan.flatMap((g) => (g.cols.length > 1 ? g.cols.map((c) => ({ content: c.label, styles: { fontSize: hfs } })) : [])));
  }

  const rows = students.map((s, i) => {
    const t = s.totals?.[type];
    const cells = flat.map((c) => (blank ? "" : cellValue(s.marks?.[c.key]?.[type], c.id)));
    const obtained = !blank && t?.complete && t.obtained != null ? String(t.obtained) : "";
    const per = !blank && t?.complete && t.percentage != null ? Number(t.percentage).toFixed(1) : "";
    return [s.rollNumber ?? i + 1, (s.name || "").toUpperCase(), ...cells, obtained, per, ""];
  });

  // Exact widths that add up to the full table width.
  const cs = { 0: { cellWidth: snoW, halign: "center" }, 1: { cellWidth: nameW, halign: "left" } };
  let k = 2;
  plan.forEach((g, i) => {
    g.cols.forEach(() => {
      cs[k++] = { cellWidth: groupW[i] / g.cols.length, halign: "center" };
    });
  });
  cs[k++] = { cellWidth: obtW, halign: "center", fontStyle: "bold" };
  cs[k++] = { cellWidth: perW, halign: "center" };
  cs[k] = { cellWidth: rankW, halign: "center" };

  doc.autoTable({
    startY: M,
    head,
    body: rows,
    theme: "grid",
    tableWidth: TW,
    margin: { left: M, right: M, top: M, bottom: footH + 4 },
    styles: { font: SF, fontSize: bodyFs, cellPadding: { top: 1, bottom: 1, left: 2, right: 2 }, lineColor: [0, 0, 0], lineWidth: 0.3, textColor: [0, 0, 0], valign: "middle", overflow: "linebreak", minCellHeight: rowH },
    headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: "bold", halign: "center", valign: "middle", lineColor: [0, 0, 0], lineWidth: 0.3, minCellHeight: 7 },
    alternateRowStyles: { fillColor: [247, 248, 250] },
    columnStyles: cs,
    didParseCell: (h) => {
      if (h.section === "body" && h.column.index === 1) h.cell.styles.fontSize = nameFs;
    },
  });

  const pages = doc.internal.getNumberOfPages();
  const stamp = new Date().toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true,
  });
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    const y = PH - M - 8;
    doc.setFont(SF, "bold");
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    doc.text("CLASS TEACHER'S SIGN.", M + 2, y);
    doc.text("H.O.D SIGN", PW / 2, y, { align: "center" });
    doc.text("PRINCIPAL SIGN.", PW - M - 2, y, { align: "right" });

    // Footer line: software name, generated time, page number.
    const fy = PH - M + 0.5;
    doc.setDrawColor(150, 150, 150);
    doc.setLineWidth(0.2);
    doc.line(M, fy - 3.6, PW - M, fy - 3.6);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(90, 90, 90);
    doc.text("Generated by TVSM Attendance & Exam System", M, fy);
    doc.text(`Generated on ${stamp}`, PW / 2, fy, { align: "center" });
    doc.text(`Page ${p} of ${pages}`, PW - M, fy, { align: "right" });
  }
  return doc;
};

export const downloadResultSheetPdf = (args, filename) => downloadPdf(buildResultSheetPdf(args), filename);
export const printResultSheetPdf = (args) => printPdf(buildResultSheetPdf(args));
