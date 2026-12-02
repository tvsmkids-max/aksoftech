import { jsPDF } from "jspdf";
import { POWERED_TEXT } from "./pdfFooter";
import { applyPlugin } from "jspdf-autotable";

applyPlugin(jsPDF);

const SCHOOL_NAME =
  import.meta.env.VITE_SCHOOL_NAME || "Thakur Virendra Singh Memorial School";

const COLORS = {
  primary: [13, 27, 62],
  secondary: [30, 77, 152],
  success: [46, 125, 50],
  error: [198, 40, 40],
  warning: [245, 127, 23],
  gray: [107, 123, 153],
  lightGray: [248, 249, 252],
  white: [255, 255, 255],
  black: [26, 26, 46],
};

// ✅ UPPERCASE helper
const UP = (v) => (v ? String(v).toUpperCase() : "");

// ═══════════════════════════════════════════════════════════════════
//  SMART CLASS SORT
// ═══════════════════════════════════════════════════════════════════
const getClassRankUtil = (cls) => {
  if (!cls?.name) return 999;
  const name = cls.name.toString().trim().toUpperCase();
  if (/^PRE/.test(name) || name === "PLAYGROUP" || name === "PLAY") return 0;
  if (/^NUR/.test(name) || name === "NURSERY") return 1;
  if (/^L\.?K\.?G/.test(name) || name === "LKG" || name === "LOWER KG")
    return 2;
  if (/^U\.?K\.?G/.test(name) || name === "UKG" || name === "UPPER KG")
    return 3;
  const numMatch = name.match(/^(?:CLASS\s*)?(\d{1,2})(?:ST|ND|RD|TH)?/);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    if (num >= 1 && num <= 12) return 10 + num;
  }
  return 999;
};

// ═══════════════════════════════════════════════════════════════════
//  BASE PDF CREATOR
// ═══════════════════════════════════════════════════════════════════

const createPdf = (options = {}) => {
  const {
    orientation = "portrait",
    title = "Report",
    subtitle = "",
    schoolName,
    schoolAddress,
    schoolPhone,
    schoolEmail,
  } = options;

  const doc = new jsPDF({ orientation, unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;

  const name = schoolName || SCHOOL_NAME;
  const address = schoolAddress || "";
  const phone = schoolPhone || "";
  const email = schoolEmail || "";

  doc.setFillColor(...COLORS.primary);
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...COLORS.white);
  doc.text(name.toUpperCase(), pageWidth / 2, 12, { align: "center" });

  if (address || phone) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    const addressLine = [address, phone, email].filter(Boolean).join(" | ");
    doc.text(addressLine, pageWidth / 2, 19, { align: "center" });
  }

  doc.setDrawColor(245, 166, 35);
  doc.setLineWidth(1);
  doc.line(pageWidth / 2 - 30, 23, pageWidth / 2 + 30, 23);

  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);
  doc.text(title.toUpperCase(), pageWidth / 2, 36, { align: "center" });

  if (subtitle) {
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLORS.gray);
    doc.text(subtitle, pageWidth / 2, 42, { align: "center" });
  }

  return { doc, startY: subtitle ? 48 : 42, pageWidth, pageHeight };
};

// ═══════════════════════════════════════════════════════════════════
//  FOOTER
// ═══════════════════════════════════════════════════════════════════

const addFooter = (doc, generatedBy = "Admin") => {
  const pageCount = doc.internal.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;

  const now = new Date().toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);

    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 14, pageWidth - 14, pageHeight - 14);

    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLORS.gray);
    doc.text(`Generated: ${now} | By: ${generatedBy}`, 14, pageHeight - 10);

    doc.setFontSize(6);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(115, 115, 115);
    doc.text(POWERED_TEXT, pageWidth / 2, pageHeight - 10, {
      align: "center",
    });

    doc.setFontSize(7);
    doc.setTextColor(...COLORS.gray);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 14, pageHeight - 10, {
      align: "right",
    });
  }
};

// ═══════════════════════════════════════════════════════════════════
//  DAILY ATTENDANCE REPORT PDF
// ═══════════════════════════════════════════════════════════════════

export const generateDailyAttendancePdf = (reportData, settings, userName) => {
  const dateStr = new Date(reportData.date).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const { doc, startY, pageWidth } = createPdf({
    title: "Daily Attendance Report",
    subtitle: dateStr,
    schoolName: settings?.schoolName,
    schoolAddress: settings?.address,
    schoolPhone: settings?.phone,
    schoolEmail: settings?.email,
  });

  let currentY = startY;

  doc.setFillColor(...COLORS.lightGray);
  doc.roundedRect(14, currentY, pageWidth - 28, 14, 2, 2, "F");

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);

  const summaryItems = [
    `Classes: ${reportData.summary.totalClasses}`,
    `Students: ${reportData.summary.totalStudents}`,
    `Present: ${reportData.summary.totalPresent}`,
    `Absent: ${reportData.summary.totalAbsent}`,
    `Rate: ${reportData.summary.overallPercentage}%`,
  ];

  const spacing = (pageWidth - 28) / summaryItems.length;
  summaryItems.forEach((item, i) => {
    doc.text(item, 20 + i * spacing, currentY + 9);
  });

  currentY += 20;

  // ✅ Ensure classes are Nursery → 12th sorted for print
  const sortedClasses = [...reportData.classes].sort((a, b) => {
    const rA = getClassRankUtil(a);
    const rB = getClassRankUtil(b);
    if (rA !== rB) return rA - rB;
    return (a.section || "").localeCompare(b.section || "");
  });

  sortedClasses.forEach((cls) => {
    if (currentY > doc.internal.pageSize.height - 50) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFillColor(...COLORS.secondary);
    doc.roundedRect(14, currentY, pageWidth - 28, 8, 1, 1, "F");
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLORS.white);
    doc.text(
      `CLASS ${UP(cls.name)} - SECTION ${UP(cls.section)}  |  Total: ${cls.total}  |  Present: ${cls.present}  |  Absent: ${cls.absent}  |  ${cls.percentage}%`,
      18,
      currentY + 5.5,
    );
    currentY += 12;

    if (cls.students && cls.students.length > 0) {
      const tableData = cls.students.map((s, idx) => [
        idx + 1,
        UP(s.scholarNumber) || "—",
        UP(s.name),
        s.status,
      ]);

      doc.autoTable({
        startY: currentY,
        head: [["S.No", "Scholar", "Student Name", "Status"]],
        body: tableData,
        margin: { left: 14, right: 14 },
        styles: {
          fontSize: 8,
          cellPadding: 2,
          lineColor: [220, 220, 220],
          lineWidth: 0.1,
        },
        headStyles: {
          fillColor: COLORS.primary,
          textColor: COLORS.white,
          fontStyle: "bold",
          fontSize: 8,
        },
        bodyStyles: { textColor: COLORS.black },
        alternateRowStyles: { fillColor: [245, 247, 250] },
        columnStyles: {
          0: { cellWidth: 12, halign: "center" },
          1: { cellWidth: 25 },
          2: { cellWidth: "auto" },
          3: { cellWidth: 22, halign: "center", fontStyle: "bold" },
        },
        didParseCell: (data) => {
          if (data.column.index === 3 && data.section === "body") {
            if (data.cell.raw === "Present")
              data.cell.styles.textColor = COLORS.success;
            else if (data.cell.raw === "Absent")
              data.cell.styles.textColor = COLORS.error;
            else data.cell.styles.textColor = COLORS.gray;
          }
        },
      });

      currentY = doc.lastAutoTable.finalY + 10;
    }
  });

  addFooter(doc, userName);
  return doc;
};

// ═══════════════════════════════════════════════════════════════════
//  MONTHLY ATTENDANCE REPORT PDF
// ═══════════════════════════════════════════════════════════════════

export const generateMonthlyReportPdf = (reportData, settings, userName) => {
  const { doc, startY, pageWidth } = createPdf({
    title: "Monthly Attendance Summary",
    subtitle: `${reportData.monthName} ${reportData.year}`,
    schoolName: settings?.schoolName,
    schoolAddress: settings?.address,
    schoolPhone: settings?.phone,
    schoolEmail: settings?.email,
  });

  let currentY = startY;

  doc.setFillColor(...COLORS.lightGray);
  doc.roundedRect(14, currentY, pageWidth - 28, 14, 2, 2, "F");

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);

  const summaryItems = [
    `Working Days: ${reportData.summary.workingDays}`,
    `Holidays: ${reportData.summary.holidays}`,
    `Students: ${reportData.summary.totalStudents}`,
    `Overall: ${reportData.summary.overallPercentage}%`,
  ];

  const spacing = (pageWidth - 28) / summaryItems.length;
  summaryItems.forEach((item, i) => {
    doc.text(item, 20 + i * spacing, currentY + 9);
  });

  currentY += 20;

  // ✅ Class-wise sorted table
  const sortedClasses = [...reportData.classes].sort((a, b) => {
    const rA = getClassRankUtil(a);
    const rB = getClassRankUtil(b);
    if (rA !== rB) return rA - rB;
    return (a.section || "").localeCompare(b.section || "");
  });

  const tableData = sortedClasses.map((cls) => [
    UP(`${cls.name}-${cls.section}`),
    cls.totalStudents,
    cls.workingDays,
    cls.present,
    cls.absent,
    cls.totalMarks,
    `${cls.percentage}%`,
  ]);

  doc.autoTable({
    startY: currentY,
    head: [
      [
        "Class",
        "Students",
        "Working Days",
        "Present Marks",
        "Absent Marks",
        "Total Marks",
        "Attendance %",
      ],
    ],
    body: tableData,
    margin: { left: 14, right: 14 },
    styles: {
      fontSize: 9,
      cellPadding: 3,
      lineColor: [220, 220, 220],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: COLORS.primary,
      textColor: COLORS.white,
      fontStyle: "bold",
      fontSize: 8,
      halign: "center",
    },
    bodyStyles: { textColor: COLORS.black, halign: "center" },
    columnStyles: {
      0: { halign: "left", fontStyle: "bold" },
      6: { fontStyle: "bold" },
    },
    didParseCell: (data) => {
      if (data.column.index === 6 && data.section === "body") {
        const val = parseInt(data.cell.raw);
        if (val >= 75) data.cell.styles.textColor = COLORS.success;
        else if (val >= 50) data.cell.styles.textColor = COLORS.warning;
        else data.cell.styles.textColor = COLORS.error;
      }
    },
  });

  currentY = doc.lastAutoTable.finalY + 10;

  if (reportData.holidays && reportData.holidays.length > 0) {
    if (currentY > doc.internal.pageSize.height - 60) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...COLORS.primary);
    doc.text("Holidays in this Month", 14, currentY);
    currentY += 6;

    const holidayData = reportData.holidays.map((h) => [
      new Date(h.date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      }),
      UP(h.name),
      h.type,
    ]);

    doc.autoTable({
      startY: currentY,
      head: [["Date", "Holiday", "Type"]],
      body: holidayData,
      margin: { left: 14, right: 14 },
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: {
        fillColor: COLORS.warning,
        textColor: COLORS.white,
        fontStyle: "bold",
      },
    });
  }

  addFooter(doc, userName);
  return doc;
};

// ═══════════════════════════════════════════════════════════════════
//  DEFAULTER LIST PDF
// ═══════════════════════════════════════════════════════════════════

export const generateDefaulterPdf = (reportData, settings, userName) => {
  const { doc, startY, pageWidth } = createPdf({
    title: "Defaulter List — Below Attendance Threshold",
    subtitle: `Threshold: ${reportData.threshold}% | Total: ${reportData.total} student(s)`,
    schoolName: settings?.schoolName,
    schoolAddress: settings?.address,
    schoolPhone: settings?.phone,
    schoolEmail: settings?.email,
  });

  if (reportData.defaulters.length === 0) {
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLORS.success);
    doc.text(
      "No students below the threshold. All students are in good standing.",
      pageWidth / 2,
      startY + 20,
      { align: "center" },
    );
    addFooter(doc, userName);
    return doc;
  }

  // ✅ Sort defaulters by class then percentage
  const sortedDefaulters = [...reportData.defaulters].sort((a, b) => {
    const rA = getClassRankUtil(a.class);
    const rB = getClassRankUtil(b.class);
    if (rA !== rB) return rA - rB;
    return a.percentage - b.percentage;
  });

  const tableData = sortedDefaulters.map((s, idx) => [
    idx + 1,
    UP(s.scholarNumber),
    UP(s.name),
    UP(s.fatherName),
    s.class ? UP(`${s.class.name}-${s.class.section}`) : "—",
    s.mobile === "0000000000" ? "—" : s.mobile,
    s.present,
    s.absent,
    s.total,
    `${s.percentage}%`,
  ]);

  doc.autoTable({
    startY,
    head: [
      [
        "S.No",
        "Scholar",
        "Student Name",
        "Father Name",
        "Class",
        "Mobile",
        "P",
        "A",
        "Total",
        "%",
      ],
    ],
    body: tableData,
    margin: { left: 10, right: 10 },
    styles: {
      fontSize: 7,
      cellPadding: 2,
      lineColor: [220, 220, 220],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: COLORS.error,
      textColor: COLORS.white,
      fontStyle: "bold",
      fontSize: 7,
      halign: "center",
    },
    bodyStyles: { textColor: COLORS.black },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 18 },
      2: { cellWidth: "auto" },
      3: { cellWidth: "auto" },
      4: { cellWidth: 18, halign: "center" },
      5: { cellWidth: 22 },
      6: { cellWidth: 10, halign: "center" },
      7: { cellWidth: 10, halign: "center" },
      8: { cellWidth: 12, halign: "center" },
      9: { cellWidth: 12, halign: "center", fontStyle: "bold" },
    },
    didParseCell: (data) => {
      if (data.column.index === 9 && data.section === "body") {
        data.cell.styles.textColor = COLORS.error;
      }
    },
  });

  addFooter(doc, userName);
  return doc;
};

// ═══════════════════════════════════════════════════════════════════
//  STUDENT CERTIFICATE PDF
// ═══════════════════════════════════════════════════════════════════

export const generateStudentCertificatePdf = (
  student,
  stats,
  records,
  dateRange,
  settings,
  userName,
) => {
  const { doc, startY, pageWidth, pageHeight } = createPdf({
    title: "Student Attendance Report",
    subtitle: `For the period: ${dateRange.from} to ${dateRange.to}`,
    schoolName: settings?.schoolName,
    schoolAddress: settings?.address,
    schoolPhone: settings?.phone,
    schoolEmail: settings?.email,
  });

  let currentY = startY + 5;

  doc.setFillColor(...COLORS.lightGray);
  doc.roundedRect(14, currentY, pageWidth - 28, 34, 2, 2, "F");

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);
  doc.text("STUDENT DETAILS", 20, currentY + 8);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...COLORS.black);

  const halfWidth = (pageWidth - 28) / 2;

  const leftInfo = [
    `Name: ${UP(student.name)}`,
    `Scholar Number: ${UP(student.scholarNumber)}`,
    `Gender: ${student.gender || "—"}`,
  ];

  const rightInfo = [
    `Father: ${UP(student.fatherName)}`,
    `Class: ${UP(student.class?.name) || "—"} - ${UP(student.class?.section) || "—"}`,
    `Mobile: ${student.mobile === "0000000000" ? "—" : student.mobile}`,
  ];

  leftInfo.forEach((text, i) => {
    doc.text(text, 20, currentY + 15 + i * 6);
  });

  rightInfo.forEach((text, i) => {
    doc.text(text, 20 + halfWidth, currentY + 15 + i * 6);
  });

  currentY += 42;

  doc.setFillColor(...COLORS.primary);
  doc.roundedRect(14, currentY, pageWidth - 28, 10, 1, 1, "F");
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.white);
  doc.text("ATTENDANCE SUMMARY", 18, currentY + 7);
  currentY += 14;

  const boxWidth = (pageWidth - 28 - 15) / 4;

  const statsData = [
    { label: "Total Days", value: stats.total, color: COLORS.primary },
    {
      label: "Present",
      value: stats.present || stats.Present,
      color: COLORS.success,
    },
    {
      label: "Absent",
      value: stats.absent || stats.Absent,
      color: COLORS.error,
    },
    {
      label: "Percentage",
      value: `${stats.percentage}%`,
      color: stats.percentage >= 75 ? COLORS.success : COLORS.error,
    },
  ];

  statsData.forEach((stat, i) => {
    const x = 14 + i * (boxWidth + 5);
    doc.setFillColor(...COLORS.lightGray);
    doc.roundedRect(x, currentY, boxWidth, 20, 2, 2, "F");

    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...stat.color);
    doc.text(String(stat.value), x + boxWidth / 2, currentY + 10, {
      align: "center",
    });

    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...COLORS.gray);
    doc.text(stat.label.toUpperCase(), x + boxWidth / 2, currentY + 17, {
      align: "center",
    });
  });

  currentY += 28;

  if (records && records.length > 0) {
    const tableData = records.map((r) => [
      new Date(r.date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
      new Date(r.date).toLocaleDateString("en-IN", { weekday: "long" }),
      r.status,
      UP(r.markedBy?.name || r.markedByName) || "—",
    ]);

    doc.autoTable({
      startY: currentY,
      head: [["Date", "Day", "Status", "Marked By"]],
      body: tableData,
      margin: { left: 14, right: 14 },
      styles: {
        fontSize: 8,
        cellPadding: 2.5,
        lineColor: [220, 220, 220],
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: COLORS.primary,
        textColor: COLORS.white,
        fontStyle: "bold",
        fontSize: 8,
      },
      bodyStyles: { textColor: COLORS.black },
      alternateRowStyles: { fillColor: [245, 247, 250] },
      columnStyles: {
        2: { halign: "center", fontStyle: "bold" },
      },
      didParseCell: (data) => {
        if (data.column.index === 2 && data.section === "body") {
          if (data.cell.raw === "Present")
            data.cell.styles.textColor = COLORS.success;
          else data.cell.styles.textColor = COLORS.error;
        }
      },
    });
  }

  addFooter(doc, userName);
  return doc;
};

// ═══════════════════════════════════════════════════════════════════
//  ATTENDANCE REGISTER PDF (Landscape, Excel-style)
// ═══════════════════════════════════════════════════════════════════

export const generateRegisterPdf = (register, settings, userName) => {
  if (!register || !register.students?.length) {
    throw new Error("No data to generate PDF");
  }

  const { students, dates, monthGroups, class: classInfo, summary } = register;

  const fromStr = new Date(summary.dateFrom).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const toStr = new Date(summary.dateTo).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const subtitle = `Class ${UP(classInfo.name)}-${UP(classInfo.section)} | ${fromStr} to ${toStr}`;

  const { doc, startY, pageWidth } = createPdf({
    orientation: "landscape",
    title: "Attendance Register",
    subtitle,
    schoolName: settings?.schoolName,
    schoolAddress: settings?.address,
    schoolPhone: settings?.phone,
    schoolEmail: settings?.email,
  });

  let currentY = startY;

  doc.setFillColor(...COLORS.lightGray);
  doc.roundedRect(10, currentY, pageWidth - 20, 12, 2, 2, "F");

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);

  const summaryItems = [
    `Class Teacher: ${UP(classInfo.classTeacher) || "—"}`,
    `Students: ${summary.totalStudents}`,
    `Working Days: ${summary.workingDays}`,
    `Holidays: ${summary.holidays}`,
    `Sundays: ${summary.sundays}`,
  ];

  const spacing = (pageWidth - 20) / summaryItems.length;
  summaryItems.forEach((item, i) => {
    doc.text(item, 14 + i * spacing, currentY + 8);
  });

  currentY += 16;

  const MAX_DATES_PER_PAGE = 25;
  const dateChunks = [];
  for (let i = 0; i < dates.length; i += MAX_DATES_PER_PAGE) {
    dateChunks.push(dates.slice(i, i + MAX_DATES_PER_PAGE));
  }

  const FIXED_COLS = 3;

  dateChunks.forEach((chunk, chunkIdx) => {
    if (chunkIdx > 0) {
      doc.addPage();
      currentY = 38;

      doc.setFontSize(10);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...COLORS.primary);
      const fromDate = chunk[0]?.day;
      const toDate = chunk[chunk.length - 1]?.day;
      const monthLabel = chunk[0]?.monthShort + " " + chunk[0]?.year;
      doc.text(
        `CLASS ${UP(classInfo.name)}-${UP(classInfo.section)} | ${monthLabel} (Day ${fromDate}–${toDate}) | Page ${chunkIdx + 1} of ${dateChunks.length}`,
        pageWidth / 2,
        currentY,
        { align: "center" },
      );
      currentY += 6;
    }

    const headerRow = ["Scholar", "Name", "Father"];
    chunk.forEach((d) => {
      headerRow.push(`${d.dayShort}\n${d.day}`);
    });
    headerRow.push("P", "A", "%");

    // ✅ UPPERCASE body rows
    const bodyRows = students.map((s) => {
      const row = [
        UP(s.scholarNumber) || "—",
        UP(s.name) || "—",
        UP(s.fatherName) || "—",
      ];

      chunk.forEach((d) => {
        const status = s.attendance[d.dateKey];
        if (status === "P") row.push("P");
        else if (status === "A") row.push("A");
        else if (status === "H") row.push("H");
        else row.push("");
      });

      row.push(
        String(s.totals.present),
        String(s.totals.absent),
        s.totals.marked > 0 ? `${s.totals.percentage}%` : "—",
      );

      return row;
    });

    const fixedColsWidth = 18 + 35 + 30;
    const totalsColsWidth = 10 + 10 + 14;
    const availableWidth = pageWidth - 20 - fixedColsWidth - totalsColsWidth;
    const dateColWidth = Math.max(
      6,
      Math.floor((availableWidth / chunk.length) * 10) / 10,
    );

    const columnStyles = {
      0: { cellWidth: 18, halign: "left", fontStyle: "bold", fontSize: 6.5 },
      1: { cellWidth: 35, halign: "left", fontStyle: "bold", fontSize: 6.5 },
      2: { cellWidth: 30, halign: "left", fontSize: 6 },
    };

    for (let i = 0; i < chunk.length; i++) {
      columnStyles[FIXED_COLS + i] = {
        cellWidth: dateColWidth,
        halign: "center",
        fontSize: 6,
      };
    }

    const totalsStart = FIXED_COLS + chunk.length;
    columnStyles[totalsStart] = {
      cellWidth: 10,
      halign: "center",
      fontStyle: "bold",
      fontSize: 7,
    };
    columnStyles[totalsStart + 1] = {
      cellWidth: 10,
      halign: "center",
      fontStyle: "bold",
      fontSize: 7,
    };
    columnStyles[totalsStart + 2] = {
      cellWidth: 14,
      halign: "center",
      fontStyle: "bold",
      fontSize: 7,
    };

    doc.autoTable({
      startY: currentY,
      head: [headerRow],
      body: bodyRows,
      margin: { left: 10, right: 10, bottom: 18 },
      theme: "grid",
      styles: {
        fontSize: 6,
        cellPadding: 1,
        lineWidth: 0.1,
        lineColor: [200, 200, 200],
        textColor: COLORS.black,
        halign: "center",
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: COLORS.primary,
        textColor: COLORS.white,
        fontStyle: "bold",
        fontSize: 6.5,
        halign: "center",
        cellPadding: 1.2,
        minCellHeight: 8,
      },
      columnStyles,
      alternateRowStyles: { fillColor: [248, 249, 252] },
      didParseCell: (data) => {
        const numDateCols = chunk.length;
        const colIdx = data.column.index;

        if (data.section === "body" && colIdx >= FIXED_COLS) {
          if (colIdx >= FIXED_COLS && colIdx < FIXED_COLS + numDateCols) {
            const cellValue = String(data.cell.raw || "");
            const dateIdx = colIdx - FIXED_COLS;
            const d = chunk[dateIdx];

            if (cellValue === "P") {
              data.cell.styles.fillColor = [209, 250, 229];
              data.cell.styles.textColor = COLORS.success;
              data.cell.styles.fontStyle = "bold";
            } else if (cellValue === "A") {
              data.cell.styles.fillColor = [254, 226, 226];
              data.cell.styles.textColor = COLORS.error;
              data.cell.styles.fontStyle = "bold";
            } else if (cellValue === "H") {
              data.cell.styles.fillColor = [254, 243, 199];
              data.cell.styles.textColor = COLORS.warning;
              data.cell.styles.fontStyle = "bold";
            } else if (d?.isSunday || d?.isHoliday) {
              data.cell.styles.fillColor = [240, 241, 243];
              data.cell.styles.textColor = COLORS.gray;
            }
          }

          if (colIdx === totalsStart) {
            data.cell.styles.fillColor = [209, 250, 229];
            data.cell.styles.textColor = COLORS.success;
          } else if (colIdx === totalsStart + 1) {
            data.cell.styles.fillColor = [254, 226, 226];
            data.cell.styles.textColor = COLORS.error;
          } else if (colIdx === totalsStart + 2) {
            const pctStr = String(data.cell.raw).replace("%", "");
            const pct = parseInt(pctStr, 10);
            if (!isNaN(pct)) {
              if (pct >= 75) {
                data.cell.styles.fillColor = [230, 244, 234];
                data.cell.styles.textColor = COLORS.success;
              } else if (pct >= 50) {
                data.cell.styles.fillColor = [255, 244, 229];
                data.cell.styles.textColor = COLORS.warning;
              } else {
                data.cell.styles.fillColor = [254, 226, 226];
                data.cell.styles.textColor = COLORS.error;
              }
            }
          }
        }

        if (data.section === "head" && colIdx >= FIXED_COLS) {
          if (colIdx >= FIXED_COLS && colIdx < FIXED_COLS + numDateCols) {
            const dateIdx = colIdx - FIXED_COLS;
            const d = chunk[dateIdx];
            if (d?.isSunday) {
              data.cell.styles.fillColor = [127, 29, 29];
              data.cell.styles.textColor = COLORS.white;
            } else if (d?.isHoliday) {
              data.cell.styles.fillColor = [180, 83, 9];
              data.cell.styles.textColor = COLORS.white;
            }
          }
        }
      },
    });

    currentY = doc.lastAutoTable.finalY + 5;
  });

  doc.addPage();
  currentY = 38;

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);
  doc.text("LEGEND & SUMMARY", pageWidth / 2, currentY, { align: "center" });
  currentY += 10;

  doc.autoTable({
    startY: currentY,
    head: [["Symbol", "Meaning", "Color"]],
    body: [
      ["P", "Present", "Green"],
      ["A", "Absent", "Red"],
      ["H", "Holiday", "Yellow"],
      ["(blank)", "Sunday / Non-working day / Not marked", "Gray"],
    ],
    margin: { left: 30, right: 30 },
    theme: "grid",
    styles: { fontSize: 10, cellPadding: 3, halign: "center" },
    headStyles: {
      fillColor: COLORS.primary,
      textColor: COLORS.white,
      fontStyle: "bold",
    },
    columnStyles: {
      0: { cellWidth: 30, fontStyle: "bold", fontSize: 14 },
      1: { cellWidth: 100, halign: "left" },
      2: { cellWidth: 40 },
    },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 2) {
        const symbol = data.row.cells[0].raw;
        if (symbol === "P") {
          data.cell.styles.fillColor = [209, 250, 229];
          data.cell.styles.textColor = COLORS.success;
          data.cell.styles.fontStyle = "bold";
        } else if (symbol === "A") {
          data.cell.styles.fillColor = [254, 226, 226];
          data.cell.styles.textColor = COLORS.error;
          data.cell.styles.fontStyle = "bold";
        } else if (symbol === "H") {
          data.cell.styles.fillColor = [254, 243, 199];
          data.cell.styles.textColor = COLORS.warning;
          data.cell.styles.fontStyle = "bold";
        } else {
          data.cell.styles.fillColor = [240, 241, 243];
          data.cell.styles.textColor = COLORS.gray;
        }
      }
    },
  });

  currentY = doc.lastAutoTable.finalY + 12;

  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...COLORS.primary);
  doc.text("REGISTER SUMMARY", pageWidth / 2, currentY, { align: "center" });
  currentY += 6;

  doc.autoTable({
    startY: currentY,
    head: [["Metric", "Value"]],
    body: [
      ["Class", UP(`${classInfo.name}-${classInfo.section}`)],
      ["Class Teacher", UP(classInfo.classTeacher) || "—"],
      ["Period From", fromStr],
      ["Period To", toStr],
      ["Total Days in Range", String(summary.totalDays)],
      ["Working Days", String(summary.workingDays)],
      ["Holidays", String(summary.holidays)],
      ["Sundays", String(summary.sundays)],
      ["Total Students", String(summary.totalStudents)],
    ],
    margin: { left: 50, right: 50 },
    theme: "grid",
    styles: { fontSize: 10, cellPadding: 3 },
    headStyles: {
      fillColor: COLORS.primary,
      textColor: COLORS.white,
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: 80, fontStyle: "bold" },
      1: { cellWidth: 100, halign: "center" },
    },
  });

  addFooter(doc, userName);
  return doc;
};

// ═══════════════════════════════════════════════════════════════════
//  DOWNLOAD / PRINT HELPERS
// ═══════════════════════════════════════════════════════════════════

export const downloadPdf = (doc, filename) => {
  doc.save(`${filename}.pdf`);
};

export const printPdf = (doc) => {
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
};
