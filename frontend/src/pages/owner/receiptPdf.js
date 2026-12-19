import { jsPDF } from "jspdf";
import { dateText, inr } from "./ownerFormat";

// One-page payment receipt for a school. Returns the jsPDF document.
export function buildReceiptPdf({ brandName, school, payment }) {
  const doc = new jsPDF({ unit: "mm", format: "a5", orientation: "landscape" });
  const W = doc.internal.pageSize.getWidth();
  const left = 14;
  let y = 16;
  doc.setFont("helvetica", "bold").setFontSize(16).text(brandName || "Receipt", left, y);
  doc.setFontSize(10).setFont("helvetica", "normal").text("PAYMENT RECEIPT", W - left, y, { align: "right" });
  y += 4;
  doc.setDrawColor(180).line(left, y, W - left, y);
  y += 9;

  const row = (label, value) => {
    doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(110).text(label, left, y);
    doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(20).text(String(value || "—"), left + 42, y);
    y += 8;
  };
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(110);
  row("Receipt no.", payment.receiptNo);
  row("Date", dateText(payment.date));
  row("Received from", `${school.name} (${school.code})`);
  row("Amount", inr(payment.amount));
  row("Mode", `${String(payment.mode).toUpperCase()}${payment.reference ? ` · ${payment.reference}` : ""}`);
  if (payment.periodFrom || payment.periodTo) row("For the period", `${dateText(payment.periodFrom)} to ${dateText(payment.periodTo)}`);
  if (payment.note) row("Note", payment.note);
  if (payment.voided) {
    doc.setTextColor(200, 30, 30).setFont("helvetica", "bold").setFontSize(26).text("VOID", W - 50, 60, { angle: 20 });
  }
  doc.setTextColor(120).setFont("helvetica", "normal").setFontSize(8).text("This is a computer-generated receipt.", left, doc.internal.pageSize.getHeight() - 10);
  return doc;
}

export const downloadReceipt = (args) => buildReceiptPdf(args).save(`${args.payment.receiptNo}.pdf`);
