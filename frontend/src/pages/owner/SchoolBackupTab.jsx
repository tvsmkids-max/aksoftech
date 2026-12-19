import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, FormControlLabel, LinearProgress, Paper, Stack, TextField, Typography } from "@mui/material";
import CloudDownloadOutlinedIcon from "@mui/icons-material/CloudDownloadOutlined";
import RestoreOutlinedIcon from "@mui/icons-material/RestoreOutlined";
import ownerApi from "../../api/ownerApi";
import { dateText, downloadBlob, filenameFrom } from "./ownerFormat";

const msgOf = (e, fb) => e.response?.data?.message || fb;

// Reads a chosen backup file as JSON, with clear errors for the owner.
export const readBackupFile = async (file) => {
  if (!file) throw new Error("Choose a backup file");
  if (!/\.json$/i.test(file.name)) throw new Error("Choose the .json backup file you downloaded");
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error("This file is not a valid backup (it could not be read)");
  }
};

export default function SchoolBackupTab({ school }) {
  const [stats, setStats] = useState(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [file, setFile] = useState(null); // parsed backup
  const [fileName, setFileName] = useState("");
  const [check, setCheck] = useState(null); // validate response
  const [overwrite, setOverwrite] = useState(false);
  const [confirm, setConfirm] = useState("");

  const loadStats = useCallback(() => {
    ownerApi.schoolBackupStats(school._id).then((r) => setStats(r.data.data)).catch((e) => setErr(msgOf(e, "Could not read this school's data")));
  }, [school._id]);
  useEffect(loadStats, [loadStats]);

  const download = async () => {
    setBusy("download"); setErr(""); setOk("");
    try {
      const res = await ownerApi.downloadSchoolBackup(school._id);
      downloadBlob(res.data, filenameFrom(res, `backup_${school.code}.json`));
      setOk("Backup downloaded. Keep the file somewhere safe.");
      loadStats();
    } catch (e) {
      setErr(e.response?.data instanceof Blob ? "Backup could not be created. Please try again." : msgOf(e, "Backup could not be created"));
    } finally { setBusy(""); }
  };

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    setErr(""); setOk(""); setCheck(null); setFile(null); setConfirm("");
    if (!f) return;
    setBusy("validate");
    try {
      const parsed = await readBackupFile(f);
      const r = await ownerApi.validateSchoolBackup(school._id, parsed);
      setFile(parsed); setFileName(f.name); setCheck(r.data.data);
    } catch (x) { setErr(x.response ? msgOf(x, "This backup cannot be used") : x.message); } finally { setBusy(""); }
  };

  const restore = async () => {
    setBusy("restore"); setErr(""); setOk("");
    try {
      const r = await ownerApi.restoreSchool(school._id, { backup: file, overwrite, confirm });
      setOk(r.data.message);
      setFile(null); setCheck(null); setConfirm(""); loadStats();
    } catch (x) { setErr(msgOf(x, "Restore failed")); } finally { setBusy(""); }
  };

  const total = (check?.collections || []).reduce((a, c) => a + c.count, 0);
  return (
    <Stack spacing={2}>
      {err && <Alert severity="error" onClose={() => setErr("")}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk("")}>{ok}</Alert>}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography fontWeight={700}>Back up this school</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Downloads only {school.name}'s data (students, classes, attendance, exams, notices, settings). Other schools are never included.
        </Typography>
        {!stats ? <LinearProgress sx={{ mb: 1.5 }} /> : (
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            {stats.total.toLocaleString("en-IN")} records · last backup: {stats.lastBackupAt ? `${dateText(stats.lastBackupAt)} (${stats.daysSinceLastBackup} day${stats.daysSinceLastBackup === 1 ? "" : "s"} ago)` : "never"}
          </Typography>
        )}
        <Button variant="contained" startIcon={<CloudDownloadOutlinedIcon />} disabled={!!busy} onClick={download}>
          {busy === "download" ? "Preparing…" : "Download backup"}
        </Button>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography fontWeight={700}>Restore this school</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Only a backup of {school.code} is accepted. Login accounts are not changed by a restore.
        </Typography>
        <Button component="label" variant="outlined" startIcon={<RestoreOutlinedIcon />} disabled={!!busy}>
          {busy === "validate" ? "Checking file…" : "Choose backup file"}
          <input hidden type="file" accept=".json,application/json" onChange={pick} />
        </Button>
        {busy === "validate" && <LinearProgress sx={{ mt: 1.5 }} />}
        {check && (
          <Box sx={{ mt: 2 }}>
            <Alert severity={check.verified ? "success" : "warning"} sx={{ mb: 1.5 }}>
              {fileName}: {check.verified ? "complete and unchanged" : "older file without an integrity check"} · made {dateText(check.metadata?.createdAt)} · {total.toLocaleString("en-IN")} records.
            </Alert>
            <FormControlLabel
              sx={{ alignItems: "flex-start", mb: 1 }}
              control={<Checkbox size="small" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />}
              label={<Typography variant="body2">Repair mode: replace records that already exist with the backed-up version (use if current records are damaged)</Typography>}
            />
            <Alert severity="info" sx={{ mb: 1.5 }}>
              {overwrite ? "Existing records will be replaced with the backed-up version." : "Existing records are kept; only missing ones are added."}
            </Alert>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
              <TextField size="small" label='Type RESTORE to confirm' value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              <Button color="warning" variant="contained" disabled={confirm !== "RESTORE" || !!busy} onClick={restore}>
                {busy === "restore" ? "Restoring…" : "Restore now"}
              </Button>
            </Stack>
            {busy === "restore" && <LinearProgress sx={{ mt: 1.5 }} />}
          </Box>
        )}
      </Paper>
    </Stack>
  );
}
