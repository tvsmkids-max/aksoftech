import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useSnackbar } from "notistack";
import examApi from "../../api/examApi";
import ResultsTable from "./ResultsTable";

const errMsg = (err, fb) => err.response?.data?.errors?.[0]?.message || err.response?.data?.message || fb;

const MARKS_CHIP = {
  not_started: { label: "Marks not started", color: "default" },
  draft: { label: "Marks being entered", color: "warning" },
  submitted: { label: "Submitted — awaiting lock", color: "warning" },
  locked: { label: "Marks locked", color: "success" },
};
const STATE_CHIP = {
  none: { label: "Not calculated", color: "default" },
  prepared: { label: "Prepared — not published", color: "warning" },
  published: { label: "Published", color: "success" },
};
const className = (c) => `Class ${c.class.name}${c.class.section ? ` - ${c.class.section}` : ""}`;

// Results are handled class by class: a class can be calculated, published,
// printed and reported as soon as its own marks are locked.
export default function ExamResultsTab({ exam, onChanged }) {
  const { enqueueSnackbar } = useSnackbar();
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(null); // { classId, data }
  const [dialog, setDialog] = useState(null); // { type: "publish" | "withdraw", cls, summary }
  const [reason, setReason] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await examApi.validateResults(exam._id);
        if (!cancelled) setCheck(res.data.data);
      } catch (err) {
        if (!cancelled) enqueueSnackbar(errMsg(err, "Failed to load results"), { variant: "error" });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [exam._id, exam.status, reloadKey, enqueueSnackbar]);

  const refresh = useCallback(() => {
    setReloadKey((k) => k + 1);
    onChanged?.();
  }, [onChanged]);

  const run = async (fn, okMsg, failMsg) => {
    setBusy(true);
    try {
      await fn();
      if (okMsg) enqueueSnackbar(okMsg, { variant: "success" });
      return true;
    } catch (err) {
      enqueueSnackbar(errMsg(err, failMsg), { variant: "error" });
      return false;
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const calcAndPublish = (c) =>
    run(
      async () => {
        await examApi.calculateClassResults(exam._id, c.class._id);
        await examApi.publishClassResults(exam._id, c.class._id);
      },
      `${className(c)} results published`,
      "Could not publish this class",
    );

  const calcOnly = (c) =>
    run(() => examApi.calculateClassResults(exam._id, c.class._id), `${className(c)} results calculated`, "Calculation failed");

  const openPublish = async (c) => {
    setBusy(true);
    try {
      const res = await examApi.classPublishSummary(exam._id, c.class._id);
      setDialog({ type: "publish", cls: c, summary: res.data.data });
    } catch (err) {
      enqueueSnackbar(errMsg(err, "Could not prepare the publication summary"), { variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    const c = dialog.cls;
    const ok = await run(() => examApi.publishClassResults(exam._id, c.class._id), `${className(c)} results published`, "Publishing failed");
    if (ok) setDialog(null);
  };

  const withdraw = async () => {
    const c = dialog.cls;
    const ok = await run(
      () => examApi.withdrawClassResults(exam._id, c.class._id, reason.trim()),
      `${className(c)} results withdrawn`,
      "Withdrawal failed",
    );
    if (ok) {
      setDialog(null);
      setReason("");
      setView(null);
    }
  };

  const publishAllReady = async () => {
    const todo = check.classes.filter((c) => c.ready && c.state === "none");
    setBusy(true);
    let done = 0;
    try {
      for (const c of todo) {
        await examApi.calculateClassResults(exam._id, c.class._id);
        await examApi.publishClassResults(exam._id, c.class._id);
        done += 1;
      }
      enqueueSnackbar(`${done} class(es) published`, { variant: "success" });
    } catch (err) {
      enqueueSnackbar(`${errMsg(err, "Stopped on an error")} (${done} class(es) published before it)`, { variant: "error" });
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const openView = async (c) => {
    if (view?.classId === c.class._id) {
      setView(null);
      return;
    }
    setBusy(true);
    try {
      const res = await examApi.listResults(exam._id, c.class._id);
      setView({ classId: c.class._id, data: res.data.data.classes.find((x) => x.class._id === c.class._id) });
    } catch (err) {
      enqueueSnackbar(errMsg(err, "Failed to load results"), { variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  if (loading && !check) return <LinearProgress />;
  if (!check) return null;

  const readyCount = check.classes.filter((c) => c.ready && c.state === "none").length;

  return (
    <Box>
      {!check.statusOk ? (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Results can be handled once marks entry has started for this examination.
        </Alert>
      ) : (
        <Alert severity="info" sx={{ mb: 2 }}>
          Each class is published on its own, as soon as its marks are locked. You do not need to wait for the whole
          school.
        </Alert>
      )}

      <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap" useFlexGap>
        <Button onClick={() => setReloadKey((k) => k + 1)} disabled={busy}>
          Re-check
        </Button>
        <Button variant="contained" onClick={publishAllReady} disabled={busy || !check.statusOk || readyCount === 0}>
          Calculate &amp; publish all ready classes{readyCount ? ` (${readyCount})` : ""}
        </Button>
      </Stack>

      {check.classes.map((c) => {
        const marks = MARKS_CHIP[c.submissionStatus] || MARKS_CHIP.not_started;
        const st = STATE_CHIP[c.state] || STATE_CHIP.none;
        return (
          <Paper key={c.class._id} variant="outlined" sx={{ p: 2, mb: 1.5 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography fontWeight={600}>{className(c)}</Typography>
              <Chip size="small" color={marks.color} label={marks.label} />
              <Chip size="small" color={st.color} label={st.label} />
              <Chip size="small" variant="outlined" label={`${c.students} students`} />
              {c.absentRecords > 0 && <Chip size="small" variant="outlined" label={`${c.absentRecords} absent records`} />}
              <Box sx={{ flexGrow: 1 }} />
              {c.state === "none" && (
                <>
                  <Button size="small" onClick={() => calcOnly(c)} disabled={busy || !check.statusOk || !c.ready}>
                    Calculate
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() => calcAndPublish(c)}
                    disabled={busy || !check.statusOk || !c.ready}
                  >
                    Calculate &amp; publish
                  </Button>
                </>
              )}
              {c.state === "prepared" && (
                <Button size="small" variant="contained" onClick={() => openPublish(c)} disabled={busy}>
                  Review &amp; publish
                </Button>
              )}
              {c.state !== "none" && (
                <>
                  <Button size="small" onClick={() => openView(c)} disabled={busy}>
                    {view?.classId === c.class._id ? "Hide results" : "View results"}
                  </Button>
                  <Button size="small" color="warning" onClick={() => setDialog({ type: "withdraw", cls: c })} disabled={busy}>
                    Withdraw
                  </Button>
                </>
              )}
            </Stack>
            {c.state === "none" && c.issues.length > 0 && (
              <List dense disablePadding sx={{ mt: 1 }}>
                {c.issues.map((i) => (
                  <ListItem key={i} disableGutters sx={{ py: 0 }}>
                    <ListItemText primary={i} />
                  </ListItem>
                ))}
              </List>
            )}
            {view?.classId === c.class._id && view.data && (
              <Box sx={{ mt: 2 }}>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                  {view.data.summary.subjects.map((s) => (
                    <Chip
                      key={s.key}
                      size="small"
                      variant="outlined"
                      label={`${s.name}: ${s.pass} pass · ${s.fail} fail · ${s.absent} absent`}
                    />
                  ))}
                </Stack>
                <ResultsTable students={view.data.students} />
              </Box>
            )}
          </Paper>
        );
      })}

      <Dialog open={dialog?.type === "publish"} onClose={busy ? undefined : () => setDialog(null)} fullWidth maxWidth="sm">
        <DialogTitle>Publish {dialog?.cls ? className(dialog.cls) : ""}</DialogTitle>
        <DialogContent dividers>
          {dialog?.summary && (
            <>
              <Typography sx={{ mb: 1 }}>
                {dialog.summary.exam.name} · version {dialog.summary.exam.version}
              </Typography>
              <Typography variant="body2">Students with results: {dialog.summary.students}</Typography>
              <Typography variant="body2">Absent records: {dialog.summary.absentRecords}</Typography>
              <Typography variant="body2" sx={{ mb: 2 }}>
                Students with overall Incomplete (absent in a subject): {dialog.summary.overallIncomplete}
              </Typography>
              {dialog.summary.ready ? (
                <Alert severity="success">This class passed the pre-publication checks.</Alert>
              ) : (
                <Alert severity="error">This class failed the checks. Withdraw its results and fix the marks first.</Alert>
              )}
              <Alert severity="warning" sx={{ mt: 2 }}>
                Published results become visible to this class&apos;s teacher and in reports. Corrections afterwards
                need an audited withdrawal.
              </Alert>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={publish} disabled={busy || !dialog?.summary?.ready}>
            Publish
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog?.type === "withdraw"} onClose={busy ? undefined : () => setDialog(null)} fullWidth maxWidth="sm">
        <DialogTitle>Withdraw {dialog?.cls ? className(dialog.cls) : ""} results</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Only this class is affected. Its current results are kept as a superseded version. You can then unlock its
            marks, correct them, lock again and recalculate.
          </Typography>
          <TextField
            autoFocus
            label="Reason (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            fullWidth
            multiline
            minRows={2}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" color="warning" onClick={withdraw} disabled={busy || reason.trim().length < 3}>
            Withdraw
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
