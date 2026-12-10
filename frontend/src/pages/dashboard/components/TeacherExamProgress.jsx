import { Box, Button, Skeleton, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import examApi from "../../../api/examApi";
import useThemeMode from "../../../hooks/useThemeMode";
import { appleTokens, cardSx, pillBtnSx } from "../../../themes/appleTokens";
import { EXAM_STATUS_LABELS } from "../../exams/examConstants";

// How far this class has got with an examination, by the state it is really in.
// 0 = marks not started, then enter -> submit -> approve -> results.
const STAGE = {
  scheduled: 0,
  ongoing: 0,
  completed: 0,
  marks_entry_in_progress: 1,
  marks_submitted: 2,
  marks_locked: 3,
  result_closed: 4,
};
const stateOf = (e) => e.classStatus || e.status;

/** Progress bar for each examination that is still running for the class. Shows nothing when none is. */
export default function TeacherExamProgress() {
  const navigate = useNavigate();
  const { isDark } = useThemeMode();
  const t = appleTokens(isDark);
  const { data, isLoading } = useQuery({
    queryKey: ["teacher-exams"],
    queryFn: async () => (await examApi.mine()).data?.data || [],
    staleTime: 60 * 1000,
  });

  if (isLoading) return <Skeleton variant="rounded" height={110} sx={{ mb: 3, borderRadius: "22px" }} />;
  const running = (data || []).filter((e) => !e.comingSoon && STAGE[stateOf(e)] !== undefined && stateOf(e) !== "scheduled");
  if (running.length === 0) return null;

  return (
    <Box sx={{ mb: 3 }}>
      <Typography component="h2" sx={{ fontWeight: 700, fontSize: "1.15rem", letterSpacing: "-0.01em", mb: 1.5, color: t.ink }}>
        Exam in progress
      </Typography>
      <Box sx={{ display: "grid", gap: 1.5 }}>
        {running.slice(0, 3).map((e) => {
          const st = stateOf(e);
          const stage = STAGE[st];
          const pct = stage * 25;
          const canEnter = ["ongoing", "completed", "marks_entry_in_progress"].includes(st);
          return (
            <Box key={e._id} sx={{ ...cardSx(t), p: { xs: 2, sm: 2.5 } }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1.5 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontWeight: 600, color: t.ink }}>{e.name}</Typography>
                  <Typography noWrap sx={{ fontSize: "0.8rem", color: t.mute }}>{EXAM_STATUS_LABELS[st] || st}</Typography>
                </Box>
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => navigate(canEnter ? `/exams/mine/${e._id}/marks` : "/exams/mine")}
                  sx={{ ...pillBtnSx(t), px: 2.25, py: 0.6, flexShrink: 0 }}
                >
                  {canEnter ? "Continue" : "View"}
                </Button>
              </Box>
              <Box
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${e.name} progress`}
                sx={{ height: 10, borderRadius: 99, bgcolor: t.track, overflow: "hidden" }}
              >
                <Box sx={{ width: `${pct}%`, height: "100%", borderRadius: 99, bgcolor: t.brand, transition: "width .4s ease" }} />
              </Box>
              <Box sx={{ display: "flex", justifyContent: "space-between", mt: 1 }}>
                <Typography sx={{ fontSize: "0.78rem", color: t.mute }}>Step {Math.max(stage, 1)} of 4 · Enter · Submit · Approve · Results</Typography>
                <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, color: t.ink }}>{pct}%</Typography>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
