import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Box, LinearProgress, MenuItem, Paper, Stack, Tab, Tabs, TextField } from "@mui/material";
import { useSnackbar } from "notistack";
import PageHeader from "../../components/common/PageHeader";
import examApi from "../../api/examApi";
import useSessionSelection from "../../hooks/useSessionSelection";
import { getLastExam, setLastExam } from "../../utils/lastExam";
import ExamResultsTab from "./ExamResultsTab";
import ReportCardsPanel from "./ReportCardsPanel";
import ExamReportsPage from "./ExamReportsPage";

const TABS = [
  { key: "results", label: "Results & Publication" },
  { key: "cards", label: "Report & Result Cards" },
  { key: "reports", label: "Exam Reports" },
];

// Results, cards and reports are one workflow, so they live on one page.
function ResultsTab() {
  const { enqueueSnackbar } = useSnackbar();
  const { sessions, sessionId, setSessionId } = useSessionSelection((m) => enqueueSnackbar(m, { variant: "error" }));
  const [exams, setExams] = useState([]);
  const [examId, setExamId] = useState("");
  const [exam, setExam] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!sessionId) return undefined;
    let cancelled = false;
    examApi
      .list({ session: sessionId, limit: 200 })
      .then((res) => {
        if (cancelled) return;
        const list = res.data?.data || [];
        setExams(list);
        const last = getLastExam();
        setExamId((cur) => (list.some((e) => e._id === cur) ? cur : list.some((e) => e._id === last) ? last : list[0]?._id || ""));
      })
      .catch(() => !cancelled && enqueueSnackbar("Failed to load examinations", { variant: "error" }));
    return () => {
      cancelled = true;
    };
  }, [sessionId, enqueueSnackbar]);

  useEffect(() => {
    if (!examId) return undefined;
    let cancelled = false;
    examApi
      .getById(examId)
      .then((res) => {
        if (cancelled) return;
        setExam(res.data?.data);
        setLastExam(examId);
      })
      .catch(() => !cancelled && enqueueSnackbar("Failed to load examination", { variant: "error" }));
    return () => {
      cancelled = true;
    };
  }, [examId, reloadKey, enqueueSnackbar]);

  const current = exam && exam._id === examId ? exam : null; // never show another exam's data
  return (
    <Box>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 2 }}>
        <TextField select size="small" label="Academic Session" value={sessionId || ""} onChange={(e) => setSessionId(e.target.value)} sx={{ minWidth: 200 }}>
          {sessions.map((s) => (
            <MenuItem key={s._id} value={s._id}>
              {s.name}
              {s.isActive ? " (active)" : ""}
            </MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label="Examination" value={examId} onChange={(e) => setExamId(e.target.value)} sx={{ minWidth: 260 }}>
          {exams.map((e) => (
            <MenuItem key={e._id} value={e._id}>
              {e.name}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <Paper>{current ? <ExamResultsTab key={current._id} exam={current} onChanged={() => setReloadKey((k) => k + 1)} /> : <LinearProgress />}</Paper>
    </Box>
  );
}

export default function ExamResultsHubPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === params.get("tab")) ? params.get("tab") : "results";
  return (
    <Box>
      <PageHeader title="Results & Reports" subtitle="Calculate and publish results, print report / result cards, and run examination reports" />
      <Tabs value={tab} onChange={(_, v) => setParams({ tab: v }, { replace: true })} variant="scrollable" scrollButtons="auto" sx={{ mb: 2, borderBottom: 1, borderColor: "divider" }}>
        {TABS.map((t) => (
          <Tab key={t.key} value={t.key} label={t.label} />
        ))}
      </Tabs>
      {tab === "results" && <ResultsTab />}
      {tab === "cards" && <ReportCardsPanel mode="admin" />}
      {tab === "reports" && <ExamReportsPage embedded />}
    </Box>
  );
}
