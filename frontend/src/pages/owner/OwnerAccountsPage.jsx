import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ownerApi, { ownerToken } from "../../api/ownerApi";
import { OWNER_SIGN_IN_PATH } from "../../utils/ownerOrg";

const errText = (err, fallback) => err?.response?.data?.message || fallback;
const fmt = (d) => (d ? new Date(d).toLocaleString() : "Never");
const PW_HINT = "8+ characters with upper, lower, number and symbol";

// Who may sign in to the platform owner portal: list, add, edit, reset, remove.
export default function OwnerAccountsPage() {
  const navigate = useNavigate();
  const [owners, setOwners] = useState([]);
  const [meId, setMeId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null); // {type, text}
  const [dialog, setDialog] = useState(null); // {kind: 'create'|'edit'|'reset'|'status'|'delete', owner?}

  const activeCount = useMemo(() => owners.filter((o) => o.isActive).length, [owners]);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [list, me] = await Promise.all([ownerApi.listOwners(), ownerApi.me()]);
        if (cancelled) return;
        setOwners(list.data.data || []);
        setMeId(me.data.data?._id || null);
      } catch (err) {
        if (!cancelled) setNotice({ type: "error", text: errText(err, "Could not load owners") });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const done = async (text) => {
    setDialog(null);
    setNotice({ type: "success", text });
    load();
  };

  // The signed-in owner lost access (deleted or deactivated themselves).
  const signOutSelf = () => {
    ownerToken.clear();
    navigate(OWNER_SIGN_IN_PATH, { replace: true });
  };

  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mb: 2 }}>
        <Box>
          <Typography variant="h6" fontWeight={700}>
            Owner accounts
          </Typography>
          <Typography variant="body2" color="text.secondary">
            People who can sign in with the AKSOFTECH code
          </Typography>
        </Box>
        <Button variant="contained" onClick={() => setDialog({ kind: "create" })}>
          Add owner
        </Button>
      </Stack>

      {notice && (
        <Alert severity={notice.type} sx={{ mb: 2 }} onClose={() => setNotice(null)}>
          {notice.text}
        </Alert>
      )}

      {loading ? (
        <Box sx={{ display: "grid", placeItems: "center", py: 6 }}>
          <CircularProgress size={28} />
        </Box>
      ) : (
        <Stack spacing={1.25}>
          {owners.map((o) => {
            const isMe = o._id === meId;
            const isLastActive = o.isActive && activeCount <= 1;
            const guard = isLastActive ? "The last active owner cannot be changed this way" : "";
            return (
              <Paper key={o._id} variant="outlined" sx={{ p: 2 }} data-testid={`owner-${o.username}`}>
                <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} sx={{ alignItems: { md: "center" } }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                      <Typography fontWeight={700}>{o.name}</Typography>
                      {isMe && <Chip size="small" label="You" />}
                      <Chip size="small" color={o.isActive ? "success" : "default"} label={o.isActive ? "Active" : "Inactive"} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {o.username} · Last sign-in: {fmt(o.lastLogin)}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap" }}>
                    <Button size="small" onClick={() => setDialog({ kind: "edit", owner: o })}>
                      Edit
                    </Button>
                    {!isMe && (
                      <Button size="small" onClick={() => setDialog({ kind: "reset", owner: o })}>
                        Reset password
                      </Button>
                    )}
                    <Tooltip title={guard}>
                      <span>
                        <Button
                          size="small"
                          disabled={isLastActive}
                          onClick={() => (o.isActive ? setDialog({ kind: "status", owner: o }) : activate(o))}
                        >
                          {o.isActive ? "Deactivate" : "Activate"}
                        </Button>
                      </span>
                    </Tooltip>
                    <Tooltip title={guard}>
                      <span>
                        <Button size="small" color="error" disabled={isLastActive} onClick={() => setDialog({ kind: "delete", owner: o })}>
                          Delete
                        </Button>
                      </span>
                    </Tooltip>
                  </Stack>
                </Stack>
              </Paper>
            );
          })}
        </Stack>
      )}

      {dialog?.kind === "create" && <CreateDialog onClose={() => setDialog(null)} onDone={() => done("Owner added")} />}
      {dialog?.kind === "edit" && (
        <EditDialog owner={dialog.owner} onClose={() => setDialog(null)} onDone={() => done("Owner updated")} />
      )}
      {dialog?.kind === "reset" && (
        <ResetDialog owner={dialog.owner} onClose={() => setDialog(null)} onDone={() => done(`Password reset for ${dialog.owner.username}. They have been signed out.`)} />
      )}
      {dialog?.kind === "status" && (
        <ConfirmStatusDialog
          owner={dialog.owner}
          onClose={() => setDialog(null)}
          onDone={() => (dialog.owner._id === meId ? signOutSelf() : done(`${dialog.owner.username} deactivated and signed out`))}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteDialog
          owner={dialog.owner}
          isMe={dialog.owner._id === meId}
          onClose={() => setDialog(null)}
          onDone={() => (dialog.owner._id === meId ? signOutSelf() : done(`${dialog.owner.username} deleted`))}
        />
      )}
    </Box>
  );

  async function activate(o) {
    try {
      await ownerApi.updateOwner(o._id, { isActive: true });
      await done(`${o.username} activated`);
    } catch (err) {
      setNotice({ type: "error", text: errText(err, "Could not activate") });
    }
  }
}

// ── dialogs ─────────────────────────────────────────────────────────────

function useSubmit(action, onDone) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      await action();
      onDone();
    } catch (err) {
      setError(errText(err, "Something went wrong"));
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function CreateDialog({ onClose, onDone }) {
  const [f, setF] = useState({ name: "", username: "", password: "", confirm: "" });
  const mismatch = f.confirm !== "" && f.password !== f.confirm;
  const { busy, error, run } = useSubmit(
    () => ownerApi.createOwner({ name: f.name, username: f.username, password: f.password }),
    onDone,
  );
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" component="form" onSubmit={run}>
      <DialogTitle>Add owner</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField size="small" label="Name" value={f.name} onChange={set("name")} autoFocus />
          <TextField size="small" label="Username" value={f.username} onChange={set("username")} autoComplete="off" helperText="Letters, digits, dot, dash or underscore" />
          <TextField size="small" type="password" label="Password" value={f.password} onChange={set("password")} autoComplete="new-password" helperText={PW_HINT} />
          <TextField size="small" type="password" label="Confirm password" value={f.confirm} onChange={set("confirm")} autoComplete="new-password" error={mismatch} helperText={mismatch ? "Passwords do not match" : " "} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy || !f.name || !f.username || !f.password || f.password !== f.confirm}>
          Add owner
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function EditDialog({ owner, onClose, onDone }) {
  const [f, setF] = useState({ name: owner.name, username: owner.username });
  const { busy, error, run } = useSubmit(() => ownerApi.updateOwner(owner._id, { name: f.name, username: f.username }), onDone);
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" component="form" onSubmit={run}>
      <DialogTitle>Edit owner</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField size="small" label="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
          <TextField size="small" label="Username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} autoComplete="off" />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy || !f.name || !f.username}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}

function ResetDialog({ owner, onClose, onDone }) {
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const mismatch = confirm !== "" && pw !== confirm;
  const { busy, error, run } = useSubmit(() => ownerApi.resetOwnerPassword(owner._id, pw), onDone);
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" component="form" onSubmit={run}>
      <DialogTitle>Reset password for {owner.username}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Alert severity="info">They will be signed out everywhere and must use the new password.</Alert>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField size="small" type="password" label="New password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" helperText={PW_HINT} autoFocus />
          <TextField size="small" type="password" label="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" error={mismatch} helperText={mismatch ? "Passwords do not match" : " "} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy || !pw || pw !== confirm}>Reset password</Button>
      </DialogActions>
    </Dialog>
  );
}

function ConfirmStatusDialog({ owner, onClose, onDone }) {
  const { busy, error, run } = useSubmit(() => ownerApi.updateOwner(owner._id, { isActive: false }), onDone);
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>Deactivate {owner.username}?</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        <DialogContentText>They will be signed out and cannot sign in until you activate the account again.</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button color="warning" variant="contained" onClick={run} disabled={busy}>Deactivate</Button>
      </DialogActions>
    </Dialog>
  );
}

function DeleteDialog({ owner, isMe, onClose, onDone }) {
  const [typed, setTyped] = useState("");
  const { busy, error, run } = useSubmit(() => ownerApi.deleteOwner(owner._id, typed), onDone);
  const matches = typed.trim().toLowerCase() === owner.username;
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" component="form" onSubmit={run}>
      <DialogTitle>Delete {owner.username}?</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <DialogContentText>
            This permanently removes the owner account and cannot be undone.
            {isMe && " This is your own account: you will be signed out."}
          </DialogContentText>
          <TextField size="small" label={`Type "${owner.username}" to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" color="error" variant="contained" disabled={busy || !matches}>Delete owner</Button>
      </DialogActions>
    </Dialog>
  );
}
