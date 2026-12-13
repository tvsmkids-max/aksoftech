import { useState } from "react";
import {
  Box, Button, CircularProgress, FormControl, InputLabel, MenuItem, Paper, Select, Stack, Typography, useTheme,
} from "@mui/material";
import { useSnackbar } from "notistack";
import { useQueryClient } from "@tanstack/react-query";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import studentApi from "../../../api/studentApi";
import { useClasses } from "../../../hooks/useStudents";
import { exportStudentsToExcel } from "../../../utils/exportUtils";
import StudentImportDialog from "../../students/StudentImportDialog";
import { appleTokens, cardSx } from "../../../themes/appleTokens";

const STATUSES = ["Active", "Inactive", "TC", "Transferred"];

const ActionCard = ({ tile, icon, title, text, children, t }) => (
  <Paper sx={{ ...cardSx(t), p: 2.5, display: "flex", flexDirection: "column", gap: 2 }}>
    <Stack direction="row" spacing={1.5} alignItems="center">
      <Box sx={{ width: 44, height: 44, borderRadius: "13px", bgcolor: tile, color: "#fff", display: "grid", placeItems: "center", flexShrink: 0 }}>
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography fontWeight={700} sx={{ lineHeight: 1.25 }}>{title}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: "0.8rem" }}>{text}</Typography>
      </Box>
    </Stack>
    {children}
  </Paper>
);

const DataImportExportSection = () => {
  const theme = useTheme();
  const t = appleTokens(theme.palette.mode === "dark");
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const { data: classes = [] } = useClasses();
  const [importOpen, setImportOpen] = useState(false);
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState("Active");
  const [busy, setBusy] = useState(false);

  const runExport = async () => {
    setBusy(true);
    try {
      const res = await studentApi.list({ page: 1, limit: 5000, status, ...(classId && { class: classId }) });
      const students = res.data?.data || [];
      if (!students.length) {
        enqueueSnackbar("No students match this selection", { variant: "info" });
        return;
      }
      const c = classes.find((x) => x._id === classId);
      const label = c ? `${c.name}_${c.section}_` : "all_";
      await exportStudentsToExcel(students, `students_${label}${status}_${new Date().toISOString().split("T")[0]}`);
      enqueueSnackbar(`Exported ${students.length} students`, { variant: "success" });
    } catch {
      enqueueSnackbar("Export failed", { variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ mb: 3 }}>
      <Typography variant="h6" fontWeight={700} sx={{ mb: 1.5 }}>Data Import & Export</Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
        <ActionCard t={t} tile="#0A84FF" icon={<FileUploadOutlinedIcon />} title="Import students" text="Add students in bulk from an Excel file.">
          <Button variant="contained" fullWidth onClick={() => setImportOpen(true)} sx={{ mt: "auto", textTransform: "none", fontWeight: 700, bgcolor: "#0A84FF", "&:hover": { bgcolor: "#0070E0" } }}>
            Choose file & import
          </Button>
        </ActionCard>

        <ActionCard t={t} tile="#34C759" icon={<FileDownloadOutlinedIcon />} title="Export students" text="Download the student list as Excel.">
          <Stack direction="row" spacing={1}>
            <FormControl size="small" fullWidth>
              <InputLabel>Class</InputLabel>
              <Select label="Class" value={classId} onChange={(e) => setClassId(e.target.value)}>
                <MenuItem value="">All classes</MenuItem>
                {classes.map((c) => (
                  <MenuItem key={c._id} value={c._id}>{c.name}{c.section ? ` - ${c.section}` : ""}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl size="small" fullWidth>
              <InputLabel>Status</InputLabel>
              <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </Select>
            </FormControl>
          </Stack>
          <Button
            variant="contained"
            fullWidth
            disabled={busy}
            onClick={runExport}
            startIcon={busy ? <CircularProgress size={16} color="inherit" /> : null}
            sx={{ mt: "auto", textTransform: "none", fontWeight: 700, bgcolor: "#34C759", "&:hover": { bgcolor: "#2DB14F" } }}
          >
            {busy ? "Preparing..." : "Download Excel"}
          </Button>
        </ActionCard>
      </Box>

      <StudentImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          setImportOpen(false);
          queryClient.invalidateQueries({ queryKey: ["students"] });
        }}
      />
    </Box>
  );
};

export default DataImportExportSection;
