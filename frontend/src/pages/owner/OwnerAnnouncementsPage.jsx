import { useCallback, useEffect, useState } from "react";
import {
  Alert, Autocomplete, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress,
  MenuItem, Paper, Stack, Switch, TextField, Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ownerApi from "../../api/ownerApi";
import { dateInput, dateText } from "./ownerFormat";

const msgOf = (e, fb) => e.response?.data?.message || fb;
const blank = { title: "", message: "", severity: "info", schools: [], startsAt: new Date().toISOString().slice(0, 10), endsAt: "", active: true };

function Editor({ item, schools, onClose, onSaved }) {
  const [f, setF] = useState(item ? { ...item, startsAt: dateInput(item.startsAt), endsAt: dateInput(item.endsAt) } : blank);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr("");
    try { await ownerApi.saveAnnouncement(f, item?._id); onSaved(); } catch (e) { setErr(msgOf(e, "Could not save")); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{item ? "Edit announcement" : "New announcement"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {err && <Alert severity="error">{err}</Alert>}
          <TextField size="small" label="Title *" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} inputProps={{ maxLength: 120 }} />
          <TextField size="small" label="Message *" multiline minRows={3} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} inputProps={{ maxLength: 1000 }} />
          <TextField size="small" select label="Style" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })}>
            <MenuItem value="info">Information (blue)</MenuItem>
            <MenuItem value="warning">Important (orange)</MenuItem>
            <MenuItem value="success">Good news (green)</MenuItem>
          </TextField>
          <Autocomplete
            multiple size="small" options={schools} getOptionLabel={(s) => `${s.name} (${s.code})`}
            value={schools.filter((s) => f.schools.includes(s._id))}
            onChange={(_, v) => setF({ ...f, schools: v.map((s) => s._id) })}
            renderInput={(p) => <TextField {...p} label="Schools" helperText="Leave empty to show it to every school" />}
          />
          <Stack direction="row" spacing={1.5}>
            <TextField size="small" type="date" label="Show from" InputLabelProps={{ shrink: true }} value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} sx={{ flex: 1 }} />
            <TextField size="small" type="date" label="Show until (optional)" InputLabelProps={{ shrink: true }} value={f.endsAt} onChange={(e) => setF({ ...f, endsAt: e.target.value })} sx={{ flex: 1 }} />
          </Stack>
          <FormControlLabel control={<Switch checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />} label="Visible to schools" />
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Cancel</Button><Button variant="contained" disabled={busy} onClick={save}>Save</Button></DialogActions>
    </Dialog>
  );
}

// Notices from the platform owner that appear as a banner for school users.
export default function OwnerAnnouncementsPage() {
  const [rows, setRows] = useState(null);
  const [schools, setSchools] = useState([]);
  const [edit, setEdit] = useState(undefined); // undefined closed | null new | item
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    ownerApi.listAnnouncements().then((r) => setRows(r.data.data)).catch(() => setErr("Could not load announcements"));
  }, []);
  useEffect(() => {
    load();
    ownerApi.listSchools().then((r) => setSchools(r.data.data.filter((s) => s.status !== "archived"))).catch(() => {});
  }, [load]);
  const remove = async (a) => {
    if (!window.confirm(`Delete "${a.title}"?`)) return;
    try { await ownerApi.deleteAnnouncement(a._id); load(); } catch (e) { setErr(msgOf(e, "Could not delete")); }
  };
  return (
    <>
      <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
        <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>Announcements</Typography>
        <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setEdit(null)}>New</Button>
      </Stack>
      {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr("")}>{err}</Alert>}
      {!rows ? <LinearProgress /> : (
        <Stack spacing={1.5}>
          {rows.map((a) => (
            <Paper key={a._id} variant="outlined" sx={{ p: 2 }}>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
                <Typography fontWeight={700} sx={{ flexGrow: 1 }}>{a.title}</Typography>
                <Chip size="small" label={a.active ? "Visible" : "Hidden"} color={a.active ? "success" : "default"} />
              </Stack>
              <Typography variant="body2" sx={{ mb: 1, whiteSpace: "pre-wrap" }}>{a.message}</Typography>
              <Typography variant="caption" color="text.secondary">
                {a.schools?.length ? `${a.schools.length} school(s)` : "All schools"} · from {dateText(a.startsAt)}{a.endsAt ? ` until ${dateText(a.endsAt)}` : ""}
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button size="small" onClick={() => setEdit(a)}>Edit</Button>
                <Button size="small" color="error" onClick={() => remove(a)}>Delete</Button>
              </Stack>
            </Paper>
          ))}
          {rows.length === 0 && <Typography variant="body2" color="text.secondary">No announcements yet. Create one to show a banner to your schools.</Typography>}
        </Stack>
      )}
      {edit !== undefined && <Editor item={edit} schools={schools} onClose={() => setEdit(undefined)} onSaved={() => { setEdit(undefined); load(); }} />}
    </>
  );
}
