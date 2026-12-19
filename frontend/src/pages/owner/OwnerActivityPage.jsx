import { useEffect, useState } from "react";
import { Alert, LinearProgress, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography, Box } from "@mui/material";
import ownerApi from "../../api/ownerApi";

const LABEL = {
  OWNER_CREATED: "Owner account created", OWNER_UPDATED: "Owner account updated", OWNER_ACTIVATED: "Owner account activated",
  OWNER_DEACTIVATED: "Owner account deactivated", OWNER_PASSWORD_RESET: "Owner password reset", OWNER_DELETED: "Owner account deleted",
  SCHOOL_USER_CREATED: "School account created", SCHOOL_USER_ACTIVATED: "School account activated", SCHOOL_USER_DEACTIVATED: "School account deactivated",
  SCHOOL_USER_PASSWORD_RESET: "School password/PIN reset", SCHOOL_USER_DELETED: "School account deleted", SCHOOL_ARCHIVED: "School archived",
  SCHOOL_RESTORED: "School restored / activated", SCHOOL_SUSPENDED: "School suspended", SCHOOL_ACTIVATED: "School activated",
  SCHOOL_FEATURES_CHANGED: "School access switches changed", SCHOOL_VALIDITY_CHANGED: "Validity changed", SCHOOL_PAYMENT_ADDED: "Payment recorded",
  SCHOOL_PAYMENT_VOIDED: "Payment voided", SCHOOL_BACKUP_DOWNLOADED: "School backup downloaded", SCHOOL_DATA_RESTORED: "Data restored",
  SYSTEM_BACKUP_DOWNLOADED: "System backup downloaded", ANNOUNCEMENT_SAVED: "Announcement saved", ANNOUNCEMENT_DELETED: "Announcement deleted",
};

// Who did what across the platform (owner accounts, schools, payments, backups).
export default function OwnerActivityPage() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    ownerApi.activity({ limit: 200 }).then((r) => setRows(r.data.data)).catch(() => setErr("Could not load the activity log"));
  }, []);
  return (
    <>
      <Typography variant="h6" fontWeight={700} sx={{ mb: 2 }}>Activity</Typography>
      {err && <Alert severity="error">{err}</Alert>}
      {!rows && !err && <LinearProgress />}
      {rows && (
        <Paper variant="outlined" sx={{ overflowX: "auto" }}>
          <Table size="small">
            <TableHead><TableRow><TableCell>When</TableCell><TableCell>Who</TableCell><TableCell>What</TableCell></TableRow></TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r._id}>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{new Date(r.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                  <TableCell>{r.actorUsername}</TableCell>
                  <TableCell>
                    {LABEL[r.action] || r.action}
                    <Box component="span" sx={{ color: "text.secondary" }}> · {r.targetUsername}{r.details ? ` · ${r.details}` : ""}</Box>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && <TableRow><TableCell colSpan={3}><Typography variant="body2" color="text.secondary">Nothing recorded yet.</Typography></TableCell></TableRow>}
            </TableBody>
          </Table>
        </Paper>
      )}
    </>
  );
}
