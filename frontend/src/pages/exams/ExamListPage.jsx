import ExamStatusChip from "./ExamStatusChip";
import { gridTableSx } from "../../components/common/tableStyles";
import { useState, useEffect, useCallback } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  LinearProgress,
} from "@mui/material";
import { useSnackbar } from "notistack";
import PageHeader from "../../components/common/PageHeader";
import EmptyState from "../../components/common/EmptyState";
import examApi from "../../api/examApi";
import useSessionSelection from "../../hooks/useSessionSelection";
import {
  EXAM_TYPES,
  EXAM_STATUS_LABELS,
  EXAM_STATUS_COLORS,
  NEXT_STATUSES,
  BACKWARD,
  DETAILS_EDITABLE,
  examTypeLabel,
  toDateInput,
} from "./examConstants";

const emptyForm = { name: "", examType: "quarterly", session: "", startDate: "", endDate: "", passPercentage: 33, instructions: "" };
const apiMsg = (err, fb) => err.response?.data?.errors?.[0]?.message || err.response?.data?.message || fb;

// All Examinations: create, edit (details + status) and delete only.
// Classes, timetable, admit cards, marks and results have their own menu pages.
const ExamListPage = () => {
  const { enqueueSnackbar } = useSnackbar();
  const { sessions, sessionId, setSessionId } = useSessionSelection((m) => enqueueSnackbar(m, { variant: "error" }));
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const [editing, setEditing] = useState(null); // null | "new" | exam
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!sessionId) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await examApi.list({ session: sessionId, limit: 200 });
        if (!cancelled) setExams(res.data?.data || []);
      } catch (err) {
        if (!cancelled) {
          setExams([]);
          enqueueSnackbar(apiMsg(err, "Failed to load examinations"), { variant: "error" });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, reloadKey, enqueueSnackbar]);

  const isNew = editing === "new";
  const detailsEditable = isNew || (editing && DETAILS_EDITABLE.includes(editing.status));
  // After the exam has started, only the dates stay editable (until results are published).
  const datesEditable = detailsEditable || (!!editing && editing.status !== "results_published");

  const openCreate = () => {
    setForm({ ...emptyForm, session: sessionId });
    setEditing("new");
  };
  const openEdit = (e) => {
    setForm({
      name: e.name,
      examType: e.examType,
      session: e.session?._id || e.session || sessionId,
      startDate: toDateInput(e.startDate),
      endDate: toDateInput(e.endDate),
      passPercentage: e.passPercentage || 33,
      instructions: e.instructions || "",
    });
    setEditing(e);
  };
  const close = () => setEditing(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setSaving(true);
    try {
      const pp = Number(form.passPercentage);
      if (!(pp >= 1 && pp <= 100)) {
        enqueueSnackbar("Minimum pass percentage must be between 1 and 100", { variant: "error" });
        setSaving(false);
        return;
      }
      const payload = { ...form, passPercentage: pp, startDate: form.startDate || null, endDate: form.endDate || null };
      if (isNew) {
        await examApi.create(payload);
        enqueueSnackbar("Examination created", { variant: "success" });
      } else {
        await examApi.update(
          editing._id,
          detailsEditable
            ? {
                name: payload.name,
                examType: payload.examType,
                startDate: payload.startDate,
                endDate: payload.endDate,
                passPercentage: payload.passPercentage,
                instructions: payload.instructions,
              }
            : { startDate: payload.startDate, endDate: payload.endDate, passPercentage: payload.passPercentage },
        );
        enqueueSnackbar("Examination updated", { variant: "success" });
      }
      close();
      reload();
    } catch (err) {
      enqueueSnackbar(apiMsg(err, "Failed to save"), { variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  const confirmStatus = async () => {
    try {
      await examApi.changeStatus(editing._id, { status: statusTarget, reason });
      enqueueSnackbar("Status updated", { variant: "success" });
      setStatusTarget(null);
      setReason("");
      close();
      reload();
    } catch (err) {
      enqueueSnackbar(apiMsg(err, "Status change failed"), { variant: "error" });
    }
  };

  const remove = async (e) => {
    if (!window.confirm(`Delete the draft examination "${e.name}" permanently?`)) return;
    try {
      await examApi.remove(e._id);
      enqueueSnackbar("Examination deleted", { variant: "success" });
      close();
      reload();
    } catch (err) {
      enqueueSnackbar(apiMsg(err, "Delete failed"), { variant: "error" });
    }
  };

  const nextStatuses = !isNew && editing ? NEXT_STATUSES[editing.status] || [] : [];
  const backward = (s) => (BACKWARD[editing?.status] || []).includes(s);

  return (
    <Box>
      <PageHeader
        title="All Examinations"
        subtitle="Create, edit and delete examinations. Use the other Examination menus for classes, timetable, admit cards, marks and results."
        actionLabel="New Examination"
        onAction={openCreate}
      />

      <Paper sx={{ p: 2, mb: 2 }}>
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel>Academic Session</InputLabel>
          <Select label="Academic Session" value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
            {sessions.map((s) => (
              <MenuItem key={s._id} value={s._id}>
                {s.name}
                {s.isActive ? " (active)" : ""}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Paper>

      <Paper>
        {loading && <LinearProgress />}
        {!loading && exams.length === 0 ? (
          <EmptyState title="No examinations yet" message="Create the first examination for this session." actionLabel="New Examination" onAction={openCreate} />
        ) : (
          <TableContainer>
            <Table size="small" sx={gridTableSx}>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Dates</TableCell>
                  <TableCell align="center">Classes</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {exams.map((e) => (
                  <TableRow key={e._id}>
                    <TableCell sx={{ fontWeight: 600 }}>{e.name}</TableCell>
                    <TableCell>{examTypeLabel(e.examType)}</TableCell>
                    <TableCell>
                      {e.startDate && e.endDate ? `${String(e.startDate).slice(0, 10)} → ${String(e.endDate).slice(0, 10)}` : "—"}
                    </TableCell>
                    <TableCell align="center">{e.configuredClasses}</TableCell>
                    <TableCell>
                      <ExamStatusChip exam={e} />
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <Button size="small" onClick={() => openEdit(e)}>
                        Edit
                      </Button>
                      {e.status === "draft" && (
                        <Button size="small" color="error" onClick={() => remove(e)}>
                          Delete
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      <Dialog open={!!editing} onClose={close} fullWidth maxWidth="sm">
        <DialogTitle>{isNew ? "New Examination" : "Edit Examination"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {!detailsEditable && (
              <Alert severity="info">Name and instructions are locked once the examination has started. You can still change the start and end dates.</Alert>
            )}
            <TextField label="Examination name" placeholder="e.g. Quarterly Examination 1" value={form.name} onChange={set("name")} required fullWidth disabled={!detailsEditable} />
            <FormControl fullWidth disabled={!detailsEditable}>
              <InputLabel>Examination type</InputLabel>
              <Select label="Examination type" value={form.examType} onChange={set("examType")}>
                {EXAM_TYPES.map((t) => (
                  <MenuItem key={t.value} value={t.value}>
                    {t.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            {isNew && (
              <FormControl fullWidth>
                <InputLabel>Academic session</InputLabel>
                <Select label="Academic session" value={form.session} onChange={set("session")}>
                  {sessions.map((s) => (
                    <MenuItem key={s._id} value={s._id}>
                      {s.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField label="Start date" type="date" value={form.startDate} onChange={set("startDate")} InputLabelProps={{ shrink: true }} fullWidth disabled={!datesEditable} />
              <TextField label="End date" type="date" value={form.endDate} onChange={set("endDate")} InputLabelProps={{ shrink: true }} fullWidth disabled={!datesEditable} />
            </Stack>
            <TextField
              label="Minimum pass percentage"
              type="number"
              value={form.passPercentage}
              onChange={set("passPercentage")}
              helperText="A student passes when the overall percentage is at least this (33 by default). Subject passing marks follow it."
              slotProps={{ htmlInput: { min: 1, max: 100, step: "any" } }}
              fullWidth
              disabled={!datesEditable}
            />
            <TextField label="Instructions (optional)" value={form.instructions} onChange={set("instructions")} multiline minRows={3} fullWidth disabled={!detailsEditable} />

            {!isNew && editing && (
              <>
                <Divider />
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    Status
                  </Typography>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Chip label={EXAM_STATUS_LABELS[editing.status]} color={EXAM_STATUS_COLORS[editing.status]} />
                    {nextStatuses.map((s) => (
                      <Button key={s} size="small" variant={backward(s) ? "outlined" : "contained"} onClick={() => setStatusTarget(s)}>
                        {backward(s) ? "Move back to " : "Move to "}
                        {EXAM_STATUS_LABELS[s]}
                      </Button>
                    ))}
                  </Stack>
                  {nextStatuses.length === 0 && (
                    <Typography variant="caption" color="text.secondary">
                      The status moves on automatically as marks and results progress.
                    </Typography>
                  )}
                </Box>
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Close</Button>
          {(isNew || datesEditable) && (
            <Button variant="contained" onClick={save} disabled={saving || !form.name.trim() || !form.session || (!detailsEditable && (!form.startDate || !form.endDate))}>
              {isNew ? "Create" : "Save"}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Dialog open={!!statusTarget} onClose={() => setStatusTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle>Change status to {statusTarget && EXAM_STATUS_LABELS[statusTarget]}</DialogTitle>
        <DialogContent>
          <TextField
            label={statusTarget && backward(statusTarget) ? "Reason (required)" : "Note (optional)"}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            multiline
            minRows={2}
            fullWidth
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStatusTarget(null)}>Cancel</Button>
          <Button variant="contained" onClick={confirmStatus} disabled={!!statusTarget && backward(statusTarget) && !reason.trim()}>
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ExamListPage;
