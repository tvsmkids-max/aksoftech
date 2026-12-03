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

const ContactLinks = ({ color }) => {
  const isOnDarkBackground = color === "#fff";
  const iconSx = {
    color,
    transition: "transform 180ms ease, box-shadow 180ms ease, background-color 180ms ease",
    "&:hover": {
      transform: "translateY(-2px) scale(1.05)",
      bgcolor: isOnDarkBackground ? "rgba(255,255,255,0.12)" : "rgba(29,78,216,0.07)",
      boxShadow: isOnDarkBackground
        ? "0 0 8px rgba(255,255,255,0.18)"
        : "0 0 8px rgba(29,78,216,0.18)",
    },
  };

  return (
    <Stack direction="row" spacing={0.25} sx={{ alignItems: "center" }} aria-label="Contact Absoftech">
      <IconButton component="a" href="https://www.linkedin.com/in/abhishekwani18/" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" size="small" sx={iconSx}>
        <LinkedInIcon fontSize="small" />
      </IconButton>
      <IconButton component="a" href="https://github.com/" target="_blank" rel="noopener noreferrer" aria-label="GitHub" size="small" sx={iconSx}>
        <GitHubIcon fontSize="small" />
      </IconButton>
      <IconButton component="a" href="mailto:01abhishekwani@gmail.com" aria-label="Email 01abhishekwani@gmail.com" size="small" sx={iconSx}>
        <EmailOutlinedIcon fontSize="small" />
      </IconButton>
      <IconButton component="a" href="tel:+918827587252" aria-label="Call +91 8827587252" size="small" sx={iconSx}>
        <CallOutlinedIcon fontSize="small" />
      </IconButton>
    </Stack>
  );
};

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
  const logoSrc = "/SOFTECH-logo-minimal.png";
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
    <Box sx={{ height: "100vh", height: "100dvh", minHeight: 0, display: "flex", flexDirection: { xs: "column", md: "row" }, overflow: "hidden", bgcolor: "background.default" }}>
      {/* ───── Brand panel ───── */}
      <Box
        sx={{
          flex: { xs: "0 0 26%", md: "0 0 49%" },
          color: "#fff",
          px: { xs: 2, md: 8 },
          py: { xs: 1.5, md: 6 },
          display: "flex",
          flexDirection: "column",
          justifyContent: { xs: "flex-start", md: "space-between" },
          "@media (max-height: 700px)": {
            flex: { xs: "0 0 25%", md: "0 0 49%" },
            py: { xs: 1, md: 6 },
          },
          position: "relative",
          overflow: "hidden",
          background: `linear-gradient(160deg, rgba(7, 24, 58, 0.86) 0%, rgba(13, 54, 112, 0.78) 100%), url("/login-tech-background.png") center / cover no-repeat`,
        }}
      >
        <Stack direction="row" spacing={{ xs: 1.25, md: 1.75 }} sx={{ alignItems: "center", minHeight: { xs: 54, md: 68 } }}>
          <Box
            component="img"
            src={logoSrc}
            alt="Absoftech monogram"
            sx={{
              width: { xs: 54, md: 68 },
              height: { xs: 54, md: 68 },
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

        <Box sx={{ my: { xs: 1.75, md: 6 }, position: "relative", zIndex: 1, "@media (max-height: 700px)": { my: { xs: 0.75, md: 6 } } }}>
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
      <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", px: { xs: 2, md: 8 }, py: { xs: 0.5, md: 4 }, mt: { xs: -2.5, md: 0 }, position: "relative", zIndex: 1, bgcolor: { xs: "background.default", md: "transparent" }, borderTopLeftRadius: { xs: 3, md: 0 }, borderTopRightRadius: { xs: 3, md: 0 } }}>
        <Stack direction="row" sx={{ display: { xs: "none", md: "flex" }, justifyContent: "flex-end", alignItems: "center", gap: 0.75, color: "text.secondary", fontSize: "0.75rem" }}>
          <VerifiedUserOutlinedIcon sx={{ fontSize: 16, color: accent }} /> Secure school portal
        </Stack>

        <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "center", width: "100%", maxWidth: 440, mx: "auto", py: { xs: 0, md: 3 } }}>
          <Box
            sx={{
              width: "100%",
              px: { xs: 2, md: 0 },
              py: { xs: 2.25, md: 0 },
              border: { xs: "1px solid", md: "none" },
              borderColor: "divider",
              borderRadius: { xs: 3, md: 0 },
              bgcolor: { xs: "background.paper", md: "transparent" },
              boxShadow: { xs: "0 12px 32px rgba(15, 23, 42, 0.08)", md: "none" },
              "@media (max-height: 700px)": {
                py: { xs: 1.25, md: 0 },
              },
            }}
          >
            {isLoading ? (
              <Box sx={{ textAlign: "center" }}><CircularProgress size={28} /></Box>
            ) : (
              <>
              <Box sx={{ display: { xs: "none", md: "block" } }}>
                <Typography sx={{ color: accent, letterSpacing: "0.16em", fontSize: "0.7rem", fontWeight: 700 }}>WELCOME BACK</Typography>
                <Typography component="h1" sx={{ fontWeight: 800, fontSize: "2rem", letterSpacing: "-0.02em", mt: 0.5, lineHeight: 1.15 }}>
                  Sign in to your account
                </Typography>
                <Typography sx={{ color: "text.secondary", mt: 1, mb: 3, fontSize: "0.9rem" }}>
                  Choose your account to get started.
                </Typography>
              </Box>

              {error && (
                <Alert severity="error" sx={{ mb: { xs: 1, md: 2 }, py: { xs: 0, md: 0.5 } }} onClose={clearError}>
                  {error}
                </Alert>
              )}

              <Box component="form" onSubmit={handleSubmit} noValidate>
                <Typography sx={{ ...labelSx, mb: { xs: 0.35, md: 0.75 }, fontSize: { xs: "0.72rem", md: "0.8rem" } }}>School code</Typography>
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
                  sx={{ mb: { xs: 0.5, md: 1 }, ...fieldSx, "& .MuiInputBase-input": { py: { xs: 1, md: 1.5 }, fontSize: { xs: "0.84rem", md: "0.92rem" } } }}
                />

                {loginOptions.length > 0 && (
                  <>
                    <Typography sx={{ ...labelSx, mb: { xs: 0.35, md: 0.75 }, fontSize: { xs: "0.72rem", md: "0.8rem" } }}>Select account</Typography>
                    <FormControl fullWidth sx={{ mb: { xs: 1, md: 2.25 } }}>
                      <Select
                        value={selectedUserId}
                        onChange={handleAccountChange}
                        displayEmpty
                        sx={{ borderRadius: 2, bgcolor: "background.paper", "& .MuiSelect-select": { py: { xs: 1, md: 1.4 }, fontWeight: 600 } }}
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

                    {isAdminLogin && (
                      <>
                        <Typography sx={{ ...labelSx, mb: { xs: 0.35, md: 0.75 }, fontSize: { xs: "0.72rem", md: "0.8rem" } }}>Password</Typography>
                        <TextField
                          placeholder="Enter your password"
                          type={showPassword ? "text" : "password"}
                          fullWidth
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          sx={{ mb: { xs: 1, md: 2.5 }, ...fieldSx, "& .MuiInputBase-input": { py: { xs: 1, md: 1.5 }, fontSize: { xs: "0.84rem", md: "0.92rem" } } }}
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
                        <Typography sx={{ ...labelSx, mb: { xs: 0.35, md: 0.75 }, fontSize: { xs: "0.72rem", md: "0.8rem" } }}>5-digit PIN</Typography>
                        <Stack direction="row" spacing={{ xs: 0.75, md: 1 }} sx={{ mb: { xs: 0.5, md: 1 }, justifyContent: "space-between" }}>
                          {pinDigits.map((d, i) => (
                            <TextField
                              key={i}
                              value={d}
                              onChange={(e) => handlePinChange(i, e.target.value)}
                              onKeyDown={(e) => handlePinKeyDown(i, e)}
                              onPaste={handlePinPaste}
                              inputRef={(el) => (pinRefs.current[i] = el)}
                              type={showPassword ? "text" : "password"}
                              inputProps={{ inputMode: "numeric", maxLength: 1, "aria-label": `PIN digit ${i + 1}`, style: { textAlign: "center", fontWeight: 800, fontSize: "1.1rem", padding: "9px 0" } }}
                              sx={{ flex: 1, ...fieldSx }}
                            />
                          ))}
                        </Stack>
                        <Button size="small" onClick={() => setShowPassword((p) => !p)} sx={{ mb: { xs: 1, md: 2 }, py: 0, minHeight: 28, textTransform: "none", color: accent }}>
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
                      sx={{ py: { xs: 1.1, md: 1.5 }, borderRadius: 2, fontWeight: 700, textTransform: "none", fontSize: { xs: "0.9rem", md: "0.98rem" }, bgcolor: accent, "&:hover": { bgcolor: deep } }}
                    >
                      {submitting ? <CircularProgress size={24} sx={{ color: "white" }} /> : isAdminLogin ? "Sign in" : "Enter Class"}
                    </Button>
                  </>
                )}
              </Box>

              <Stack direction="row" spacing={1.25} sx={{ display: { xs: "none", md: "flex" }, mt: 3, p: 1.75, borderRadius: 2, bgcolor: "action.hover", alignItems: "center" }}>
                <LockOutlinedIcon sx={{ color: accent, fontSize: 20 }} />
                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: "0.8rem" }}>Need help signing in?</Typography>
                  <Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }}>Contact the school administrator for account details.</Typography>
                </Box>
              </Stack>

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
