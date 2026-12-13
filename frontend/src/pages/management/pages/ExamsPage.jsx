import { useMemo, useState } from "react";
import {
  Box,
  Chip,
  CircularProgress,
  MenuItem,
  Paper,
  Select,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import EmojiEventsOutlinedIcon from "@mui/icons-material/EmojiEventsOutlined";
import SchoolOutlinedIcon from "@mui/icons-material/SchoolOutlined";

import StatCard from "../components/StatCard";
import {
  useManagementExamSummary,
  useManagementExams,
  useManagementToppers,
} from "../../../hooks/useManagement";

const pct = (v) => (v === null || v === undefined ? "—" : `${v}%`);
const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
    : "";

const Section = ({ title, icon, children, right }) => (
  <Paper variant="outlined" sx={{ borderRadius: 3, overflow: "hidden", mb: 2 }}>
    <Stack
      direction="row"
      alignItems="center"
      spacing={1}
      sx={{ px: 2, py: 1.25, borderBottom: "1px solid", borderColor: "divider" }}
    >
      {icon}
      <Typography fontWeight={700} sx={{ flex: 1 }}>
        {title}
      </Typography>
      {right}
    </Stack>
    {children}
  </Paper>
);

const Empty = ({ text }) => (
  <Typography
    variant="body2"
    color="text.secondary"
    sx={{ p: 3, textAlign: "center" }}
  >
    {text}
  </Typography>
);

const ExamsPage = ({ secretKey }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  const brand = isDark ? "#C4B5F0" : "#654EA3";

  const { data, isLoading } = useManagementExams(secretKey);
  const exams = useMemo(() => data?.exams || [], [data]);

  // Default to the latest exam that has published results.
  const [pickedExam, setPickedExam] = useState("");
  const defaultExamId = useMemo(() => {
    if (!exams.length) return "";
    const withResults = [...exams].reverse().find((e) => e.classesWithPublishedResults > 0);
    return (withResults || exams[exams.length - 1])._id;
  }, [exams]);
  const examId = exams.some((e) => e._id === pickedExam) ? pickedExam : defaultExamId;

  const summary = useManagementExamSummary(secretKey, examId);
  const classes = useMemo(() => summary.data?.classes || [], [summary.data]);

  const totals = useMemo(() => {
    let students = 0,
      complete = 0,
      passed = 0,
      weighted = 0,
      highest = null;
    for (const c of classes) {
      students += c.students;
      complete += c.withCompleteResult;
      passed += c.passed;
      if (c.averagePercentage !== null) weighted += c.averagePercentage * c.withCompleteResult;
      if (c.highestPercentage !== null)
        highest = highest === null ? c.highestPercentage : Math.max(highest, c.highestPercentage);
    }
    return {
      students,
      pass: complete ? Math.round((passed / complete) * 1000) / 10 : null,
      avg: complete ? Math.round((weighted / complete) * 10) / 10 : null,
      highest,
    };
  }, [classes]);

  const [pickedClass, setPickedClass] = useState("");
  const topperClass = classes.some((c) => c.classId === pickedClass)
    ? pickedClass
    : classes[0]?.classId || "";
  const toppers = useManagementToppers(secretKey, topperClass);

  if (isLoading) {
    return (
      <Box sx={{ textAlign: "center", py: 8 }}>
        <CircularProgress size={32} />
      </Box>
    );
  }

  if (!exams.length) {
    return <Empty text="No examinations have been created for this session yet." />;
  }

  const exam = exams.find((e) => e._id === examId);
  const noResults = summary.isError || (summary.data && !classes.length);

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 2 }}>
        <Select
          size="small"
          value={examId}
          onChange={(e) => setPickedExam(e.target.value)}
          sx={{ flex: 1, maxWidth: 420, bgcolor: "background.paper", borderRadius: 2 }}
        >
          {exams.map((e) => (
            <MenuItem key={e._id} value={e._id}>
              {e.name}
              {e.classesWithPublishedResults ? "" : " (no results yet)"}
            </MenuItem>
          ))}
        </Select>
        {exam && (
          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
            {fmtDate(exam.startDate)}
            {exam.endDate ? ` – ${fmtDate(exam.endDate)}` : ""}
          </Typography>
        )}
      </Stack>

      {summary.isLoading && (
        <Box sx={{ textAlign: "center", py: 6 }}>
          <CircularProgress size={28} />
        </Box>
      )}

      {noResults && (
        <Empty text="Results for this examination have not been published yet." />
      )}

      {!!classes.length && (
        <>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
              gap: 1.5,
              mb: 2,
            }}
          >
            <StatCard label="Students" value={totals.students} color="primary" />
            <StatCard label="Pass" value={pct(totals.pass)} color="success" />
            <StatCard label="Average" value={pct(totals.avg)} color="info" />
            <StatCard label="Highest" value={pct(totals.highest)} color="warning" />
          </Box>

          <Section
            title="Class-wise result"
            icon={<SchoolOutlinedIcon sx={{ color: brand }} fontSize="small" />}
          >
            <Box sx={{ overflowX: "auto" }}>
              <Box
                component="table"
                sx={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: "0.85rem",
                  "& th, & td": {
                    px: { xs: 1, sm: 2 },
                    py: 1.1,
                    textAlign: "right",
                    whiteSpace: "nowrap",
                    borderBottom: "1px solid",
                    borderColor: "divider",
                  },
                  "& th": { color: "text.secondary", fontWeight: 600, fontSize: "0.72rem" },
                  "& th:first-of-type, & td:first-of-type": { textAlign: "left", fontWeight: 600 },
                  "& tr:last-of-type td": { borderBottom: 0 },
                }}
              >
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Students</th>
                    <th>Pass</th>
                    <th>Avg</th>
                    <th>Top</th>
                  </tr>
                </thead>
                <tbody>
                  {classes.map((c) => (
                    <tr key={c.classId}>
                      <td>{c.class}</td>
                      <td>{c.students}</td>
                      <td>
                        <Chip
                          size="small"
                          label={pct(c.passPercentage)}
                          color={c.passPercentage === null ? "default" : c.passPercentage >= 75 ? "success" : c.passPercentage >= 40 ? "warning" : "error"}
                          variant="outlined"
                          sx={{ fontWeight: 700, height: 22 }}
                        />
                      </td>
                      <td>{pct(c.averagePercentage)}</td>
                      <td>{pct(c.highestPercentage)}</td>
                    </tr>
                  ))}
                </tbody>
              </Box>
            </Box>
          </Section>

          <Section
            title="Toppers"
            icon={<EmojiEventsOutlinedIcon sx={{ color: "#FF9F0A" }} fontSize="small" />}
            right={
              <Select
                size="small"
                value={topperClass}
                onChange={(e) => setPickedClass(e.target.value)}
                sx={{ minWidth: 120, borderRadius: 2 }}
              >
                {classes.map((c) => (
                  <MenuItem key={c.classId} value={c.classId}>
                    {c.class}
                  </MenuItem>
                ))}
              </Select>
            }
          >
            {toppers.isLoading ? (
              <Box sx={{ textAlign: "center", py: 3 }}>
                <CircularProgress size={22} />
              </Box>
            ) : !toppers.data?.approved ? (
              <Empty text="The rank list for this class has not been approved yet." />
            ) : (
              toppers.data.toppers.map((t) => (
                <Stack
                  key={`${t.rank}-${t.scholarNumber}`}
                  direction="row"
                  alignItems="center"
                  spacing={1.5}
                  sx={{ px: 2, py: 1.1, borderBottom: "1px solid", borderColor: "divider", "&:last-of-type": { borderBottom: 0 } }}
                >
                  <Box
                    sx={{
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      fontWeight: 800,
                      fontSize: "0.8rem",
                      color: "#fff",
                      bgcolor: t.rank === 1 ? "#FF9F0A" : t.rank === 2 ? "#8E8E93" : t.rank === 3 ? "#B07A4B" : brand,
                    }}
                  >
                    {t.rank}
                  </Box>
                  <Typography sx={{ flex: 1, minWidth: 0 }} noWrap fontWeight={600}>
                    {t.name}
                  </Typography>
                  <Typography fontWeight={700}>{pct(t.percentage)}</Typography>
                </Stack>
              ))
            )}
          </Section>
        </>
      )}
    </Box>
  );
};

export default ExamsPage;
