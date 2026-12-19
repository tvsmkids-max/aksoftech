import { SubjectMarksTable } from "./ExamTables";
import { useState, useEffect } from "react";
import {
  Box,
  Paper,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Stack,
  TextField,
  Typography,
  Checkbox,
  FormControlLabel,
  LinearProgress,
  Alert,
  Autocomplete,
  MenuItem,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import AddIcon from "@mui/icons-material/Add";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useSnackbar } from "notistack";
import { setLastExam } from "../../utils/lastExam";
import PageHeader from "../../components/common/PageHeader";
import examApi from "../../api/examApi";
import ExamTimetableTab from "./ExamTimetableTab";
import ExamAdmitCardTab from "./ExamAdmitCardTab";
import ExamSubjectsDialog from "./ExamSubjectsDialog";
import ExamMarksMonitorTab from "./ExamMarksMonitorTab";
import classApi from "../../api/classApi";
import sessionApi from "../../api/sessionApi";
import { SESSION_PICK_KEY } from "../../hooks/useSessionSelection";
import { CONFIG_EDITABLE, EXAM_SECTIONS, examTypeLabel } from "./examConstants";

const apiMsg = (err, fallback) =>
  err.response?.data?.errors?.[0]?.message ||
  err.response?.data?.message ||
  fallback;

const blankSubject = () => ({
  name: "",
  writtenMax: "",
  internalMax: "",
  oralMax: "",
  gradeOnly: false,
});
const num = (v) => (v === "" || v === null || v === undefined ? 0 : Number(v));
const totalOf = (s) => num(s.writtenMax) + num(s.internalMax) + num(s.oralMax);

const ExamDetailPage = () => {
  const { id, section: sectionParam } = useParams();
  const section = sectionParam || "classes";
  const [toolbarSlot, setToolbarSlot] = useState(null);
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();

  const [exam, setExam] = useState(null);
  const [siblings, setSiblings] = useState([]);
  const [loading, setLoading] = useState(true);

  const [cfgOpen, setCfgOpen] = useState(false);
  const [subjectsOpen, setSubjectsOpen] = useState(false);
  const [catalog, setCatalog] = useState([]);
  const [catalogKey, setCatalogKey] = useState(0);
  const [allClasses, setAllClasses] = useState([]);
  const [pickedClasses, setPickedClasses] = useState([]);
  const [subjects, setSubjects] = useState([blankSubject()]);
  const [savingCfg, setSavingCfg] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const load = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await examApi.listSubjects();
        if (!cancelled) setCatalog(res.data?.data || []);
      } catch {
        /* the dropdown simply stays empty; typing still works */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catalogKey]);

  const [sessionList, setSessionList] = useState([]);
  useEffect(() => {
    let cancelled = false;
    sessionApi
      .list()
      .then((res) => !cancelled && setSessionList(res.data?.data || []))
      .catch(() => !cancelled && setSessionList([]));
    return () => {
      cancelled = true;
    };
  }, []);

  // Another session: jump to its first examination, same section.
  const changeSession = async (newSession) => {
    try {
      const res = await examApi.list({ session: newSession, limit: 200 });
      const first = (res.data?.data || [])[0];
      if (!first) {
        enqueueSnackbar("There is no examination in that session", {
          variant: "info",
        });
        return;
      }
      try {
        sessionStorage.setItem(SESSION_PICK_KEY, newSession);
      } catch {
        /* the pick is only a convenience for other pages */
      }
      navigate(`/exams/${first._id}/${section}`);
    } catch (err) {
      enqueueSnackbar(apiMsg(err, "Failed to load examinations"), {
        variant: "error",
      });
    }
  };

  const sessionOfExam = exam?.session?._id;
  useEffect(() => {
    if (!sessionOfExam) return undefined;
    let cancelled = false;
    examApi
      .list({ session: sessionOfExam, limit: 200 })
      .then((res) => !cancelled && setSiblings(res.data?.data || []))
      .catch(() => !cancelled && setSiblings([]));
    return () => {
      cancelled = true;
    };
  }, [sessionOfExam]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const res = await examApi.getById(id);
        if (cancelled) return;
        const e = res.data?.data;
        setExam(e);
        setLastExam(e._id);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        enqueueSnackbar(apiMsg(err, "Failed to load examination"), {
          variant: "error",
        });
        navigate("/exams");
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey, navigate, enqueueSnackbar]);

  if (!EXAM_SECTIONS[section])
    return <Navigate to={`/exams/${id}/classes`} replace />;
  if (loading || !exam) return <LinearProgress />;

  const editable = CONFIG_EDITABLE.includes(exam.status);

  const openConfig = async (cfg) => {
    try {
      if (allClasses.length === 0) {
        const res = await classApi.list({
          session: exam.session._id,
          limit: 500,
          all: true,
        });
        setAllClasses(res.data?.data || []);
      }
    } catch {
      enqueueSnackbar("Failed to load classes", { variant: "error" });
      return;
    }
    if (cfg) {
      setPickedClasses([cfg.class._id]);
      setSubjects(
        cfg.subjects.map((s) => ({
          name: s.name,
          writtenMax: s.gradeOnly
            ? ""
            : s.maxMarks - (s.internalMax || 0) - (s.oralMax || 0),
          internalMax: s.internalMax > 0 ? s.internalMax : "",
          oralMax: s.oralMax > 0 ? s.oralMax : "",
          gradeOnly: !!s.gradeOnly,
        })),
      );
    } else {
      setPickedClasses([]);
      setSubjects([blankSubject()]);
    }
    setCfgOpen(true);
  };

  const subjectError = () => {
    const names = new Set();
    for (const s of subjects) {
      const n = s.name.trim().toLowerCase();
      if (!n) return "Every subject needs a name";
      if (names.has(n)) return `Duplicate subject: ${s.name.trim()}`;
      names.add(n);
      if (s.gradeOnly) continue;
      const max = totalOf(s);
      if (!(num(s.writtenMax) >= 1))
        return `${s.name}: enter the written marks`;
      if (num(s.internalMax) < 0 || num(s.oralMax) < 0)
        return `${s.name}: marks cannot be negative`;
      if (!(max >= 1)) return `${s.name}: maximum marks must be at least 1`;
    }
    return "";
  };

  const saveConfig = async () => {
    setSavingCfg(true);
    try {
      await examApi.saveClassConfigs(id, {
        classIds: pickedClasses,
        subjects: subjects.map((s) => ({
          name: s.name.trim(),
          gradeOnly: !!s.gradeOnly,
          ...(s.gradeOnly
            ? {}
            : {
                maxMarks: totalOf(s),
                internalMax: num(s.internalMax),
                oralMax: num(s.oralMax),
              }),
        })),
      });
      enqueueSnackbar("Configuration saved", { variant: "success" });
      setCfgOpen(false);
      load();
    } catch (err) {
      enqueueSnackbar(apiMsg(err, "Failed to save configuration"), {
        variant: "error",
      });
    } finally {
      setSavingCfg(false);
    }
  };

  const removeClass = async (classId) => {
    try {
      await examApi.removeClassConfig(id, classId);
      load();
    } catch (err) {
      enqueueSnackbar(apiMsg(err, "Failed to remove class"), {
        variant: "error",
      });
    }
  };

  const setSubject = (i, k) => (e) =>
    setSubjects((list) =>
      list.map((s, idx) => (idx === i ? { ...s, [k]: e.target.value } : s)),
    );
  const cfgError = subjectError();
  const sortedConfigs = [...(exam.classConfigs || [])].sort(
    (a, b) =>
      (a.class?.displayOrder ?? 0) - (b.class?.displayOrder ?? 0) ||
      `${a.class?.name}${a.class?.section}`.localeCompare(
        `${b.class?.name}${b.class?.section}`,
      ),
  );

  return (
    <Box>
      <PageHeader
        title={EXAM_SECTIONS[section]}
        subtitle={`${exam.name} · ${examTypeLabel(exam.examType)} · Session ${exam.session?.name}`}
        breadcrumbs={[
          { label: "Examinations", path: "/exams" },
          { label: exam.name },
          { label: EXAM_SECTIONS[section] },
        ]}
        count={undefined}
      />
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ mb: 2 }}
      >
        <TextField
          select
          size="small"
          label="Session"
          value={
            sessionList.some((s) => s._id === sessionOfExam)
              ? sessionOfExam
              : ""
          }
          onChange={(e) => changeSession(e.target.value)}
          sx={{ minWidth: { sm: 160 } }}
        >
          {sessionList.map((s) => (
            <MenuItem key={s._id} value={s._id}>
              {s.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Examination"
          value={siblings.some((x) => x._id === exam._id) ? exam._id : ""}
          onChange={(e) => navigate(`/exams/${e.target.value}/${section}`)}
          sx={{ minWidth: { sm: 260 } }}
        >
          {siblings.map((x) => (
            <MenuItem key={x._id} value={x._id}>
              {x.name}
            </MenuItem>
          ))}
        </TextField>
        {/* Marks Monitoring puts its status chips here, at the right end of the row. */}
        {section === "marks" && (
          <Box
            ref={setToolbarSlot}
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: { sm: "flex-end" },
              flexGrow: 1,
              minWidth: 0,
            }}
          />
        )}
      </Stack>

      {section === "classes" &&
        ["marks_submitted", "results_prepared", "results_published"].includes(
          exam.status,
        ) && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {exam.status === "marks_submitted"
              ? "Marks are submitted. Changes here are allowed, but marks already entered must still fit the new maximums."
              : "Results are already calculated. Changes here do not rewrite them: recalculate results to apply the new marks scheme."}
          </Alert>
        )}
      <Paper>
        {section === "classes" && (
          <Box sx={{ p: 2 }}>
            <Stack
              direction="row"
              justifyContent="space-between"
              sx={{ mb: 2 }}
            >
              <Typography variant="subtitle1" fontWeight={600}>
                Configured classes ({sortedConfigs.length})
              </Typography>
              {editable && (
                <Button
                  startIcon={<AddIcon />}
                  variant="contained"
                  size="small"
                  onClick={() => openConfig(null)}
                >
                  Add / configure classes
                </Button>
              )}
            </Stack>
            {exam.emptyClassesHidden > 0 && (
              <Alert severity="info" sx={{ mb: 2 }}>
                {exam.emptyClassesHidden} class
                {exam.emptyClassesHidden > 1 ? "es are" : " is"} hidden because{" "}
                {exam.emptyClassesHidden > 1 ? "they have" : "it has"} no active
                students (shifted or archived). Saved marks are kept.
              </Alert>
            )}
            {sortedConfigs.length === 0 ? (
              <Alert severity="warning">
                No classes configured. Add classes with subjects, maximum marks
                and passing marks.
              </Alert>
            ) : (
              sortedConfigs.map((cfg) => (
                <Paper
                  key={cfg._id}
                  variant="outlined"
                  sx={{ p: 1.5, mb: 1.5 }}
                >
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                  >
                    <Typography fontWeight={600}>
                      {cfg.class?.name} - {cfg.class?.section}
                    </Typography>
                    {editable && (
                      <Stack direction="row" spacing={1}>
                        <Button size="small" onClick={() => openConfig(cfg)}>
                          Edit
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          onClick={() => removeClass(cfg.class._id)}
                        >
                          Remove
                        </Button>
                      </Stack>
                    )}
                  </Stack>
                  <SubjectMarksTable subjects={cfg.subjects} />
                </Paper>
              ))
            )}
          </Box>
        )}

        {section === "timetable" && <ExamTimetableTab exam={exam} />}

        {section === "admit-cards" && <ExamAdmitCardTab exam={exam} />}

        {section === "marks" && (
          <ExamMarksMonitorTab
            toolbarSlot={toolbarSlot}
            exam={exam}
            onChanged={() => setReloadKey((k) => k + 1)}
          />
        )}
      </Paper>

      <Dialog
        open={cfgOpen}
        onClose={() => setCfgOpen(false)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Classes, subjects and marks</DialogTitle>
        <DialogContent>
          <Typography variant="subtitle2" sx={{ mt: 1 }}>
            Apply to classes
          </Typography>
          <Button
            size="small"
            sx={{ mb: 0.5 }}
            onClick={() => {
              const ids = allClasses
                .filter((c) => !c.isArchived)
                .map((c) => c._id);
              setPickedClasses((p) => (p.length === ids.length ? [] : ids));
            }}
          >
            Select / clear all
          </Button>
          <Box sx={{ display: "flex", flexWrap: "wrap", mb: 2 }}>
            {allClasses
              .filter((c) => !c.isArchived)
              .map((c) => (
                <FormControlLabel
                  key={c._id}
                  control={
                    <Checkbox
                      checked={pickedClasses.includes(c._id)}
                      onChange={(e) =>
                        setPickedClasses((p) =>
                          e.target.checked
                            ? [...p, c._id]
                            : p.filter((x) => x !== c._id),
                        )
                      }
                    />
                  }
                  label={`${c.name} - ${c.section}`}
                  sx={{ minWidth: 150 }}
                />
              ))}
          </Box>
          <Stack
            direction="row"
            sx={{
              justifyContent: "space-between",
              alignItems: "center",
              mb: 1,
            }}
          >
            <Typography variant="subtitle2">
              Subjects (the same list is saved for every selected class)
            </Typography>
            <Button size="small" onClick={() => setSubjectsOpen(true)}>
              Manage subject list
            </Button>
          </Stack>
          {subjects.map((s, i) => (
            <Paper key={i} variant="outlined" sx={{ p: 1.25, mb: 1 }}>
              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={1}
                sx={{ alignItems: { md: "flex-start" } }}
              >
                <Autocomplete
                  freeSolo
                  size="small"
                  options={catalog.map((c) => c.name)}
                  value={s.name}
                  inputValue={s.name}
                  onInputChange={(_, v) =>
                    setSubjects((l) =>
                      l.map((x, idx) => (idx === i ? { ...x, name: v } : x)),
                    )
                  }
                  sx={{ flex: 2, minWidth: 180 }}
                  renderInput={(params) => (
                    <TextField {...params} label="Subject" />
                  )}
                />
                <Stack
                  direction="row"
                  spacing={1}
                  sx={{ flex: 4, flexWrap: "wrap" }}
                  useFlexGap
                >
                  <TextField
                    size="small"
                    label="Written"
                    type="number"
                    value={s.writtenMax}
                    disabled={s.gradeOnly}
                    onChange={setSubject(i, "writtenMax")}
                    sx={{ width: 88 }}
                  />
                  <TextField
                    size="small"
                    label="Internal"
                    type="number"
                    value={s.internalMax}
                    disabled={s.gradeOnly}
                    onChange={setSubject(i, "internalMax")}
                    sx={{ width: 88 }}
                  />
                  <TextField
                    size="small"
                    label="Oral"
                    type="number"
                    value={s.oralMax}
                    disabled={s.gradeOnly}
                    onChange={setSubject(i, "oralMax")}
                    sx={{ width: 88 }}
                  />
                  <TextField
                    size="small"
                    label="Total"
                    value={s.gradeOnly ? "—" : totalOf(s)}
                    disabled
                    sx={{ width: 80 }}
                  />
                </Stack>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!s.gradeOnly}
                      onChange={(e) =>
                        setSubjects((l) =>
                          l.map((x, idx) =>
                            idx === i
                              ? { ...x, gradeOnly: e.target.checked }
                              : x,
                          ),
                        )
                      }
                    />
                  }
                  label="Grade only"
                />
                <IconButton
                  aria-label="Remove subject"
                  disabled={subjects.length === 1}
                  onClick={() =>
                    setSubjects((l) => l.filter((_, idx) => idx !== i))
                  }
                >
                  <DeleteOutlineIcon />
                </IconButton>
              </Stack>
            </Paper>
          ))}
          <Button
            size="small"
            startIcon={<AddIcon />}
            onClick={() => setSubjects((l) => [...l, blankSubject()])}
          >
            Add subject
          </Button>
          {cfgError && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {cfgError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCfgOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={saveConfig}
            disabled={savingCfg || pickedClasses.length === 0 || !!cfgError}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>

      <ExamSubjectsDialog
        open={subjectsOpen}
        onClose={() => {
          setSubjectsOpen(false);
          setCatalogKey((k) => k + 1);
        }}
      />
    </Box>
  );
};

// Keyed by exam id so switching exams never shows the previous exam's data.
export default function ExamDetailRoute() {
  const { id } = useParams();
  return <ExamDetailPage key={id} />;
}
