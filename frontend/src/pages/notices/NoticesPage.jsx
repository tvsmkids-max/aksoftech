import { useCallback, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton,
  Paper, Stack, Switch, TextField, Tooltip, Typography,
} from "@mui/material";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import CampaignOutlinedIcon from "@mui/icons-material/CampaignOutlined";
import { useSnackbar } from "notistack";
import PageHeader from "../../components/common/PageHeader";
import EmptyState from "../../components/common/EmptyState";
import noticeApi from "../../api/noticeApi";

const empty = { title: "", message: "", expiresOn: "", isActive: true };
const apiMsg = (err, fb) => err.response?.data?.errors?.[0]?.message || err.response?.data?.message || fb;
const dayOf = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");
const isExpired = (n) => n.expiresOn && new Date(n.expiresOn) < new Date();

// Admin: publish circulars / notices that teachers see on their dashboard.
export default function NoticesPage() {
  const { enqueueSnackbar } = useSnackbar();
  const qc = useQueryClient();
  const { data: rows = [], isLoading: loading, error } = useQuery({
    queryKey: ["notices-admin"],
    queryFn: async () => (await noticeApi.list()).data?.data || [],
  });
  const [editing, setEditing] = useState(null); // null | "new" | notice
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["notices-admin"] });
    qc.invalidateQueries({ queryKey: ["teacher-notices"] });
  }, [qc]);

  const openNew = () => { setForm(empty); setEditing("new"); };
  const openEdit = (n) => {
    setForm({ title: n.title, message: n.message, expiresOn: dayOf(n.expiresOn), isActive: n.isActive });
    setEditing(n);
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async () => {
    setSaving(true);
    try {
      const payload = { ...form, expiresOn: form.expiresOn || null };
      if (editing === "new") await noticeApi.create(payload);
      else await noticeApi.update(editing._id, payload);
      enqueueSnackbar(editing === "new" ? "Notice published" : "Notice updated", { variant: "success" });
      setEditing(null);
      load();
    } catch (err) {
      enqueueSnackbar(apiMsg(err, "Failed to save notice"), { variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (n) => {
    try {
      await noticeApi.update(n._id, { title: n.title, message: n.message, expiresOn: n.expiresOn ? dayOf(n.expiresOn) : null, isActive: !n.isActive });
      load();
    } catch (err) {
      enqueueSnackbar(apiMsg(err, "Failed to update"), { variant: "error" });
    }
  };

  const confirmDelete = async () => {
    try {
      await noticeApi.remove(deleting._id);
      enqueueSnackbar("Notice deleted", { variant: "success" });
      setDeleting(null);
      load();
    } catch (err) {
      enqueueSnackbar(apiMsg(err, "Failed to delete"), { variant: "error" });
    }
  };

  return (
    <Box>
      <PageHeader
        title="Notices"
        subtitle="Circulars and notices shown to teachers on their dashboard. Teachers can close a notice for the current session."
        actionLabel="New notice"
        onAction={openNew}
      />
      <Paper sx={{ p: 0 }}>
        {error ? <Alert severity="error">{apiMsg(error, "Failed to load notices")}</Alert> : loading ? null : rows.length === 0 ? (
          <EmptyState icon={<CampaignOutlinedIcon />} title="No notices yet" message="Publish a notice and teachers will see it on their dashboard." />
        ) : (
          rows.map((n, i) => (
            <Box key={n._id} sx={{ p: 2.5, display: "flex", gap: 2, alignItems: "flex-start", borderTop: i ? 1 : 0, borderColor: "divider" }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" sx={{ mb: 0.5 }}>
                  <Typography sx={{ fontWeight: 700 }}>{n.title}</Typography>
                  {isExpired(n) ? <Chip size="small" label="Expired" /> : n.isActive ? <Chip size="small" color="success" label="Live" /> : <Chip size="small" label="Hidden" />}
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-wrap" }}>{n.message}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.75 }}>
                  {new Date(n.createdAt).toLocaleDateString("en-IN")}{n.expiresOn ? ` · shown until ${new Date(n.expiresOn).toLocaleDateString("en-IN")}` : " · no end date"}
                </Typography>
              </Box>
              <Tooltip title={n.isActive ? "Visible to teachers" : "Hidden from teachers"}>
                <Switch checked={n.isActive} onChange={() => toggle(n)} />
              </Tooltip>
              <IconButton aria-label="Edit notice" onClick={() => openEdit(n)}><EditOutlinedIcon /></IconButton>
              <IconButton aria-label="Delete notice" color="error" onClick={() => setDeleting(n)}><DeleteOutlineIcon /></IconButton>
            </Box>
          ))
        )}
      </Paper>

      <Dialog open={!!editing} onClose={() => setEditing(null)} fullWidth maxWidth="sm">
        <DialogTitle>{editing === "new" ? "New notice" : "Edit notice"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Title" value={form.title} onChange={set("title")} inputProps={{ maxLength: 150 }} required fullWidth />
            <TextField label="Message" value={form.message} onChange={set("message")} multiline minRows={4} inputProps={{ maxLength: 2000 }} required fullWidth />
            <TextField label="Show until (optional)" type="date" value={form.expiresOn} onChange={set("expiresOn")} InputLabelProps={{ shrink: true }} helperText="Leave empty to show until you remove it" fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(null)}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={saving || form.title.trim().length < 2 || !form.message.trim()}>
            {editing === "new" ? "Publish" : "Save"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete notice?</DialogTitle>
        <DialogContent><Alert severity="warning">"{deleting?.title}" will be removed for everyone.</Alert></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={confirmDelete}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
