import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, CircularProgress, Container, MenuItem, Stack, TextField, Typography, useTheme,
} from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import QuizOutlinedIcon from "@mui/icons-material/QuizOutlined";
import AssessmentOutlinedIcon from "@mui/icons-material/AssessmentOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import PhoneIphoneOutlinedIcon from "@mui/icons-material/PhoneIphoneOutlined";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import { appleTokens, cardSx } from "../../themes/appleTokens";
import publicApi from "../../api/publicApi";
import { CONTACT, FAQ, FEATURE_GRID, PLAN, STEPS, STUDENT_RANGES } from "./pricingContent";

const EMPTY = {
  schoolName: "", contactName: "", phone: "", email: "", city: "",
  studentRange: "", plan: "", message: "", companyWebsite: "", // companyWebsite = hidden trap for bots
};

const whatsappLink = (text) => `https://wa.me/${CONTACT.phoneDigits}?text=${encodeURIComponent(text)}`;

const ICONS = {
  attendance: [FactCheckOutlinedIcon, "#0A84FF"],
  exams: [QuizOutlinedIcon, "#AF52DE"],
  reports: [AssessmentOutlinedIcon, "#FF9F0A"],
  students: [GroupsOutlinedIcon, "#34C759"],
  management: [VisibilityOutlinedIcon, "#5E5CE6"],
  phone: [PhoneIphoneOutlinedIcon, "#FF453A"],
};

const PlanCard = ({ t, onChoose }) => (
  <Box sx={{ ...cardSx(t), p: { xs: 2.5, md: 4 }, maxWidth: 820, mx: "auto", outline: `2px solid ${t.brand}` }}>
    <Typography sx={{ fontSize: "1.6rem", fontWeight: 800, color: t.ink }}>{PLAN.name}</Typography>
    <Typography sx={{ fontSize: "0.92rem", color: t.mute, mb: 2.5 }}>{PLAN.tagline}</Typography>

    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" }, gap: 1.5, mb: 3 }}>
      {PLAN.prices.map((p) => (
        <Box key={p.label} sx={{ bgcolor: t.brandSoft, borderRadius: "18px", p: 2 }}>
          <Typography sx={{ fontSize: "0.75rem", fontWeight: 700, color: t.mute, textTransform: "uppercase", letterSpacing: "0.04em" }}>{p.label}</Typography>
          <Typography sx={{ fontSize: "1.9rem", fontWeight: 800, color: t.brand, lineHeight: 1.2 }}>{p.amount}</Typography>
          <Typography sx={{ fontSize: "0.82rem", color: t.mute }}>{p.note}</Typography>
        </Box>
      ))}
    </Box>

    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.1, mb: 3 }}>
      {PLAN.features.map((f) => (
        <Stack key={f} direction="row" spacing={1} alignItems="flex-start">
          <CheckRoundedIcon sx={{ fontSize: 18, color: "#34C759", mt: "2px" }} />
          <Typography sx={{ fontSize: "0.9rem", color: t.ink }}>{f}</Typography>
        </Stack>
      ))}
    </Box>

    <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
      <Button variant="contained" onClick={onChoose} sx={{ borderRadius: 99, py: 1.2, px: 4, textTransform: "none", fontWeight: 700 }}>
        Request a demo
      </Button>
      <Button variant="outlined" startIcon={<WhatsAppIcon />} href={whatsappLink("Hello, I would like to know more about AKSOFTECH School Suite.")} target="_blank" rel="noopener noreferrer" sx={{ borderRadius: 99, py: 1.2, textTransform: "none", fontWeight: 700 }}>
        WhatsApp
      </Button>
      <Button variant="outlined" startIcon={<PhoneOutlinedIcon />} href={`tel:+${CONTACT.phoneDigits}`} sx={{ borderRadius: 99, py: 1.2, textTransform: "none", fontWeight: 700 }}>
        Call
      </Button>
      <Button variant="outlined" startIcon={<EmailOutlinedIcon />} href={`mailto:${CONTACT.email}?subject=${encodeURIComponent("AKSOFTECH School Suite")}`} sx={{ borderRadius: 99, py: 1.2, textTransform: "none", fontWeight: 700 }}>
        Email
      </Button>
    </Stack>
  </Box>
);

const SectionTitle = ({ t, children }) => (
  <Typography component="h2" sx={{ textAlign: "center", fontWeight: 800, fontSize: { xs: "1.5rem", md: "1.9rem" }, letterSpacing: "-0.02em", color: t.ink, mb: 3 }}>
    {children}
  </Typography>
);

const PricingPage = () => {
  // "Book a Demo" on the login page opens /pricing#demo: scroll to the form once the page is drawn.
  useEffect(() => {
    if (window.location.hash !== "#demo") return undefined;
    const timer = setTimeout(() => document.getElementById("demo")?.scrollIntoView({ behavior: "smooth" }), 300);
    return () => clearTimeout(timer);
  }, []);
  const isDark = useTheme().palette.mode === "dark";
  const t = appleTokens(isDark);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const goToDemo = () => {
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
            One simple plan for your school
          </Typography>
          <Typography sx={{ mt: 1.5, color: t.mute, fontSize: { xs: "0.95rem", md: "1.05rem" } }}>
            AKSOFTECH School Management Software. Pay per student. Ask for a free demo and we will set it up for your school.
          </Typography>
        </Box>

        <Box sx={{ mb: { xs: 5, md: 8 } }}>
          <PlanCard t={t} onChoose={goToDemo} />
        </Box>

        <Box sx={{ mb: { xs: 5, md: 8 } }}>
          <SectionTitle t={t}>What you get</SectionTitle>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "repeat(3, 1fr)" }, gap: 2 }}>
            {FEATURE_GRID.map((f) => {
              const [Icon, color] = ICONS[f.icon];
              return (
                <Box key={f.title} sx={{ ...cardSx(t), p: 2.5 }}>
                  <Box sx={{ width: 44, height: 44, borderRadius: "13px", bgcolor: color, color: "#fff", display: "grid", placeItems: "center", mb: 1.5 }}>
                    <Icon />
                  </Box>
                  <Typography sx={{ fontWeight: 700, color: t.ink }}>{f.title}</Typography>
                  <Typography sx={{ fontSize: "0.88rem", color: t.mute }}>{f.text}</Typography>
                </Box>
              );
            })}
          </Box>
        </Box>

        <Box sx={{ mb: { xs: 5, md: 8 } }}>
          <SectionTitle t={t}>How it works</SectionTitle>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" }, gap: 2 }}>
            {STEPS.map((st, i) => (
              <Box key={st.title} sx={{ ...cardSx(t), p: 2.5, display: "flex", gap: 2, alignItems: "flex-start" }}>
                <Box sx={{ minWidth: 36, height: 36, borderRadius: "50%", bgcolor: t.brand, color: "#fff", display: "grid", placeItems: "center", fontWeight: 800 }}>{i + 1}</Box>
                <Box>
                  <Typography sx={{ fontWeight: 700, color: t.ink }}>{st.title}</Typography>
                  <Typography sx={{ fontSize: "0.88rem", color: t.mute }}>{st.text}</Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        <Box sx={{ mb: { xs: 5, md: 8 }, maxWidth: 820, mx: "auto" }}>
          <SectionTitle t={t}>Questions</SectionTitle>
          {FAQ.map((f) => (
            <Accordion key={f.q} disableGutters elevation={0} sx={{ ...cardSx(t), mb: 1.25, "&:before": { display: "none" } }}>
              <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}>
                <Typography sx={{ fontWeight: 700, color: t.ink }}>{f.q}</Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Typography sx={{ color: t.mute, fontSize: "0.92rem" }}>{f.a}</Typography>
              </AccordionDetails>
            </Accordion>
          ))}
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
