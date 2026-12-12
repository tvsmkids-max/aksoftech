import { jsPDF } from "jspdf";
import { applyPlugin } from "jspdf-autotable";
import { stampPowered } from "./pdfFooter";
import { downloadPdf, printPdf } from "./pdfGenerator";
import { loadLogo } from "./examAdmitCardPdf";
import { getSchoolProfile } from "./schoolAssets";

applyPlugin(jsPDF);

export const SECTIONS = [
  { key: "personal", label: "Personal details" },
  { key: "attendance", label: "Attendance (month-wise)" },
  { key: "fees", label: "Fees details" },
  { key: "exams", label: "Academic details (exam-wise)" },
];

const dash = (v) => (v === null || v === undefined || v === "" ? "-" : String(v));
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-");
export const markText = (s) => {
  if (s.result === "absent") return "AB";
  if (s.gradeOnly || s.result === "graded") return dash(s.grade);
  return dash(s.marks);
};
export const resultText = (s) => ({ pass: "PASS", fail: "FAIL", absent: "AB", graded: "-" })[s.result] || "-";

const STYLES = { font: "times", fontSize: 8.5, cellPadding: 1.6, lineColor: [0, 0, 0], lineWidth: 0.1, textColor: 0 };
const HEAD = { fillColor: [225, 225, 225], textColor: 0, fontStyle: "bold" };

export const buildStudentReportPdf = (report, sections, logo, school) => {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 12;
  const st = report.student;

  // ── header: logo, school name, address ──
  const logoH = 18;
  const logoW = logo ? logoH * (logo.w / logo.h) : 0;
  if (logo) doc.addImage(logo.dataUrl, logo.dataUrl.startsWith("data:image/jpeg") ? "JPEG" : "PNG", M, M - 4, logoW, logoH, undefined, "FAST");
  const cx = (W + (logo ? logoW + 4 : 0)) / 2;
  const name = (school?.nameLines?.length ? school.nameLines.join(" ") : "").toUpperCase();
  doc.setFont("times", "bold");
  let fs = 17;
  const maxW = W - 2 * M - (logo ? logoW + 6 : 0);
  doc.setFontSize(fs);
  while (doc.getTextWidth(name) > maxW && fs > 9) doc.setFontSize((fs -= 0.5));
  doc.text(name, cx, M + 3, { align: "center" });
  doc.setFont("times", "normal");
  doc.setFontSize(9);
  if (school?.address) doc.text(school.address, cx, M + 9, { align: "center", maxWidth: maxW });
  let y = M + 16;
  doc.setLineWidth(0.5);
  doc.line(M, y, W - M, y);
  doc.setFont("times", "bold");
  doc.setFontSize(12);
  doc.text("STUDENT PROFILE REPORT", W / 2, y + 6, { align: "center" });
  doc.setFontSize(9.5);
  doc.text(`${st.name}   |   Scholar No. ${st.scholarNumber}   |   Class ${st.class}   |   Session ${st.session}`, W / 2, y + 12, { align: "center" });
  y += 16;

  const heading = (t) => {
    if (y > H - 40) {
      doc.addPage();
      y = M;
    }
    doc.setFont("times", "bold");
    doc.setFontSize(10.5);
    doc.text(t.toUpperCase(), M, y + 4);
    doc.setLineWidth(0.25);
    doc.line(M, y + 5.5, W - M, y + 5.5);
    y += 7.5;
  };
  const table = (opts) => {
    doc.autoTable({ startY: y, margin: { left: M, right: M, bottom: 14 }, styles: STYLES, headStyles: HEAD, ...opts });
    y = doc.lastAutoTable.finalY + 6;
  };

  if (sections.personal) {
    heading("Personal details");
    const pairs = [
      ["Student name", st.name], ["Scholar number", st.scholarNumber],
      ["Class", st.class], ["Session", st.session],
      ["Father's name", st.fatherName], ["Mother's name", st.motherName],
      ["Date of birth", fmtDate(st.dob)], ["Gender", st.gender],
      ["Mobile", st.mobile], ["Alternate mobile", st.alternateMobile],
      ["Admission date", fmtDate(st.admissionDate)], ["Status", st.status],
      ["Blood group", st.bloodGroup], ["Category", st.category],
      ["Religion", st.religion], ["Aadhaar number", st.aadharNumber], ["PEN", st.penNumber], ["Samagra ID", st.samagraId], ["APAAR ID", st.apaarId],
    ];
    const body = [];
    if (pairs.length % 2) pairs.push(["", ""]);
    for (let i = 0; i < pairs.length; i += 2) body.push([pairs[i][0], dash(pairs[i][1]), pairs[i + 1][0], dash(pairs[i + 1][1])]);
    body.push(["Address", { content: dash(st.address), colSpan: 3 }]);
    table({
      body,
      theme: "grid",
      columnStyles: { 0: { fontStyle: "bold", fillColor: [240, 240, 240], cellWidth: 32 }, 2: { fontStyle: "bold", fillColor: [240, 240, 240], cellWidth: 32 } },
    });
  }

  if (sections.attendance) {
    heading("Attendance - month wise");
    const a = report.attendance;
    table({
      head: [["Month", "Days marked", "Present", "Absent", "Attendance %"]],
      body: [
        ...a.months.map((m) => [m.month, m.working || "-", m.working ? m.present : "-", m.working ? m.absent : "-", m.percentage === null ? "-" : `${m.percentage}%`]),
        [{ content: "Session total", styles: { fontStyle: "bold" } }, ...[a.totals.working, a.totals.present, a.totals.absent, a.totals.percentage === null ? "-" : `${a.totals.percentage}%`].map((v) => ({ content: String(v), styles: { fontStyle: "bold" } }))],
      ],
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
    });
  }

  if (sections.fees) {
    heading("Fees details");
    doc.setFont("times", "italic");
    doc.setFontSize(9);
    doc.text("Fee records are not maintained in this system yet.", M, y + 3);
    y += 9;
  }

  if (sections.exams) {
    heading("Academic details - exam wise");
    if (!report.exams.length) {
      doc.setFont("times", "italic");
      doc.setFontSize(9);
      doc.text("No published examination results in this session.", M, y + 3);
      y += 9;
    }
    report.exams.forEach((e) => {
      if (y > H - 60) {
        doc.addPage();
        y = M;
      }
      doc.setFont("times", "bold");
      doc.setFontSize(10);
      doc.text(`${e.exam}   (Class ${e.class}, Roll ${e.rollNumber})`, M, y + 3);
      y += 5;
      table({
        head: [["Subject", "Max", "Pass", "Written", "Internal", "Oral", "Total / Grade", "Result"]],
        body: e.subjects.map((s) => [s.name, s.gradeOnly ? "-" : s.maxMarks, s.gradeOnly ? "-" : s.passingMarks, dash(s.written), dash(s.internal), dash(s.oral), { content: markText(s), styles: { fontStyle: "bold" } }, resultText(s)]),
        foot: [[{ content: `Total: ${e.totalObtained === null ? "Incomplete" : `${e.totalObtained} / ${e.totalMax}`}    Percentage: ${e.percentage === null ? "-" : `${e.percentage}%`}    Result: ${e.result}${e.rank ? `    Class rank: ${e.rank}` : ""}`, colSpan: 8, styles: { halign: "left", fontStyle: "bold" } }]],
        footStyles: { fillColor: [240, 240, 240], textColor: 0 },
        columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" }, 7: { halign: "center" } },
      });
    });
  }

  stampPowered(doc);
  return doc;
};

const fileName = (r) => `Student_${r.student.scholarNumber}_${r.student.name}`.replace(/[^a-z0-9]+/gi, "_").slice(0, 80);
const build = async (r, s) => buildStudentReportPdf(r, s, await loadLogo(), await getSchoolProfile());
export const downloadStudentReportPdf = async (r, s) => downloadPdf(await build(r, s), fileName(r));
export const printStudentReportPdf = async (r, s) => printPdf(await build(r, s));

export const studentReportSheets = (r, s) => {
  const st = r.student;
  const sheets = [];
  if (s.personal)
    sheets.push({
      name: "Personal",
      data: [["Scholar number", st.scholarNumber], ["Name", st.name], ["Class", st.class], ["Session", st.session], ["Father", st.fatherName], ["Mother", st.motherName], ["DOB", fmtDate(st.dob)], ["Gender", st.gender], ["Mobile", st.mobile], ["Alternate mobile", st.alternateMobile], ["Address", st.address], ["Admission date", fmtDate(st.admissionDate)], ["Status", st.status], ["Blood group", st.bloodGroup], ["Category", st.category], ["Religion", st.religion], ["Aadhar", st.aadharNumber]].map(([Field, Value]) => ({ Field, Value: Value ?? "" })),
    });
  if (s.attendance)
    sheets.push({
      name: "Attendance",
      data: [...r.attendance.months.map((m) => ({ Month: m.month, "Days marked": m.working, Present: m.present, Absent: m.absent, "Attendance %": m.percentage ?? "" })), { Month: "Session total", "Days marked": r.attendance.totals.working, Present: r.attendance.totals.present, Absent: r.attendance.totals.absent, "Attendance %": r.attendance.totals.percentage ?? "" }],
    });
  if (s.exams)
    sheets.push({
      name: "Exams",
      data: r.exams.flatMap((e) => e.subjects.map((x) => ({ Exam: e.exam, Class: e.class, Roll: e.rollNumber, Subject: x.name, Max: x.gradeOnly ? "" : x.maxMarks, Written: x.written ?? "", Internal: x.internal ?? "", Oral: x.oral ?? "", "Total / Grade": markText(x), Result: resultText(x), "Exam total": e.totalObtained ?? "Incomplete", "Exam %": e.percentage ?? "", "Overall result": e.result, Rank: e.rank ?? "" }))),
    });
  return sheets;
};
export const studentReportFileName = fileName;
