import { Box, Button, Chip, Paper, Skeleton, Stack, Typography } from "@mui/material";
import NewBadge from "../../../components/common/NewBadge";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import examApi from "../../../api/examApi";
import { EXAM_STATUS_LABELS, EXAM_STATUS_COLORS } from "../../exams/examConstants";

const ENTRY_OPEN = ["ongoing", "completed", "marks_entry_in_progress"];
const SHOW = [...ENTRY_OPEN, "marks_submitted", "marks_locked", "result_closed", "results_prepared", "results_published", "scheduled"];
// This class's own state (falls back to the exam-wide status).
const stateOf = (e) => e.classStatus || e.status;

/** Dashboard card: the class's examinations and what the teacher should do next. */
export default function TeacherExamCard() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ["teacher-exams"],
    queryFn: async () => (await examApi.mine()).data?.data || [],
    staleTime: 60 * 1000,
  });

  if (isLoading) return <Skeleton variant="rounded" height={96} sx={{ mb: 3, borderRadius: 1.5 }} />;
  const exams = (data || []).filter((e) => !e.comingSoon && SHOW.includes(stateOf(e)));
  if (exams.length === 0) return null;

  const action = (e) => {
    const st = stateOf(e);
    if (st === "results_published") return { label: "View results", path: `/exams/mine/${e._id}/results` };
    if (ENTRY_OPEN.includes(st)) return { label: "Enter exam marks", path: `/exams/mine/${e._id}/marks`, primary: true };
    if (["marks_submitted", "marks_locked", "results_prepared"].includes(st)) return { label: "View marks", path: `/exams/mine/${e._id}/marks` };
    return { label: "Details", path: "/exams/mine" };
  };

  return (
    <Paper variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, mb: 3, borderRadius: 1.5 }}>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mb: 1 }}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
          <Typography sx={{ fontWeight: 700, fontSize: "0.95rem" }}>Exam Marks</Typography>
          <NewBadge />
        </Stack>
        <Button size="small" onClick={() => navigate("/exams/mine")}>
          All
        </Button>
      </Stack>
      <Stack spacing={1}>
        {exams.slice(0, 3).map((e) => {
          const a = action(e);
          return (
            <Stack
              key={e._id}
              direction="row"
              spacing={1}
              sx={{ alignItems: "center", justifyContent: "space-between", py: 0.5 }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, lineHeight: 1.25 }} noWrap>
                  {e.name}
                </Typography>
                <Chip
                  size="small"
                  label={EXAM_STATUS_LABELS[stateOf(e)]}
                  color={EXAM_STATUS_COLORS[stateOf(e)]}
                  sx={{ mt: 0.5, height: 20, fontSize: "0.68rem" }}
                />
              </Box>
              <Button
                size="small"
                variant={a.primary ? "contained" : "outlined"}
                onClick={() => navigate(a.path)}
                sx={{ flexShrink: 0 }}
              >
                {a.label}
              </Button>
            </Stack>
          );
        })}
      </Stack>
    </Paper>
  );
}
