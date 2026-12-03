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
} from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import ClassIcon from "@mui/icons-material/Class";
import { useSnackbar } from "notistack";
import useAuth from "../../hooks/useAuth";
import authApi from "../../api/authApi";
import { canOpenPath } from "../../utils/routeAccess";
import usePlatformBrand from "../../hooks/usePlatformBrand";
import PoweredBy from "../../components/common/PoweredBy";

// The login page belongs to the software (Absoftech), not to any school.
// School details are shown only after sign-in.
const PRODUCT_COMPANY = "Absoftech";
// One school for now: its code is prefilled so teachers have nothing to type.
const DEFAULT_SCHOOL_CODE = (import.meta.env.VITE_DEFAULT_SCHOOL_CODE || "TVSM").toUpperCase();
const CODE_KEY = "sams_school_code";
const readCode = () => {
  try {
    return localStorage.getItem(CODE_KEY) || DEFAULT_SCHOOL_CODE;
  } catch {
    return DEFAULT_SCHOOL_CODE;
  }
};
const PRODUCT_NAME = "Attendance Management System";
const CODE_RE = /^[A-Z0-9]{2,12}$/;
const APP_VERSION = import.meta.env.VITE_APP_VERSION || "1.0.0";

const LoginPage = () => {
  const { brand } = usePlatformBrand();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { enqueueSnackbar } = useSnackbar();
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
  const logoSrc = brand.logo || "/absoftech-logo.png";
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

  const fieldSx = {
    "& .MuiOutlinedInput-root": {
      borderRadius: 2,
      bgcolor: "background.paper",
      "&.Mui-focused fieldset": { borderColor: accent, borderWidth: 1.5 },
    },
    "& .MuiInputBase-input": { py: 1.5, fontSize: "0.92rem" },
  };
  const labelSx = { color: "text.primary", fontWeight: 600, mb: 0.75, display: "block", fontSize: "0.8rem" };
  const codeOk = loginOptions.length > 0 && !codeError;
  const canSubmit =
    !!selectedUserId && !submitting && (isAdminLogin ? !!password : isClassLogin ? classPin.length === 5 : false);

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: { xs: "column", md: "row" }, bgcolor: "background.default" }}>
      {/* ───── Brand panel ───── */}
      <Box
        sx={{
          flex: { md: "0 0 49%" },
          color: "#fff",
          px: { xs: 3, md: 8 },
          py: { xs: 3, md: 6 },
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: `linear-gradient(160deg, ${deep} 0%, ${accent} 100%)`,
        }}
      >
        <Stack direction="row" spacing={1.75} sx={{ alignItems: "center" }}>
          <Box sx={{ width: 58, height: 58, borderRadius: 2, bgcolor: "#fff", display: "grid", placeItems: "center", overflow: "hidden", flexShrink: 0 }}>
            <Box component="img" src={logoSrc} alt="Absoftech" sx={{ width: "100%", height: "100%", objectFit: "contain", p: 0.5 }} />
          </Box>
          <Box>
            <Typography sx={{ fontWeight: 800, letterSpacing: "0.18em", fontSize: "1.1rem", lineHeight: 1.2 }}>
              {(brand.companyName || PRODUCT_COMPANY).toUpperCase()}
            </Typography>
            <Typography sx={{ letterSpacing: "0.16em", fontSize: "0.62rem", opacity: 0.85 }}>
              {(brand.productName || PRODUCT_NAME).toUpperCase()}
            </Typography>
          </Box>
        </Stack>

        <Box sx={{ display: { xs: "none", md: "block" }, my: 6 }}>
          <Typography sx={{ letterSpacing: "0.2em", fontSize: "0.7rem", fontWeight: 600, opacity: 0.85, mb: 2 }}>
            SCHOOL ATTENDANCE PORTAL
          </Typography>
          <Typography sx={{ fontSize: { md: "2.8rem", lg: "3.3rem" }, fontWeight: 800, lineHeight: 1.08, letterSpacing: "-0.02em" }}>
            School attendance,<br />made simple.
          </Typography>
          <Typography sx={{ mt: 2.5, maxWidth: 520, opacity: 0.9, lineHeight: 1.6 }}>
            A secure, easy-to-use portal for administrators and classes. Less admin. More time for what matters.
          </Typography>

          <Box sx={{ mt: 5, maxWidth: 560, bgcolor: "#fff", color: "#0F172A", borderRadius: 3, p: 3, boxShadow: "0 24px 50px rgba(6,32,82,0.3)" }}>
            <Stack direction="row" sx={{ justifyContent: "space-between", mb: 1.5 }}>
              <Typography sx={{ fontWeight: 700, fontSize: "0.95rem" }}>A simpler school day</Typography>
              <Typography sx={{ fontSize: "0.65rem", letterSpacing: "0.12em", color: "#64748B" }}>PREVIEW</Typography>
            </Stack>
            <Box sx={{ bgcolor: "#F3F6FC", borderRadius: 2, p: 2, mb: 1.5 }}>
              <Typography sx={{ fontSize: "0.65rem", letterSpacing: "0.1em", color: "#64748B", fontWeight: 600 }}>DAILY ATTENDANCE</Typography>
              <Typography sx={{ fontWeight: 800, fontSize: "1.2rem", mt: 0.5 }}>Every class. One place.</Typography>
              <Typography sx={{ fontSize: "0.75rem", color: "#64748B", mt: 0.5 }}>Stay organized from the first bell.</Typography>
            </Box>
            {["Class 10 · Section A", "Class 9 · Section B"].map((t) => (
              <Stack key={t} direction="row" sx={{ justifyContent: "space-between", alignItems: "center", py: 0.75 }}>
                <Typography sx={{ fontSize: "0.88rem" }}>{t}</Typography>
                <Chip size="small" label="Marked" sx={{ bgcolor: "#DCF5E4", color: "#15803D", fontWeight: 700, height: 22 }} />
              </Stack>
            ))}
          </Box>
        </Box>

        <Typography sx={{ display: { xs: "none", md: "block" }, fontSize: "0.72rem", opacity: 0.85 }}>
          <PoweredBy brand={brand} version={APP_VERSION} linkColor="#fff" />
        </Typography>
      </Box>

      {/* ───── Sign-in panel ───── */}
      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", px: { xs: 2.5, md: 8 }, py: { xs: 3, md: 4 } }}>
        <Stack direction="row" sx={{ justifyContent: "flex-end", alignItems: "center", gap: 0.75, color: "text.secondary", fontSize: "0.75rem" }}>
          <VerifiedUserOutlinedIcon sx={{ fontSize: 16, color: accent }} /> Secure school portal
        </Stack>

        <Box sx={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", width: "100%", maxWidth: 440, mx: "auto", py: 3 }}>
          {isLoading ? (
            <Box sx={{ textAlign: "center" }}><CircularProgress size={28} /></Box>
          ) : (
            <>
              <Typography sx={{ color: accent, letterSpacing: "0.16em", fontSize: "0.7rem", fontWeight: 700 }}>WELCOME BACK</Typography>
              <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: "1.6rem", md: "2rem" }, letterSpacing: "-0.02em", mt: 0.5 }}>
                Sign in to your account
              </Typography>
              <Typography sx={{ color: "text.secondary", mt: 1, mb: 3, fontSize: "0.9rem" }}>
                Choose your account to get started.
              </Typography>

              {error && (
                <Alert severity="error" sx={{ mb: 2 }} onClose={clearError}>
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
                  sx={{ mb: 1, ...fieldSx }}
                />

                {loginOptions.length > 0 && (
                  <>
                    <Typography sx={labelSx}>Select account</Typography>
                    <FormControl fullWidth sx={{ mb: 2.25 }}>
                      <Select
                        value={selectedUserId}
                        onChange={handleAccountChange}
                        displayEmpty
                        sx={{ borderRadius: 2, bgcolor: "background.paper", "& .MuiSelect-select": { py: 1.4, fontWeight: 600 } }}
                      >
                        {loginOptions.map((opt) => (
                          <MenuItem key={opt._id} value={opt._id} sx={{ py: 1.1 }}>
                            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", width: "100%" }}>
                              {opt.role === "admin" ? <AdminPanelSettingsIcon sx={{ color: accent }} fontSize="small" /> : <ClassIcon color="action" fontSize="small" />}
                              <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>{opt.displayName}</Typography>
                              {opt.role === "admin" && <Chip label="Admin" size="small" sx={{ height: 20, fontSize: "0.62rem", fontWeight: 700, bgcolor: accent, color: "#fff" }} />}
                            </Stack>
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>

                    {isAdminLogin && (
                      <>
                        <Typography sx={labelSx}>Password</Typography>
                        <TextField
                          placeholder="Enter your password"
                          type={showPassword ? "text" : "password"}
                          fullWidth
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          sx={{ mb: 2.5, ...fieldSx }}
                          InputProps={{
                            startAdornment: <InputAdornment position="start"><LockOutlinedIcon sx={{ color: "text.secondary", fontSize: 20 }} /></InputAdornment>,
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
                        <Typography sx={labelSx}>5-digit PIN</Typography>
                        <Stack direction="row" spacing={1} sx={{ mb: 1, justifyContent: "space-between" }}>
                          {pinDigits.map((d, i) => (
                            <TextField
                              key={i}
                              value={d}
                              onChange={(e) => handlePinChange(i, e.target.value)}
                              onKeyDown={(e) => handlePinKeyDown(i, e)}
                              onPaste={handlePinPaste}
                              inputRef={(el) => (pinRefs.current[i] = el)}
                              type={showPassword ? "text" : "password"}
                              inputProps={{ inputMode: "numeric", maxLength: 1, "aria-label": `PIN digit ${i + 1}`, style: { textAlign: "center", fontWeight: 800, fontSize: "1.2rem", padding: "12px 0" } }}
                              sx={{ flex: 1, ...fieldSx }}
                            />
                          ))}
                        </Stack>
                        <Button size="small" onClick={() => setShowPassword((p) => !p)} sx={{ mb: 2, textTransform: "none", color: accent }}>
                          {showPassword ? "Hide PIN" : "Show PIN"}
                        </Button>
                      </>
                    )}

                    <Button
                      type="submit"
                      fullWidth
                      variant="contained"
                      disableElevation
                      disabled={!canSubmit}
                      endIcon={!submitting && <ArrowForwardIcon />}
                      sx={{ py: 1.5, borderRadius: 2, fontWeight: 700, textTransform: "none", fontSize: "0.98rem", bgcolor: accent, "&:hover": { bgcolor: deep } }}
                    >
                      {submitting ? <CircularProgress size={24} sx={{ color: "white" }} /> : isAdminLogin ? "Sign in" : "Enter Class"}
                    </Button>
                  </>
                )}
              </Box>

              <Stack direction="row" spacing={1.25} sx={{ mt: 3, p: 1.75, borderRadius: 2, bgcolor: "action.hover", alignItems: "center" }}>
                <LockOutlinedIcon sx={{ color: accent, fontSize: 20 }} />
                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: "0.8rem" }}>Need help signing in?</Typography>
                  <Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }}>Contact the school administrator for account details.</Typography>
                </Box>
              </Stack>

              <Typography sx={{ display: { xs: "block", md: "none" }, mt: 3, textAlign: "center", fontSize: "0.68rem", color: "text.secondary" }}>
                <PoweredBy brand={brand} version={APP_VERSION} linkColor={accent} />
              </Typography>
            </>
          )}
        </Box>
        <Typography sx={{ textAlign: "center", fontSize: "0.72rem", color: "text.secondary", display: { xs: "none", md: "block" } }}>
          Your school. Your workspace.
        </Typography>
      </Box>
    </Box>
  );
};

export default LoginPage;
