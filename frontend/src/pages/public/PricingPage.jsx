import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Alert, Box, Button, CircularProgress, Container, MenuItem, Stack, TextField, Typography, useTheme,
} from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import { appleTokens, cardSx } from "../../themes/appleTokens";
import publicApi from "../../api/publicApi";
import { CONTACT, PLANS, STUDENT_RANGES } from "./pricingContent";

const EMPTY = {
  schoolName: "", contactName: "", phone: "", email: "", city: "",
  studentRange: "", plan: "", message: "", companyWebsite: "", // companyWebsite = hidden trap for bots
};

const whatsappLink = (text) => `https://wa.me/${CONTACT.phoneDigits}?text=${encodeURIComponent(text)}`;

const PlanCard = ({ plan, t, onChoose }) => (
  <Box
    sx={{
      ...cardSx(t),
      p: 3,
      display: "flex",
      flexDirection: "column",
      gap: 2,
      ...(plan.highlight && { outline: `2px solid ${t.brand}` }),
    }}
  >
    <Box>
      {plan.highlight && (
        <Typography component="span" sx={{ fontSize: "0.68rem", fontWeight: 800, color: t.brand, bgcolor: t.brandSoft, px: 1, py: 0.25, borderRadius: 99, letterSpacing: "0.04em" }}>
          MOST CHOSEN
        </Typography>
      )}
      <Typography sx={{ fontSize: "1.35rem", fontWeight: 800, mt: plan.highlight ? 1 : 0, color: t.ink }}>{plan.name}</Typography>
      <Typography sx={{ fontSize: "0.85rem", color: t.mute }}>{plan.tagline}</Typography>
    </Box>
    <Typography sx={{ fontSize: plan.price ? "1.5rem" : "1.1rem", fontWeight: 700, color: t.ink }}>
      {plan.price || "Contact us for price"}
    </Typography>
    <Stack spacing={1.1} sx={{ flex: 1 }}>
      {plan.features.map((f) => (
        <Stack key={f} direction="row" spacing={1} alignItems="flex-start">
          <CheckRoundedIcon sx={{ fontSize: 18, color: "#34C759", mt: "2px" }} />
          <Typography sx={{ fontSize: "0.9rem", color: t.ink }}>{f}</Typography>
        </Stack>
      ))}
    </Stack>
    <Button variant={plan.highlight ? "contained" : "outlined"} onClick={() => onChoose(plan.id)} sx={{ borderRadius: 99, py: 1.1, textTransform: "none", fontWeight: 700 }}>
      Request a demo
    </Button>
  </Box>
);

const PricingPage = () => {
  const isDark = useTheme().palette.mode === "dark";
  const t = appleTokens(isDark);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const choosePlan = (id) => {
    setForm((f) => ({ ...f, plan: id }));
    document.getElementById("demo")?.scrollIntoView({ behavior: "smooth" });
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await publicApi.requestDemo(form);
      setSent(true);
    } catch (err) {
      setError(err.response?.data?.message || "Could not send your request. Please try again or call us.");
    } finally {
      setBusy(false);
    }
  };

  const waText = `Hello, I would like a demo of the AKSOFTECH School Management Software${form.schoolName ? ` for ${form.schoolName}` : ""}.`;

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: t.page }}>
      <Box component="header" sx={{ bgcolor: t.card, boxShadow: t.shadow }}>
        <Container maxWidth="lg" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", py: 1.25 }}>
          <Box component="img" src={isDark ? "/ak-logo-full-white.webp" : "/ak-logo-full.webp"} alt="AKSOFTECH" sx={{ height: 34 }} />
          <Button component={RouterLink} to="/login" size="small" sx={{ textTransform: "none", fontWeight: 700 }}>
            Sign in
          </Button>
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ py: { xs: 4, md: 7 } }}>
        <Box sx={{ textAlign: "center", maxWidth: 680, mx: "auto", mb: { xs: 4, md: 6 } }}>
          <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: "1.9rem", md: "2.6rem" }, letterSpacing: "-0.03em", lineHeight: 1.15, color: t.ink }}>
            Plans for every school
          </Typography>
          <Typography sx={{ mt: 1.5, color: t.mute, fontSize: { xs: "0.95rem", md: "1.05rem" } }}>
            AKSOFTECH School Management Software. Pick a plan, ask for a free demo and we will set it up for your school.
          </Typography>
        </Box>

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" }, gap: 2.5, mb: { xs: 5, md: 8 } }}>
          {PLANS.map((p) => <PlanCard key={p.id} plan={p} t={t} onChoose={choosePlan} />)}
        </Box>

        <Box id="demo" sx={{ ...cardSx(t), maxWidth: 720, mx: "auto", p: { xs: 2.5, md: 4 } }}>
          {sent ? (
            <Stack spacing={2} alignItems="center" sx={{ textAlign: "center", py: 2 }}>
              <Box sx={{ width: 56, height: 56, borderRadius: "17px", bgcolor: "#34C759", color: "#fff", display: "grid", placeItems: "center" }}>
                <CheckRoundedIcon fontSize="large" />
              </Box>
              <Typography sx={{ fontWeight: 800, fontSize: "1.4rem", color: t.ink }}>Thank you!</Typography>
              <Typography sx={{ color: t.mute }}>We have your request and will contact you soon. For a quicker reply, message us now.</Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ width: { xs: "100%", sm: "auto" } }}>
                <Button variant="contained" startIcon={<WhatsAppIcon />} href={whatsappLink(waText)} target="_blank" rel="noopener noreferrer" sx={{ borderRadius: 99, textTransform: "none", fontWeight: 700, bgcolor: "#25D366", "&:hover": { bgcolor: "#1EB957" } }}>
                  Chat on WhatsApp
                </Button>
                <Button variant="outlined" startIcon={<PhoneOutlinedIcon />} href={`tel:+${CONTACT.phoneDigits}`} sx={{ borderRadius: 99, textTransform: "none", fontWeight: 700 }}>
                  Call {CONTACT.phone}
                </Button>
              </Stack>
            </Stack>
          ) : (
            <Box component="form" onSubmit={submit} noValidate>
              <Typography component="h2" sx={{ fontWeight: 800, fontSize: "1.5rem", color: t.ink }}>Request a free demo</Typography>
              <Typography sx={{ color: t.mute, mb: 2.5, fontSize: "0.92rem" }}>Tell us about your school. We will call you to arrange a demo.</Typography>

              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                <TextField label="School name" value={form.schoolName} onChange={set("schoolName")} required inputProps={{ maxLength: 120 }} sx={{ gridColumn: { sm: "1 / -1" } }} />
                <TextField label="Your name" value={form.contactName} onChange={set("contactName")} required inputProps={{ maxLength: 80 }} />
                <TextField label="Phone" value={form.phone} onChange={set("phone")} required type="tel" inputProps={{ maxLength: 20, inputMode: "tel" }} />
                <TextField label="Email (optional)" value={form.email} onChange={set("email")} type="email" inputProps={{ maxLength: 120 }} />
                <TextField label="City" value={form.city} onChange={set("city")} inputProps={{ maxLength: 80 }} />
                <TextField select label="Number of students" value={form.studentRange} onChange={set("studentRange")}>
                  <MenuItem value="">Not sure</MenuItem>
                  {STUDENT_RANGES.map((r) => <MenuItem key={r.value} value={r.value}>{r.label}</MenuItem>)}
                </TextField>
                <TextField select label="Plan you are interested in" value={form.plan} onChange={set("plan")}>
                  <MenuItem value="">Not selected</MenuItem>
                  {PLANS.map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                  <MenuItem value="not-sure">Not sure yet</MenuItem>
                </TextField>
                <TextField label="Message (optional)" value={form.message} onChange={set("message")} multiline minRows={3} inputProps={{ maxLength: 1000 }} sx={{ gridColumn: { sm: "1 / -1" } }} />
                {/* Hidden from people; bots fill it in. */}
                <Box aria-hidden="true" sx={{ position: "absolute", left: "-9999px", height: 0, overflow: "hidden" }}>
                  <input tabIndex={-1} autoComplete="off" name="companyWebsite" value={form.companyWebsite} onChange={set("companyWebsite")} />
                </Box>
              </Box>

              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mt: 3 }}>
                <Button type="submit" variant="contained" disabled={busy} startIcon={busy ? <CircularProgress size={16} color="inherit" /> : null} sx={{ borderRadius: 99, py: 1.2, px: 4, textTransform: "none", fontWeight: 700, flex: { sm: 1 } }}>
                  {busy ? "Sending..." : "Request demo"}
                </Button>
                <Button variant="outlined" startIcon={<WhatsAppIcon />} href={whatsappLink(waText)} target="_blank" rel="noopener noreferrer" sx={{ borderRadius: 99, py: 1.2, textTransform: "none", fontWeight: 700 }}>
                  WhatsApp us
                </Button>
              </Stack>
            </Box>
          )}
        </Box>
      </Container>

      <Box component="footer" sx={{ textAlign: "center", py: 3, color: t.mute, fontSize: "0.78rem" }}>
        Powered by <b style={{ color: t.ink }}>AKSOFTECH</b> - Software Solutions · {CONTACT.email} · {CONTACT.phone}
      </Box>
    </Box>
  );
};

export default PricingPage;
