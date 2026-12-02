import { jsPDF } from "jspdf";
import { downloadPdf, printPdf } from "./pdfGenerator"; // also registers autotable
import { POWERED_TEXT } from "./pdfFooter";

// Simple admit card: 6 cards per landscape A4 page (2 columns x 3 rows), a new page for
// every class. No fee information is ever shown or used. No photo, no timetable.
const DEFAULT_NOTE =
  "Note: Bring this Admit Card to every paper and reach the examination hall 10 minutes early. Mobile phones and unfair means are strictly prohibited.";
// Colour scheme of the official admit card (navy, with light-blue label cells).
const NAVY = [0, 0, 0]; // black & white printers: no colour, light greys only
const LABEL_FILL = [234, 234, 234];
const VALUE_FILL = [250, 250, 250];
const LINE = [140, 140, 140];
const SOFT_TEXT = [110, 110, 110];

const PAGE_W = 297;
const PAGE_H = 210;
const MARGIN = 8;
const GAP_X = 6;
const COLS = 2;
const ROWS = 3;
const CARD_W = (PAGE_W - MARGIN * 2 - GAP_X * (COLS - 1)) / COLS;
const CARD_H = 60;
const GAP_Y = 3;
const PER_PAGE = COLS * ROWS;

// Existing application assets in /public. A missing file never blocks a card.
// (A host's SPA fallback can answer 200 with HTML, so the type must be an image.)
const loadImage = async (url) => {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) return null;
    const dataUrl = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
    const size = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
    return size ? { dataUrl, ...size } : null;
  } catch {
    return null;
  }
};
export const loadLogo = () => loadImage("/logo.png");
// Faint background logo: the white-background JPG, falling back to the PNG.
export const loadWatermark = async () => (await loadImage("/logo.jpg")) || loadImage("/logo.png");
// The signature is darkened (alpha kept) so a light-coloured pen still prints
// clearly on a black-and-white printer.
export const loadSignature = async () => {
  const img = await loadImage("/principal-signature.png");
  if (!img || typeof document === "undefined") return img;
  try {
    const el = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = img.dataUrl;
    });
    const c = document.createElement("canvas");
    c.width = img.w;
    c.height = img.h;
    const g = c.getContext("2d");
    g.drawImage(el, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height);
    for (let k = 0; k < d.data.length; k += 4) {
      d.data[k] *= 0.25;
      d.data[k + 1] *= 0.25;
      d.data[k + 2] *= 0.25;
    }
    g.putImageData(d, 0, 0);
    return { ...img, dataUrl: c.toDataURL("image/png") };
  } catch {
    return img;
  }
};

const imgType = (img) => (img.dataUrl.startsWith("data:image/jpeg") ? "JPEG" : "PNG");

const fitText = (doc, text, maxW, size, min = 6) => {
  let s = size;
  doc.setFontSize(s);
  while (doc.getTextWidth(text) > maxW && s > min) {
    s -= 0.5;
    doc.setFontSize(s);
  }
  return s;
};

// Shrinks first; only if the text still cannot fit at the smallest size is it cut.
const fitOrTrim = (doc, text, maxW, size, min) => {
  fitText(doc, text, maxW, size, min);
  let t = text;
  while (doc.getTextWidth(`${t}…`) > maxW && t.length > 1 && doc.getTextWidth(t) > maxW) {
    t = t.slice(0, -1);
  }
  return t === text ? text : `${t.trimEnd()}…`;
};

const drawCard = (doc, x, y, card, ctx) => {
  const { exam, cls, logo, signature, school } = ctx;
  const w = CARD_W;
  const PAD = 2.2;
  const ix = x + PAD;
  const iw = w - 2 * PAD;
  const SF = "helvetica";

  // Outer border.
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.rect(x, y, w, CARD_H);

  // Faint background logo behind the fields.
  if (logo) {
    const h = 30;
    const lw = (logo.w / logo.h) * h;
    try {
      doc.setGState(new doc.GState({ opacity: 0.06 }));
      doc.addImage(logo.dataUrl, imgType(logo), x + (w - lw) / 2, y + 22, lw, h);
    } catch {
      /* optional */
    } finally {
      doc.setGState(new doc.GState({ opacity: 1 }));
    }
  }

  // Header: small logo + school name (from the school record) + recognition line.
  const name = ((school?.nameLines?.length ? school.nameLines.join(" ") : "")).toUpperCase();
  const sub = [school?.recognition, school?.affiliationCode ? `Aff. No. ${school.affiliationCode}` : ""].filter(Boolean).join("  \u2022  ");
  const logoH = 10;
  if (logo) {
    try {
      doc.addImage(logo.dataUrl, imgType(logo), ix + 0.5, y + 2.6, (logo.w / logo.h) * logoH, logoH);
    } catch {
      /* optional */
    }
  }
  doc.setTextColor(...NAVY);
  doc.setFont("times", "bold");
  fitText(doc, name, iw - 26, 11.5, 7);
  doc.text(name, x + w / 2, y + 6.6, { align: "center" });
  if (sub) {
    doc.setFont(SF, "bold");
    fitText(doc, sub, iw - 26, 7.5, 5);
    doc.text(sub, x + w / 2, y + 11, { align: "center" });
  }

  // Title band.
  const ty = y + 14.2;
  const th = 6.6;
  doc.setFillColor(222, 222, 222);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.3);
  doc.rect(ix, ty, iw, th, "FD");
  const session = String(exam.session?.name || "").replace(/\s*-\s*/g, "\u2013");
  const title = `ADMIT CARD \u2014 ${exam.name.toUpperCase()}${session ? ` ${session}` : ""}`;
  doc.setTextColor(0, 0, 0);
  doc.setFont(SF, "bold");
  fitText(doc, title, iw - 4, 9, 6);
  doc.text(title, x + w / 2, ty + 4.6, { align: "center" });

  // Fields grid (left) and passport photo box (right).
  const gy = ty + th + 1.6;
  const rh = 7.4;
  const photoW = 27;
  const gw = iw - photoW - 2;
  const lw0 = 22;
  doc.setLineWidth(0.25);
  doc.setDrawColor(...LINE);
  const cell = (cx, cy, cw, fill) => {
    doc.setFillColor(...fill);
    doc.rect(cx, cy, cw, rh, "FD");
  };
  const lab = (text, cx, cy, lines) => {
    doc.setTextColor(...NAVY);
    doc.setFont(SF, "bold");
    doc.setFontSize(7.6);
    if (lines) lines.forEach((l, i) => doc.text(l, cx + 1.6, cy + 3.3 + i * 3));
    else doc.text(text, cx + 1.6, cy + 4.7);
  };
  const val = (text, cx, cy, cw, size = 10) => {
    doc.setTextColor(0, 0, 0);
    doc.setFont(SF, "bold");
    doc.text(fitOrTrim(doc, text, cw - 3.4, size, 5.5), cx + 1.8, cy + 4.9);
  };
  // Row 1: student name; row 2: father's name (two-line labels).
  cell(ix, gy, lw0, LABEL_FILL);
  cell(ix + lw0, gy, gw - lw0, VALUE_FILL);
  lab("", ix, gy, ["STUDENT", "NAME"]);
  val(String(card.student.name || "").toUpperCase(), ix + lw0, gy, gw - lw0, 11);
  cell(ix, gy + rh, lw0, LABEL_FILL);
  cell(ix + lw0, gy + rh, gw - lw0, VALUE_FILL);
  lab("", ix, gy + rh, ["FATHER'S", "NAME"]);
  val(String(card.student.fatherName || "").toUpperCase(), ix + lw0, gy + rh, gw - lw0, 10);
  // Row 3: class/section | roll no.
  const r3 = gy + 2 * rh;
  const h3 = rh - 1.2;
  const c1 = lw0;
  const c2 = (gw - lw0) * 0.42;
  const c3 = 20;
  const c4 = gw - c1 - c2 - c3;
  const cell3 = (cx, cw, fill) => {
    doc.setFillColor(...fill);
    doc.rect(cx, r3, cw, h3, "FD");
  };
  cell3(ix, c1, LABEL_FILL);
  cell3(ix + c1, c2, VALUE_FILL);
  cell3(ix + c1 + c2, c3, LABEL_FILL);
  cell3(ix + c1 + c2 + c3, c4, VALUE_FILL);
  doc.setTextColor(...NAVY);
  doc.setFont(SF, "bold");
  doc.setFontSize(7.6);
  doc.text("CLASS / SEC.", ix + 1.6, r3 + 4.4);
  doc.text("ROLL NO.", ix + c1 + c2 + 1.6, r3 + 4.4);
  doc.setTextColor(0, 0, 0);
  doc.text(fitOrTrim(doc, `${cls.name} / ${cls.section}`.toUpperCase(), c2 - 3.4, 9.5, 6), ix + c1 + 1.8, r3 + 4.6);
  if (card.rollNumber !== null && card.rollNumber !== undefined) {
    doc.setFontSize(10);
    doc.text(String(card.rollCode || card.rollNumber), ix + c1 + c2 + c3 + 1.8, r3 + 4.6);
  }
  // Photo box.
  const px = ix + gw + 2;
  doc.setDrawColor(...LINE);
  doc.setFillColor(252, 253, 255);
  doc.rect(px, gy, photoW, 3 * rh - 1.2, "FD");
  doc.setTextColor(...SOFT_TEXT);
  doc.setFont(SF, "bold");
  doc.setFontSize(7.8);
  ["Affix", "Passport", "Photo"].forEach((t, i) => doc.text(t, px + photoW / 2, gy + 8.3 + i * 3.6, { align: "center" }));

  // Note + principal's signature.
  const by = gy + 3 * rh + 0.8;
  const noteW = w * 0.6 - 2;
  doc.setTextColor(0, 0, 0);
  doc.setFont(SF, "bold");
  doc.setFontSize(7);
  const raw = exam.instructions?.trim() || DEFAULT_NOTE.replace(/^Note:\s*/, "");
  let lines = doc.splitTextToSize(`Note: ${raw.replace(/^Note:\s*/i, "")}`, noteW);
  const maxLines = Math.max(1, Math.floor((y + CARD_H - by - 3.2) / 2.9));
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\s+\S*$/, "")}\u2026`;
  }
  doc.text(lines, ix, by + 3);

  const sx = x + w - PAD - 21;
  const sBase = y + CARD_H - 4.6;
  if (signature) {
    const sh = 9;
    const sw = Math.min(24, (signature.w / signature.h) * sh);
    const shFit = sw / (signature.w / signature.h) || sh;
    try {
      doc.addImage(signature.dataUrl, imgType(signature), sx - sw / 2, sBase - 4.4 - shFit, sw, shFit);
    } catch {
      /* signature is optional */
    }
  }
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.3);
  doc.line(sx - 20, sBase - 4, sx + 20, sBase - 4);
  doc.setTextColor(...NAVY);
  doc.setFont(SF, "bold");
  doc.setFontSize(7.8);
  doc.text("PRINCIPAL'S SIGN.", sx, sBase - 0.4, { align: "center" });

  // Credit line inside every card: small, italic, centred.
  doc.setFont(SF, "italic");
  doc.setFontSize(5.2);
  doc.setTextColor(115, 115, 115);
  doc.text(POWERED_TEXT, x + w / 2, y + CARD_H - 1.5, { align: "center" });
};

/**
 * data = response of POST /exams/:id/admit-cards; cards = the cards to print
 * (already ordered by class). Six per page; a new page starts for each class.
 */
export const buildAdmitCardPdf = ({ data, cards, logo, signature }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  let slot = PER_PAGE; // forces a first page
  let lastClass = null;
  let first = true;

  cards.forEach((card) => {
    if (slot >= PER_PAGE || card.classId !== lastClass) {
      if (!first) doc.addPage();
      first = false;
      slot = 0;
      lastClass = card.classId;
    }
    const col = slot % COLS;
    const row = Math.floor(slot / COLS);
    drawCard(
      doc,
      MARGIN + col * (CARD_W + GAP_X),
      MARGIN + row * (CARD_H + GAP_Y),
      card,
      { exam: data.exam, cls: data.classes[card.classId], logo, signature, school: data.school },
    );
    slot += 1;
  });
  const pages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7);
    doc.setTextColor(115, 115, 115);
    doc.text(`Page ${p} of ${pages}`, PAGE_W - MARGIN, PAGE_H - 5, { align: "right" });
  }
  return doc;
};

export const downloadAdmitCardPdf = (args, filename) =>
  downloadPdf(buildAdmitCardPdf(args), filename);
export const printAdmitCardPdf = (args) => printPdf(buildAdmitCardPdf(args));
