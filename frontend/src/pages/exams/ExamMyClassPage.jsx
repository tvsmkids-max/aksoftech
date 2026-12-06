import { TimetableTable, SubjectMarksTable } from "./ExamTables";
import { useState, useEffect } from "react";
import {
  Box,
  Paper,
  Chip,
  Typography,
  Stack,
  LinearProgress,
  Alert,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  IconButton,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useNavigate } from "react-router-dom";
import { useSnackbar } from "notistack";
import PageHeader from "../../components/common/PageHeader";
import EmptyState from "../../components/common/EmptyState";
import examApi from "../../api/examApi";
import {
  EXAM_STATUS_LABELS,
  EXAM_STATUS_COLORS,
  examTypeLabel,
} from "./examConstants";

const fmt = (d) => (d ? String(d).slice(0, 10) : "—");

// One compact card per examination: name, this class's status and the four actions.
const ExamCard = ({ exam: e, onOpen, navigate }) => {
  const state = e.classStatus || e.status;
  const entryOpen = ["ongoing", "completed", "marks_entry_in_progress"].includes(state);
  const marksVisible = entryOpen || ["marks_submitted", "marks_locked", "result_closed", "results_prepared", "results_published"].includes(state);
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <Typography variant="h6" sx={{ lineHeight: 1.3 }}>
          {e.name}
        </Typography>
        <Chip size="small" label={EXAM_STATUS_LABELS[state]} color={EXAM_STATUS_COLORS[state]} sx={{ flexShrink: 0 }} />
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
        {examTypeLabel(e.examType)} · {e.session?.name} · {fmt(e.startDate)} → {fmt(e.endDate)}
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 1, mt: 1.5 }}>
        {marksVisible && (
          <Button size="small" variant={entryOpen ? "contained" : "outlined"} onClick={() => navigate(`/exams/mine/${e._id}/marks`)}>
            {entryOpen ? "Enter marks" : "View marks"}
          </Button>
        )}
        {e.classResultsPublished && (
          <Button size="small" variant="outlined" onClick={() => navigate(`/exams/mine/${e._id}/results`)}>
            See result
          </Button>
        )}
        <Button size="small" variant="outlined" onClick={() => onOpen({ type: "timetable", exam: e })}>
          View time table
        </Button>
        <Button size="small" variant="outlined" onClick={() => onOpen({ type: "subjects", exam: e })}>
          View subjects / marks
        </Button>
      </Box>
    </Paper>
  );
};

const ExamMyClassPage = () => {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(null); // { type: "timetable" | "subjects", exam }

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const res = await examApi.mine();
        if (!cancelled) setExams(res.data?.data || []);
      } catch (err) {
        if (!cancelled) {
          setExams([]);
          enqueueSnackbar(
            err.response?.data?.message || "Failed to load examinations",
            { variant: "error" },
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [enqueueSnackbar]);

  return (
    <Box>
      <PageHeader
        title="My Class Examinations"
        subtitle="Examinations scheduled for your class"
      />
      {loading && <LinearProgress />}
      {!loading && exams.length === 0 && (
        <Paper>
          <EmptyState
            title="No examinations yet"
            message="Examinations appear here once the admin schedules them for your class."
          />
        </Paper>
      )}
      {exams.map((e) => e.comingSoon ? (
        <Paper key={e._id} variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Stack direction="row" spacing={1} sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <Box>
              <Typography variant="h6">{e.name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {examTypeLabel(e.examType)} · {e.session?.name}
                {e.startDate ? ` · ${fmt(e.startDate)} → ${fmt(e.endDate)}` : ""}
              </Typography>
            </Box>
            <Chip size="small" label="Coming soon" />
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            The admin is still preparing this examination. Subjects, timetable and marks entry will open once it is scheduled.
          </Typography>
        </Paper>
      ) : (
        <ExamCard key={e._id} exam={e} onOpen={setDialog} navigate={navigate} />
      ))}
      <Dialog open={!!dialog} onClose={() => setDialog(null)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ pr: 6 }}>
          {dialog?.exam.name}
          <Typography variant="body2" color="text.secondary">
            {dialog?.type === "timetable" ? "Time table" : "Subjects and marks"}
          </Typography>
          <IconButton onClick={() => setDialog(null)} sx={{ position: "absolute", right: 8, top: 8 }} aria-label="Close">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {dialog?.type === "timetable" && (
            <>
              {dialog.exam.instructions && (
                <Alert severity="info" sx={{ mb: 1.5, whiteSpace: "pre-line" }}>
                  {dialog.exam.instructions}
                </Alert>
              )}
              {dialog.exam.timetable?.length > 0 ? (
                <TimetableTable entries={dialog.exam.timetable} />
              ) : (
                <Typography color="text.secondary">The time table has not been added yet.</Typography>
              )}
            </>
          )}
          {dialog?.type === "subjects" && <SubjectMarksTable subjects={dialog.exam.subjects} showPassing={false} />}
        </DialogContent>
      </Dialog>
    </Box>
  );
};

export default ExamMyClassPage;
