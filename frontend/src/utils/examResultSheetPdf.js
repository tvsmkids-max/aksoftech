import { jsPDF } from "jspdf";
import { applyPlugin } from "jspdf-autotable";
import { downloadPdf, printPdf } from "./pdfGenerator";
import { POWERED_TEXT } from "./pdfFooter";
import { MAX_RANK } from "./examRank";

applyPlugin(jsPDF);

// Class-wise "Result Sheet": one A4 landscape table per class and exam, one
// row per student. Subject columns come from the class's own exam setup:
//   - subject with internal marks  -> W | I | T   (T = W + I, auto)
//   - subject without internal     -> T only
//   - grade-only subject           -> grade column "(G)", not counted
// Then OBTAINED (M.M = sum of counted maxima), PER., RANK.
// RANK is always left blank for hand entry; only the approved Annual ranks
// are ever printed by the system, and not on this sheet.
const SCHOOL = ""; // the school name always comes from the system (data.school)
const EXAM_TITLE = {
  quarterly: "QUARTERLY EXAMINATION",
  half_yearly: "HALF YEARLY EXAMINATION",
  annual: "ANNUAL EXAMINATION",
};
const AB = "AB";

const num = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));
const show = (v) => (v === null || v === undefined ? "" : String(v));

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

export const buildResultSheetPdf = ({ data, type, students, sessionName, blank = false, logo = null }) => {
  if (!EXAM_TITLE[type]) throw new Error("Unknown exam type");
  const plan = resultSheetColumns(data, type);
  const flat = plan.flatMap((g) => g.cols.map((c) => ({ ...c, key: g.subject.key })));
  const maxTotal = plan.reduce((a, g) => a + g.max, 0);
  const multi = plan.some((g) => g.cols.length > 1); // needs a W/I/T sub-header row

  const NAVY = [0, 0, 0]; // black & white printers: no colour, light greys only
  const HEAD_FILL = [228, 228, 228];
  const INFO_FILL = [244, 244, 244];
  const LINE = [140, 140, 140];
  const ZEBRA = [250, 250, 250];
  const SF = "helvetica";

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const M = 8;
  const TW = PW - 2 * M; // the table always spans the full page width
  const width = (text, size, style = "bold") => {
    doc.setFont(SF, style);
    doc.setFontSize(size);
    return doc.getTextWidth(text);
  };
  const longestWord = (t) => t.split(/\s+/).reduce((a, w) => (w.length > a.length ? w : a), "");

  const sess = sessionName ? sessionName.replace("-", "\u2013") : "";
  const examLabel = EXAM_TITLE[type].replace("EXAMINATION", "EXAM"); // e.g. HALF YEARLY EXAM
  const title = `RESULT SHEET${sess ? ` (SESSION ${sess})` : ""}`;
  const sch = data.school || {};
  const schoolName = (sch.nameLines?.length ? sch.nameLines.join(" ") : SCHOOL).toUpperCase();
  const idLine = [
    sch.recognition,
    sch.affiliationCode ? `AFFILIATION NO.: ${sch.affiliationCode}` : "",
    sch.diseCode ? `UDISE CODE: ${sch.diseCode}` : "",
  ]
    .filter(Boolean)
    .join("  |  ");
  const PAGE_BG = [251, 251, 251];
  const paintBg = () => {
    doc.setFillColor(...PAGE_BG);
    doc.rect(0, 0, PW, PH, "F");
  };
  paintBg();

  // ── Header block: logo + school identity above the table, not in it ──
  doc.setTextColor(...NAVY);
  doc.setFont(SF, "bold");
  // The name and detail lines grow to fill the width (up to a limit), so a short
  // or a long school name both use the header space well.
  const logoH = 20;
  const logoW = logo ? (logo.w / logo.h) * logoH : 0;
  const logoGap = logo ? logoW + 5 : 0;
  const fitSize = (text, start, min, maxW) => {
    let fs = start;
    doc.setFontSize(fs);
    while (doc.getTextWidth(text) > maxW && fs > min) {
      fs -= 0.5;
      doc.setFontSize(fs);
    }
    return fs;
  };
  const schoolFs = fitSize(schoolName, 30, 12, TW - logoGap - 12);
  const nameW0 = doc.getTextWidth(schoolName);
  const gx = (PW - (logoGap + nameW0)) / 2;
  const cxText = gx + logoGap + nameW0 / 2; // centre of the name; details line up under it
  if (logo) {
    try {
      doc.addImage(logo.dataUrl, logo.dataUrl.includes("image/jpeg") ? "JPEG" : "PNG", gx, M + 1, logoW, logoH);
    } catch {
      /* a bad logo never blocks the sheet */
    }
  }
  const nameY = M + 1 + logoH / 2 + schoolFs * 0.09 - 1.5;
  doc.text(schoolName, gx + logoGap, nameY);
  let hy = nameY;
  const detailW = Math.max(nameW0, TW * 0.6);
  if (sch.address) {
    doc.setFont(SF, "normal");
    const fs = fitSize(sch.address, 11, 7, detailW);
    hy += fs * 0.35 + 2.2;
    doc.setTextColor(70, 70, 70);
    doc.text(sch.address, cxText, hy, { align: "center" });
  }
  if (idLine) {
    doc.setFont(SF, "bold");
    const fs = fitSize(idLine, 11, 7, detailW);
    hy += fs * 0.35 + 2.2;
    doc.setTextColor(...NAVY);
    doc.text(idLine, cxText, hy, { align: "center" });
  }
  hy = Math.max(hy, M + 1 + logoH) + 6.5;
  doc.setFont(SF, "bold");
  doc.setFontSize(11);
  doc.setTextColor(70, 70, 70);
  doc.text(title, PW / 2, hy, { align: "center" });
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.8);
  doc.line(M, hy + 3, PW - M, hy + 3);

  // Info boxes: class | examination | maximum marks.
  const iy = hy + 6;
  const ih = 7.5;
  const w1 = TW * 0.3;
  const w2 = TW * 0.4;
  const w3 = TW - w1 - w2;
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.setFillColor(...INFO_FILL);
  [[M, w1], [M + w1, w2], [M + w1 + w2, w3]].forEach(([x, w]) => doc.rect(x, iy, w, ih, "FD"));
  const labelValue = (x, label, value, align = "left", w = 0) => {
    doc.setFontSize(9);
    doc.setFont(SF, "bold");
    doc.setTextColor(...NAVY);
    const lw = doc.getTextWidth(`${label}  `);
    doc.setFont(SF, "normal");
    const vw = doc.getTextWidth(value);
    const start = align === "left" ? x + 3 : align === "center" ? x + (w - lw - vw) / 2 : x + w - 3 - lw - vw;
    doc.setFont(SF, "bold");
    doc.text(`${label}`, start, iy + 5);
    doc.setFont(SF, "normal");
    doc.setTextColor(0, 0, 0);
    doc.text(value, start + lw, iy + 5);
  };
  labelValue(M, "CLASS & SECTION:", `${data.class.name}${data.class.section ? ` "${data.class.section}"` : ""}`);
  labelValue(M + w1, "EXAMINATION:", examLabel, "center", w2);
  labelValue(M + w1 + w2, "MAX. MARKS:", maxTotal ? String(maxTotal) : "-", "right", w3);

  // ── Column widths: exact, filling the full width ────────────────────────
  const nameTexts = students.map((x) => (x.name || "").toUpperCase());
  const nameFs = 10;
  const nameW = Math.min(80, Math.max(50, ...nameTexts.map((t) => width(t, nameFs, "normal") + 6)));
  const snoW = 11;
  const obtW = 24;
  const perW = 17;
  const rankW = 19;
  const subjAvail = TW - snoW - nameW - obtW - perW - rankW;
  const weights = plan.map((g) => {
    const word = width(longestWord(g.subject.name.toUpperCase()), 10) + 7;
    return g.cols.length > 1 ? Math.max(g.cols.length * 10, word) : Math.max(word, 19);
  });
  const sumW = weights.reduce((a, b) => a + b, 0);
  const groupW = weights.map((w) => (w / sumW) * subjAvail);
  let hfs = 10;
  const fits = (f) => plan.every((g, i) => width(longestWord(g.subject.name.toUpperCase()), f) + 3 <= groupW[i]);
  while (hfs > 7 && !fits(hfs)) hfs -= 0.5;

  const tableTop = iy + ih + 3.5;
  const headH = multi ? 17 : 12;
  const sigH = 24;
  const footH = 12;
  const n = students.length;
  const avail = PH - M - footH - tableTop - headH - sigH;
  const rowH = n === 0 ? 9 : Math.max(6.5, Math.min(11, avail / n));
  const bodyFs = flat.length > 24 || rowH < 7.5 ? 9 : 10;

  const hs = { fontSize: hfs };
  const head = [];
  head.push([
    { content: "S.\nNO.", rowSpan: multi ? 2 : 1, styles: hs },
    { content: "STUDENT'S NAME", rowSpan: multi ? 2 : 1, styles: hs },
    ...plan.map((g) => ({
      content: `${g.subject.name.toUpperCase()}${g.subject.gradeOnly ? "\n(G)" : ""}`,
      colSpan: g.cols.length,
      rowSpan: g.cols.length === 1 && multi ? 2 : 1,
      styles: hs,
    })),
    { content: `OBTAINED${maxTotal ? `\nM.M. ${maxTotal}` : ""}`, rowSpan: multi ? 2 : 1, styles: hs },
    { content: "PER. %", rowSpan: multi ? 2 : 1, styles: hs },
    { content: "RANK", rowSpan: multi ? 2 : 1, styles: hs },
  ]);
  if (multi) {
    head.push(plan.flatMap((g) => (g.cols.length > 1 ? g.cols.map((c) => ({ content: c.label, styles: hs })) : [])));
  }

  // Rank: by percentage among students with a complete result; equal
  // percentages share a rank (1, 1, 3 ...). Incomplete results are not ranked and
  // only positions 1 to 10 are printed.
  const rankOf = new Map();
  if (!blank) {
    const scored = students
      .filter((s) => s.totals?.[type]?.complete && s.totals[type].percentage != null)
      .sort((a, b) => b.totals[type].percentage - a.totals[type].percentage);
    let r = 0;
    scored.forEach((s, i) => {
      if (i === 0 || s.totals[type].percentage !== scored[i - 1].totals[type].percentage) r = i + 1;
      if (r <= MAX_RANK) rankOf.set(s, r);
    });
  }
  const rows = students.map((s, i) => {
    const t = s.totals?.[type];
    const cells = flat.map((c) => (blank ? "" : cellValue(s.marks?.[c.key]?.[type], c.id)));
    const obtained = !blank && t?.complete && t.obtained != null ? String(t.obtained) : "";
    const per = !blank && t?.complete && t.percentage != null ? Number(t.percentage).toFixed(1) : "";
    return [s.rollNumber ?? i + 1, (s.name || "").toUpperCase(), ...cells, obtained, per, rankOf.has(s) ? String(rankOf.get(s)) : ""];
  });

  const cs = { 0: { cellWidth: snoW, halign: "center" }, 1: { cellWidth: nameW, halign: "left" } };
  let k = 2;
  const totalCols = new Set(); // each subject's T (total) column is shaded and bold
  plan.forEach((g, i) => {
    g.cols.forEach((c) => {
      if (c.id === "T") totalCols.add(k);
      cs[k++] = { cellWidth: groupW[i] / g.cols.length, halign: "center" };
    });
  });
  cs[k++] = { cellWidth: obtW, halign: "center", fontStyle: "bold" };
  cs[k++] = { cellWidth: perW, halign: "center" };
  cs[k] = { cellWidth: rankW, halign: "center" };

  doc.autoTable({
    startY: tableTop,
    head,
    body: rows,
    theme: "grid",
    tableWidth: TW,
    margin: { left: M, right: M, top: M, bottom: footH + 2 },
    styles: { font: SF, fontSize: bodyFs, cellPadding: { top: 1, bottom: 1, left: 2, right: 2 }, lineColor: LINE, lineWidth: 0.25, textColor: [0, 0, 0], valign: "middle", overflow: "linebreak" },
    headStyles: { fillColor: HEAD_FILL, textColor: NAVY, fontStyle: "bold", halign: "center", valign: "middle", lineColor: LINE, lineWidth: 0.25 },
    alternateRowStyles: { fillColor: ZEBRA },
    columnStyles: cs,
    didAddPage: paintBg,
    didParseCell: (h) => {
      if (h.section === "body") h.cell.styles.minCellHeight = rowH;
      if (h.section === "body" && h.column.index === 1) h.cell.styles.fontSize = nameFs;
      if (h.section === "body" && totalCols.has(h.column.index)) {
        h.cell.styles.fontStyle = "bold";
        h.cell.styles.fillColor = [232, 232, 232];
      }
    },
  });

  // ── Signatures: a signing line above each name, pinned to the bottom of the
  // last page just above the footer; a new page when the table leaves no room.
  const footerLineY = PH - M + 1 - 3.8;
  const labelY = footerLineY - 4;
  const sigLineY = labelY - 5;
  if (doc.lastAutoTable.finalY + 6 > sigLineY - 12) {
    doc.addPage();
    paintBg();
  }
  const bw = (TW - 2 * 14) / 3;
  ["CLASS TEACHER'S SIGN.", "H.O.D. SIGN.", "PRINCIPAL'S SIGN."].forEach((label, i) => {
    const bx = M + i * (bw + 14);
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.4);
    doc.line(bx + 4, sigLineY, bx + bw - 4, sigLineY);
    doc.setFont(SF, "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...NAVY);
    doc.text(label, bx + bw / 2, labelY, { align: "center" });
  });

  // ── Footer on every page ───────────────────────────────────────────────
  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    const fy = PH - M + 1;
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(M, fy - 3.8, PW - M, fy - 3.8);
    doc.setFont(SF, "italic");
    doc.setFontSize(7);
    doc.setTextColor(115, 115, 115);
    doc.text(POWERED_TEXT, M, fy);
    doc.text(`Page ${p} of ${pages}`, PW - M, fy, { align: "right" });
  }
  return doc;
};

export const downloadResultSheetPdf = (args, filename) => downloadPdf(buildResultSheetPdf(args), filename);
export const printResultSheetPdf = (args) => printPdf(buildResultSheetPdf(args));

/** {dataUrl,w,h} from a PNG/JPEG data URL (the school's uploaded logo). */
export const imageFromDataUrl = (dataUrl) =>
  new Promise((resolve) => {
    if (!dataUrl || typeof Image === "undefined") return resolve(null);
    const img = new Image();
    img.onload = () => resolve({ dataUrl, w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
