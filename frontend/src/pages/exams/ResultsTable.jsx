import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";

const NAME_W = 150;
const dash = "—";
const has = (v) => v !== null && v !== undefined;

// W / I-O / T figures for one student's subject. "I/O" is the internal + oral part.
const parts = (s) => {
  const hasExtra = (s.internalMax || 0) > 0 || (s.oralMax || 0) > 0;
  const written = hasExtra && has(s.writtenMarks) ? s.writtenMarks : s.marks;
  const extra = hasExtra ? (s.internalMarks || 0) + (s.oralMarks || 0) : null;
  return { written, extra, total: s.marks };
};

// Subject-wise results for the class: names stay fixed on the left, the header
// stays on top, and each subject shows W (written) | I/O (internal + oral) | T (total).
export default function ResultsTable({ students }) {
  if (!students?.length) return <Typography variant="body2">No results.</Typography>;
  const subjects = students[0].subjects;
  const stickyName = (extra = {}) => ({ position: "sticky", left: 0, zIndex: 2, bgcolor: "background.paper", minWidth: NAME_W, maxWidth: NAME_W, ...extra });
   const headBg = (t) => (t.palette.mode === "dark" ? "#26262C" : "#EFEFF4");
  const head = { position: "sticky", zIndex: 3, bgcolor: headBg, fontWeight: 700 };

  return (
    <Box sx={{ overflow: "auto", maxHeight: "calc(100dvh - 230px)", border: "1px solid", borderColor: "divider", borderRadius: 1 }}>
      <Table size="small" stickyHeader sx={{ borderCollapse: "separate", borderSpacing: 0, "& td, & th": { px: 1, whiteSpace: "nowrap", borderBottom: "1px solid", borderRight: "1px solid", borderColor: "divider" } }}>
        <TableHead>
          <TableRow>
            <TableCell rowSpan={2} sx={{ ...head, ...stickyName({ zIndex: 5 }), top: 0 }}>Student</TableCell>
            {subjects.map((s) => (
              <TableCell key={s.subjectKey} align="center" colSpan={s.gradeOnly ? 1 : 3} sx={{ ...head, top: 0, borderLeft: "2px solid", borderLeftColor: "divider" }}>
                {s.subjectName}
                {!s.gradeOnly && (
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.75, fontWeight: 400 }}>
                    max {s.maxMarks} · pass {s.passingMarks}
                  </Typography>
                )}
              </TableCell>
            ))}
            <TableCell rowSpan={2} align="right" sx={{ ...head, top: 0, borderLeft: "2px solid", borderLeftColor: "divider" }}>Total</TableCell>
            <TableCell rowSpan={2} align="right" sx={{ ...head, top: 0 }}>%</TableCell>
          </TableRow>
          <TableRow>
            {subjects.map((s) =>
              s.gradeOnly ? (
                <TableCell key={s.subjectKey} align="center" sx={{ ...head, top: 37, borderLeft: "2px solid", borderLeftColor: "divider" }}>Grade</TableCell>
              ) : (
                ["W", "I/O", "T"].map((h, i) => (
                  <TableCell key={`${s.subjectKey}-${h}`} align="center" sx={{ ...head, top: 37, ...(i === 0 && { borderLeft: "2px solid", borderLeftColor: "divider" }) }}>{h}</TableCell>
                ))
              ),
            )}
          </TableRow>
        </TableHead>
        <TableBody>
          {students.map((r) => (
            <TableRow key={r.student} hover>
              <TableCell sx={stickyName({ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" })} title={r.studentName}>{r.studentName}</TableCell>
              {r.subjects.map((s) => {
                const left = { borderLeft: "2px solid", borderLeftColor: "divider" };
                if (s.gradeOnly || s.result === "graded") return <TableCell key={s.subjectKey} align="center" sx={left}>{s.grade || dash}</TableCell>;
                if (s.result === "absent")
                  return (
                    <TableCell key={s.subjectKey} align="center" colSpan={3} sx={{ ...left, color: "warning.main", fontWeight: 700 }}>
                      Absent
                    </TableCell>
                  );
                const p = parts(s);
                const fail = s.result === "fail";
                return [
                  <TableCell key={`${s.subjectKey}-w`} align="center" sx={{ ...left, ...(fail && { color: "error.main" }) }}>{has(p.written) ? p.written : dash}</TableCell>,
                  <TableCell key={`${s.subjectKey}-io`} align="center">{has(p.extra) ? p.extra : dash}</TableCell>,
                  <TableCell key={`${s.subjectKey}-t`} align="center" sx={{ fontWeight: 700, ...(fail && { color: "error.main" }) }}>{has(p.total) ? p.total : dash}</TableCell>,
                ];
              })}
              <TableCell align="right" sx={{ fontWeight: 700, borderLeft: "2px solid", borderLeftColor: "divider" }}>
                {r.overallComplete ? `${r.totalObtained} / ${r.totalMax}` : "Incomplete"}
              </TableCell>
              <TableCell align="right">{r.overallComplete ? `${r.percentage}%` : "Incomplete"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}
