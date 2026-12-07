// One credit line for every generated document: small, italic and grey so it
// never competes with the official content on a black-and-white printout.
export const POWERED_TEXT = 'System-generated report | Powered by - "AKSoftech School Management Software"';

/** Draws the credit line on every page. Defaults to bottom-centre. */
export const stampPowered = (doc, { x, y, align = "center", size = 6.5 } = {}) => {
  const pages = doc.internal.getNumberOfPages();
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(size);
    doc.setTextColor(115, 115, 115);
    doc.text(POWERED_TEXT, x ?? (align === "center" ? W / 2 : 8), y ?? H - 3.5, { align });
  }
};
