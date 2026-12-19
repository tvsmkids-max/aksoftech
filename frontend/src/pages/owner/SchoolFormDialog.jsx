import { useEffect, useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, TextField, Typography } from "@mui/material";
import ownerApi from "../../api/ownerApi";
import { fileToLogoDataUrl } from "../../utils/imageFile";

const TEXT = [
  ["name", "School name *"],
  ["timezone", "Timezone (e.g. Asia/Kolkata)"],
  ["address", "Address"],
  ["recognition", "Recognition / board line"],
  ["udiseCode", "UDISE code"],
  ["affiliationCode", "Affiliation code"],
  ["phone", "Phone"],
  ["email", "Email"],
  ["footer", "Footer line on printed documents"],
];
const blank = { code: "", name: "", timezone: "Asia/Kolkata", nameLines: ["", ""], logo: null, principalSignature: null, address: "", recognition: "", udiseCode: "", affiliationCode: "", phone: "", email: "", footer: "", adminName: "", adminPassword: "" };

export default function SchoolFormDialog({ id, onClose, onSaved }) {
  const [form, setForm] = useState(id ? null : blank);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    ownerApi.getSchool(id).then((r) => {
      const s = r.data.data;
      setForm({ ...blank, ...s, nameLines: [s.nameLines?.[0] || "", s.nameLines?.[1] || ""] });
    });
  }, [id]);

  const img = (key) => async (e) => {
    try {
      const url = await fileToLogoDataUrl(e.target.files?.[0], key === "logo" ? 512 : 600);
      setForm((f) => ({ ...f, [key]: url }));
    } catch (x) {
      setErr(x.message);
    }
  };

  const save = async () => {
    setBusy(true);
    setErr("");
    const body = { ...form, nameLines: form.nameLines.filter((l) => l.trim()) };
    if (id) { delete body.code; delete body.adminName; delete body.adminPassword; }
    try {
      if (id) await ownerApi.updateSchool(id, body);
      else await ownerApi.createSchool(body);
      onSaved();
    } catch (e) {
      setErr(e.response?.data?.message || "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{id ? "Edit school" : "Add school"}</DialogTitle>
      <DialogContent>
        {!form ? (
          <LinearProgress />
        ) : (
          <Stack spacing={2} sx={{ mt: 1 }}>
            {err && <Alert severity="error">{err}</Alert>}
            <TextField size="small" label="Login code * (letters/digits, e.g. TVSM)" value={form.code} disabled={!!id} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} helperText={id ? "The login code cannot be changed" : "Users type this code to sign in. It cannot be changed later."} inputProps={{ maxLength: 12 }} />
            {!id && (
              <>
                <TextField size="small" label="First admin name *" value={form.adminName} onChange={(e) => setForm({ ...form, adminName: e.target.value })} helperText="This account appears in the school's login list" inputProps={{ maxLength: 100 }} />
                <TextField size="small" type="password" label="First admin password *" value={form.adminPassword} onChange={(e) => setForm({ ...form, adminPassword: e.target.value })} helperText="8+ characters with upper, lower, number and a symbol" autoComplete="new-password" />
              </>
            )}
            {TEXT.map(([k, label]) => (
              <TextField key={k} size="small" label={label} value={form[k] || ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            ))}
            {[0, 1].map((i) => (
              <TextField key={i} size="small" label={`Printed name line ${i + 1}`} value={form.nameLines[i]} onChange={(e) => setForm({ ...form, nameLines: form.nameLines.map((l, j) => (j === i ? e.target.value : l)) })} />
            ))}
            {[["logo", "School logo"], ["principalSignature", "Principal signature"]].map(([k, label]) => (
              <Stack key={k} direction="row" spacing={2} alignItems="center">
                <Box sx={{ width: 64, height: 64, border: 1, borderColor: "divider", borderRadius: 1, display: "grid", placeItems: "center", overflow: "hidden" }}>
                  {form[k] ? <Box component="img" src={form[k]} alt="" sx={{ maxWidth: "100%", maxHeight: "100%" }} /> : <Typography variant="caption">None</Typography>}
                </Box>
                <Button component="label" size="small" variant="outlined">
                  {label}
                  <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={img(k)} />
                </Button>
                {form[k] && <Button size="small" color="inherit" onClick={() => setForm({ ...form, [k]: null })}>Remove</Button>}
              </Stack>
            ))}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || !form}>Save</Button>
      </DialogActions>
    </Dialog>
  );
}
