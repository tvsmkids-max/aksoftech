import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import {
  Alert, Avatar, Box, Button, Checkbox, Chip, CircularProgress, FormControlLabel, InputAdornment, LinearProgress, MenuItem,
  Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import PageHeader from "../../components/common/PageHeader";
import studentApi from "../../api/studentApi";
import { useClasses } from "../../hooks/useStudents";
import { exportMultiSheet } from "../../utils/exportUtils";
import {
  SECTIONS, markText, resultText, downloadStudentReportPdf, printStudentReportPdf, studentReportSheets, studentReportFileName,
} from "../../utils/studentReportPdf";

const dash = (v) => (v === null || v === undefined || v === "" ? "-" : v);
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-");
const classLabel = (c) => (c ? `${c.name}${c.section ? ` - ${c.section}` : ""}` : "");

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const Section = ({ title, children }) => (
  <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2.5 }, mb: 2 }}>
    <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>{title}</Typography>
    {children}
  </Paper>
);

const Scroll = ({ children }) => <Box sx={{ overflowX: "auto" }}>{children}</Box>;

function SearchPanel({ onPick }) {
  const [q, setQ] = useState("");
  const [classId, setClassId] = useState("");
  const dq = useDebounced(q.trim());
  const { data: classes = [] } = useClasses();
  const enabled = dq.length >= 2 || !!classId;
  const { data, isFetching } = useQuery({
    queryKey: ["student-360-search", dq, classId],
    queryFn: async () => (await studentApi.list({ search: dq || undefined, class: classId || undefined, limit: 30, page: 1 })).data?.data || [],
    enabled,
  });
  return (
    <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2.5 }, mb: 2 }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
        <TextField
          fullWidth size="small" label="Scholar number or student name" value={q} onChange={(e) => setQ(e.target.value)}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
        />
        <TextField select size="small" label="Class" value={classId} onChange={(e) => setClassId(e.target.value)} sx={{ minWidth: { sm: 200 } }}>
          <MenuItem value="">All classes</MenuItem>
          {classes.map((c) => <MenuItem key={c._id} value={c._id}>{classLabel(c)}</MenuItem>)}
        </TextField>
      </Stack>
      {isFetching && <LinearProgress sx={{ mt: 1.5 }} />}
      {enabled && !isFetching && data?.length === 0 && <Typography color="text.secondary" sx={{ mt: 1.5 }}>No student found.</Typography>}
      {data?.length > 0 && (
        <Box sx={{ mt: 1.5, maxHeight: 320, overflowY: "auto", border: "1px solid", borderColor: "divider", borderRadius: 1 }}>
          {data.map((s, i) => (
            <Stack
              key={s._id} direction="row" alignItems="center" spacing={1.5} onClick={() => onPick(s._id)}
              sx={{ px: 1.5, py: 1, cursor: "pointer", borderTop: i ? "1px solid" : 0, borderColor: "divider", "&:hover": { bgcolor: "action.hover" } }}
            >
              <Avatar src={s.photo || undefined} sx={{ width: 32, height: 32 }}>{s.name?.[0]}</Avatar>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600} noWrap>{s.name}</Typography>
                <Typography variant="caption" color="text.secondary" noWrap>
                  Scholar {s.scholarNumber} · {classLabel(s.class)}{s.fatherName ? ` · ${s.fatherName}` : ""}
                </Typography>
              </Box>
            </Stack>
          ))}
        </Box>
      )}
    </Paper>
  );
}

const Info = ({ label, value }) => (
  <Box>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="body2" fontWeight={600} sx={{ wordBreak: "break-word" }}>{dash(value)}</Typography>
  </Box>
);

function Report({ report, sections, onSession }) {
  const st = report.student;
  const latest = [...report.exams].reverse().find((e) => e.percentage !== null);
  return (
    <>
      <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2.5 }, mb: 2 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }}>
          <Avatar src={st.photo || undefined} sx={{ width: 64, height: 64, fontSize: 26 }}>{st.name?.[0]}</Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h6" fontWeight={700}>{st.name}</Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
              <Chip size="small" label={`Scholar ${st.scholarNumber}`} />
              <Chip size="small" label={`Class ${st.class}`} />
              <Chip size="small" variant="outlined" label={st.status} />
            </Stack>
          </Box>
          <TextField select size="small" label="Session" value={report.sessionId} onChange={(e) => onSession(e.target.value)} sx={{ minWidth: 170 }}>
            {report.sessions.map((s) => <MenuItem key={s.sessionId} value={s.sessionId}>{s.name}{s.class ? ` (${s.class})` : ""}</MenuItem>)}
          </TextField>
        </Stack>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" }, gap: 1.5, mt: 2 }}>
          <Info label="Attendance" value={report.attendance.totals.percentage === null ? null : `${report.attendance.totals.percentage}%`} />
          <Info label="Examinations published" value={report.exams.length} />
          <Info label="Latest exam %" value={latest ? `${latest.percentage}% (${latest.exam})` : null} />
        </Box>
      </Paper>

      {sections.personal && (
        <Section title="Personal details">
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" }, gap: 2 }}>
            <Info label="Father's name" value={st.fatherName} />
            <Info label="Mother's name" value={st.motherName} />
            <Info label="Date of birth" value={fmtDate(st.dob)} />
            <Info label="Gender" value={st.gender} />
            <Info label="Mobile" value={st.mobile} />
            <Info label="Alternate mobile" value={st.alternateMobile} />
            <Info label="Admission date" value={fmtDate(st.admissionDate)} />
            <Info label="Blood group" value={st.bloodGroup} />
            <Info label="Category" value={st.category} />
            <Info label="Religion" value={st.religion} />
            <Info label="Aadhaar number" value={st.aadharNumber} />
            <Info label="PEN" value={st.penNumber} />
            <Info label="Samagra ID" value={st.samagraId} />
            <Info label="APAAR ID" value={st.apaarId} />
            <Info label="Session" value={st.session} />
          </Box>
          <Box sx={{ mt: 2 }}><Info label="Address" value={st.address} /></Box>
        </Section>
      )}

      {sections.attendance && (
        <Section title="Attendance - month wise">
          <Scroll>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Month</TableCell><TableCell align="right">Days marked</TableCell><TableCell align="right">Present</TableCell>
                  <TableCell align="right">Absent</TableCell><TableCell sx={{ minWidth: 160 }}>Attendance</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {report.attendance.months.map((m) => (
                  <TableRow key={m.month}>
                    <TableCell>{m.month}</TableCell>
                    <TableCell align="right">{m.working || "-"}</TableCell>
                    <TableCell align="right">{m.working ? m.present : "-"}</TableCell>
                    <TableCell align="right">{m.working ? m.absent : "-"}</TableCell>
                    <TableCell>
                      {m.percentage === null ? "-" : (
                        <Stack direction="row" alignItems="center" spacing={1}>
                          <LinearProgress variant="determinate" value={m.percentage} sx={{ flex: 1, height: 8, borderRadius: 4 }} color={m.percentage < 75 ? "warning" : "primary"} />
                          <Typography variant="caption" fontWeight={700} sx={{ width: 42 }}>{m.percentage}%</Typography>
                        </Stack>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow sx={{ "& td": { fontWeight: 700 } }}>
                  <TableCell>Session total</TableCell>
                  <TableCell align="right">{report.attendance.totals.working}</TableCell>
                  <TableCell align="right">{report.attendance.totals.present}</TableCell>
                  <TableCell align="right">{report.attendance.totals.absent}</TableCell>
                  <TableCell>{report.attendance.totals.percentage === null ? "-" : `${report.attendance.totals.percentage}%`}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </Scroll>
        </Section>
      )}

      {sections.fees && (
        <Section title="Fees details">
          <Typography color="text.secondary">Fee records are not maintained in this system yet. This section will fill in once a fees module is added.</Typography>
        </Section>
      )}

      {sections.exams && (
        <Section title="Academic details - exam wise">
          {report.exams.length === 0 && <Typography color="text.secondary">No published examination results in this session.</Typography>}
          {report.exams.map((e) => (
            <Box key={e.examId} sx={{ mb: 2.5, "&:last-child": { mb: 0 } }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                <Typography fontWeight={700}>{e.exam}</Typography>
                <Chip size="small" variant="outlined" label={`Class ${e.class}`} />
                <Chip size="small" variant="outlined" label={`Roll ${e.rollNumber}`} />
                <Chip size="small" color={e.result === "PASS" ? "success" : e.result === "FAIL" ? "error" : "default"} label={e.result} />
                {e.rank && <Chip size="small" color="primary" label={`Rank ${e.rank}`} />}
              </Stack>
              <Scroll>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Subject</TableCell><TableCell align="right">Max</TableCell><TableCell align="right">Pass</TableCell>
                      <TableCell align="right">Written</TableCell><TableCell align="right">Internal</TableCell><TableCell align="right">Oral</TableCell>
                      <TableCell align="right">Total / Grade</TableCell><TableCell align="center">Result</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {e.subjects.map((s) => (
                      <TableRow key={s.name}>
                        <TableCell>{s.name}</TableCell>
                        <TableCell align="right">{s.gradeOnly ? "-" : s.maxMarks}</TableCell>
                        <TableCell align="right">{s.gradeOnly ? "-" : s.passingMarks}</TableCell>
                        <TableCell align="right">{dash(s.written)}</TableCell>
                        <TableCell align="right">{dash(s.internal)}</TableCell>
                        <TableCell align="right">{dash(s.oral)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>{markText(s)}</TableCell>
                        <TableCell align="center" sx={{ color: s.result === "fail" ? "error.main" : undefined, fontWeight: s.result === "fail" ? 700 : 400 }}>{resultText(s)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ "& td": { fontWeight: 700 } }}>
                      <TableCell colSpan={6}>Total {e.totalObtained === null ? "(Incomplete)" : `${e.totalObtained} / ${e.totalMax}`}</TableCell>
                      <TableCell align="right" colSpan={2}>{e.percentage === null ? "-" : `${e.percentage}%`}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </Scroll>
            </Box>
          ))}
        </Section>
      )}
    </>
  );
}

export default function StudentReportPage() {
  const { enqueueSnackbar } = useSnackbar();
  const [params, setParams] = useSearchParams();
  const studentId = params.get("student");
  const sessionId = params.get("session") || "";
  const [sections, setSections] = useState({ personal: true, attendance: true, fees: true, exams: true });
  const [busy, setBusy] = useState("");

  const { data: report, isLoading, error } = useQuery({
    queryKey: ["student-360", studentId, sessionId],
    queryFn: async () => (await studentApi.profileReport(studentId, sessionId)).data?.data,
    enabled: !!studentId,
  });

  const pick = (id) => setParams({ student: id });
  const act = (key, fn) => async () => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      enqueueSnackbar(e?.message || "Could not create the report", { variant: "error" });
    } finally {
      setBusy("");
    }
  };
  const anySection = Object.values(sections).some(Boolean);

  return (
    <Box sx={{ pb: { xs: 10, md: 4 } }}>
      <PageHeader
        title="Student 360"
        subtitle="Personal, attendance, fees and exam-wise academic report of one student"
        breadcrumbs={[{ label: "Dashboard", path: "/dashboard" }, { label: "Student 360" }]}
      />
      <SearchPanel onPick={pick} />

      {isLoading && <Box sx={{ textAlign: "center", py: 4 }}><CircularProgress /></Box>}
      {error && <Alert severity="error">{error.response?.data?.message || "Could not load the student report"}</Alert>}

      {report && (
        <>
          <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, mb: 2 }}>
            <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} justifyContent="space-between" alignItems={{ md: "center" }}>
              <Stack direction="row" flexWrap="wrap" useFlexGap sx={{ columnGap: 2 }}>
                {SECTIONS.map((s) => (
                  <FormControlLabel
                    key={s.key} label={s.label}
                    control={<Checkbox size="small" checked={sections[s.key]} onChange={(e) => setSections((p) => ({ ...p, [s.key]: e.target.checked }))} />}
                  />
                ))}
              </Stack>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button size="small" variant="outlined" startIcon={<PrintOutlinedIcon />} disabled={!anySection || !!busy} onClick={act("print", () => printStudentReportPdf(report, sections))}>Print</Button>
                <Button size="small" variant="contained" startIcon={<PictureAsPdfOutlinedIcon />} disabled={!anySection || !!busy} onClick={act("pdf", () => downloadStudentReportPdf(report, sections))}>PDF</Button>
                <Button size="small" variant="outlined" startIcon={<TableChartOutlinedIcon />} disabled={!anySection || !!busy} onClick={act("xlsx", () => exportMultiSheet(studentReportSheets(report, sections), studentReportFileName(report)))}>Excel</Button>
              </Stack>
            </Stack>
          </Paper>
          <Report report={report} sections={sections} onSession={(sid) => setParams({ student: studentId, session: sid })} />
        </>
      )}
    </Box>
  );
}
