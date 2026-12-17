import PageHeader from "../../components/common/PageHeader";
import { useState, useMemo, useCallback } from "react";
import {
  Box,
  Paper,
  Typography,
  Stack,
  Button,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  FormControl,
  Select,
  MenuItem,
  TextField,
  InputAdornment,
  InputLabel,
  Checkbox,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  useTheme,
  alpha,
} from "@mui/material";
import { useSnackbar } from "notistack";
import SearchIcon from "@mui/icons-material/Search";

import { useClasses, useStudentList } from "../../hooks/useStudents";
import { useShiftExecute } from "../../hooks/useShift";
import { formatScholarNo } from "../../utils/formatters";
import { checkShift } from "../../utils/classLevel";

// ═══════════════════════════════════════════════════════════════════
//  UI/UX CONSTANTS & HELPERS
// ═══════════════════════════════════════════════════════════════════

// Classes of another academic session are never offered (a shift stays inside one session).
const idOf = (v) => String(v?._id || v || "");
const sameSession = (a, b) => !idOf(a) || !idOf(b) || idOf(a) === idOf(b);

const ShiftPage = () => {
  const { enqueueSnackbar } = useSnackbar();
  const theme = useTheme();
  const isDark = theme.palette.mode === "dark";
  // const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  // ─── Data Fetching ───
  const { data: classes = [], isLoading: classesLoading } = useClasses();
  const executeMutation = useShiftExecute();

  const {
    data: studentsData,
    isLoading: studentsLoading,
    refetch,
  } = useStudentList({
    limit: 5000,
    status: "Active",
  });
  const allStudents = useMemo(() => studentsData?.data || [], [studentsData]);

  // ─── Filter States ───
  const [filterGrade, setFilterGrade] = useState("");
  const [filterSection, setFilterSection] = useState("All");
  const [search, setSearch] = useState("");


  // ─── Bulk selection ───
  const [selected, setSelected] = useState(() => new Set());
  const [bulkTarget, setBulkTarget] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  // ─── Derived Data ───
  const uniqueGrades = useMemo(() => {
    const grades = classes.map((c) => c.name);
    return [...new Set(grades)];
  }, [classes]);

  const getSectionsForGrade = useCallback(
    (gradeName) => {
      return classes
        .filter((c) => c.name === gradeName)
        .map((c) => c.section)
        .sort();
    },
    [classes],
  );

  const activeGrade = filterGrade || uniqueGrades[0] || "";

  // ─── Filter Logic ───
  const displayStudents = useMemo(() => {
    let list = allStudents;

    if (activeGrade) {
      list = list.filter((s) => s.class?.name === activeGrade);
    }
    if (filterSection !== "All") {
      list = list.filter((s) => s.class?.section === filterSection);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (s) =>
          s.name?.toLowerCase().includes(q) ||
          s.scholarNumber?.toLowerCase().includes(q),
      );
    }

    return list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [allStudents, activeGrade, filterSection, search]);

  // Selection only counts students that are visible right now.
  const selectedStudents = useMemo(
    () => displayStudents.filter((st) => selected.has(st._id)),
    [displayStudents, selected],
  );
  const allVisibleSelected =
    displayStudents.length > 0 && selectedStudents.length === displayStudents.length;

  const toggleOne = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = () =>
    setSelected(allVisibleSelected ? new Set() : new Set(displayStudents.map((st) => st._id)));

  // Classes every selected student may move to (one step up/down, or another section).
  const bulkTargets = useMemo(() => {
    if (!selectedStudents.length) return [];
    return classes.filter(
      (c) =>
        !c.isArchived &&
        selectedStudents.every(
          (st) => st.class?._id !== c._id && checkShift(st.class?.name, c.name).ok && sameSession(st.session || st.class?.session, c.session),
        ),
    );
  }, [classes, selectedStudents]);

  const bulkTargetClass = bulkTargets.find((c) => c._id === bulkTarget);
  // Moving to a different class (not just another section) resets marks.
  const resetCount = bulkTargetClass
    ? selectedStudents.filter((st) => checkShift(st.class?.name, bulkTargetClass.name).resetsMarks).length
    : 0;

  const runBulkShift = async () => {
    if (!bulkTargetClass) return;
    setBulkBusy(true);
    const groups = new Map();
    selectedStudents.forEach((st) => {
      const key = st.class._id;
      groups.set(key, [...(groups.get(key) || []), st._id]);
    });
    let shifted = 0;
    let conflicts = 0;
    let failedGroups = 0;
    for (const [sourceClassId, studentIds] of groups) {
      try {
        const res = await executeMutation.mutateAsync({
          sourceClassId,
          targetClassId: bulkTargetClass._id,
          studentIds,
        });
        const r = res?.data?.data || res?.data || {};
        shifted += r.shifted || 0;
        conflicts += r.conflicts || 0;
      } catch {
        failedGroups += 1;
        // the shift hook already shows the error message for this group
      }
    }
    setBulkBusy(false);
    setConfirmOpen(false);
    if (shifted) {
      enqueueSnackbar(
        `${shifted} student${shifted === 1 ? "" : "s"} moved to ${bulkTargetClass.name} - ${bulkTargetClass.section}` +
          (conflicts ? `. ${conflicts} skipped (same scholar number already there)` : ""),
        { variant: "success" },
      );
    }
    if (!failedGroups) {
      setSelected(new Set());
      setBulkTarget("");
    }
    refetch();
  };

  // ─── Handlers ───
  const isLoading = classesLoading || studentsLoading;

  const headSx = {
    bgcolor: isDark ? "#131317" : "#F5F5F7",
    fontWeight: 700,
    fontSize: "0.68rem",
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    color: "text.secondary",
    borderBottom: "1px solid",
    borderColor: "divider",
    py: 1.5,
    px: 2,
    whiteSpace: "nowrap",
  };

  const cellStyle = {
    borderBottom: "1px solid",
    borderColor: "divider",
    py: 1.25,
    px: 2,
    whiteSpace: "nowrap",
  };

  return (
    <Box sx={{ pb: { xs: 10, md: 4 } }}>
      {/* ─── BREADCRUMBS & HEADER ─── */}
      <PageHeader
        title="Class / Section Shift"
        subtitle="Tick the students, choose the new class or section and move them. Attendance moves with them; marks are reset when the class changes."
        breadcrumbs={[{ label: "Dashboard", path: "/dashboard" }, { label: "Class / Section Shift" }]}
      />

      {/* ─── COMPACT FILTER BAR ─── */}
      <Paper
        elevation={0}
        sx={{
          p: { xs: 1.5, sm: 2 },
          mb: 2,
          borderRadius: 2,
          border: "1px solid",
          borderColor: "divider",
          bgcolor: "background.paper",
        }}
      >
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1.5}>
            <FormControl size="small" fullWidth>
              <InputLabel sx={{ fontSize: "0.8rem", fontWeight: 600 }}>
                Class
              </InputLabel>
              <Select
                label="Class"
                value={activeGrade}
                onChange={(e) => {
                  setFilterGrade(e.target.value);
                  setFilterSection("All");
                }}
                sx={{
                  bgcolor: isDark ? alpha("#fff", 0.02) : "#F5F5F7",
                  fontSize: "0.85rem",
                  fontWeight: 600,
                }}
              >
                {uniqueGrades.map((g) => (
                  <MenuItem key={g} value={g} sx={{ fontSize: "0.85rem" }}>
                    {g}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" fullWidth>
              <InputLabel sx={{ fontSize: "0.8rem", fontWeight: 600 }}>
                Section
              </InputLabel>
              <Select
                label="Section"
                value={filterSection}
                onChange={(e) => setFilterSection(e.target.value)}
                sx={{
                  bgcolor: isDark ? alpha("#fff", 0.02) : "#F5F5F7",
                  fontSize: "0.85rem",
                  fontWeight: 600,
                }}
              >
                <MenuItem value="All" sx={{ fontSize: "0.85rem" }}>
                  All Sections
                </MenuItem>
                {getSectionsForGrade(activeGrade).map((sec) => (
                  <MenuItem key={sec} value={sec} sx={{ fontSize: "0.85rem" }}>
                    {sec}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>

          <TextField
            placeholder="Search student or scholar no..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            size="small"
            fullWidth
            sx={{
              "& .MuiOutlinedInput-root": {
                bgcolor: isDark ? alpha("#fff", 0.02) : "#F5F5F7",
                fontSize: "0.85rem",
              },
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
            }}
          />
        </Stack>
      </Paper>

      {/* ─── BULK MOVE BAR ─── */}
      {selectedStudents.length > 0 && (
        <Paper
          elevation={0}
          sx={{
            position: "sticky",
            top: { xs: 56, md: 64 },
            zIndex: 5,
            p: 1.5,
            mb: 2,
            borderRadius: 2,
            border: "1px solid",
            borderColor: "primary.main",
            bgcolor: "background.paper",
          }}
        >
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
            <Typography fontWeight={700} sx={{ fontSize: "0.9rem", flex: 1 }}>
              {selectedStudents.length} selected
              <Button size="small" onClick={() => setSelected(new Set())} sx={{ ml: 1, textTransform: "none" }}>
                Clear
              </Button>
            </Typography>
            <FormControl size="small" sx={{ minWidth: 220 }} disabled={!bulkTargets.length}>
              <InputLabel>Move to</InputLabel>
              <Select label="Move to" value={bulkTargetClass ? bulkTarget : ""} onChange={(e) => setBulkTarget(e.target.value)}>
                {bulkTargets.map((c) => (
                  <MenuItem key={c._id} value={c._id}>
                    {c.name} - {c.section}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <Button variant="contained" disabled={!bulkTargetClass} onClick={() => setConfirmOpen(true)} sx={{ textTransform: "none", fontWeight: 700 }}>
              Move students
            </Button>
          </Stack>
          {!bulkTargets.length && (
            <Typography variant="caption" color="error" sx={{ display: "block", mt: 0.75 }}>
              No class suits every selected student. Students can only move one class up or down, so select students of the same class.
            </Typography>
          )}
        </Paper>
      )}

      {/* ─── PROFESSIONAL DATA TABLE ─── */}
      <Paper
        elevation={0}
        sx={{
          borderRadius: 2,
          border: "1px solid",
          borderColor: "divider",
          overflow: "hidden",
        }}
      >
        <TableContainer
          sx={{
            maxHeight: { xs: "calc(100vh - 280px)", md: "calc(100vh - 250px)" },
            overflowX: "auto",
            WebkitOverflowScrolling: "touch",
          }}
        >
          <Table
            stickyHeader
            size="small"
            sx={{ minWidth: { xs: 320, md: "100%" } }}
          >
            <TableHead>
              <TableRow>
                <TableCell sx={{ ...headSx, width: 44, px: 1 }} padding="checkbox">
                  <Checkbox
                    size="small"
                    checked={allVisibleSelected}
                    indeterminate={selectedStudents.length > 0 && !allVisibleSelected}
                    onChange={toggleAll}
                    inputProps={{ "aria-label": "Select all students" }}
                  />
                </TableCell>
                <TableCell sx={headSx}>Student Details</TableCell>
                <TableCell sx={headSx}>Current Class</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={3} align="center" sx={{ py: 6 }}>
                    <CircularProgress size={28} />
                  </TableCell>
                </TableRow>
              ) : displayStudents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} align="center" sx={{ py: 6 }}>
                    <Typography
                      color="text.secondary"
                      fontWeight={500}
                      fontSize="0.85rem"
                    >
                      No students found in this class.
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                displayStudents.map((student) => {
                  return (
                    <TableRow
                      key={student._id}
                      hover
                      sx={{
                        bgcolor: isDark ? "#1C1C21" : "#FFFFFF",
                        "&:hover": {
                          bgcolor: isDark
                            ? alpha("#fff", 0.03)
                            : alpha("#131317", 0.02),
                        },
                      }}
                    >
                      <TableCell sx={{ ...cellStyle, px: 1 }} padding="checkbox">
                        <Checkbox
                          size="small"
                          checked={selected.has(student._id)}
                          onChange={() => toggleOne(student._id)}
                          inputProps={{ "aria-label": `Select ${student.name}` }}
                        />
                      </TableCell>

                      {/* STICKY COLUMN */}
                      <TableCell sx={cellStyle}>
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          sx={{
                            textTransform: "uppercase",
                            mb: 0.2,
                            fontSize: "0.82rem",
                            color: "text.primary",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {student.name}
                        </Typography>
                        <Typography
                          variant="caption"
                          fontFamily="monospace"
                          color="text.secondary"
                          sx={{ fontSize: "0.7rem", fontWeight: 500 }}
                        >
                          {formatScholarNo(student)}
                        </Typography>
                      </TableCell>

                      <TableCell sx={cellStyle}>
                        <Typography
                          variant="body2"
                          fontWeight={600}
                          fontSize="0.8rem"
                          color="text.primary"
                        >
                          {student.class?.name || "—"} -{" "}
                          {student.class?.section || "—"}
                        </Typography>
                      </TableCell>

                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Dialog open={confirmOpen} onClose={() => !bulkBusy && setConfirmOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Move {selectedStudents.length} student{selectedStudents.length === 1 ? "" : "s"}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            They will move to <b>{bulkTargetClass?.name} - {bulkTargetClass?.section}</b>. Their attendance always stays with them.
          </Typography>
          {resetCount > 0 && (
            <Alert severity="warning" sx={{ fontSize: "0.8rem", mb: 1.5 }}>
              {resetCount === 1 ? "1 student moves" : `${resetCount} students move`} to a different class, so their exam marks and results will be{" "}
              <b>reset (deleted)</b>. Marks entry opens again, and the marks must be filled again in the new class. Attendance stays as it is.
            </Alert>
          )}
          <Alert severity="info" sx={{ fontSize: "0.8rem" }}>
            Students with the same scholar number in the new class are skipped.
          </Alert>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmOpen(false)} disabled={bulkBusy}>Cancel</Button>
          <Button variant="contained" onClick={runBulkShift} disabled={bulkBusy}>
            {bulkBusy ? <CircularProgress size={18} color="inherit" /> : "Move"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ShiftPage;
