import { jsPDF } from "jspdf";
import { downloadPdf, printPdf } from "./pdfGenerator";
import { POWERED_TEXT } from "./pdfFooter";
import { overallResult, rankLabel, rankStudents } from "./examRank";

// Single-exam "Student Result Slip" for Quarterly and Half Yearly exams:
// six slips per A4 landscape page (3 columns x 2 rows). The subject rows come
// from the class's own exam setup, so every class gets its own format
// (W / I / O columns appear only when the class has internal / oral marks).
// Annual uses the combined Progress Report Card instead.
// Rank is calculated automatically over the whole class (equal percentages
// share a rank); incomplete results are not ranked.
const PAGE_W = 297;
const PAGE_H = 210;
const PM = 8; // page margin
const FOOT = 10; // room for the page footer
const COLS = 3;
const ROWS = 2;
const PER_PAGE = COLS * ROWS;
const CW = (PAGE_W - 2 * PM) / COLS; // slot width
const CH = (PAGE_H - 2 * PM - FOOT) / ROWS; // slot height
const GAP = 2.2; // gap between slots
const SF = "helvetica";
const EXAM_TITLE = { quarterly: "QUARTERLY EXAMINATION", half_yearly: "HALF-YEARLY EXAMINATION" };
// Black & white printers: black ink and light greys only. The result is told
// apart by its word (PASS / FAIL / INCOMPLETE) and a heavier box, not by colour.
const NAVY = [0, 0, 0];
const SLATE = [90, 90, 90];
const EDGE = [120, 120, 120];
const BAND = [232, 232, 232];
const BOX = [246, 246, 246];
const ZEBRA = [255, 255, 255];
const GRID = [190, 190, 190];
const HEAD = [0, 0, 0]; // dark table header with white text, as before
const RESULT_STYLE = {
  PASS: { fill: [240, 240, 240], edge: [0, 0, 0], text: [0, 0, 0] },
  FAIL: { fill: [255, 255, 255], edge: [0, 0, 0], text: [0, 0, 0] },
  INCOMPLETE: { fill: [255, 255, 255], edge: [0, 0, 0], text: [0, 0, 0] },
};
const dash = "—";

const fitText = (doc, text, maxW, size, min = 5) => {
  let s = size;
  doc.setFontSize(s);
  while (doc.getTextWidth(text) > maxW && s > min) {
    s -= 0.5;
    doc.setFontSize(s);
  }
};

const num = (v) => (v === null || v === undefined ? dash : String(v));
const fmtPct = (t) =>
  t && t.complete && t.percentage !== null && t.percentage !== undefined ? `${Number(t.percentage).toFixed(2)}%` : dash;
const fmtTotal = (t) =>
  t && t.complete && t.obtained !== null && t.obtained !== undefined ? `${t.obtained} / ${t.max ?? ""}` : dash;

// Which part columns this class needs: W always (for non-grade subjects), I and/or O when configured.
const partColumns = (data, type, subjects) => {
  const m = (s) => data.maxima?.[type]?.[s.key] || {};
  const hasI = subjects.some((s) => !s.gradeOnly && (m(s).internalMax || 0) > 0);
  const hasO = subjects.some((s) => !s.gradeOnly && (m(s).oralMax || 0) > 0);
  return { hasI, hasO };
};

const drawCard = (doc, x, y, card, ctx) => {
  const { data, type, sessionName, subjects, rankInfo, parts, logo } = ctx;
  const w = CW - GAP;
  const h = CH - GAP;
  const cx = x + GAP / 2;
  const cy = y + GAP / 2;
  const totals = card.totals[type];
  const sch = data.school || {};
  const nameLines = sch.nameLines?.length ? sch.nameLines : [];
  const pad = 3;
  const ix = cx + pad;
  const iw = w - 2 * pad;

  // Card.
  doc.setDrawColor(...EDGE);
  doc.setLineWidth(0.3);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(cx, cy, w, h, 2.2, 2.2, "FD");

  // Faint school logo in the background (drawn first so text stays crisp).
  if (logo) {
    const lh = Math.min(46, h * 0.5);
    const lw = (logo.w / logo.h) * lh;
    try {
      doc.setGState(new doc.GState({ opacity: 0.07 }));
      doc.addImage(logo.dataUrl, logo.dataUrl.includes("image/jpeg") ? "JPEG" : "PNG", cx + (w - lw) / 2, cy + (h - lh) / 2 + 5, lw, lh);
    } catch {
      /* optional */
    } finally {
      doc.setGState(new doc.GState({ opacity: 1 }));
    }
  }

  // School name (from the school record), two lines.
  doc.setTextColor(...NAVY);
  doc.setFont("times", "bold");
  const lines = nameLines.length > 2 ? [nameLines.slice(0, -1).join(" "), nameLines[nameLines.length - 1]] : nameLines;
  lines.forEach((line, i) => {
    fitText(doc, line.toUpperCase(), iw, 10, 6.5);
    doc.text(line.toUpperCase(), cx + w / 2, cy + 6.2 + i * 4.2, { align: "center" });
  });

  // Title band.
  const ty = cy + 6.2 + (lines.length - 1) * 4.2 + 2.6;
  doc.setFillColor(...BAND);
  doc.roundedRect(ix, ty, iw, 5.4, 1, 1, "F");
  const session = sessionName ? sessionName.replace("-", " - ") : "";
  const title = `${EXAM_TITLE[type]}${session ? ` ${session}` : ""}`;
  doc.setFont(SF, "bold");
  fitText(doc, title, iw - 3, 7, 4.8);
  doc.setTextColor(0, 0, 0);
  doc.text(title, cx + w / 2, ty + 3.7, { align: "center" });

  // Student box.
  const sy = ty + 7.4;
  const sh = 9.4;
  doc.setFillColor(...BOX);
  doc.setDrawColor(...GRID);
  doc.setLineWidth(0.25);
  doc.roundedRect(ix, sy, iw, sh, 1.2, 1.2, "FD");
  doc.setFont(SF, "bold");
  doc.setFontSize(5.6);
  doc.setTextColor(...SLATE);
  const cls = `${data.class.name}${data.class.section ? ` "${data.class.section}"` : ""}`.toUpperCase();
  doc.setFontSize(8.6);
  const clsW = doc.getTextWidth(cls);
  const schNo = String(card.scholarNumber ?? "") || dash;
  doc.setFontSize(8.2);
  const schW = Math.max(doc.getTextWidth(schNo), 13);
  const schX = ix + iw - 2 - clsW - 6 - schW;
  doc.setFontSize(5.6);
  doc.text("STUDENT NAME", ix + 2, sy + 3.2);
  doc.text("SCHOLAR NO.", schX, sy + 3.2);
  doc.text("CLASS & SEC", ix + iw - 2, sy + 3.2, { align: "right" });
  doc.setTextColor(...NAVY);
  const name = (card.name || "").toUpperCase();
  fitText(doc, name, schX - ix - 5, 8.6, 5.5);
  doc.text(name, ix + 2, sy + 7.3);
  doc.setFontSize(8.2);
  doc.text(schNo, schX, sy + 7.3);
  doc.setFontSize(8.6);
  doc.text(cls, ix + iw - 2, sy + 7.3, { align: "right" });

  // Subject table: SUBJECT | M.M. | W | (I) | (O) | T / G.
  const ty0 = sy + sh + 2.6;
  const footerH = 16.5; // result boxes + card footer line
  const availH = cy + h - footerH - ty0;
  const rowH = Math.min(5.6, availH / (subjects.length + 1.15));
  const headH = rowH * 1.15;
  const cols = [{ id: "S", label: "SUBJECT" }, { id: "M", label: "M.M." }, { id: "W", label: "W" }];
  if (parts.hasI) cols.push({ id: "I", label: "I" });
  if (parts.hasO) cols.push({ id: "O", label: "O" });
  cols.push({ id: "T", label: "T / G" });
  const numCols = cols.length - 1;
  const subjW = iw * (numCols >= 5 ? 0.34 : 0.4);
  const cw = (iw - subjW) / numCols;
  let colX = ix;
  const xs = cols.map((c, i) => {
    const cxp = colX;
    colX += i === 0 ? subjW : cw;
    return cxp;
  });
  const widthOf = (i) => (i === 0 ? subjW : cw);

  doc.setFillColor(...HEAD);
  doc.roundedRect(ix, ty0, iw, headH, 0.8, 0.8, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont(SF, "bold");
  doc.setFontSize(6.4);
  cols.forEach((c, i) => {
    if (i === 0) doc.text(c.label, xs[i] + 2, ty0 + headH / 2 + 1.1);
    else doc.text(c.label, xs[i] + widthOf(i) / 2, ty0 + headH / 2 + 1.1, { align: "center" });
  });

  subjects.forEach((s, r) => {
    const ry = ty0 + headH + r * rowH;
    if (r % 2 === 1) {
      doc.setFillColor(...ZEBRA);
      doc.rect(ix, ry, iw, rowH, "F");
    }
    doc.setDrawColor(...GRID);
    doc.setLineWidth(0.15);
    doc.line(ix, ry + rowH, ix + iw, ry + rowH);
    const c = card.marks[s.key]?.[type];
    const m = data.maxima?.[type]?.[s.key] || {};
    const absent = c?.result === "absent";
    const vals = {
      M: s.gradeOnly ? dash : num(m.max),
      W: s.gradeOnly ? dash : absent ? "AB" : num(c?.writtenMarks ?? (c?.internalMarks == null && c?.oralMarks == null ? c?.marks : null)),
      I: s.gradeOnly || !(m.internalMax > 0) ? dash : absent ? "AB" : num(c?.internalMarks),
      O: s.gradeOnly || !(m.oralMax > 0) ? dash : absent ? "AB" : num(c?.oralMarks),
      T: s.gradeOnly ? c?.grade || dash : absent ? "AB" : num(c?.marks),
    };
    doc.setTextColor(0, 0, 0);
    doc.setFont(SF, "normal");
    const label = `${s.name}${s.gradeOnly ? " (G)" : ""}`;
    fitText(doc, label, subjW - 3, 6.8, 4.6);
    doc.text(label, xs[0] + 2, ry + rowH / 2 + 1);
    cols.forEach((c2, i) => {
      if (i === 0) return;
      doc.setFont(SF, c2.id === "T" ? "bold" : "normal");
      doc.setFontSize(6.8);
      doc.text(vals[c2.id], xs[i] + widthOf(i) / 2, ry + rowH / 2 + 1, { align: "center" });
    });
  });

  // Four result boxes pinned to the bottom of the card.
  const by = cy + h - footerH + 1.2;
  const bh = 9.2;
  const gap = 1.6;
  const bw = (iw - 3 * gap) / 4;
  const res = overallResult(card, type, subjects);
  const rs = RESULT_STYLE[res] || RESULT_STYLE.INCOMPLETE;
  const boxes = [
    ["GRAND TOTAL", fmtTotal(totals), null],
    ["PERCENTAGE", fmtPct(totals), null],
    ["CLASS RANK", rankLabel(rankInfo) || dash, null],
    ["RESULT", res, rs],
  ];
  boxes.forEach(([label, value, st], i) => {
    const bx = ix + i * (bw + gap);
    doc.setFillColor(...(st ? st.fill : BOX));
    doc.setDrawColor(...(st ? st.edge : GRID));
    doc.setLineWidth(st ? 0.6 : 0.25);
    doc.roundedRect(bx, by, bw, bh, 1.2, 1.2, "FD");
    doc.setFont(SF, "bold");
    doc.setFontSize(4.8);
    doc.setTextColor(...(st ? st.text : SLATE));
    doc.text(label, bx + bw / 2, by + 3, { align: "center" });
    doc.setTextColor(...(st ? st.text : NAVY));
    fitText(doc, value, bw - 2, 8, 5);
    doc.text(value, bx + bw / 2, by + 7.2, { align: "center" });
  });

  // Credit line inside every slip: small, italic, centred.
  doc.setFont(SF, "italic");
  doc.setFontSize(5.2);
  doc.setTextColor(115, 115, 115);
  doc.text(POWERED_TEXT, cx + w / 2, cy + h - 2.2, { align: "center" });
};

const cutLines = (doc) => {
  doc.setDrawColor(190);
  doc.setLineWidth(0.15);
  doc.setLineDashPattern([1.5, 1.5], 0);
  for (let c = 1; c < COLS; c += 1) doc.line(PM + c * CW, PM - 3, PM + c * CW, PM + ROWS * CH + 1);
  doc.line(PM - 3, PM + CH, PAGE_W - PM + 3, PM + CH);
  doc.setLineDashPattern([], 0);
  doc.setDrawColor(0);
};

/** Result slips of the students who have a published result for `type`. */
export const resultCardStudents = (data, type) => (data?.students || []).filter((s) => !!s.totals?.[type]);

/** data = GET /exams/report-cards response; type = "quarterly" | "half_yearly". */
export const buildResultCardPdf = ({ data, type, cards, sessionName, logo = null }) => {
  if (!EXAM_TITLE[type]) throw new Error("Result slips are available for Quarterly and Half Yearly exams only");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const subjects = data.subjects.filter((s) => data.maxima?.[type]?.[s.key]);
  const parts = partColumns(data, type, subjects);
  // Ranks are worked out over the whole class, so printing a few slips never changes them.
  const ranks = rankStudents(resultCardStudents(data, type), type);
  cards.forEach((card, i) => {
    const slot = i % PER_PAGE;
    if (i > 0 && slot === 0) doc.addPage();
    if (slot === 0) cutLines(doc);
    drawCard(doc, PM + (slot % COLS) * CW, PM + Math.floor(slot / COLS) * CH, card, {
      data, type, sessionName, subjects, parts, logo, rankInfo: ranks.get(card),
    });
  });
  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont(SF, "italic");
    doc.setFontSize(7);
    doc.setTextColor(115, 115, 115);
    doc.text(`Page ${p} of ${pages}`, PAGE_W - PM, PAGE_H - 5, { align: "right" });
  }
  return doc;
};

export const downloadResultCardPdf = (args, filename) => downloadPdf(buildResultCardPdf(args), filename);
export const printResultCardPdf = (args) => printPdf(buildResultCardPdf(args));
