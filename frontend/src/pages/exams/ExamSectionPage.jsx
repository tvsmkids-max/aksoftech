import { gridTableSx } from "../../components/common/tableStyles";
import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import {
  Button,
  Chip,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from "@mui/material";
import { useSnackbar } from "notistack";
import PageHeader from "../../components/common/PageHeader";
import EmptyState from "../../components/common/EmptyState";
import examApi from "../../api/examApi";
import useSessionSelection from "../../hooks/useSessionSelection";
import { getLastExam } from "../../utils/lastExam";
import { EXAM_STATUS_COLORS, EXAM_STATUS_LABELS } from "./examConstants";

// Menu pages: pick an examination, open that one section of it (its own page).
export const SECTIONS = {
  classes: { title: "Classes & Subjects", path: "classes", button: "Open classes & subjects" },
  timetable: { title: "Exam Timetable", path: "timetable", button: "Open timetable" },
  "admit-cards": { title: "Admit Cards", path: "admit-cards", button: "Open admit cards" },
  marks: { title: "Marks Monitoring", path: "marks", button: "Open marks" },
};

export default function ExamSectionPage() {
  const { section } = useParams();
  const cfg = SECTIONS[section];
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { sessions, sessionId, setSessionId } = useSessionSelection((m) => enqueueSnackbar(m, { variant: "error" }));
  const [exams, setExams] = useState([]);
  const [loadedFor, setLoadedFor] = useState("");

  useEffect(() => {
    if (!sessionId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await examApi.list({ session: sessionId, limit: 200 });
        if (!cancelled) {
          setExams(res.data?.data || []);
          setLoadedFor(sessionId);
        }
      } catch {
        if (!cancelled) {
          setExams([]);
          enqueueSnackbar("Failed to load examinations", { variant: "error" });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, enqueueSnackbar]);

  if (!cfg) return <EmptyState title="Page not found" />;

  // Keep the same exam while moving between menu pages.
  const last = getLastExam();
  if (loadedFor === sessionId && last && exams.some((e) => e._id === last)) {
    return <Navigate to={`/exams/${last}/${cfg.path}`} replace />;
  }

  return (
    <>
      <PageHeader title={cfg.title} subtitle="Choose an examination" />
      <Stack sx={{ mb: 2 }}>
        <TextField select size="small" label="Session" value={sessionId} onChange={(e) => setSessionId(e.target.value)} sx={{ maxWidth: 200 }}>
          {sessions.map((s) => (
            <MenuItem key={s._id} value={s._id}>
              {s.name}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {exams.length === 0 ? (
        <EmptyState title="No examinations" subtitle="Create an examination first." />
      ) : (
        <Paper sx={{ overflowX: "auto" }}>
          <Table size="small" sx={gridTableSx}>
            <TableHead>
              <TableRow>
                <TableCell>Examination</TableCell>
                <TableCell>Status</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {exams.map((e) => (
                <TableRow key={e._id} hover>
                  <TableCell>{e.name}</TableCell>
                  <TableCell>
                    <Chip size="small" label={EXAM_STATUS_LABELS[e.status] || e.status} color={EXAM_STATUS_COLORS[e.status] || "default"} />
                  </TableCell>
                  <TableCell align="right">
                    <Button size="small" variant="contained" onClick={() => navigate(`/exams/${e._id}/${cfg.path}`)}>
                      {cfg.button}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}
    </>
  );
}
