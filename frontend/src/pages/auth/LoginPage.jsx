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
import { useSnackbar } from "notistack";
import useAuth from "../../hooks/useAuth";
import authApi from "../../api/authApi";
import { canOpenPath } from "../../utils/routeAccess";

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

const BouncingDots = () => (
  <Box aria-hidden sx={{ display: "flex", gap: "4px", height: 6, alignItems: "center", "@keyframes dotBounce": { "0%,80%,100%": { transform: "translateY(0)" }, "40%": { transform: "translateY(-3px)" } } }}>
    {[0, 1, 2].map((i) => (
      <Box key={i} component="span" sx={{ width: 5, height: 5, borderRadius: "50%", bgcolor: "#FFFFFF", animation: "dotBounce 1s infinite ease-in-out", animationDelay: `${i * 0.15}s` }} />
    ))}
  </Box>
);

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { enqueueSnackbar } = useSnackbar();
  // Phones (< 768px) and larger screens get their own layout; the form itself is shared.
  const isMobile = useMediaQuery("(max-width:767px)");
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
  const busy = submitting || isLoading;
  const canSubmit =
    !!selectedUserId && !submitting && (isAdminLogin ? !!password : isClassLogin ? classPin.length === 5 : false);

  // ── Flat design tokens (match the reference exactly) ──
  const PURPLE = "#654EA3";
  const BLUE = "#0084FF";
  const GREEN = "#2E8B57";
  const ICON = "#555555";

  const labelSx = { display: "block", fontSize: 12, fontWeight: 600, color: "#111827", mb: "6px", lineHeight: "18px" };
  const fieldSx = {
    "& .MuiOutlinedInput-root": {
      height: 44,
      borderRadius: "8px",
      bgcolor: "#FFFFFF",
      px: "14px",
      fontSize: 14,
      color: "#374151",
      "& fieldset": { borderColor: "#C7CCD1", borderWidth: 1 },
      "&:hover fieldset": { borderColor: "#C7CCD1" },
      "&.Mui-focused fieldset": { borderColor: BLUE, borderWidth: 1 },
    },
    "& .MuiInputBase-input": { p: 0, height: "100%", fontSize: 14, "&::placeholder": { color: "#6B7280", opacity: 1 } },
    "& .MuiFormHelperText-root": { m: "6px 0 0", fontSize: 12, lineHeight: "16px" },
    "& .MuiSvgIcon-root": { fontSize: 16, color: ICON },
  };

  const heading = (
    <Box sx={{ textAlign: "center", mb: isMobile ? "20px" : "32px", "@media (max-height:720px)": { mb: "12px" } }}>
      <Typography sx={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.14em", textTransform: "uppercase", color: "#3B5984", lineHeight: 1.5 }}>
        Welcome back
      </Typography>
      <Typography component="h1" sx={{ fontSize: isMobile ? 19 : 21, fontWeight: 700, color: "#111827", lineHeight: 1.3, mt: "2px" }}>
        Sign in to your account
      </Typography>
    </Box>
  );

  const helpBlock = (sx) => (
    <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: "12px", ...sx }}>
      <LockOutlinedIcon sx={{ fontSize: 16, color: "#3B6E9C", flexShrink: 0 }} />
      <Box sx={{ textAlign: "center" }}>
        <Typography sx={{ fontSize: 12, fontWeight: 700, color: "#111827", lineHeight: 1.25 }}>Need help signing in?</Typography>
        <Typography sx={{ fontSize: 12, color: "#4B5563", mt: "2px", lineHeight: 1.3 }}>Contact the school for account details.</Typography>
      </Box>
    </Stack>
  );

  const form = (
    <Box component="form" onSubmit={handleSubmit} noValidate sx={{ display: "flex", flexDirection: "column", gap: "16px", "@media (max-height:720px)": { gap: "10px" } }}>
      <Box>
        <Typography sx={labelSx}>School code</Typography>
        <TextField
          fullWidth
          value={codeInput}
          disabled={busy}
          onChange={(e) => setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))}
          error={!!codeError}
          helperText={codeError || (codeOk ? "School code accepted" : " ")}
          autoComplete="off"
          inputProps={{ "aria-label": "School code" }}
          FormHelperTextProps={{ sx: { color: codeError ? "#D32F2F" : GREEN } }}
          InputProps={{
            endAdornment: loadingOptions ? (
              <InputAdornment position="end"><CircularProgress size={16} /></InputAdornment>
            ) : codeOk ? (
              <InputAdornment position="end"><CheckIcon sx={{ fontSize: 16, color: GREEN }} /></InputAdornment>
            ) : null,
          }}
          sx={fieldSx}
        />
      </Box>

      {(
        <>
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
                  return o ? o.displayName : <Box component="span" sx={{ color: "#6B7280" }}>Select account</Box>;
                }}
                IconComponent={KeyboardArrowDownIcon}
                startAdornment={
                  <InputAdornment position="start" sx={{ mr: "10px" }}>
                    <VerifiedUserOutlinedIcon sx={{ fontSize: 16, color: ICON }} />
                  </InputAdornment>
                }
                sx={{
                  height: 44,
                  borderRadius: "8px",
                  bgcolor: "#FFFFFF",
                  pl: "14px",
                  color: "#374151",
                  "& fieldset": { borderColor: "#C7CCD1", borderWidth: 1 },
                  "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "#C7CCD1" },
                  "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: BLUE, borderWidth: 1 },
                  "&.Mui-disabled": { bgcolor: "#FFFFFF" },
                  "& .MuiSelect-select": { height: "100% !important", boxSizing: "border-box", p: "0 28px 0 0 !important", display: "flex", alignItems: "center", fontSize: 14 },
                  "& .MuiSelect-icon": { fontSize: 16, color: ICON, right: 14 },
                }}
              >
                {loginOptions.map((opt) => (
                  <MenuItem key={opt._id} value={opt._id} sx={{ fontSize: 14, minHeight: 40 }}>
                    {opt.displayName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          {/* Password and PIN share one height so the card never changes size */}
          <Box sx={{ height: 68 }}>
            {!isClassLogin && (
              <>
                <Typography sx={labelSx}>Password</Typography>
                <TextField
                  placeholder="Enter your password"
                  type={showPassword ? "text" : "password"}
                  fullWidth
                  value={password}
                  disabled={!isAdminLogin || busy}
                  onChange={(e) => setPassword(e.target.value)}
                  sx={fieldSx}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start" sx={{ mr: "10px" }}><LockOutlinedIcon /></InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton size="small" edge="end" sx={{ p: 0.25 }} onClick={() => setShowPassword((p) => !p)} aria-label={showPassword ? "Hide password" : "Show password"}>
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
                  <Button size="small" onClick={() => setShowPassword((p) => !p)} sx={{ p: 0, minWidth: 0, minHeight: 18, mb: "6px", fontSize: 12, lineHeight: "18px", textTransform: "none", color: BLUE }}>
                    {showPassword ? "Hide PIN" : "Show PIN"}
                  </Button>
                </Stack>
                <Box sx={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "8px" }}>
                  {pinDigits.map((d, i) => (
                    <TextField
                      key={i}
                      value={d}
                      onChange={(e) => handlePinChange(i, e.target.value)}
                      onKeyDown={(e) => handlePinKeyDown(i, e)}
                      onPaste={handlePinPaste}
                      disabled={busy}
                      inputRef={(el) => (pinRefs.current[i] = el)}
                      type={showPassword ? "text" : "password"}
                      inputProps={{ inputMode: "numeric", maxLength: 1, "aria-label": `PIN digit ${i + 1}`, style: { textAlign: "center", fontWeight: 600, fontSize: 16, padding: 0 } }}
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
              width: isMobile ? "78%" : "68%",
              mx: "auto",
              mt: isMobile ? "12px" : "24px",
              "@media (max-height:720px)": { mt: "4px" },
              height: 44,
              borderRadius: 999,
              bgcolor: BLUE,
              color: "#FFFFFF",
              fontSize: 15,
              fontWeight: 500,
              textTransform: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              transition: "background-color 150ms ease",
              "&:hover": { bgcolor: "#0073E6" },
              "&.Mui-disabled": { bgcolor: BLUE, color: "#FFFFFF", opacity: busy ? 1 : 0.6 },
            }}
          >
            {busy ? (
              <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                <Box component="span" sx={{ lineHeight: "16px" }}>{isClassLogin ? "Enter Class" : "Sign in"}</Box>
                <BouncingDots />
              </Box>
            ) : (
              <>
                {isClassLogin ? "Enter Class" : "Sign in"}
                <ArrowForwardIcon sx={{ fontSize: 16 }} />
              </>
            )}
          </Button>
        </>
      )}
    </Box>
  );

  const cardBody = (
    <>
      {heading}
      {error && (
        <Alert severity="error" sx={{ mb: "12px", py: 0, fontSize: 12 }} onClose={clearError}>
          {error}
        </Alert>
      )}
      {form}
    </>
  );

  const footerLink = { color: "inherit", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "6px" };
  const footerBar = (
    <Box component="footer" sx={{ position: "relative", zIndex: 1, width: "100%", boxSizing: "border-box", bgcolor: "#F8F9FA", borderTop: "1px solid #D1D5DB", py: isMobile ? "8px" : "12px", px: "16px", textAlign: "center", color: "#6B7280", flexShrink: 0 }}>
      <Typography sx={{ fontSize: isMobile ? 11 : 13, color: "#6B7280", lineHeight: 1.3 }}>Powered by ABSOFTECH - Software Solutions</Typography>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", columnGap: "12px", rowGap: "2px", mt: isMobile ? "2px" : "4px", fontSize: isMobile ? 11 : 12 }}>
        <Box component="a" href="mailto:01abhishekwani@gmail.com" sx={footerLink}>
          <MailOutlineIcon sx={{ fontSize: 14 }} /> 01abhishekwani@gmail.com
        </Box>
        <Box component="a" href="tel:+918827587252" sx={footerLink}>
          <CallOutlinedIcon sx={{ fontSize: 14 }} /> +91 8827587252
        </Box>
      </Box>
    </Box>
  );

  const circle = (size, pos) => (
    <Box aria-hidden sx={{ position: "absolute", width: size, height: size, borderRadius: "50%", bgcolor: PURPLE, pointerEvents: "none", zIndex: 0, ...pos }} />
  );

  // ───────────── Phones (< 768px) ─────────────
  if (isMobile) {
    return (
      <Box sx={{ position: "relative", height: "100dvh", width: "100%", boxSizing: "border-box", bgcolor: "#FFFFFF", overflow: "hidden", display: "flex", flexDirection: "column" }}>
        {circle(176, { top: -56, right: -48 })}

        <Box sx={{ position: "relative", zIndex: 1, flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "flex-start" }}>
          <Box
            sx={{
              width: 144,
              height: 144,
              flexShrink: 0,
              mx: "auto",
              mt: 0,
              borderRadius: "50%",
              bgcolor: "#FFFFFF",
              border: "1px solid rgba(229,231,235,0.8)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              "@media (max-height:800px)": { width: 112, height: 112 },
              "@media (max-height:720px)": { width: 92, height: 92 },
            }}
          >
            <Box component="img" src="/absoftech-logo-full-black.png" alt="Absoftech Software Solutions" sx={{ height: 100, width: "auto", "@media (max-height:800px)": { height: 78 }, "@media (max-height:720px)": { height: 64 } }} />
          </Box>

          {/* The third circle sits on the card's lower-right edge */}
          <Box sx={{ position: "relative", width: "82%", maxWidth: 330, mx: "auto", mt: "14px", flexShrink: 0 }}>
            {circle(176, { top: -64, left: -56 })}
            {circle(176, { bottom: -48, right: -48 })}
            <Box sx={{ position: "relative", zIndex: 1, boxSizing: "border-box", bgcolor: "#F2F2F2", borderRadius: "32px", px: "24px", py: "28px", boxShadow: "0 14px 34px rgba(0,0,0,0.12)", "@media (max-height:800px)": { py: "22px" }, "@media (max-height:720px)": { py: "16px" } }}>
              {cardBody}
            </Box>
          </Box>

          {/* min 52px of clear space so the card's bottom-right circle never sits under the text */}
          <Box sx={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center", pt: "48px", position: "relative", zIndex: 1 }}>
            {helpBlock({ px: "16px" })}
          </Box>
        </Box>

        {footerBar}
      </Box>
    );
  }

  // ───────────── Desktop / tablet (>= 768px) ─────────────
  return (
    <Box sx={{ display: "flex", minHeight: "100dvh", width: "100%", overflow: "hidden" }}>
      <Box sx={{ width: { md: "48%", lg: "50%" }, flex: "0 0 auto", bgcolor: PURPLE, display: "flex", alignItems: "center", justifyContent: "center", p: "40px", boxSizing: "border-box" }}>
        <Box sx={{ width: "100%", maxWidth: 380, aspectRatio: "1 / 1", bgcolor: "#FFFFFF", borderRadius: "56px", display: "flex", alignItems: "center", justifyContent: "center", p: "40px", boxSizing: "border-box" }}>
          <Box component="img" src="/absoftech-logo-full-purple.png" alt="Absoftech Software Solutions" sx={{ maxWidth: "70%", maxHeight: "100%", objectFit: "contain" }} />
        </Box>
      </Box>

      <Box sx={{ flex: 1, minWidth: 0, bgcolor: "#FFFFFF", position: "relative", overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        {circle(260, { top: "3%", left: "2%" })}
        {circle(210, { bottom: "9%", right: "4%" })}

        <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", px: "24px", py: "32px", position: "relative", zIndex: 1 }}>
          <Box sx={{ width: "100%", maxWidth: 390, boxSizing: "border-box", bgcolor: "#F2F2F2", borderRadius: "28px", px: "32px", py: "32px", boxShadow: "0 14px 34px rgba(0,0,0,0.12)" }}>
            {cardBody}
            {helpBlock({ mt: "24px" })}
          </Box>
        </Box>

        {footerBar}
      </Box>
    </Box>
  );
};

export default LoginPage;
