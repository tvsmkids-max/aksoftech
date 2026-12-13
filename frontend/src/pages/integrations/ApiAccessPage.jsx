import { useMemo, useState } from "react";
import {
  Alert, Autocomplete, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControlLabel, IconButton, Paper, Skeleton, Stack, Switch, Tab, Tabs, TextField, Tooltip,
  Typography, alpha, useTheme,
} from "@mui/material";
import { useSnackbar } from "notistack";
import AddOutlinedIcon from "@mui/icons-material/AddOutlined";
import BlockOutlinedIcon from "@mui/icons-material/BlockOutlined";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import KeyOutlinedIcon from "@mui/icons-material/KeyOutlined";

import ConfirmDialog from "../../components/common/ConfirmDialog";
import PageHeader from "../../components/common/PageHeader";
import UsageLogPanel from "./UsageLogPanel";
import { appleTokens } from "../../themes/appleTokens";
import {
  useExternalKeys, useCreateExternalKey, useUpdateExternalKey, useRevokeExternalKey, useDeleteExternalKey,
} from "../../hooks/useExternalKeys";
import { useClasses } from "../../hooks/useClasses";
import { useIntegrationFeatures } from "../../hooks/useAccessLogs";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";

// What a key can be allowed to read. Ids match the server.
const DATA = [
  { id: "status", label: "School status", hint: "Name and active session" },
  { id: "sessions", label: "Sessions", hint: "Academic sessions" },
  { id: "classes", label: "Class list", hint: "Classes with student counts" },
  { id: "class-attendance", label: "One class's attendance", hint: "Roster and daily status" },
  { id: "overview", label: "Daily school overview", hint: "School-wide totals for a day" },
  { id: "monthly-summary", label: "Monthly summary", hint: "School-wide, class by class" },
  { id: "attendance", label: "Attendance records", hint: "Paged list of marks" },
  { id: "student-attendance", label: "One student's attendance", hint: "History by scholar number" },
  { id: "exams", label: "Exam list", hint: "Names, dates, status", exam: true },
  { id: "exam-schedule", label: "Exam schedule", hint: "Paper dates by class", exam: true },
  { id: "exam-summary", label: "Class result summary", hint: "Pass %, average, subject-wise", exam: true },
  { id: "exam-marks", label: "Class marks", hint: "Every student's marks in a class", exam: true },
  { id: "exam-toppers", label: "Toppers", hint: "Admin-approved top 10 (Annual)", exam: true },
  { id: "student-exam-marks", label: "One student's marks", hint: "All published exams, by scholar number", exam: true },
];
const ALL_IDS = DATA.map((d) => d.id);
// Keys made before exam data existed read attendance only.
const LEGACY_IDS = DATA.filter((d) => !d.exam).map((d) => d.id);
const SCHOOL_WIDE = ["overview", "monthly-summary"];

const fmt = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "Never");
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

const emptyForm = { label: "", origins: "", expiresAt: "", scopes: LEGACY_IDS, hidePersonalDetails: false, classes: [], maxPastDays: "", rateLimitPerMinute: "" };

const toForm = (k) => ({
  label: k.label || "",
  origins: (k.allowedOrigins || []).join(", "),
  expiresAt: day(k.expiresAt),
  scopes: k.scopes && k.scopes.length ? k.scopes : LEGACY_IDS,
  hidePersonalDetails: !!k.hidePersonalDetails,
  classes: (k.allowedClassIds || []).map(String),
  maxPastDays: k.maxPastDays || "",
  rateLimitPerMinute: k.rateLimitPerMinute || "",
});

function KeyDialog({ open, editing, onClose, onSave, saving }) {
  const [f, setF] = useState(() => (editing ? toForm(editing) : emptyForm));
  const { data: classList = [] } = useClasses();
  const options = useMemo(() => (Array.isArray(classList) ? classList : []), [classList]);
  const set = (patch) => setF((p) => ({ ...p, ...patch }));
  const limited = f.classes.length > 0;
  const toggle = (id) => set({ scopes: f.scopes.includes(id) ? f.scopes.filter((s) => s !== id) : [...f.scopes, id] });
  const noScopes = f.scopes.length === 0;
  const badNum = (v, max) => v !== "" && !(Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= max);
  const invalid = noScopes || badNum(f.maxPastDays, 3650) || badNum(f.rateLimitPerMinute, 6000);

  const submit = () =>
    onSave({
      label: f.label.trim() || "External website",
      allowedOrigins: f.origins.trim(),
      expiresAt: f.expiresAt || null,
      scopes: f.scopes,
      hidePersonalDetails: f.hidePersonalDetails,
      allowedClassIds: f.classes,
      maxPastDays: f.maxPastDays === "" ? null : Number(f.maxPastDays),
      rateLimitPerMinute: f.rateLimitPerMinute === "" ? null : Number(f.rateLimitPerMinute),
    });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
      <DialogTitle sx={{ fontWeight: 700 }}>{editing ? "Edit API key" : "New API key"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ mt: 1 }}>
          <TextField label="Name of the website or app" placeholder="e.g. School website" size="small" fullWidth value={f.label} onChange={(e) => set({ label: e.target.value })} />

          <Box>
            <Typography variant="subtitle2" fontWeight={700}>What this key can read</Typography>
            <Stack direction="row" spacing={1} sx={{ my: 0.5 }}>
              <Button size="small" onClick={() => set({ scopes: ALL_IDS })}>Select all</Button>
              <Button size="small" onClick={() => set({ scopes: [] })}>Clear</Button>
            </Stack>
            <Typography variant="caption" color="text.secondary">Attendance</Typography>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, columnGap: 1 }}>
              {DATA.filter((d) => !d.exam).map((d) => (
                <FormControlLabel
                  key={d.id}
                  sx={{ alignItems: "flex-start", mr: 0, "& .MuiCheckbox-root": { py: 0.5 } }}
                  control={<Checkbox size="small" checked={f.scopes.includes(d.id)} onChange={() => toggle(d.id)} />}
                  label={<Box><Typography variant="body2" fontWeight={600}>{d.label}</Typography><Typography variant="caption" color="text.secondary">{d.hint}</Typography></Box>}
                />
              ))}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>Exams (published results only)</Typography>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, columnGap: 1 }}>
              {DATA.filter((d) => d.exam).map((d) => (
                <FormControlLabel
                  key={d.id}
                  sx={{ alignItems: "flex-start", mr: 0, "& .MuiCheckbox-root": { py: 0.5 } }}
                  control={<Checkbox size="small" checked={f.scopes.includes(d.id)} onChange={() => toggle(d.id)} />}
                  label={<Box><Typography variant="body2" fontWeight={600}>{d.label}</Typography><Typography variant="caption" color="text.secondary">{d.hint}</Typography></Box>}
                />
              ))}
            </Box>
            {noScopes && <Alert severity="warning" sx={{ mt: 1 }}>Choose at least one.</Alert>}
          </Box>

          <FormControlLabel
            control={<Switch checked={f.hidePersonalDetails} onChange={(e) => set({ hidePersonalDetails: e.target.checked })} />}
            label={<Box><Typography variant="body2" fontWeight={600}>Hide student and parent names</Typography><Typography variant="caption" color="text.secondary">Shares scholar numbers, counts and attendance only. Name search is turned off.</Typography></Box>}
          />

          <Box>
            <Autocomplete
              multiple
              size="small"
              options={options.map((c) => String(c._id))}
              getOptionLabel={(id) => { const c = options.find((x) => String(x._id) === id); return c ? `${c.name}${c.section ? ` - ${c.section}` : ""}` : id; }}
              value={f.classes}
              onChange={(_, v) => set({ classes: v })}
              renderInput={(p) => <TextField {...p} label="Only these classes (empty = all classes)" />}
            />
            {limited && (
              <Alert severity="info" sx={{ mt: 1 }}>
                With a class limit, school-wide data ({SCHOOL_WIDE.map((id) => DATA.find((d) => d.id === id).label).join(", ")}) is not available, and attendance and exam data need a classId.
              </Alert>
            )}
          </Box>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField size="small" fullWidth label="Only the last … days" type="number" value={f.maxPastDays} onChange={(e) => set({ maxPastDays: e.target.value })} helperText="Empty = no limit" error={badNum(f.maxPastDays, 3650)} />
            <TextField size="small" fullWidth label="Max requests per minute" type="number" value={f.rateLimitPerMinute} onChange={(e) => set({ rateLimitPerMinute: e.target.value })} helperText="Empty = no extra limit" error={badNum(f.rateLimitPerMinute, 6000)} />
          </Stack>

          <TextField size="small" fullWidth label="Allowed website addresses (optional)" placeholder="https://yoursite.com" value={f.origins} onChange={(e) => set({ origins: e.target.value })} helperText="Separate with commas. Leave empty when your server calls the API." />
          <TextField size="small" fullWidth type="date" label="Expires on (optional)" value={f.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} InputLabelProps={{ shrink: true }} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button color="inherit" onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={saving || invalid} onClick={submit} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}>
          {editing ? "Save changes" : "Create key"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function KeyCard({ k, classNames, onEdit, onRevoke, onDelete }) {
  const t = appleTokens(useTheme().palette.mode === "dark");
  const ids = k.scopes && k.scopes.length ? k.scopes : LEGACY_IDS;
  const shares = ids.length < ALL_IDS.length ? `${ids.length} of ${ALL_IDS.length} data types` : "All data types";
  const sharesExams = ids.some((id) => id.startsWith("exam") || id === "exams" || id === "student-exam-marks");
  const expired = k.expiresAt && new Date(k.expiresAt) < new Date();
  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, opacity: k.isActive && !expired ? 1 : 0.7 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="subtitle1" fontWeight={700}>{k.label}</Typography>
            <Chip size="small" variant="outlined" color={!k.isActive ? "default" : expired ? "warning" : "success"} label={!k.isActive ? "Revoked" : expired ? "Expired" : "Active"} />
          </Stack>
          <Typography variant="caption" sx={{ fontFamily: "monospace", color: t.mute }}>{k.keyPrefix}</Typography>
        </Box>
        <Stack direction="row" spacing={0.5} flexShrink={0}>
          <Tooltip title="Edit what it can read"><IconButton size="small" onClick={() => onEdit(k)}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>
          {k.isActive && <Tooltip title="Revoke (stop working)"><IconButton size="small" color="warning" onClick={() => onRevoke(k)}><BlockOutlinedIcon fontSize="small" /></IconButton></Tooltip>}
          <Tooltip title="Delete"><IconButton size="small" color="error" onClick={() => onDelete(k)}><DeleteOutlineOutlinedIcon fontSize="small" /></IconButton></Tooltip>
        </Stack>
      </Stack>

      <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
        <Chip size="small" label={shares} />
        {sharesExams && <Chip size="small" color="primary" variant="outlined" label="Exam data" />}
        {k.hidePersonalDetails && <Chip size="small" color="primary" variant="outlined" label="Names hidden" />}
        {k.allowedClassIds?.length > 0 && <Chip size="small" color="primary" variant="outlined" label={classNames(k.allowedClassIds)} />}
        {k.maxPastDays && <Chip size="small" variant="outlined" label={`Last ${k.maxPastDays} days only`} />}
        {k.rateLimitPerMinute && <Chip size="small" variant="outlined" label={`${k.rateLimitPerMinute} requests/min`} />}
        {k.allowedOrigins?.length > 0 && <Chip size="small" variant="outlined" label={`${k.allowedOrigins.length} allowed site${k.allowedOrigins.length > 1 ? "s" : ""}`} />}
      </Stack>

      <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
        <Typography variant="caption" color="text.secondary">Requests: <strong>{k.requestCount || 0}</strong></Typography>
        <Typography variant="caption" color="text.secondary">Last used: <strong>{fmt(k.lastUsedAt)}</strong></Typography>
        {k.lastUsedIp && <Typography variant="caption" color="text.secondary">Last IP: <strong>{k.lastUsedIp}</strong></Typography>}
        <Typography variant="caption" color="text.secondary">Expires: <strong>{k.expiresAt ? fmt(k.expiresAt) : "Never"}</strong></Typography>
      </Stack>
    </Paper>
  );
}

export default function ApiAccessPage() {
  const theme = useTheme();
  const t = appleTokens(theme.palette.mode === "dark");
  const { enqueueSnackbar } = useSnackbar();
  const [tab, setTab] = useState(0);
  const { data: keys = [], isLoading } = useExternalKeys();
  const { data: features } = useIntegrationFeatures();
  const { data: classList = [] } = useClasses();
  const createM = useCreateExternalKey();
  const updateM = useUpdateExternalKey();
  const revokeM = useRevokeExternalKey();
  const deleteM = useDeleteExternalKey();

  const [dialog, setDialog] = useState(null); // null | "new" | key
  const [secret, setSecret] = useState(null);
  const [confirmRevoke, setConfirmRevoke] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const classNames = (ids) => {
    const list = Array.isArray(classList) ? classList : [];
    const names = ids.map((id) => list.find((c) => String(c._id) === String(id))).filter(Boolean).map((c) => c.name + (c.section ? ` ${c.section}` : ""));
    return names.length ? (names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", ")) : `${ids.length} class${ids.length > 1 ? "es" : ""}`;
  };

  const copy = async (text, msg) => {
    try {
      await navigator.clipboard.writeText(text);
      enqueueSnackbar(msg, { variant: "success", autoHideDuration: 2000 });
    } catch {
      enqueueSnackbar("Could not copy", { variant: "error" });
    }
  };

  const save = async (body) => {
    try {
      if (dialog && dialog !== "new") {
        await updateM.mutateAsync({ id: dialog._id, ...body });
      } else {
        const res = await createM.mutateAsync(body);
        if (res.data?.data?.apiKey) setSecret(res.data.data.apiKey);
      }
      setDialog(null);
    } catch {
      /* the hook shows the error */
    }
  };

  return (
    <Box>
      <PageHeader
        title="API Access"
        subtitle="Let your other website read attendance data. Read-only: it can never change anything in the school."
        actionLabel="New API key"
        actionIcon={<AddOutlinedIcon />}
        onAction={() => setDialog("new")}
      />

      {features && features.externalApi === false && (
        <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>API access is turned off for your school by the platform owner. Keys will not work until it is turned back on. Please contact support.</Alert>
      )}

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2.5 }}>
        <Tab label="Keys" />
        <Tab label="Usage log" />
        <Tab label="How to connect" />
      </Tabs>

      {tab === 0 && (
        isLoading ? (
          <Stack spacing={1.5}><Skeleton variant="rounded" height={110} /><Skeleton variant="rounded" height={110} /></Stack>
        ) : keys.length === 0 ? (
          <Paper variant="outlined" sx={{ p: 5, borderRadius: 3, textAlign: "center" }}>
            <Box sx={{ width: 48, height: 48, mx: "auto", mb: 1.5, borderRadius: 3, bgcolor: t.brandSoft, color: t.brand, display: "flex", alignItems: "center", justifyContent: "center" }}><KeyOutlinedIcon /></Box>
            <Typography fontWeight={700}>No API keys yet</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Create a key, choose what it may read, and put it on your other website&apos;s server.</Typography>
            <Button variant="contained" startIcon={<AddOutlinedIcon />} onClick={() => setDialog("new")}>New API key</Button>
          </Paper>
        ) : (
          <Stack spacing={1.5}>
            {keys.map((k) => <KeyCard key={k._id} k={k} classNames={classNames} onEdit={setDialog} onRevoke={setConfirmRevoke} onDelete={setConfirmDelete} />)}
          </Stack>
        )
      )}

      {tab === 1 && <UsageLogPanel kind="api" keys={keys} />}

      {tab === 2 && (
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
            <Typography variant="subtitle2" fontWeight={700}>Base address: <code>{API_BASE_URL}/external</code></Typography>
            <Button size="small" startIcon={<ContentCopyOutlinedIcon fontSize="small" />} onClick={() => copy(`${API_BASE_URL}/external`, "Address copied")}>Copy</Button>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Send the key in the <code>X-API-Key</code> header from your website&apos;s server (not from the browser). Only GET requests work.
          </Typography>
          <Box component="pre" sx={{ m: 0, p: 2, borderRadius: 2, bgcolor: alpha(theme.palette.text.primary, 0.05), fontFamily: "monospace", fontSize: 12.5, overflowX: "auto", lineHeight: 1.8 }}>
{`GET /status                                  School name and active session
GET /sessions                                Academic sessions
GET /classes                                 Classes with student counts
GET /classes/:classId/attendance?date=...    One class, one day
GET /overview?date=YYYY-MM-DD                School-wide totals for a day
GET /monthly-summary?year=YYYY&month=MM      Month, class by class
GET /attendance?date=...&classId=...&page=1  Paged attendance records
GET /students/:scholarNumber/attendance      One student's history

Exams (published results only)
GET /exams                                   Exams of the session with dates
GET /exams/:examId/schedule                  Paper dates by class
GET /exams/:examId/summary?classId=...       Pass %, average, subject-wise
GET /exams/:examId/marks?classId=...         Every student's marks in a class
GET /exams/toppers?classId=...               Admin-approved top 10 (Annual)
GET /students/:scholarNumber/exam-marks      One student's marks, all exams`}
          </Box>
        </Paper>
      )}

      {dialog && (
        <KeyDialog
          key={dialog === "new" ? "new" : dialog._id}
          open
          editing={dialog === "new" ? null : dialog}
          onClose={() => setDialog(null)}
          onSave={save}
          saving={createM.isPending || updateM.isPending}
        />
      )}

      <Dialog open={Boolean(secret)} onClose={() => setSecret(null)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 700 }}>Copy your new API key</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>Save it on your website&apos;s server now. Only a scrambled copy is stored here, so this key <strong>cannot be shown again</strong>.</Alert>
          <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: t.page, border: "1px solid", borderColor: "divider", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
            <Typography variant="body2" sx={{ fontFamily: "monospace", wordBreak: "break-all" }}>{secret}</Typography>
            <Button variant="contained" size="small" startIcon={<ContentCopyOutlinedIcon />} onClick={() => copy(secret, "Key copied")} sx={{ flexShrink: 0 }}>Copy</Button>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}><Button variant="outlined" onClick={() => setSecret(null)}>Done, I saved it</Button></DialogActions>
      </Dialog>

      <ConfirmDialog open={Boolean(confirmRevoke)} title="Revoke this key?" message={`"${confirmRevoke?.label}" will stop working straight away.`} confirmText="Revoke" severity="warning" loading={revokeM.isPending}
        onConfirm={async () => { try { await revokeM.mutateAsync(confirmRevoke._id); setConfirmRevoke(null); } catch { /* shown by hook */ } }} onClose={() => setConfirmRevoke(null)} />
      <ConfirmDialog open={Boolean(confirmDelete)} title="Delete this key?" message={`Permanently delete "${confirmDelete?.label}" (${confirmDelete?.keyPrefix})? Its usage log stays.`} confirmText="Delete" severity="error" loading={deleteM.isPending}
        onConfirm={async () => { try { await deleteM.mutateAsync(confirmDelete._id); setConfirmDelete(null); } catch { /* shown by hook */ } }} onClose={() => setConfirmDelete(null)} />
    </Box>
  );
}
