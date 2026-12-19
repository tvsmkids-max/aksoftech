import { useState } from "react";
import { Alert, Box, Button, Chip, Divider, Paper, Stack, Switch, Typography } from "@mui/material";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ownerApi from "../../api/ownerApi";
import SchoolFormDialog from "./SchoolFormDialog";

const msgOf = (e, fb) => e.response?.data?.message || fb;

const Field = ({ label, value }) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="body2" sx={{ wordBreak: "break-word" }}>{value || "—"}</Typography>
  </Box>
);

// Details, feature switches and status actions of one school.
export default function SchoolOverviewTab({ school, onChanged }) {
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState("");

  const run = async (fn) => {
    setErr("");
    try { await fn(); onChanged(); } catch (e) { setErr(msgOf(e, "Could not save the change")); }
  };
  const setFeature = (key, value) => run(() => ownerApi.setSchoolFeatures(school._id, { [key]: value }));
  const setStatus = (status, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    run(() => ownerApi.setSchoolStatus(school._id, status));
  };
  const f = school.features || {};

  return (
    <Stack spacing={2}>
      {err && <Alert severity="error" onClose={() => setErr("")}>{err}</Alert>}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack direction="row" alignItems="center" sx={{ mb: 1.5 }}>
          <Typography fontWeight={700} sx={{ flexGrow: 1 }}>School details</Typography>
          <Button size="small" startIcon={<EditOutlinedIcon />} onClick={() => setEditing(true)}>Edit</Button>
        </Stack>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5 }}>
          <Field label="Login code" value={school.code} />
          <Field label="Timezone" value={school.timezone} />
          <Field label="Address" value={school.address} />
          <Field label="Phone" value={school.phone} />
          <Field label="Email" value={school.email} />
          <Field label="UDISE code" value={school.udiseCode} />
          <Field label="Affiliation code" value={school.affiliationCode} />
          <Field label="Recognition" value={school.recognition} />
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography fontWeight={700} sx={{ mb: 1 }}>Access</Typography>
        {[["externalApi", "API access", "Lets this school connect other systems to its data."], ["managementLinks", "Management links", "Lets this school share read-only attendance links."]].map(([key, title, hint]) => (
          <Stack key={key} direction="row" alignItems="center" sx={{ py: 0.5 }}>
            <Box sx={{ flexGrow: 1 }}>
              <Typography variant="body2" fontWeight={600}>{title}</Typography>
              <Typography variant="caption" color="text.secondary">{hint}</Typography>
            </Box>
            <Switch checked={f[key] !== false} onChange={(e) => setFeature(key, e.target.checked)} inputProps={{ "aria-label": title }} />
          </Stack>
        ))}
      </Paper>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
          <Typography fontWeight={700}>Status</Typography>
          <Chip size="small" label={school.status} color={school.status === "active" ? "success" : school.status === "archived" ? "default" : "warning"} />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Suspend blocks every sign-in for this school until you activate it again. Archive hides the school from the list. Data is kept either way.
        </Typography>
        <Divider sx={{ mb: 1.5 }} />
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {school.status === "active" && (
            <Button size="small" color="warning" variant="outlined" onClick={() => setStatus("suspended", `Suspend ${school.name}? Its users will not be able to sign in (data is kept).`)}>Suspend school</Button>
          )}
          {school.status === "suspended" && <Button size="small" color="success" variant="contained" onClick={() => setStatus("active")}>Activate school</Button>}
          {school.status !== "archived" ? (
            <Button size="small" color="error" variant="outlined" onClick={() => setStatus("archived", `Archive ${school.name}? Its users can no longer sign in. All data is kept and you can restore it later.`)}>Archive</Button>
          ) : (
            <Button size="small" color="success" variant="contained" onClick={() => setStatus("active")}>Restore school</Button>
          )}
        </Stack>
      </Paper>
      {editing && <SchoolFormDialog id={school._id} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onChanged(); }} />}
    </Stack>
  );
}
