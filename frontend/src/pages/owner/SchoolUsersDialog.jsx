import { useCallback, useEffect, useState } from "react";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import ownerApi from "../../api/ownerApi";

const msgOf = (e, fb) => e.response?.data?.message || fb;

// Owner: manage the login accounts of one school (admins and class logins).
export default function SchoolUsersDialog({ school, onClose, embedded = false }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [mode, setMode] = useState(null); // null | { type: "add" | "reset" | "delete", user? }
  const [f, setF] = useState({ name: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    ownerApi.listSchoolUsers(school._id).then((r) => setRows(r.data.data)).catch((e) => setErr(msgOf(e, "Could not load accounts")));
  }, [school._id]);
  useEffect(load, [load]);

  const open = (m) => { setMode(m); setF({ name: "", password: "", confirm: "" }); setErr(""); setOk(""); };

  const run = async (fn, done) => {
    setBusy(true); setErr("");
    try { await fn(); setOk(done); setMode(null); load(); } catch (e) { setErr(msgOf(e, "Action failed")); } finally { setBusy(false); }
  };

  const toggle = (u) => {
    if (u.isActive && !window.confirm(`Deactivate ${u.name}? They will be signed out and cannot log in.`)) return;
    run(() => ownerApi.setSchoolUserActive(school._id, u._id, !u.isActive), u.isActive ? "Account deactivated" : "Account activated");
  };

  const Wrap = embedded ? Box : Dialog;
  const Body = embedded ? Box : DialogContent;
  const Footer = embedded ? Box : DialogActions;

  const label = (u) => (u.role === "admin" ? "Admin" : u.linkedClass ? `Class ${u.linkedClass.name || ""}${u.linkedClass.section ? "-" + u.linkedClass.section : ""}` : "Class login");

  return (
    <Wrap {...(embedded ? {} : { open: true, onClose, fullWidth: true, maxWidth: "md" })}>
      {!embedded && <DialogTitle>Accounts · {school.name} ({school.code})</DialogTitle>}
      <Body>
        {err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErr("")}>{err}</Alert>}
        {ok && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setOk("")}>{ok}</Alert>}
        {!rows ? <LinearProgress /> : (
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>Name</TableCell><TableCell>Type</TableCell><TableCell>Status</TableCell><TableCell>Last login</TableCell><TableCell /></TableRow>
            </TableHead>
            <TableBody>
              {rows.map((u) => (
                <TableRow key={u._id}>
                  <TableCell sx={{ fontWeight: 600 }}>{u.name}</TableCell>
                  <TableCell>{label(u)}</TableCell>
                  <TableCell><Chip size="small" label={u.isActive ? "Active" : "Inactive"} color={u.isActive ? "success" : "default"} /></TableCell>
                  <TableCell>{u.lastLogin ? new Date(u.lastLogin).toLocaleString("en-IN") : "Never"}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <Button size="small" onClick={() => open({ type: "reset", user: u })}>{u.role === "admin" ? "Reset password" : "Reset PIN"}</Button>
                    <Button size="small" onClick={() => toggle(u)}>{u.isActive ? "Deactivate" : "Activate"}</Button>
                    <Button size="small" color="error" onClick={() => open({ type: "delete", user: u })}>Delete</Button>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">No accounts yet. Add an admin so this school can sign in.</Typography></TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        )}
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>
          Class logins are created by the school's admin when a class is added. You can reset, deactivate or delete them here.
        </Typography>
      </Body>
      <Footer {...(embedded ? { sx: { mt: 1.5 } } : {})}>
        <Button variant={embedded ? "contained" : "text"} onClick={() => open({ type: "add" })}>Add admin</Button>
        {!embedded && <Button variant="contained" onClick={onClose}>Close</Button>}
      </Footer>

      <Dialog open={!!mode} onClose={() => setMode(null)} fullWidth maxWidth="xs">
        <DialogTitle>
          {mode?.type === "add" && "Add admin"}
          {mode?.type === "reset" && `Reset ${mode.user.role === "admin" ? "password" : "PIN"} · ${mode.user.name}`}
          {mode?.type === "delete" && `Delete ${mode.user.name}?`}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {err && <Alert severity="error">{err}</Alert>}
            {mode?.type === "add" && <TextField size="small" label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}
            {(mode?.type === "add" || mode?.type === "reset") && (
              <TextField size="small" type="password" autoComplete="new-password" label={mode.type === "reset" && mode.user.role === "class" ? "New 5-digit PIN" : "Password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })}
                helperText={mode.type === "reset" && mode.user.role === "class" ? "Exactly 5 digits" : "8+ characters with upper, lower, number and a symbol"} />
            )}
            {mode?.type === "delete" && (
              <>
                <Alert severity="warning">The account is removed permanently. Attendance already marked is kept with their name.</Alert>
                <TextField size="small" label={`Type "${mode.user.name}" to confirm`} value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMode(null)}>Cancel</Button>
          {mode?.type === "add" && <Button variant="contained" disabled={busy} onClick={() => run(() => ownerApi.createSchoolAdmin(school._id, { name: f.name, password: f.password }), "Admin added")}>Add</Button>}
          {mode?.type === "reset" && <Button variant="contained" disabled={busy} onClick={() => run(() => ownerApi.resetSchoolUserPassword(school._id, mode.user._id, f.password), "Password updated and user signed out")}>Reset</Button>}
          {mode?.type === "delete" && <Button color="error" variant="contained" disabled={busy || f.confirm.trim() !== mode.user.name} onClick={() => run(() => ownerApi.deleteSchoolUser(school._id, mode.user._id, f.confirm), "Account deleted")}>Delete</Button>}
        </DialogActions>
      </Dialog>
    </Wrap>
  );
}
