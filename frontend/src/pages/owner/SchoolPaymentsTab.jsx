import { useCallback, useEffect, useState } from "react";
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  LinearProgress, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import ownerApi from "../../api/ownerApi";
import usePlatformBrand from "../../hooks/usePlatformBrand";
import { dateInput, dateText, inr, validityChip } from "./ownerFormat";
import { downloadReceipt } from "./receiptPdf";

const msgOf = (e, fb) => e.response?.data?.message || fb;
const MODES = [["cash", "Cash"], ["upi", "UPI"], ["bank", "Bank transfer"], ["cheque", "Cheque"], ["other", "Other"]];
const today = () => new Date().toISOString().slice(0, 10);

function ValidityCard({ schoolId, onChanged }) {
  const [sub, setSub] = useState(null);
  const [form, setForm] = useState(null);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    ownerApi.getSubscription(schoolId).then((r) => {
      const s = r.data.data;
      setSub(s);
      setForm({ plan: s.plan, startDate: dateInput(s.startDate), expiryDate: dateInput(s.expiryDate), enforce: !!s.enforce });
    }).catch((e) => setErr(msgOf(e, "Could not load validity")));
  }, [schoolId]);
  useEffect(load, [load]);

  const save = async () => {
    setBusy(true); setErr(""); setOk("");
    try {
      await ownerApi.saveSubscription(schoolId, form);
      setOk("Validity saved");
      load();
      onChanged?.();
    } catch (e) { setErr(msgOf(e, "Could not save")); } finally { setBusy(false); }
  };

  if (!form) return <LinearProgress />;
  const [label, color] = validityChip(sub);
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
        <Typography fontWeight={700} sx={{ flexGrow: 1 }}>Plan &amp; validity</Typography>
        <Chip size="small" label={label} color={color} />
      </Stack>
      {err && <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setErr("")}>{err}</Alert>}
      {ok && <Alert severity="success" sx={{ mb: 1.5 }} onClose={() => setOk("")}>{ok}</Alert>}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
        <TextField size="small" label="Plan name" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })} sx={{ flex: 1 }} inputProps={{ maxLength: 80 }} />
        <TextField size="small" type="date" label="Start date" InputLabelProps={{ shrink: true }} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
        <TextField size="small" type="date" label="Valid until" InputLabelProps={{ shrink: true }} value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
      </Stack>
      <FormControlLabel
        sx={{ mt: 1, alignItems: "flex-start" }}
        control={<Checkbox size="small" checked={form.enforce} onChange={(e) => setForm({ ...form, enforce: e.target.checked })} />}
        label={<Typography variant="body2">Block this school's sign-in after the valid-until date<Typography variant="caption" color="text.secondary" display="block">Off = the date is only a reminder for you. Nobody is locked out.</Typography></Typography>}
      />
      <Button variant="contained" size="small" sx={{ mt: 1 }} disabled={busy} onClick={save}>Save validity</Button>
    </Paper>
  );
}

function PaymentDialog({ school, sub, onClose, onSaved }) {
  const [f, setF] = useState({ amount: "", mode: "cash", date: today(), reference: "", periodFrom: "", periodTo: "", note: "", extend: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr("");
    try {
      await ownerApi.addPayment(school._id, { ...f, extendValidityTo: f.extend || undefined });
      onSaved();
    } catch (e) { setErr(msgOf(e, "Could not save the payment")); } finally { setBusy(false); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Record payment · {school.name}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.75} sx={{ mt: 1 }}>
          {err && <Alert severity="error">{err}</Alert>}
          <TextField size="small" autoFocus type="number" label="Amount (₹) *" value={f.amount} onChange={set("amount")} inputProps={{ min: 0, step: "0.01" }} />
          <Stack direction="row" spacing={1.5}>
            <TextField size="small" select label="Mode" value={f.mode} onChange={set("mode")} sx={{ flex: 1 }}>
              {MODES.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
            </TextField>
            <TextField size="small" type="date" label="Date received *" InputLabelProps={{ shrink: true }} value={f.date} onChange={set("date")} sx={{ flex: 1 }} inputProps={{ max: today() }} />
          </Stack>
          <TextField size="small" label="Reference (UPI ref / cheque no.)" value={f.reference} onChange={set("reference")} inputProps={{ maxLength: 80 }} />
          <Stack direction="row" spacing={1.5}>
            <TextField size="small" type="date" label="Period from" InputLabelProps={{ shrink: true }} value={f.periodFrom} onChange={set("periodFrom")} sx={{ flex: 1 }} />
            <TextField size="small" type="date" label="Period to" InputLabelProps={{ shrink: true }} value={f.periodTo} onChange={set("periodTo")} sx={{ flex: 1 }} />
          </Stack>
          <TextField size="small" label="Note" value={f.note} onChange={set("note")} inputProps={{ maxLength: 300 }} />
          <TextField size="small" type="date" label="Extend valid-until to (optional)" InputLabelProps={{ shrink: true }} value={f.extend} onChange={set("extend")}
            helperText={sub?.expiryDate ? `Currently valid until ${dateText(sub.expiryDate)}` : "No validity date set yet"} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={busy} onClick={save}>Save payment</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function SchoolPaymentsTab({ school, onValidityChanged }) {
  const { brand } = usePlatformBrand();
  const [data, setData] = useState(null);
  const [sub, setSub] = useState(null);
  const [adding, setAdding] = useState(false);
  const [voiding, setVoiding] = useState(null);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    ownerApi.listPayments(school._id).then((r) => setData(r.data.data)).catch((e) => setErr(msgOf(e, "Could not load payments")));
    ownerApi.getSubscription(school._id).then((r) => setSub(r.data.data)).catch(() => {});
  }, [school._id]);
  useEffect(load, [load]);

  const doVoid = async () => {
    try {
      await ownerApi.voidPayment(school._id, voiding._id, reason);
      setVoiding(null); setReason(""); load();
    } catch (e) { setErr(msgOf(e, "Could not void the payment")); }
  };

  return (
    <>
      <ValidityCard schoolId={school._id} onChanged={() => { load(); onValidityChanged?.(); }} />
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
          <Box sx={{ flexGrow: 1 }}>
            <Typography fontWeight={700}>Payments</Typography>
            {data && <Typography variant="caption" color="text.secondary">{data.totals.count} received · total {inr(data.totals.paid)}{data.totals.lastPaymentDate ? ` · last on ${dateText(data.totals.lastPaymentDate)}` : ""}</Typography>}
          </Box>
          <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Record payment</Button>
        </Stack>
        {err && <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setErr("")}>{err}</Alert>}
        {!data ? <LinearProgress /> : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow><TableCell>Date</TableCell><TableCell>Receipt</TableCell><TableCell sx={{ display: { xs: "none", sm: "table-cell" } }}>Mode</TableCell><TableCell align="right">Amount</TableCell><TableCell /></TableRow>
              </TableHead>
              <TableBody>
                {data.payments.map((p) => (
                  <TableRow key={p._id} sx={p.voided ? { opacity: 0.55 } : undefined}>
                    <TableCell>{dateText(p.date)}</TableCell>
                    <TableCell>
                      {p.receiptNo}
                      {p.voided && <Chip size="small" color="error" label="Void" sx={{ ml: 1 }} />}
                      <Typography variant="caption" color="text.secondary" display={{ xs: "block", sm: "none" }} sx={{ textTransform: "uppercase" }}>{p.mode}{p.reference ? ` · ${p.reference}` : ""}</Typography>
                      {p.note && <Typography variant="caption" color="text.secondary" display="block">{p.note}</Typography>}
                    </TableCell>
                    <TableCell sx={{ textTransform: "uppercase", display: { xs: "none", sm: "table-cell" } }}>{p.mode}{p.reference ? ` · ${p.reference}` : ""}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, textDecoration: p.voided ? "line-through" : "none" }}>{inr(p.amount)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <Button size="small" startIcon={<ReceiptLongOutlinedIcon />} sx={{ minWidth: 0 }} onClick={() => downloadReceipt({ brandName: brand.productName, school, payment: p })}>Receipt</Button>
                      {!p.voided && <Button size="small" color="error" onClick={() => setVoiding(p)}>Void</Button>}
                    </TableCell>
                  </TableRow>
                ))}
                {data.payments.length === 0 && (
                  <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">No payments recorded yet.</Typography></TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>
      {adding && <PaymentDialog school={school} sub={sub} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); onValidityChanged?.(); }} />}
      <Dialog open={!!voiding} onClose={() => setVoiding(null)} fullWidth maxWidth="xs">
        <DialogTitle>Void {voiding?.receiptNo}?</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>The entry stays in the list marked VOID and is not counted in totals. It cannot be undone.</Alert>
          <TextField size="small" fullWidth autoFocus label="Reason *" value={reason} onChange={(e) => setReason(e.target.value)} inputProps={{ maxLength: 200 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setVoiding(null)}>Cancel</Button>
          <Button color="error" variant="contained" disabled={reason.trim().length < 3} onClick={doVoid}>Void payment</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
