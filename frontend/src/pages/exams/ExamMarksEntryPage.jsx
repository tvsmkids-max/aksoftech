import { gridTableSx } from "../../components/common/tableStyles";
import { useState, useEffect, useMemo, useRef } from "react";
import {
  MenuItem, Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  LinearProgress, Paper, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs,
  TextField, Typography, useMediaQuery, useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { useNavigate, useParams } from "react-router-dom";
import { useSnackbar } from "notistack";
import PageHeader from "../../components/common/PageHeader";
import examApi from "../../api/examApi";
import ResultClosedNotice from "./ResultClosedNotice";
import { isResultClosedError } from "../../utils/examErrors";
import { EXAM_STATUS_LABELS, EXAM_STATUS_COLORS, examTypeLabel } from "./examConstants";

const apiMsg = (err, fb) =>
  err.response?.data?.errors?.[0]?.message || err.response?.data?.message || fb;

const GRADES = ["A+", "A", "B+", "B", "C+", "C", "D"];
const NUMBER = /^\d+(\.\d{1,2})?$/;
const round2 = (n) => Math.round(n * 100) / 100;
const txt = (v) => (v === null || v === undefined ? "" : String(v));
const niceDate = (d) =>
  d
    ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" })
    : "";

// The marks columns of a subject: Written (or plain Marks), then Internal / Oral when it has them.
const partsOf = (subj) => {
  if (!subj || subj.gradeOnly) return [];
  const hasParts = (subj.internalMax || 0) > 0 || (subj.oralMax || 0) > 0;
  const list = [{ key: "marksText", label: hasParts ? "Written" : "Marks", max: hasParts ? subj.writtenMax : subj.maxMarks }];
  if (subj.internalMax > 0) list.push({ key: "internalText", label: "Internal", max: subj.internalMax });
  if (subj.oralMax > 0) list.push({ key: "oralText", label: "Oral", max: subj.oralMax });
  return list;
};

const toRows = (sheet) =>
  sheet.rows.map((r) => ({
    studentId: r.studentId,
    rollNumber: r.rollNumber,
    rollCode: r.rollCode || r.rollNumber,
    scholarNumber: r.scholarNumber,
    name: r.name,
    studentStatus: r.studentStatus,
    attendance: r.attendance,
    needsSave: !!r.needsSave,
    marksText: txt(sheet.subject.internalMax > 0 || sheet.subject.oralMax > 0 ? r.writtenMarks : r.marks),
    internalText: txt(r.internalMarks),
    oralText: txt(r.oralMarks),
    grade: r.grade || "",
    remarks: r.remarks || "",
    // when this row was last saved, as seen by this page: lets the server refuse an out-of-date save
    loadedAt: r.updatedAt || null,
  }));

const cellError = (text, max) => {
  const t = String(text).trim();
  if (t === "") return "";
  if (!NUMBER.test(t)) return "Invalid number";
  if (Number(t) > max) return `Max ${max}`;
  return "";
};

const ExamMarksEntryPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  const [overview, setOverview] = useState(null);
  const [subjectKey, setSubjectKey] = useState("");
  const [sheet, setSheet] = useState(null);
  const [rows, setRows] = useState([]);
  const [baseline, setBaseline] = useState("[]");
  const [loading, setLoading] = useState(true);
  const [closed, setClosed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inputRefs = useRef({});
  const rowRefs = useRef({});
  const jumpRef = useRef(false);
  const [issue, setIssue] = useState(null); // "unsaved" | "roll" | "pending" | "errors"
  const [showMissing, setShowMissing] = useState(false);

  const needsSave = rows.some((r) => r.needsSave);
  const dirty = JSON.stringify(rows) !== baseline || needsSave;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await examApi.marksOverview(id);
        if (cancelled) return;
        const data = res.data.data;
        setOverview(data);
        setSubjectKey((k) => k || data.subjects[0]?.key || "");
      } catch (err) {
        if (cancelled) return;
        if (isResultClosedError(err)) {
          setClosed(true);
          return;
        }
        enqueueSnackbar(apiMsg(err, "Failed to load marks entry"), { variant: "error" });
        navigate("/exams/mine");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey, navigate, enqueueSnackbar]);

  useEffect(() => {
    if (!subjectKey) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await examApi.marksSheet(id, subjectKey);
        if (cancelled) return;
        const data = res.data.data;
        const r = toRows(data);
        setSheet(data);
        setRows(r);
        setBaseline(JSON.stringify(r));
      } catch (err) {
        if (cancelled) return;
        if (isResultClosedError(err)) setClosed(true);
        else enqueueSnackbar(apiMsg(err, "Failed to load marks"), { variant: "error" });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, subjectKey, reloadKey, enqueueSnackbar]);

  useEffect(() => {
    if (!dirty) return undefined;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const subj = sheet?.subject;
  const gradeOnly = !!subj?.gradeOnly;
  const parts = useMemo(() => partsOf(subj), [subj]);
  const hasTotal = parts.length > 1;
  const att = sheet?.attendance;
  const blocked = !!att?.blocked;

  // A present student whose marks (or grade) are still empty.
  const rowMissing = (r) => {
    if (r.attendance === "absent") return false;
    if (gradeOnly) return !r.grade;
    return parts.some((p) => String(r[p.key]).trim() === "");
  };
  const missingIdx = rows.map((r, i) => (rowMissing(r) ? i : -1)).filter((i) => i >= 0);
  const missingCount = missingIdx.length;

  // After "Show me where": scroll to the first empty row of this subject.
  useEffect(() => {
    if (!jumpRef.current || !showMissing || loading || rows.length === 0) return;
    jumpRef.current = false;
    const first = rows.findIndex((r) => rowMissing(r));
    const el = first >= 0 ? rowRefs.current[first] : null;
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, showMissing, loading]);

  const errorsOf = (r) =>
    r.attendance === "absent" ? {} : Object.fromEntries(parts.map((p) => [p.key, cellError(r[p.key], p.max)]));
  const hasErrors = rows.some((r) => Object.values(errorsOf(r)).some(Boolean));
  const totalOf = (r) => {
    if (r.attendance === "absent") return "AB";
    if (parts.some((p) => r[p.key].trim() === "")) return "—";
    return String(round2(parts.reduce((a, p) => a + Number(r[p.key]), 0)));
  };

  const confirmDiscard = () => !dirty || window.confirm("You have unsaved changes. Leave without saving?");
  const switchSubject = (_, key) => {
    if (key === subjectKey || !confirmDiscard()) return;
    setSubjectKey(key);
  };
  const setRow = (i, patch) => setRows((list) => list.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  // Enter moves right, then to the next student's first box.
  const focusAfter = (i, c) => (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const next = inputRefs.current[`${i}-${c + 1}`] || inputRefs.current[`${i + 1}-0`];
    next?.focus();
  };

  const save = async () => {
    if (hasErrors) {
      enqueueSnackbar("Fix the highlighted marks first", { variant: "warning" });
      return false;
    }
    setSaving(true);
    try {
      const num = (r, k) => (r.attendance === "absent" || r[k].trim() === "" ? null : Number(r[k]));
      await examApi.saveMarks(
        id,
        subjectKey,
        rows.map((r) => ({
          studentId: r.studentId,
          attendance: r.attendance,
          marks: gradeOnly ? null : num(r, "marksText"),
          internalMarks: subj.internalMax > 0 ? num(r, "internalText") : null,
          oralMarks: subj.oralMax > 0 ? num(r, "oralText") : null,
          grade: gradeOnly && r.attendance !== "absent" && r.grade ? r.grade : null,
          remarks: r.remarks,
          loadedAt: r.loadedAt,
        })),
      );
      enqueueSnackbar("Draft saved", { variant: "success" });
      reload();
      return true;
    } catch (err) {
      if (isResultClosedError(err)) setClosed(true);
      else enqueueSnackbar(apiMsg(err, "Failed to save marks"), { variant: "error" });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      await examApi.submitMarks(id);
      enqueueSnackbar("Marks submitted to Admin", { variant: "success" });
    } catch (err) {
      if (isResultClosedError(err)) setClosed(true);
      else enqueueSnackbar(apiMsg(err, "Submission failed"), { variant: "error" });
    } finally {
      setSubmitOpen(false);
      setSubmitting(false);
      reload();
    }
  };

  const trySubmit = () => {
    if (hasErrors) return setIssue("errors");
    if (dirty) return setIssue("unsaved");
    if (overview.missingRoll.length > 0) return setIssue("roll");
    if (overview.subjects.some((s) => s.pending > 0)) return setIssue("pending");
    setSubmitOpen(true);
  };

  // Take the teacher to the first subject with empty entries and mark the empty rows.
  const showWhere = (key) => {
    const target = key || overview.subjects.find((s) => s.pending > 0)?.key;
    setIssue(null);
    if (!target) return;
    setShowMissing(true);
    jumpRef.current = true;
    if (target !== subjectKey) setSubjectKey(target);
    else {
      // same subject: rows are already loaded, so scroll after the dialog closes
      setTimeout(() => {
        const first = rows.findIndex((r) => rowMissing(r));
        rowRefs.current[first]?.scrollIntoView({ behavior: "smooth", block: "center" });
        jumpRef.current = false;
      }, 250);
    }
  };

  if (closed) return <ResultClosedNotice onBack={() => navigate("/exams/mine")} />;
  if (loading || !overview || !sheet) return <LinearProgress />;

  const { exam } = overview;
  const submitted = overview.submission.status !== "draft";
  const locked = overview.submission.status === "locked";
  // This class's own stage, not the exam-wide status (which waits for every class).
  const classStage = locked ? "marks_locked" : submitted ? "marks_submitted" : exam.status;
  const totalPending = overview.subjects.reduce((a, s) => a + s.pending, 0);
  const editable = overview.canEdit && !blocked;
  const cls = overview.class;
  const clsLabel = `${cls.name}${cls.section && cls.section !== "-" ? ` - ${cls.section}` : ""}`;

  // One input box (shared by the table and the phone cards).
  const box = (r, i, p, c, dense) => (
    <TextField
      size="small"
      value={r.attendance === "absent" ? "" : r[p.key]}
      placeholder={r.attendance === "absent" ? "AB" : ""}
      disabled={!editable || r.attendance === "absent"}
      error={!!errorsOf(r)[p.key] || (showMissing && editable && rowMissing(r) && String(r[p.key]).trim() === "")}
      helperText={errorsOf(r)[p.key] || (dense ? "" : undefined)}
      label={dense ? `${p.label} /${p.max}` : undefined}
      onChange={(e) => setRow(i, { [p.key]: e.target.value })}
      onKeyDown={focusAfter(i, c)}
      inputRef={(el) => {
        inputRefs.current[`${i}-${c}`] = el;
      }}
      slotProps={{ htmlInput: { inputMode: "decimal", enterKeyHint: "next", "aria-label": `${p.label} for ${r.name}`, style: { textAlign: dense ? "left" : "right" } } }}
      sx={{ width: dense ? "100%" : 92 }}
    />
  );
  const gradeBox = (r, i, dense) => (
    <TextField
      select
      size="small"
      label={dense ? "Grade" : undefined}
      value={r.attendance === "absent" ? "" : r.grade}
      disabled={!editable || r.attendance === "absent"}
      error={showMissing && editable && rowMissing(r)}
      onChange={(e) => setRow(i, { grade: e.target.value })}
      slotProps={{ select: { displayEmpty: true }, htmlInput: { "aria-label": `Grade for ${r.name}` } }}
      sx={{ width: dense ? "100%" : 110 }}
    >
      <MenuItem value="">
        <em>—</em>
      </MenuItem>
      {GRADES.map((g) => (
        <MenuItem key={g} value={g}>
          {g}
        </MenuItem>
      ))}
    </TextField>
  );
  const absentChip = <Chip size="small" color="error" variant="outlined" label="Absent" />;

  return (
    <Box>
      <PageHeader
        title="Marks Entry"
        subtitle={`${exam.name} · ${examTypeLabel(exam.examType)} · Session ${exam.session?.name} · Class ${clsLabel}`}
      />

      <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: "center", flexWrap: "wrap" }} useFlexGap>
        <Chip size="small" label={EXAM_STATUS_LABELS[classStage]} color={EXAM_STATUS_COLORS[classStage]} />
        <Chip
          size="small"
          label={locked ? "Approved & locked by Admin" : submitted ? "Submitted to Admin" : "Not submitted"}
          color={submitted ? "success" : "warning"}
        />
        {overview.submission.reopenCount > 0 && (
          <Chip size="small" variant="outlined" label={`Reopened ${overview.submission.reopenCount}×`} />
        )}
        <Button size="small" variant="outlined" onClick={() => confirmDiscard() && navigate("/exams/mine")}>
          Back to examinations
        </Button>
      </Stack>

      {submitted && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {locked
            ? "These marks are approved and locked by the Admin. Contact Admin to unlock data."
            : "These marks are submitted and locked. Only the Admin can reopen marks entry."}
        </Alert>
      )}
      {!overview.entryOpen && !submitted && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Marks entry opens once the examination is Ongoing or Completed.
        </Alert>
      )}

      <Paper variant="outlined" sx={{ mb: 2 }}>
        <Table size="small" sx={{ ...gridTableSx, "& td, & th": { px: 1, py: 0.75 } }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 700 }}>Subject</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, display: { xs: "none", sm: "table-cell" } }}>Passing</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700 }}>Entered</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, display: { xs: "none", sm: "table-cell" } }}>Absent</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {overview.subjects.map((s) => (
              <TableRow key={s.key} hover selected={s.key === subjectKey} sx={{ cursor: "pointer" }} onClick={() => switchSubject(null, s.key)}>
                <TableCell sx={{ fontWeight: 600 }}>{s.name}</TableCell>
                <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>{s.gradeOnly ? "—" : s.passingMarks}</TableCell>
                <TableCell align="right">{s.entered} / {s.totalStudents}</TableCell>
                <TableCell align="right" sx={{ display: { xs: "none", sm: "table-cell" } }}>{s.absent}</TableCell>
                <TableCell>
                  <Chip size="small" color={s.pending === 0 ? "success" : s.entered > 0 ? "warning" : "default"} label={s.pending === 0 ? "Complete" : s.entered > 0 ? "In progress" : "Not started"} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      <Paper variant="outlined">
        <Tabs value={subjectKey} onChange={switchSubject} variant="scrollable" scrollButtons="auto">
          {overview.subjects.map((s) => (
            <Tab key={s.key} value={s.key} label={s.name} />
          ))}
        </Tabs>

        <Box sx={{ p: { xs: 1.5, md: 2 } }}>
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1, mb: 1.5 }}>
            <Typography sx={{ fontWeight: 700 }}>
              {subj.name} · maximum {subj.maxMarks || "—"}
              {!gradeOnly && `, passing ${subj.passingMarks}`}
            </Typography>
            {att?.date && (
              <Chip size="small" variant="outlined" label={`Exam date ${niceDate(att.date)} · absence from attendance`} />
            )}
          </Stack>

          {blocked && (
            <Alert
              severity="warning"
              sx={{ mb: 1.5 }}
              action={
                att?.date ? (
                  <Button color="inherit" size="small" onClick={() => navigate("/attendance/mark")}>
                    Take class attendance
                  </Button>
                ) : null
              }
            >
              {att.message}
            </Alert>
          )}
          {!blocked && rows.some((r) => r.attendance === "absent") && (
            <Alert severity="info" sx={{ mb: 1.5 }}>
              Students marked Absent in the attendance of {niceDate(att.date)} are filled as Absent. To
              change this, correct the attendance first.
            </Alert>
          )}
          {showMissing && editable && missingCount > 0 && (
            <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setShowMissing(false)}>
              {missingCount} student{missingCount === 1 ? " has" : "s have"} no {gradeOnly ? "grade" : "marks"} for {subj.name}.
              Fill the highlighted {missingCount === 1 ? "row" : "rows"}, or mark the student Absent in attendance.
            </Alert>
          )}
          {dirty && editable && (
            <Alert severity="warning" sx={{ mb: 1.5 }}>
              {needsSave && JSON.stringify(rows) === baseline
                ? "Attendance changed since you last saved. Press Save draft to update."
                : "You have unsaved changes. Use “Save draft” before leaving this subject."}
            </Alert>
          )}

          {rows.length === 0 ? (
            <Alert severity="info">No active students in this class.</Alert>
          ) : isMobile ? (
            <Stack spacing={1.25}>
              {rows.map((r, i) => (
                <Paper
                  key={r.studentId}
                  ref={(el) => { rowRefs.current[i] = el; }}
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    scrollMarginTop: 80,
                    bgcolor: r.attendance === "absent" ? "action.hover" : "background.paper",
                    ...(showMissing && editable && rowMissing(r) && { borderColor: "error.main", bgcolor: (t) => alpha(t.palette.error.main, 0.07) }),
                  }}
                >
                  <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start", mb: 1, gap: 1 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 700, lineHeight: 1.25 }}>
                        {r.rollCode}. {r.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Adm. {r.scholarNumber}
                        {r.studentStatus !== "Active" ? ` · ${r.studentStatus}` : ""}
                      </Typography>
                    </Box>
                    {r.attendance === "absent" ? absentChip : hasTotal && <Typography sx={{ fontWeight: 700 }}>{totalOf(r)}</Typography>}
                  </Stack>
                  {gradeOnly ? (
                    gradeBox(r, i, true)
                  ) : (
                    <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${parts.length}, 1fr)`, gap: 1 }}>
                      {parts.map((p, c) => (
                        <Box key={p.key}>{box(r, i, p, c, true)}</Box>
                      ))}
                    </Box>
                  )}
                </Paper>
              ))}
            </Stack>
          ) : (
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small" sx={gridTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Roll</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Admission no.</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Student</TableCell>
                    {gradeOnly ? (
                      <TableCell sx={{ fontWeight: 700 }}>Grade</TableCell>
                    ) : (
                      parts.map((p) => (
                        <TableCell key={p.key} align="right" sx={{ fontWeight: 700 }}>
                          {p.label} <Typography component="span" variant="caption" color="text.secondary">/ {p.max}</Typography>
                        </TableCell>
                      ))
                    )}
                    {hasTotal && (
                      <TableCell align="right" sx={{ fontWeight: 700 }}>
                        Total <Typography component="span" variant="caption" color="text.secondary">/ {subj.maxMarks}</Typography>
                      </TableCell>
                    )}
                    <TableCell sx={{ fontWeight: 700 }}>Attendance</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((r, i) => (
                    <TableRow
                      key={r.studentId}
                      ref={(el) => { rowRefs.current[i] = el; }}
                      hover
                      sx={{
                        scrollMarginTop: 120,
                        bgcolor: r.attendance === "absent" ? "action.hover" : undefined,
                        ...(showMissing && editable && rowMissing(r) && { bgcolor: (t) => alpha(t.palette.error.main, 0.08) }),
                      }}
                    >
                      <TableCell sx={{ fontWeight: 600 }}>{r.rollCode}</TableCell>
                      <TableCell>{r.scholarNumber}</TableCell>
                      <TableCell>
                        {r.name}
                        {r.studentStatus !== "Active" && <Chip size="small" label={r.studentStatus} sx={{ ml: 1 }} />}
                      </TableCell>
                      {gradeOnly ? (
                        <TableCell>{gradeBox(r, i, false)}</TableCell>
                      ) : (
                        parts.map((p, c) => (
                          <TableCell key={p.key} align="right" sx={{ verticalAlign: "top" }}>
                            {box(r, i, p, c, false)}
                          </TableCell>
                        ))
                      )}
                      {hasTotal && (
                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                          {totalOf(r)}
                        </TableCell>
                      )}
                      <TableCell>{r.attendance === "absent" ? absentChip : <Typography variant="body2" color="text.secondary">Present</Typography>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          )}

          {editable && (
            <Stack
              direction="row"
              spacing={1}
              sx={{
                mt: 2,
                ...(isMobile && {
                  position: "sticky",
                  bottom: "calc(64px + env(safe-area-inset-bottom))",
                  zIndex: 5,
                  bgcolor: "background.paper",
                  borderTop: "1px solid",
                  borderColor: "divider",
                  mx: -1.5,
                  px: 1.5,
                  py: 1,
                  "& .MuiButton-root": { flex: 1, whiteSpace: "nowrap" },
                }),
              }}
            >
              <Button variant="contained" onClick={save} disabled={saving || !dirty}>
                Save draft
              </Button>
              <Button variant="outlined" onClick={trySubmit}>
                {isMobile ? "Submit" : "Review & submit to Admin"}
              </Button>
            </Stack>
          )}
        </Box>
      </Paper>

      <Dialog open={!!issue} onClose={() => setIssue(null)} fullWidth maxWidth="sm">
        <DialogTitle>
          {issue === "pending" ? "Marks are not complete" : issue === "roll" ? "Some students have no roll number" : issue === "errors" ? "Some marks are not valid" : "Save your draft first"}
        </DialogTitle>
        <DialogContent>
          {issue === "unsaved" && (
            <Alert severity="warning">You have unsaved changes in this subject. Save the draft, then submit.</Alert>
          )}
          {issue === "errors" && (
            <Alert severity="error">Some entries are not valid numbers or are above the maximum. Fix the boxes marked in red, then save the draft.</Alert>
          )}
          {issue === "roll" && (
            <>
              <Alert severity="error" sx={{ mb: 1.5 }}>
                These students have no roll number, so marks cannot be submitted yet. Ask the Admin to number them (or refresh this page).
              </Alert>
              {overview.missingRoll.map((m) => (
                <Typography key={m._id} variant="body2">• {m.name} (Adm. {m.scholarNumber})</Typography>
              ))}
            </>
          )}
          {issue === "pending" && (
            <>
              <Alert severity="error" sx={{ mb: 1.5 }}>
                {totalPending} entr{totalPending === 1 ? "y is" : "ies are"} still empty. Fill them, or mark the student Absent in attendance, then submit.
              </Alert>
              <Table size="small" sx={gridTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell>Subject</TableCell>
                    <TableCell align="right">Missing</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {overview.subjects.filter((s) => s.pending > 0).map((s) => (
                    <TableRow key={s.key}>
                      <TableCell sx={{ fontWeight: 600 }}>{s.name}</TableCell>
                      <TableCell align="right">{s.pending} of {s.totalStudents}</TableCell>
                      <TableCell align="right">
                        <Button size="small" onClick={() => showWhere(s.key)}>Show</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIssue(null)}>Close</Button>
          {issue === "unsaved" && (
            <Button
              variant="contained"
              disabled={saving}
              onClick={async () => {
                const ok = await save();
                if (ok) setIssue(null);
              }}
            >
              Save draft
            </Button>
          )}
          {issue === "pending" && (
            <Button variant="contained" onClick={() => showWhere()}>
              Show me where
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Dialog open={submitOpen} onClose={() => setSubmitOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Submit marks to Admin?</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            After submission you cannot change these marks. Only the Admin can reopen marks entry,
            and must give a reason.
          </Alert>
          <Table size="small" sx={gridTableSx}>
            <TableHead>
              <TableRow>
                <TableCell>Subject</TableCell>
                <TableCell align="right">Entered</TableCell>
                <TableCell align="right">Absent</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {overview.subjects.map((s) => (
                <TableRow key={s.key}>
                  <TableCell>{s.name}</TableCell>
                  <TableCell align="right">{s.entered} of {s.totalStudents}</TableCell>
                  <TableCell align="right">{s.absent}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSubmitOpen(false)}>Go back and review</Button>
          <Button variant="contained" color="warning" onClick={submit} disabled={submitting}>
            Submit final marks
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ExamMarksEntryPage;
