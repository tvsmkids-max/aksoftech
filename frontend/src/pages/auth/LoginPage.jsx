import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";
import {
  Box,
  Typography,
  TextField,
  Button,
  InputAdornment,
  IconButton,
  Alert,
  CircularProgress,
  Stack,
  FormControl,
  Select,
  MenuItem,
  useMediaQuery,
} from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CheckIcon from "@mui/icons-material/Check";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";
import MailOutlineIcon from "@mui/icons-material/MailOutline";
import CallOutlinedIcon from "@mui/icons-material/CallOutlined";
import SchoolOutlinedIcon from "@mui/icons-material/SchoolOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import BarChartOutlinedIcon from "@mui/icons-material/BarChartOutlined";
import { useSnackbar } from "notistack";
import useAuth from "../../hooks/useAuth";
import authApi from "../../api/authApi";
import ownerApi, { ownerToken } from "../../api/ownerApi";
import { isOwnerCode } from "../../utils/ownerOrg";
import usePlatformBrand from "../../hooks/usePlatformBrand";
import { canOpenPath } from "../../utils/routeAccess";

// The login page belongs to the software (AKSoftech), not to any school.
// School details are shown only after sign-in.
const DEFAULT_SCHOOL_CODE = (
  import.meta.env.VITE_DEFAULT_SCHOOL_CODE || "TVSM"
).toUpperCase();
const CODE_KEY = "sams_school_code";
const readCode = () => {
  try {
    return localStorage.getItem(CODE_KEY) || DEFAULT_SCHOOL_CODE;
  } catch {
    return DEFAULT_SCHOOL_CODE;
  }
};
const CODE_RE = /^[A-Z0-9]{2,12}$/;
// ?school=CODE pre-fills the code (used by old owner links and expired owner sessions).
const codeFromQuery = (params) => {
  const raw = (params.get("school") || "").trim().toUpperCase();
  return CODE_RE.test(raw) ? raw : "";
};

// ── Flat design tokens (match the reference) ──
const PURPLE = "#654EA3";
const GREEN = "#2E8B57";
const ICON = "#555555";

// Phone sizes scale with the screen height so the page always fits without scrolling.
const EMBLEM = "clamp(96px, 16dvh, 170px)";
const FIELD_H = "clamp(44px, 6dvh, 52px)";
const CARD_GAP = "clamp(10px, 2dvh, 18px)";
const CARD_PY = "clamp(16px, 3.4dvh, 36px)";
const FIELD_GAP = "clamp(10px, 2dvh, 20px)";
const HEAD_GAP = "clamp(14px, 2.6dvh, 24px)";
const BTN_GAP = "clamp(8px, 1.8dvh, 16px)";
// How far the card's lower-right circle hangs below the card (≈ 15% of the card width).
const CIRCLE_OVERHANG = "calc(min(90vw, 420px) * 0.15)";

const labelSx = {
  display: "block",
  fontSize: 12,
  fontWeight: 600,
  color: "#111827",
  mb: "6px",
  lineHeight: "18px",
};

const fieldSx = {
  "& .MuiOutlinedInput-root": {
    height: "var(--field-h, 44px)",
    borderRadius: "8px",
    bgcolor: "#FFFFFF",
    px: "14px",
    fontSize: 14,
    color: "#374151",
    "& fieldset": { borderColor: "#C7CCD1", borderWidth: 1 },
    "&:hover fieldset": { borderColor: "#C7CCD1" },
    "&.Mui-focused fieldset": { borderColor: PURPLE, borderWidth: 1 },
  },
  "& .MuiInputBase-input": {
    p: 0,
    height: "100%",
    fontSize: 14,
    "&::placeholder": { color: "#6B7280", opacity: 1 },
  },
  "& .MuiFormHelperText-root": {
    m: "6px 0 0",
    fontSize: 12,
    lineHeight: "16px",
  },
  "& .MuiSvgIcon-root": { fontSize: 16, color: ICON },
};

const selectSx = {
  height: "var(--field-h, 44px)",
  borderRadius: "8px",
  bgcolor: "#FFFFFF",
  pl: "14px",
  color: "#374151",
  "& fieldset": { borderColor: "#C7CCD1", borderWidth: 1 },
  "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "#C7CCD1" },
  "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
    borderColor: PURPLE,
    borderWidth: 1,
  },
  "&.Mui-disabled": { bgcolor: "#FFFFFF" },
  "& .MuiSelect-select": {
    height: "100% !important",
    boxSizing: "border-box",
    p: "0 28px 0 0 !important",
    display: "flex",
    alignItems: "center",
    fontSize: 14,
  },
  "& .MuiSelect-icon": { fontSize: 16, color: ICON, right: 14 },
};

const BouncingDots = () => (
  <Box
    aria-hidden
    sx={{
      display: "flex",
      gap: "4px",
      height: 6,
      alignItems: "center",
      "@keyframes dotBounce": {
        "0%,80%,100%": { transform: "translateY(0)" },
        "40%": { transform: "translateY(-3px)" },
      },
    }}
  >
    {[0, 1, 2].map((i) => (
      <Box
        key={i}
        component="span"
        sx={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          bgcolor: "#FFFFFF",
          animation: "dotBounce 1s infinite ease-in-out",
          animationDelay: `${i * 0.15}s`,
        }}
      />
    ))}
  </Box>
);

const HelpBlock = ({ sx }) => (
  <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: "12px", ...sx }}>
    <LockOutlinedIcon sx={{ fontSize: 16, color: "#654EA3", flexShrink: 0 }} />
    <Box sx={{ textAlign: "center" }}>
      <Typography
        sx={{
          fontSize: 12,
          fontWeight: 700,
          color: "#111827",
          lineHeight: 1.25,
        }}
      >
        Need help signing in?
      </Typography>
      <Typography
        sx={{ fontSize: 12, color: "#4B5563", mt: "2px", lineHeight: 1.3 }}
      >
        Contact the school for account details.
      </Typography>
    </Box>
  </Stack>
);

const footerLink = {
  color: "inherit",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
};

const FooterBar = ({ compact }) => (
  <Box
    component="footer"
    sx={{
      position: "relative",
      zIndex: 1,
      flexShrink: 0,
      width: "100%",
      boxSizing: "border-box",
      bgcolor: "#F8F9FA",
      borderTop: "1px solid #D1D5DB",
      py: compact ? "10px" : "12px",
      px: "16px",
      textAlign: "center",
      color: "#6B7280",
    }}
  >
    {compact && (
      <Typography sx={{ fontSize: 11.5, color: "#6B7280", lineHeight: 1.3 }}>
        Powered by AKSOFTECH - Software Solutions
        <Box component="a" href="/pricing" sx={{ display: "block", mt: "3px", color: "#654EA3", fontWeight: 700, fontSize: 12 }}>
          Pricing &amp; Demo
        </Box>
      </Typography>
    )}

    {!compact && (
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", lg: "row" },
          alignItems: "center",
          justifyContent: "space-between",
          columnGap: "28px",
          rowGap: "6px",
          px: "24px",
          fontSize: 12.5,
          textAlign: { xs: "center", lg: "left" },
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", columnGap: "22px", rowGap: "4px" }}>
          <Typography sx={{ fontSize: 12.5, color: "#111827", fontWeight: 600, lineHeight: 1.3 }}>
            Powered by AKSOFTECH — Software Solutions
          </Typography>
          <Box component="a" href="mailto:01abhishekwani@gmail.com" sx={footerLink}>
            <MailOutlineIcon sx={{ fontSize: 15 }} /> 01abhishekwani@gmail.com
          </Box>
          <Box component="a" href="tel:+918827587252" sx={footerLink}>
            <CallOutlinedIcon sx={{ fontSize: 15 }} /> +91 8827587252
          </Box>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", columnGap: "12px", rowGap: "4px", color: "#6B7280" }}>
          <span>© {new Date().getFullYear()} AKSOFTECH. All rights reserved.</span>
          <span aria-hidden="true" style={{ color: "#D1D5DB" }}>|</span>
          <span>Privacy Policy</span>
          <span aria-hidden="true" style={{ color: "#D1D5DB" }}>|</span>
          <span>Terms</span>
          <span aria-hidden="true" style={{ color: "#D1D5DB" }}>|</span>
          <Box component="a" href="/pricing" sx={{ color: "inherit", textDecoration: "none", "&:hover": { color: "#654EA3" } }}>
            Pricing &amp; Demo
          </Box>
        </Box>
      </Box>
    )}
  </Box>
);


// A flat purple circle. `sx` positions it; it never blocks clicks.
const Circle = ({ sx }) => (
  <Box
    aria-hidden
    sx={{
      position: "absolute",
      borderRadius: "50%",
      bgcolor: PURPLE,
      pointerEvents: "none",
      zIndex: 0,
      ...sx,
    }}
  />
);

// What the software does - shown on the desktop brand panel.
const FEATURE_CARDS = [
  [SchoolOutlinedIcon, "Academics & Exams", "Marks, results & result cards"],
  [PeopleAltOutlinedIcon, "Student Information", "Profiles, classes & records"],
  [EventAvailableOutlinedIcon, "Attendance & Classes", "Daily marking & class lists"],
  [BarChartOutlinedIcon, "Reports & Analytics", "Daily & monthly reports"],
];
const HIGHLIGHTS = ["100% Cloud-Based", "Secure SSL Encryption", "Role-Based Access", "Multi-Device"];
const GOLD = "#F1D9A6";

const Ring = ({ sx }) => (
  <Box
    aria-hidden="true"
    sx={{ position: "absolute", borderRadius: "50%", border: "1px solid rgba(255,255,255,0.10)", pointerEvents: "none", ...sx }}
  />
);

const BrandPanel = ({ logoSrc, logoAlt }) => (
  <Box
    sx={{
      width: { xs: "45%", md: "48%", lg: "50%" },
      flex: "0 0 auto",
      position: "relative",
      background:
        "radial-gradient(circle at 85% 8%, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0) 42%), linear-gradient(160deg, #54419A 0%, #46338A 45%, #3A2877 100%)",
      color: "#FFFFFF",
      display: "flex",
      flexDirection: "column",
      height: "100%",
      overflow: "hidden",
      boxSizing: "border-box",
    }}
  >
    <Ring sx={{ width: 520, height: 520, top: -190, right: -170 }} />
    <Ring sx={{ width: 380, height: 380, bottom: -150, left: -120 }} />

    <Box
      sx={{
        position: "relative",
        zIndex: 1,
        flex: 1,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        px: "32px",
        py: "8px",
        textAlign: "center",
      }}
    >
      <Box
        component="img"
        src={logoSrc}
        alt={logoAlt}
        fetchPriority="high"
        sx={{ width: "100%", maxWidth: 300, maxHeight: "25dvh", height: "auto", objectFit: "contain" }}
      />
      <Typography
        component="h2"
        sx={{ mt: "clamp(8px, 2dvh, 22px)", fontSize: "clamp(24px, 2.4vw, 36px)", fontWeight: 800, lineHeight: 1.2, letterSpacing: "-0.01em" }}
      >
        School Management Software
      </Typography>
      <Typography
        sx={{ mt: "6px", fontSize: "clamp(14px, 1.3vw, 18px)", fontWeight: 400, color: "rgba(255,255,255,0.88)", lineHeight: 1.35 }}
      >
        The all-in-one cloud platform for modern schools
      </Typography>

      <Box
        sx={{
          mt: "clamp(12px, 3dvh, 30px)",
          display: { xs: "none", md: "grid" },
          gridTemplateColumns: "1fr 1fr",
          gap: "14px",
          width: "100%",
          maxWidth: 520,
        }}
      >
        {FEATURE_CARDS.map(([Icon, title, text]) => (
          <Box
            key={title}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              p: "12px 14px",
              textAlign: "left",
              borderRadius: "14px",
              border: "1px solid rgba(255,255,255,0.18)",
              bgcolor: "rgba(255,255,255,0.08)",
            }}
          >
            <Box sx={{ width: 40, height: 40, flexShrink: 0, borderRadius: "11px", bgcolor: "rgba(255,255,255,0.14)", color: GOLD, display: "grid", placeItems: "center" }}>
              <Icon sx={{ fontSize: 22 }} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: 14.5, fontWeight: 700, lineHeight: 1.25 }}>{title}</Typography>
              <Typography sx={{ fontSize: 12.5, color: "rgba(255,255,255,0.78)", lineHeight: 1.35 }}>{text}</Typography>
            </Box>
          </Box>
        ))}
      </Box>

      <Box
        sx={{
          mt: "clamp(10px, 2.4dvh, 24px)",
          display: { xs: "none", md: "flex" },
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: "16px",
          rowGap: "6px",
          fontSize: 13,
          color: "rgba(255,255,255,0.9)",
        }}
      >
        {HIGHLIGHTS.map((t) => (
          <Box key={t} sx={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <CheckIcon sx={{ fontSize: 15, color: "#8EE0B0" }} /> {t}
          </Box>
        ))}
      </Box>

      <Box
        component="a"
        href="/pricing"
        sx={{
          mt: "clamp(12px, 3dvh, 28px)",
          display: "inline-flex",
          alignItems: "center",
          gap: "10px",
          px: { xs: "18px", md: "28px" },
          py: "11px",
          textAlign: "center",
          borderRadius: "999px",
          bgcolor: "#FFFFFF",
          border: "2px solid #E2B765",
          color: "#3A2877",
          fontSize: 15,
          fontWeight: 700,
          textDecoration: "none",
          boxShadow: "0 8px 22px rgba(0,0,0,0.22)",
          "&:hover": { bgcolor: "#F7F2FF" },
        }}
      >
        Explore Pricing &amp; Schedule Demo
        <ArrowForwardIcon sx={{ fontSize: 18, color: "#E08A1E" }} />
      </Box>
    </Box>
  </Box>
);

const LOGO_KEY = "sams_brand_logo";
const readSavedLogo = () => {
  try {
    return localStorage.getItem(LOGO_KEY) || null;
  } catch {
    return null;
  }
};
const saveLogo = (logo) => {
  try {
    if (logo) localStorage.setItem(LOGO_KEY, logo);
    else localStorage.removeItem(LOGO_KEY);
  } catch {
    /* storage unavailable - the logo just loads normally next time */
  }
};

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { enqueueSnackbar } = useSnackbar();
  // Phones (< 768px) and larger screens get their own layout; the form itself is shared.
  const isMobile = useMediaQuery("(max-width:767px)");
  const { login, isAuthenticated, isLoading, error, clearError, user } =
    useAuth();

  const { brand, loading: brandLoading } = usePlatformBrand();
  // Uploaded by the owner in Owner > Platform. The last one seen is remembered so the logo paints at once
  // (the brand request can be slow on a cold server); the built-in AK logo is the fallback.
  const customLogo = brandLoading ? readSavedLogo() : brand.logo;
  useEffect(() => {
    if (!brandLoading) saveLogo(brand.logo);
  }, [brandLoading, brand.logo]);
  const [loginOptions, setLoginOptions] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [initialCode] = useState(
    () => codeFromQuery(searchParams) || readCode(),
  );
  const [codeInput, setCodeInput] = useState(initialCode);
  const [schoolCode, setSchoolCode] = useState(initialCode); // the code the lists below belong to
  const [codeError, setCodeError] = useState("");

  const [selectedUserId, setSelectedUserId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [pinDigits, setPinDigits] = useState(["", "", "", "", ""]);
  const pinRefs = useRef([]);

  // Apply the typed school code shortly after typing stops.
  useEffect(() => {
    const code = codeInput.trim().toUpperCase();
    if (!CODE_RE.test(code) || code === schoolCode) return undefined;
    const t = setTimeout(() => setSchoolCode(code), 500);
    return () => clearTimeout(t);
  }, [codeInput, schoolCode]);

  useEffect(() => {
    let cancelled = false;

    const fetchOptions = async () => {
      if (!schoolCode) {
        setLoginOptions([]);
        setSelectedUserId("");
        setLoadingOptions(false);
        return;
      }
      setLoadingOptions(true);
      setCodeError("");

      try {
        // AKSOFTECH is the platform owner, not a school: it lists owner accounts.
        const ownerCode = isOwnerCode(schoolCode);
        const res = ownerCode
          ? await ownerApi.loginOptions(schoolCode)
          : await authApi.getLoginOptions(schoolCode);

        if (!cancelled) {
          const options = ownerCode
            ? (res.data?.data || []).map((o) => ({
                _id: o.username,
                username: o.username,
                role: "owner",
                displayName: `${o.name} (${o.username})`,
              }))
            : res.data?.data || [];
          setLoginOptions(options);
          setSelectedUserId(options.length > 0 ? options[0]._id : "");
          if (!ownerCode) {
            // The owner code is never remembered: the next visit starts on the school.
            try {
              localStorage.setItem(CODE_KEY, schoolCode);
            } catch {
              /* ignore */
            }
          }
          setLoadingOptions(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadingOptions(false);
          setLoginOptions([]);
          setSelectedUserId("");
          if (err.response?.status === 404 || err.response?.status === 403) {
            setCodeError(
              err.response?.data?.message || "School code not recognised",
            );
          } else {
            enqueueSnackbar("Failed to load login accounts", {
              variant: "error",
            });
          }
        }
      }
    };

    fetchOptions();

    return () => {
      cancelled = true;
    };
  }, [enqueueSnackbar, schoolCode]);

  useEffect(() => {
    const reason = searchParams.get("reason");
    if (!reason) return;

    const messages = {
      idle: { text: "⏰ Logged out due to inactivity.", variant: "warning" },
      "session-expired": {
        text: "🔒 Session expired. Please log in again.",
        variant: "warning",
      },
      "logged-out": { text: "✅ Logged out successfully.", variant: "info" },
      unauthorized: {
        text: "🚫 Please log in to access that page.",
        variant: "info",
      },
    };

    if (messages[reason]) {
      enqueueSnackbar(messages[reason].text, {
        variant: messages[reason].variant,
        autoHideDuration: 5000,
        anchorOrigin: { vertical: "top", horizontal: "center" },
      });

      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [searchParams, enqueueSnackbar]);

  useEffect(() => {
    if (isAuthenticated && user) {
      const from = location.state?.from?.pathname;
      const defaultRoute =
        user.role === "admin" ? "/dashboard" : "/teacher/dashboard";

      let targetRoute = defaultRoute;

      // Only go back to the saved page if this account may open it (e.g. an admin
      // page left open before logging out must not greet a teacher).
      if (from && canOpenPath(user.role, from)) {
        targetRoute = from;
      }

      navigate(targetRoute, { replace: true });
    }
  }, [isAuthenticated, user, navigate, location.state]);

  useEffect(() => () => clearError(), [clearError]);

  const selectedUserObj = loginOptions.find((o) => o._id === selectedUserId);
  const isOwnerLogin = selectedUserObj?.role === "owner";
  const isAdminLogin = selectedUserObj?.role === "admin";
  const isClassLogin = selectedUserObj?.role === "class";
  const usesPassword = isAdminLogin || isOwnerLogin;
  const classPin = pinDigits.join("");

  const handleAccountChange = (event) => {
    setSelectedUserId(event.target.value);
    setPassword("");
    setPinDigits(["", "", "", "", ""]);
  };

  const handlePinChange = (index, value) => {
    const digit = value.replace(/\D/g, "").slice(-1);
    const next = [...pinDigits];
    next[index] = digit;
    setPinDigits(next);

    if (digit && index < 4) {
      pinRefs.current[index + 1]?.focus();
    }
  };

  const handlePinKeyDown = (index, e) => {
    if (e.key === "Backspace" && !pinDigits[index] && index > 0) {
      pinRefs.current[index - 1]?.focus();
    }
  };

  const handlePinPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 5);

    if (!pasted) return;

    const next = ["", "", "", "", ""];
    pasted.split("").forEach((ch, idx) => {
      next[idx] = ch;
    });

    setPinDigits(next);

    const focusIndex = Math.min(pasted.length, 4);
    pinRefs.current[focusIndex]?.focus();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedUserId) {
      enqueueSnackbar("Please select an account to log in", {
        variant: "warning",
      });
      return;
    }

    try {
      if (isOwnerLogin) {
        if (!password) {
          enqueueSnackbar("Please enter password", { variant: "warning" });
          return;
        }
        setSubmitting(true);
        clearError();
        // Owner sign-in is separate from school sign-in: its own token, its own portal.
        const res = await ownerApi.login({
          username: selectedUserId,
          password,
        });
        ownerToken.set(res.data.data.token);
        navigate("/owner", { replace: true });
        return;
      }

      if (isAdminLogin) {
        if (!password) {
          enqueueSnackbar("Please enter password", {
            variant: "warning",
          });
          return;
        }

        setSubmitting(true);
        clearError();
        await login({ schoolCode, userId: selectedUserId, password });
        return;
      }

      if (isClassLogin) {
        if (!/^\d{5}$/.test(classPin)) {
          enqueueSnackbar("Enter all 5 digits of the PIN", {
            variant: "warning",
          });
          return;
        }

        setSubmitting(true);
        clearError();
        await login({ schoolCode, userId: selectedUserId, password: classPin });
      }
    } catch (err) {
      enqueueSnackbar(
        err?.response?.data?.message || "Login failed. Please try again.",
        { variant: "error" },
      );
    } finally {
      setSubmitting(false);
    }
  };

  const codeOk = loginOptions.length > 0 && !codeError;
  const busy = submitting || isLoading;
  const canSubmit =
    !!selectedUserId &&
    !submitting &&
    (usesPassword ? !!password : isClassLogin ? classPin.length === 5 : false);

  const heading = (
    <Box sx={{ textAlign: "center", mb: isMobile ? HEAD_GAP : "32px" }}>
      <Typography
        sx={{
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: "#654EA3",
          lineHeight: 1.5,
        }}
      >
        Welcome back
      </Typography>
      <Typography
        component="h1"
        sx={{
          fontSize: isMobile ? 21 : 21,
          fontWeight: 700,
          color: "#111827",
          lineHeight: 1.3,
          mt: "2px",
        }}
      >
        Sign in to your account
      </Typography>
      {isMobile && (
        <>
          <Typography
            sx={{ fontSize: 15, fontWeight: 600, color: "#654EA3", lineHeight: 1.4, mt: "14px" }}
          >
            School Management Software
          </Typography>
          <Typography sx={{ fontSize: 12.5, color: "#6B7280", lineHeight: 1.4, mt: "2px" }}>
            Smart administration for modern schools.
          </Typography>
        </>
      )}
    </Box>
  );

  const submitLabel = isClassLogin ? "Enter Class" : "Sign in";

  const form = (
    <Box
      component="form"
      onSubmit={handleSubmit}
      noValidate
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: isMobile ? FIELD_GAP : "16px",
      }}
    >
      <Box>
        <Typography sx={labelSx}>School code</Typography>
        <TextField
          fullWidth
          value={codeInput}
          disabled={busy}
          onChange={(e) =>
            setCodeInput(
              e.target.value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "")
                .slice(0, 12),
            )
          }
          error={!!codeError}
          helperText={
            codeError ||
            (codeOk
              ? isOwnerCode(schoolCode)
                ? "Platform owner sign-in"
                : "School code accepted"
              : " ")
          }
          autoComplete="off"
          inputProps={{ "aria-label": "School code" }}
          FormHelperTextProps={{ sx: { color: codeError ? "#D32F2F" : GREEN } }}
          InputProps={{
            endAdornment: loadingOptions ? (
              <InputAdornment position="end">
                <CircularProgress size={16} />
              </InputAdornment>
            ) : codeOk ? (
              <InputAdornment position="end">
                <CheckIcon sx={{ fontSize: 16, color: GREEN }} />
              </InputAdornment>
            ) : null,
          }}
          sx={fieldSx}
        />
      </Box>

      <Box>
        <Typography sx={labelSx}>Select account</Typography>
        <FormControl fullWidth>
          <Select
            value={selectedUserId}
            onChange={handleAccountChange}
            disabled={!codeOk || busy}
            displayEmpty
            renderValue={(v) => {
              const o = loginOptions.find((x) => x._id === v);
              return o ? (
                o.displayName
              ) : (
                <Box component="span" sx={{ color: "#6B7280" }}>
                  Select account
                </Box>
              );
            }}
            IconComponent={KeyboardArrowDownIcon}
            startAdornment={
              <InputAdornment position="start" sx={{ mr: "10px" }}>
                <VerifiedUserOutlinedIcon sx={{ fontSize: 16, color: ICON }} />
              </InputAdornment>
            }
            sx={selectSx}
          >
            {loginOptions.map((opt) => (
              <MenuItem
                key={opt._id}
                value={opt._id}
                sx={{ fontSize: 14, minHeight: 40 }}
              >
                {opt.displayName}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      {/* Password and PIN share one height so the card never changes size */}
      <Box sx={{ height: "calc(var(--field-h, 44px) + 24px)" }}>
        {!isClassLogin && (
          <>
            <Typography sx={labelSx}>Password</Typography>
            <TextField
              placeholder="Enter your password"
              type={showPassword ? "text" : "password"}
              fullWidth
              value={password}
              disabled={!usesPassword || busy}
              onChange={(e) => setPassword(e.target.value)}
              sx={fieldSx}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start" sx={{ mr: "10px" }}>
                    <LockOutlinedIcon />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      edge="end"
                      sx={{ p: 0.25 }}
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showPassword ? (
                        <VisibilityOffOutlinedIcon />
                      ) : (
                        <VisibilityOutlinedIcon />
                      )}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />
          </>
        )}

        {isClassLogin && (
          <>
            <Stack
              direction="row"
              sx={{ justifyContent: "space-between", alignItems: "center" }}
            >
              <Typography sx={labelSx}>5-digit PIN</Typography>
              <Button
                size="small"
                onClick={() => setShowPassword((p) => !p)}
                sx={{
                  p: 0,
                  minWidth: 0,
                  minHeight: 18,
                  mb: "6px",
                  fontSize: 12,
                  lineHeight: "18px",
                  textTransform: "none",
                  color: PURPLE,
                }}
              >
                {showPassword ? "Hide PIN" : "Show PIN"}
              </Button>
            </Stack>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(5, 1fr)",
                gap: "8px",
              }}
            >
              {pinDigits.map((d, i) => (
                <TextField
                  key={i}
                  value={d}
                  disabled={busy}
                  onChange={(e) => handlePinChange(i, e.target.value)}
                  onKeyDown={(e) => handlePinKeyDown(i, e)}
                  onPaste={handlePinPaste}
                  inputRef={(el) => (pinRefs.current[i] = el)}
                  type={showPassword ? "text" : "password"}
                  inputProps={{
                    inputMode: "numeric",
                    maxLength: 1,
                    "aria-label": `PIN digit ${i + 1}`,
                    style: {
                      textAlign: "center",
                      fontWeight: 600,
                      fontSize: 16,
                      padding: 0,
                    },
                  }}
                  sx={[fieldSx, { "& .MuiOutlinedInput-root": { px: 0 } }]}
                />
              ))}
            </Box>
          </>
        )}
      </Box>

      <Button
        type="submit"
        disabled={!canSubmit}
        disableElevation
        sx={{
          width: isMobile ? "88%" : "68%",
          mx: "auto",
          mt: isMobile ? BTN_GAP : "24px",
          height: "var(--field-h, 44px)",
          borderRadius: 999,
          bgcolor: PURPLE,
          color: "#FFFFFF",
          fontSize: 15,
          fontWeight: 500,
          textTransform: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          transition: "background-color 150ms ease",
          "&:hover": { bgcolor: "#4B3880" },
          "&.Mui-disabled": {
            bgcolor: PURPLE,
            color: "#FFFFFF",
            opacity: busy ? 1 : 0.6,
          },
        }}
      >
        {busy ? (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <Box component="span" sx={{ lineHeight: "16px" }}>
              {submitLabel}
            </Box>
            <BouncingDots />
          </Box>
        ) : (
          <>
            {submitLabel}
            <ArrowForwardIcon sx={{ fontSize: 16 }} />
          </>
        )}
      </Button>
    </Box>
  );

  const cardBody = (
    <>
      {heading}
      {error && (
        <Alert
          severity="error"
          sx={{ mb: "12px", py: 0, fontSize: 12 }}
          onClose={clearError}
        >
          {error}
        </Alert>
      )}
      {form}
    </>
  );

  // ───────────── Phones (< 768px) ─────────────
  if (isMobile) {
    return (
      <Box
        sx={{
          "--emblem": EMBLEM,
          "--field-h": FIELD_H,
          position: "relative",
          height: "100dvh",
          width: "100%",
          boxSizing: "border-box",
          bgcolor: "#FFFFFF",
          overflowX: "hidden",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Box sx={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <Box
            sx={{
              position: "relative",
              zIndex: 1,
              width: "var(--emblem)",
              height: "var(--emblem)",
              flexShrink: 0,
              mx: "auto",
              borderRadius: "50%",
              bgcolor: "#FFFFFF",
              border: "1px solid rgba(229,231,235,0.8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Box
              component="img"
              src={customLogo || "/ak-logo-full.webp"}
              alt={brand.productName || "AKSoftech Software Solutions"}
              fetchPriority="high"
              sx={{
                height: "84%",
                maxWidth: "80%",
                width: "auto",
                objectFit: "contain",
              }}
            />
          </Box>

          {/* Every circle is positioned from the card's own corners, so they follow the card at any screen size */}
          <Box
            sx={{
              position: "relative",
              width: "90%",
              maxWidth: 420,
              mx: "auto",
              mt: CARD_GAP,
              flexShrink: 0,
            }}
          >
            <Circle
              sx={{
                width: "53%",
                aspectRatio: "1",
                right: 0,
                bottom: `calc(100% + ${CARD_GAP} + var(--emblem) / 2)`,
                transform: "translateX(27%)",
              }}
            />
            <Circle
              sx={{
                width: "53%",
                aspectRatio: "1",
                top: 0,
                left: 0,
                transform: "translate(-32%, -36%)",
              }}
            />
            <Circle
              sx={{
                width: "53%",
                aspectRatio: "1",
                bottom: 0,
                right: 0,
                transform: "translate(27%, 27%)",
              }}
            />
            <Box
              sx={{
                position: "relative",
                zIndex: 1,
                boxSizing: "border-box",
                bgcolor: "#F2F2F2",
                borderRadius: "32px",
                px: "clamp(20px, 7vw, 32px)",
                py: CARD_PY,
                boxShadow: "0 14px 34px rgba(0,0,0,0.12)",
              }}
            >
              {cardBody}
            </Box>
          </Box>

          {/* Keeps the help text clear of the card's lower-right circle */}
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pt: `min(${CIRCLE_OVERHANG}, 4dvh)`,
              position: "relative",
              zIndex: 1,
            }}
          >
            <HelpBlock sx={{ px: "16px" }} />
          </Box>
        </Box>

        <FooterBar compact />
      </Box>
    );
  }

  // ───────────── Desktop / tablet (>= 768px) ─────────────
  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100dvh",
        width: "100%",
        overflow: "hidden",
      }}
    >
      <Box sx={{ display: "flex", flex: 1, minHeight: 0, width: "100%" }}>
      <BrandPanel
        logoSrc={customLogo || "/ak-logo-full-white.webp"}
        logoAlt={brand.productName || "AKSoftech Software Solutions"}
      />

      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          bgcolor: "#FFFFFF",
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        <Box
          sx={{
            position: "absolute",
            top: 20,
            right: 24,
            zIndex: 2,
            display: "inline-flex",
            alignItems: "center",
            gap: "10px",
            whiteSpace: "nowrap",
            "@media (max-height: 680px)": { display: "none" }, // would touch the login box; Pricing stays in the footer and left panel
            px: "16px",
            py: "7px",
            borderRadius: "10px",
            bgcolor: "#FFFFFF",
            border: "1px solid #E5E7EB",
            boxShadow: "0 2px 8px rgba(17,24,39,0.06)",
            fontSize: 14,
            color: "#374151",
          }}
        >
          <Box component="a" href="/pricing" sx={{ color: "inherit", textDecoration: "none", "&:hover": { color: "#654EA3" } }}>
            View Pricing
          </Box>
          <Box aria-hidden="true" sx={{ width: 4, height: 4, borderRadius: "50%", bgcolor: "#9CA3AF" }} />
          <Box component="a" href="mailto:01abhishekwani@gmail.com?subject=Support%20request" sx={{ color: "inherit", textDecoration: "none", "&:hover": { color: "#654EA3" } }}>
            Support Desk
          </Box>
        </Box>
        <Circle sx={{ width: 260, height: 260, top: "6%", left: "2%" }} />
        <Circle sx={{ width: 210, height: 210, bottom: "9%", right: "4%" }} />

        <Box
          sx={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            px: "24px",
            py: "clamp(8px, 2dvh, 32px)",
            position: "relative",
            zIndex: 1,
          }}
        >
          <Box
            sx={{
              width: "100%",
              maxWidth: 420,
              boxSizing: "border-box",
              bgcolor: "#FFFFFF",
              borderRadius: "28px",
              px: "36px",
              py: "clamp(20px, 3.4dvh, 36px)",
              boxShadow: "0 14px 40px rgba(75,56,128,0.16)",
            }}
          >
            {cardBody}
            <HelpBlock sx={{ mt: "clamp(10px, 2.4dvh, 24px)" }} />
          </Box>
        </Box>

      </Box>
      </Box>

      <FooterBar />
    </Box>
  );
};

export default LoginPage;
