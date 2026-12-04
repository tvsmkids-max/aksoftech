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
  Chip,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import ClassIcon from "@mui/icons-material/Class";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import GitHubIcon from "@mui/icons-material/GitHub";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import CallOutlinedIcon from "@mui/icons-material/CallOutlined";
import { useSnackbar } from "notistack";
import useAuth from "../../hooks/useAuth";
import authApi from "../../api/authApi";
import { canOpenPath } from "../../utils/routeAccess";
import usePlatformBrand from "../../hooks/usePlatformBrand";

// The login page belongs to the software (Absoftech), not to any school.
// School details are shown only after sign-in.
const DEFAULT_SCHOOL_CODE = (import.meta.env.VITE_DEFAULT_SCHOOL_CODE || "TVSM").toUpperCase();
const CODE_KEY = "sams_school_code";
const readCode = () => {
  try {
    return localStorage.getItem(CODE_KEY) || DEFAULT_SCHOOL_CODE;
  } catch {
    return DEFAULT_SCHOOL_CODE;
  }
};
const CODE_RE = /^[A-Z0-9]{2,12}$/;
const APP_VERSION = import.meta.env.VITE_APP_VERSION || "1.0.0";

const CONTACTS = [
  { label: "LinkedIn", href: "https://www.linkedin.com/in/abhishekwani18/", Icon: LinkedInIcon, external: true },
  { label: "GitHub", href: "https://github.com/Abhishek8827/", Icon: GitHubIcon, external: true },
  { label: "Email 01abhishekwani@gmail.com", href: "mailto:01abhishekwani@gmail.com", Icon: EmailOutlinedIcon },
  { label: "Call +91 8827587252", href: "tel:+918827587252", Icon: CallOutlinedIcon },
];

const ContactLinks = ({ color }) => {
  const onDark = color === "#fff";
  const glow = onDark ? "rgba(255,255,255,0.18)" : "rgba(29,78,216,0.18)";
  const iconSx = {
    color,
    transition: "transform 180ms ease, box-shadow 180ms ease, background-color 180ms ease",
    "&:hover": {
      transform: "translateY(-2px) scale(1.05)",
      bgcolor: onDark ? "rgba(255,255,255,0.12)" : "rgba(29,78,216,0.07)",
      boxShadow: `0 0 8px ${glow}`,
    },
  };

  return (
    <Stack direction="row" spacing={0.25} sx={{ alignItems: "center" }} aria-label="Contact Absoftech">
      {CONTACTS.map(({ label, href, Icon, external }) => (
        <IconButton
          key={label}
          component="a"
          href={href}
          aria-label={label}
          size="small"
          sx={iconSx}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          <Icon fontSize="small" />
        </IconButton>
      ))}
    </Stack>
  );
};

const LoginPage = () => {
  const { brand } = usePlatformBrand();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { enqueueSnackbar } = useSnackbar();
  const theme = useTheme();
  // Phones get their own compact glass layout; everything else keeps the desktop layout.
  const isMobile = useMediaQuery("(max-width:767px)");
  const isDark = theme.palette.mode === "dark";
  const { login, isAuthenticated, isLoading, error, clearError, user } =
    useAuth();

  const [loginOptions, setLoginOptions] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [codeInput, setCodeInput] = useState(readCode);
  const [schoolCode, setSchoolCode] = useState(readCode); // the code the lists below belong to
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
        const res = await authApi.getLoginOptions(schoolCode);

        if (!cancelled) {
          const options = res.data?.data || [];
          setLoginOptions(options);
          setSelectedUserId(options.length > 0 ? options[0]._id : "");
          try {
            localStorage.setItem(CODE_KEY, schoolCode);
          } catch {
            /* ignore */
          }
          setLoadingOptions(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadingOptions(false);
          setLoginOptions([]);
          setSelectedUserId("");
          if (err.response?.status === 404 || err.response?.status === 403) {
            setCodeError(err.response?.data?.message || "School code not recognised");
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

  const accent = brand.primaryColor || "#1D4ED8";
  const deep = "#173B82";
  const logoSrc = "/absoftech-logo.png";
  const selectedUserObj = loginOptions.find((o) => o._id === selectedUserId);
  const isAdminLogin = selectedUserObj?.role === "admin";
  const isClassLogin = selectedUserObj?.role === "class";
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
  // Glass palette (phones only), light and dark
  const g = isDark
    ? {
        canvas: "linear-gradient(170deg, #050a14 0%, #0a1628 100%)",
        glowA: "rgba(37, 99, 235, 0.25)",
        glowB: "rgba(6, 182, 212, 0.15)",
        card: "rgba(15, 23, 42, 0.55)",
        cardBorder: "rgba(255, 255, 255, 0.12)",
        cardTop: "rgba(255, 255, 255, 0.2)",
        cardShadow: "0 20px 50px rgba(0, 0, 0, 0.5)",
        title: "#ffffff",
        sub: "#94a3b8",
        brandTitle: "#e0f2fe",
        brandGlow: "0 0 14px rgba(6, 182, 212, 0.55)",
        brandSub: "#94a3b8",
        label: "#cbd5e1",
        field: "rgba(2, 6, 23, 0.5)",
        fieldBorder: "rgba(255, 255, 255, 0.1)",
        text: "#ffffff",
        icon: "#94a3b8",
        help: "rgba(2, 6, 23, 0.4)",
        footer: "rgba(148, 163, 184, 0.6)",
        ok: "rgba(16, 185, 129, 0.6)",
        okBg: "rgba(16, 185, 129, 0.08)",
        okGlow: "0 0 12px rgba(16, 185, 129, 0.25)",
        disabled: "rgba(148, 163, 184, 0.18)",
        disabledText: "rgba(226, 232, 240, 0.45)",
      }
    : {
        canvas: "linear-gradient(160deg, #f1f5f9 0%, #e8effa 55%, #e2e8f0 100%)",
        glowA: "rgba(56, 189, 248, 0.45)",
        glowB: "rgba(59, 130, 246, 0.35)",
        card: "rgba(255, 255, 255, 0.65)",
        cardBorder: "rgba(255, 255, 255, 0.8)",
        cardTop: "rgba(255, 255, 255, 0.8)",
        cardShadow: "0 8px 30px rgba(0, 0, 0, 0.05)",
        title: "#0f172a",
        sub: "#475569",
        brandTitle: "#0f172a",
        brandGlow: "none",
        brandSub: "#475569",
        label: "#475569",
        field: "rgba(255, 255, 255, 0.8)",
        fieldBorder: "rgba(0, 0, 0, 0.08)",
        text: "#1e293b",
        icon: "#64748b",
        help: "rgba(255, 255, 255, 0.4)",
        footer: "#64748b",
        ok: "rgba(16, 185, 129, 0.4)",
        okBg: "rgba(16, 185, 129, 0.07)",
        okGlow: "none",
        disabled: "rgba(100, 116, 139, 0.18)",
        disabledText: "rgba(71, 85, 105, 0.55)",
      };
  const t = isMobile
    ? { fieldBg: g.field, fieldBorder: g.fieldBorder, text: g.text, label: g.label, icon: g.icon, help: g.help, helpTitle: g.title, helpText: g.sub, focus: "#3b82f6" }
    : { fieldBg: "background.paper", fieldBorder: undefined, text: "text.primary", label: "text.primary", icon: "text.secondary", help: "action.hover", helpTitle: "text.primary", helpText: "text.secondary", focus: accent };
  const tr = "background-color 250ms ease, border-color 250ms ease, color 250ms ease, box-shadow 250ms ease";

  const fieldSx = {
    "& .MuiOutlinedInput-root": {
      borderRadius: isMobile ? 1.75 : 2,
      bgcolor: t.fieldBg,
      color: t.text,
      transition: tr,
      ...(t.fieldBorder && { "& fieldset": { borderColor: t.fieldBorder } }),
      "&.Mui-focused fieldset": { borderColor: t.focus, borderWidth: 1.5 },
      ...(isMobile && { "&.Mui-focused": { boxShadow: "0 0 0 3px rgba(59,130,246,0.22)" } }),
    },
    "& .MuiInputBase-input": { py: isMobile ? 0.9 : { xs: 1, md: 1.5 }, fontSize: isMobile ? "0.84rem" : { xs: "0.84rem", md: "0.92rem" } },
    "& .MuiSvgIcon-root": { color: t.icon },
  };
  // Emerald tint once the school code is accepted (phones)
  const acceptedSx =
    isMobile && codeOk
      ? { "& .MuiOutlinedInput-root": { bgcolor: g.okBg, boxShadow: g.okGlow, "& fieldset": { borderColor: g.ok } } }
      : null;
  const labelSx = { color: t.label, fontWeight: 600, display: "block", mb: isMobile ? 0.3 : { xs: 0.35, md: 0.75 }, fontSize: isMobile ? "0.72rem" : { xs: "0.72rem", md: "0.8rem" } };
  const canSubmit =
    !!selectedUserId && !submitting && (isAdminLogin ? !!password : isClassLogin ? classPin.length === 5 : false);

  const formContent = (
    <>
              {error && (
                <Alert severity="error" sx={{ mb: isMobile ? 0.75 : { xs: 1, md: 2 }, py: 0, fontSize: isMobile ? "0.75rem" : undefined }} onClose={clearError}>
                  {error}
                </Alert>
              )}

              <Box component="form" onSubmit={handleSubmit} noValidate>
                <Typography sx={labelSx}>School code</Typography>
                <TextField
                  fullWidth
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))}
                  error={!!codeError}
                  helperText={codeError || (codeOk ? "School code accepted" : " ")}
                  autoComplete="off"
                  inputProps={{ "aria-label": "School code", style: { fontWeight: 700, letterSpacing: "0.08em" } }}
                  FormHelperTextProps={{ sx: { color: codeError ? "error.main" : "success.main" } }}
                  InputProps={{ endAdornment: loadingOptions ? <InputAdornment position="end"><CircularProgress size={18} /></InputAdornment> : codeOk ? <InputAdornment position="end"><CheckCircleOutlineIcon color="success" /></InputAdornment> : null }}
                  sx={[{ mb: isMobile ? 0.25 : { xs: 0.5, md: 1 } }, fieldSx, acceptedSx]}
                />

                {loginOptions.length > 0 && (
                  <>
                    <Typography sx={labelSx}>Select account</Typography>
                    <FormControl fullWidth sx={{ mb: isMobile ? 0.9 : { xs: 1, md: 2.25 } }}>
                      <Select
                        value={selectedUserId}
                        onChange={handleAccountChange}
                        displayEmpty
                        sx={{
                          borderRadius: isMobile ? 1.75 : 2,
                          bgcolor: t.fieldBg,
                          color: t.text,
                          transition: tr,
                          "& .MuiSelect-select": { py: isMobile ? 0.9 : { xs: 1, md: 1.4 }, fontWeight: 600, fontSize: isMobile ? "0.84rem" : undefined },
                          "& .MuiSvgIcon-root": { color: t.icon },
                          ...(t.fieldBorder && { "& fieldset": { borderColor: t.fieldBorder } }),
                          "&.Mui-focused fieldset": { borderColor: t.focus, borderWidth: 1.5 },
                        }}
                      >
                        {loginOptions.map((opt) => (
                          <MenuItem key={opt._id} value={opt._id} sx={{ py: 0.75, minHeight: 40 }}>
                            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", width: "100%" }}>
                              {opt.role === "admin" ? <AdminPanelSettingsIcon sx={{ color: accent }} fontSize="small" /> : <ClassIcon color="action" fontSize="small" />}
                              <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>{opt.displayName}</Typography>
                              {opt.role === "admin" && <Chip label="Admin" size="small" sx={{ height: 20, fontSize: "0.62rem", fontWeight: 700, bgcolor: accent, color: "#fff" }} />}
                            </Stack>
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>

                    {/* Same height for password and PIN so the page never jumps */}
                    <Box sx={{ height: isMobile ? 62 : { xs: 74, md: 86 }, mb: isMobile ? 1.1 : { xs: 1.5, md: 2 } }}>
                    {isAdminLogin && (
                      <>
                        <Typography sx={labelSx}>Password</Typography>
                        <TextField
                          placeholder="Enter your password"
                          type={showPassword ? "text" : "password"}
                          fullWidth
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          sx={fieldSx}
                          InputProps={{
                            startAdornment: <InputAdornment position="start"><LockOutlinedIcon sx={{ color: t.icon, fontSize: 20 }} /></InputAdornment>,
                            endAdornment: (
                              <InputAdornment position="end">
                                <IconButton onClick={() => setShowPassword((p) => !p)} edge="end" aria-label={showPassword ? "Hide password" : "Show password"}>
                                  {showPassword ? <VisibilityOffOutlinedIcon /> : <VisibilityOutlinedIcon />}
                                </IconButton>
                              </InputAdornment>
                            ),
                          }}
                        />
                      </>
                    )}

                    {isClassLogin && (
                      <>
                        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                          <Typography sx={labelSx}>5-digit PIN</Typography>
                          <Button size="small" onClick={() => setShowPassword((p) => !p)} sx={{ py: 0, minHeight: 22, minWidth: 0, textTransform: "none", color: isMobile ? t.focus : accent }}>
                            {showPassword ? "Hide PIN" : "Show PIN"}
                          </Button>
                        </Stack>
                        <Stack direction="row" spacing={isMobile ? 0.75 : { xs: 0.75, md: 1 }} sx={{ justifyContent: "space-between" }}>
                          {pinDigits.map((d, i) => (
                            <TextField
                              key={i}
                              value={d}
                              onChange={(e) => handlePinChange(i, e.target.value)}
                              onKeyDown={(e) => handlePinKeyDown(i, e)}
                              onPaste={handlePinPaste}
                              inputRef={(el) => (pinRefs.current[i] = el)}
                              type={showPassword ? "text" : "password"}
                              inputProps={{ inputMode: "numeric", maxLength: 1, "aria-label": `PIN digit ${i + 1}`, style: { textAlign: "center", fontWeight: 800, fontSize: "1.1rem", padding: isMobile ? "8px 0" : "10px 0" } }}
                              sx={{ flex: 1, ...fieldSx }}
                            />
                          ))}
                        </Stack>
                      </>
                    )}
                    </Box>

                    <Button
                      type="submit"
                      fullWidth
                      variant="contained"
                      disableElevation
                      disabled={!canSubmit}
                      endIcon={!submitting && <ArrowForwardIcon />}
                      sx={[
                        { py: isMobile ? 1.05 : { xs: 1.1, md: 1.5 }, borderRadius: isMobile ? 1.75 : 2, fontWeight: 700, textTransform: "none", fontSize: { xs: "0.9rem", md: "0.98rem" }, transition: "transform 120ms ease, box-shadow 250ms ease, filter 250ms ease", bgcolor: accent, "&:hover": { bgcolor: deep } },
                        isMobile && {
                          background: "linear-gradient(90deg, #2563eb 0%, #06b6d4 100%)",
                          color: "#fff",
                          boxShadow: "0 6px 20px rgba(6, 182, 212, 0.35)",
                          "&:hover": { background: "linear-gradient(90deg, #1d4ed8 0%, #0891b2 100%)", boxShadow: "0 8px 24px rgba(6, 182, 212, 0.45)" },
                          "&:active": { transform: "scale(0.98)", boxShadow: "0 3px 10px rgba(6, 182, 212, 0.3)" },
                          "&.Mui-disabled": { background: g.disabled, color: g.disabledText, boxShadow: "none" },
                        },
                      ]}
                    >
                      {submitting ? <CircularProgress size={24} sx={{ color: "white" }} /> : isAdminLogin ? "Sign in" : "Enter Class"}
                    </Button>
                  </>
                )}
              </Box>

              <Stack direction="row" spacing={1.25} sx={{ display: "flex", mt: isMobile ? 1.1 : { xs: 1.5, md: 3 }, p: isMobile ? 0.9 : { xs: 1.1, md: 1.75 }, borderRadius: isMobile ? 1.75 : 2, bgcolor: t.help, transition: tr, alignItems: "center" }}>
                <LockOutlinedIcon sx={{ color: isMobile ? t.focus : accent, fontSize: isMobile ? 18 : 20 }} />
                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: isMobile ? "0.72rem" : "0.8rem", color: t.helpTitle }}>Need help signing in?</Typography>
                  <Typography sx={{ fontSize: isMobile ? "0.66rem" : { xs: "0.7rem", md: "0.75rem" }, color: t.helpText, lineHeight: 1.3 }}>{isMobile ? "Contact school administrator" : "Contact the school administrator for account details."}</Typography>
                </Box>
              </Stack>

    </>
  );

  if (isMobile) {
    const glow = (pos, color, size) => (
      <Box
        aria-hidden
        sx={{ position: "absolute", width: size, height: size, borderRadius: "50%", bgcolor: color, filter: "blur(60px)", opacity: isDark ? 1 : 0.4, pointerEvents: "none", transition: "opacity 300ms ease", ...pos }}
      />
    );
    return (
      <Box
        sx={{
          height: "100dvh",
          overflow: "hidden",
          position: "relative",
          display: "flex",
          flexDirection: "column",
          px: 2,
          pt: "max(14px, env(safe-area-inset-top))",
          pb: "max(8px, env(safe-area-inset-bottom))",
          background: g.canvas,
          transition: "background 300ms ease",
        }}
      >
        {glow({ top: -70, right: -80 }, g.glowA, 240)}
        {glow({ top: "34%", left: -90 }, g.glowB, 220)}

        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", position: "relative" }}>
          <Box component="img" src={logoSrc} alt="Absoftech monogram" sx={{ width: 44, height: 44, objectFit: "contain", bgcolor: "#fff", borderRadius: 1.75, p: 0.5, boxShadow: isDark ? "0 0 0 1px rgba(255,255,255,0.18), 0 0 16px rgba(37,99,235,0.35)" : "0 2px 10px rgba(15,23,42,0.1)" }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ color: g.brandTitle, textShadow: g.brandGlow, fontWeight: 800, fontSize: "0.9rem", lineHeight: 1.15, letterSpacing: "0.01em", transition: tr }}>
              ATTENDANCE MANAGEMENT SYSTEM
            </Typography>
            <Typography sx={{ color: g.brandSub, fontSize: "0.62rem", letterSpacing: "0.06em", mt: 0.25, transition: tr }}>
              ABSOFTECH - SOFTWARE SOLUTIONS
            </Typography>
          </Box>
        </Stack>

        <Box sx={{ textAlign: "center", mt: 2, mb: 1.5, position: "relative" }}>
          <Typography component="h1" sx={{ color: g.title, fontWeight: 800, fontSize: "1.2rem", letterSpacing: "-0.01em", lineHeight: 1.2, transition: tr }}>
            Sign in to your account
          </Typography>
          <Stack direction="row" spacing={0.5} sx={{ justifyContent: "center", alignItems: "center", color: g.sub, mt: 0.4, transition: tr }}>
            <VerifiedUserOutlinedIcon sx={{ fontSize: 14 }} />
            <Typography sx={{ fontSize: "0.72rem", color: "inherit" }}>Secure school portal</Typography>
          </Stack>
        </Box>

        <Box
          sx={{
            position: "relative",
            p: 1.75,
            borderRadius: 3,
            bgcolor: g.card,
            border: `1px solid ${g.cardBorder}`,
            borderTopColor: g.cardTop,
            boxShadow: g.cardShadow,
            backdropFilter: "blur(18px)",
            WebkitBackdropFilter: "blur(18px)",
            transition: tr,
          }}
        >
          {isLoading ? <Box sx={{ textAlign: "center", py: 3 }}><CircularProgress size={26} /></Box> : formContent}
        </Box>

        <Box sx={{ flex: 1 }} />
        <Stack sx={{ alignItems: "center", position: "relative", pt: 0.5 }}>
          <ContactLinks color={g.footer} />
          <Typography sx={{ textAlign: "center", fontSize: 11, lineHeight: 1.25, color: g.footer, transition: tr }}>
            Powered by ABSOFTECH · SOFTWARE SOLUTIONS | Version {APP_VERSION}
          </Typography>
        </Stack>
      </Box>
    );
  }

  return (
    <Box sx={{ height: "100dvh", minHeight: 0, display: "flex", flexDirection: { xs: "column", md: "row" }, overflow: "hidden", bgcolor: "background.default" }}>
      {/* ───── Brand panel ───── */}
      <Box
        sx={{
          flex: { xs: "0 0 auto", md: "0 0 49%" },
          color: "#fff",
          px: { xs: 2.5, md: 8 },
          py: { xs: 1.75, md: 6 },
          display: "flex",
          flexDirection: "column",
          justifyContent: { xs: "flex-start", md: "space-between" },
          position: "relative",
          overflow: "hidden",
          background: `linear-gradient(160deg, rgba(7, 24, 58, 0.86) 0%, rgba(13, 54, 112, 0.78) 100%), url("/login-tech-background.png") center / cover no-repeat`,
        }}
      >
        <Stack direction="row" spacing={{ xs: 1.25, md: 1.75 }} sx={{ alignItems: "center", minHeight: { xs: 48, md: 68 } }}>
          <Box
            component="img"
            src={logoSrc}
            alt="Absoftech monogram"
            sx={{
              width: { xs: 46, md: 68 },
              height: { xs: 46, md: 68 },
              objectFit: "contain",
              bgcolor: "#fff",
              borderRadius: 2,
              p: 0.5,
              transition: "transform 200ms ease, box-shadow 200ms ease",
              "&:hover": {
                transform: "translateY(-1px) scale(1.03)",
                boxShadow: "0 0 12px rgba(59,130,246,0.28)",
              },
            }}
          />
          <Box>
            <Typography sx={{ color: "#fff", fontWeight: 800, letterSpacing: { xs: "0.14em", md: "0.18em" }, fontSize: { xs: "0.95rem", md: "1.1rem" }, lineHeight: 1.2 }}>
              ABSOFTECH
            </Typography>
            <Typography sx={{ color: "rgba(255,255,255,0.82)", letterSpacing: { xs: "0.12em", md: "0.16em" }, fontSize: { xs: "0.58rem", md: "0.62rem" } }}>
              SOFTWARE SOLUTIONS
            </Typography>
          </Box>
        </Stack>

        <Box sx={{ my: { xs: 0, md: 6 }, display: { xs: "none", md: "block" }, position: "relative", zIndex: 1 }}>
          <Typography sx={{ display: { xs: "none", md: "block" }, letterSpacing: "0.2em", fontSize: "0.7rem", fontWeight: 700, color: "#67e8f9", mb: 2 }}>
            ATTENDANCE MANAGEMENT SYSTEM
          </Typography>
          <Typography sx={{ display: { xs: "none", md: "block" }, color: "#fff", fontSize: { md: "2.8rem", lg: "3.3rem" }, fontWeight: 800, lineHeight: 1.08, letterSpacing: "-0.02em" }}>
            School attendance,<br />made simple.
          </Typography>
          <Typography sx={{ display: { xs: "block", md: "none" }, color: "#fff", mt: 0.5, fontSize: "0.72rem", fontWeight: 600, letterSpacing: "0.04em", opacity: 0.92 }}>
            Attendance Management System
          </Typography>
          <Typography sx={{ display: { xs: "none", md: "block" }, color: "rgba(255,255,255,0.92)", mt: 2.5, maxWidth: 520, lineHeight: 1.6, fontSize: "1rem" }}>
            A secure, easy-to-use portal for administrators and classes. Less admin. More time for what matters.
          </Typography>
        </Box>

        <Box sx={{ display: { xs: "none", md: "flex" }, alignItems: "center", justifyContent: "space-between", gap: 1, position: "relative", zIndex: 1 }}>
          <Typography sx={{ fontSize: "0.72rem", opacity: 0.85 }}>
            Powered by ABSOFTECH · SOFTWARE SOLUTIONS | Version {APP_VERSION}
          </Typography>
          <ContactLinks color="#fff" />
        </Box>
      </Box>

      {/* ───── Sign-in panel ───── */}
      <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", px: { xs: 2.5, md: 8 }, py: { xs: 1, md: 4 }, position: "relative", zIndex: 1 }}>
        <Stack direction="row" sx={{ display: { xs: "none", md: "flex" }, justifyContent: "flex-end", alignItems: "center", gap: 0.75, color: "text.secondary", fontSize: "0.75rem" }}>
          <VerifiedUserOutlinedIcon sx={{ fontSize: 16, color: accent }} /> Secure school portal
        </Stack>

        <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "center", width: "100%", maxWidth: 440, mx: "auto", py: { xs: 0, md: 3 }, overflowY: "auto", "&::-webkit-scrollbar": { display: "none" }, scrollbarWidth: "none" }}>
          <Box sx={{ width: "100%" }}>
            {isLoading ? (
              <Box sx={{ textAlign: "center" }}><CircularProgress size={28} /></Box>
            ) : (
              <>
              <Box sx={{ mb: { xs: 1.5, md: 0 } }}>
                <Typography sx={{ color: accent, letterSpacing: "0.16em", fontSize: { xs: "0.62rem", md: "0.7rem" }, fontWeight: 700 }}>WELCOME BACK</Typography>
                <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: "1.4rem", md: "2rem" }, letterSpacing: "-0.02em", mt: 0.5, lineHeight: 1.15 }}>
                  Sign in to your account
                </Typography>
                <Typography sx={{ color: "text.secondary", mt: { xs: 0.5, md: 1 }, mb: { xs: 0, md: 3 }, fontSize: { xs: "0.82rem", md: "0.9rem" } }}>
                  Choose your account to get started.
                </Typography>
              </Box>

              {formContent}
              </>
            )}
          </Box>
        </Box>
        <Box sx={{ display: { xs: "flex", md: "none" }, flexDirection: "column", alignItems: "center", justifyContent: "center", borderTop: "1px solid", borderColor: "divider", pt: 0.5 }}>
          <ContactLinks color={accent} />
          <Typography sx={{ textAlign: "center", fontSize: "0.65rem", lineHeight: 1.2, color: "text.secondary" }}>
            Powered by ABSOFTECH · SOFTWARE SOLUTIONS | Version {APP_VERSION}
          </Typography>
        </Box>
        <Typography sx={{ textAlign: "center", fontSize: "0.72rem", color: "text.secondary", display: { xs: "none", md: "block" } }}>
          Your school. Your workspace.
        </Typography>
      </Box>
    </Box>
  );
};

export default LoginPage;
