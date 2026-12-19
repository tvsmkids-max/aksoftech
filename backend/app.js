"use strict";

require("express-async-errors");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const mongoSanitize = require("express-mongo-sanitize");
const cookieParser = require("cookie-parser");
const path = require("path");
const dashboardRoutes = require("./routes/dashboard.routes");

const env = require("./config/env");
const corsOptions = require("./config/cors");
const logger = require("./utils/logger");
const {
  errorHandler,
  notFoundHandler,
} = require("./middlewares/errorHandler.middleware");
const { auditMiddleware } = require("./middlewares/audit.middleware");
const routes = require("./routes/index");

const app = express();

// ─── Security Headers ─────────────────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    // The API only serves JSON, so nothing needs to load or run in a browser.
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
      },
    },
  }),
);

// ─── CORS ─────────────────────────────────────────────────────────────────────
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

// ═══════════════════════════════════════════════════════════════════════════
//   RATE LIMITERS — Tuned for production school usage (25+ concurrent users)
// ═══════════════════════════════════════════════════════════════════════════

// Global API limit — allows heavy normal usage
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 3000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again in a few minutes.",
    statusCode: 429,
  },
  skip: (req) => req.path === "/api/v1/health",
});

// Login limit — protects against brute force but allows normal logins
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60, // failed attempts per IP (a school shares one IP; successful logins are not counted)
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message:
      "Too many login attempts from your network. Please wait 15 minutes and try again.",
    statusCode: 429,
  },
  skipSuccessfulRequests: true,
});

// Auth refresh limit — generous, supports auto-refresh every 7 days
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many token refresh attempts.",
    statusCode: 429,
  },
});

// Attendance marking — high limit since it's the main daily action
const attendanceLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many attendance updates. Please wait a moment.",
    statusCode: 429,
  },
});

// Apply limiters
// How long the server itself took (shows in the browser's Network > Timing as
// "Server Timing") and a log line for slow requests, so slow pages can be traced
// to the server, the database or just the network.
app.use("/api/", (req, res, next) => {
  const start = process.hrtime.bigint();
  const ms = () => Number(process.hrtime.bigint() - start) / 1e6;
  const writeHead = res.writeHead;
  res.writeHead = function patchedWriteHead(...args) {
    if (!res.headersSent) res.setHeader("Server-Timing", `app;dur=${ms().toFixed(0)}`);
    return writeHead.apply(this, args);
  };
  res.on("finish", () => {
    const took = ms();
    if (took > 1000 && req.path !== "/health") logger.warn(`[slow] ${req.method} ${req.originalUrl.split("?")[0]} ${took.toFixed(0)}ms`);
  });
  next();
});
app.use("/api/", globalLimiter);
app.use("/api/v1/auth/login", loginLimiter);
app.use("/api/v1/owner/login", loginLimiter);
app.use("/api/v1/owner/login-options", loginLimiter);
app.use("/api/v1/auth/school", loginLimiter);
app.use("/api/v1/auth/login-options", loginLimiter);
app.use("/api/v1/auth/refresh", refreshLimiter);
app.use("/api/v1/attendance/mark", attendanceLimiter);

// ─── Body Parsers ─────────────────────────────────────────────────────────────
// Backup files are far larger than normal requests; only these two routes may carry them.
app.use(["/api/v1/backup/validate", "/api/v1/backup/restore"], express.json({ limit: "100mb" }));
app.use(/^\/api\/v1\/owner\/schools\/[^/]+\/(backup-validate|restore)$/, express.json({ limit: "100mb" }));
app.use("/api/v1/owner/system/restore-platform", express.json({ limit: "20mb" }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser());

// ─── Data Sanitization ────────────────────────────────────────────────────────
app.use(
  mongoSanitize({
    replaceWith: "_",
    onSanitize: ({ req, key }) => {
      logger.warn(`Sanitized dangerous key: ${key} from ${req.ip}`);
    },
  }),
);

// ─── Compression ──────────────────────────────────────────────────────────────
app.use(
  compression({
    filter: (req, res) => {
      if (req.headers["x-no-compression"]) return false;
      return compression.filter(req, res);
    },
    threshold: 1024,
  }),
);

// ─── Dashboard Routes (for Teacher Dashboard endpoints) ──────────────────────
app.use("/api/v1/dashboard", dashboardRoutes);

// ─── HTTP Logging ─────────────────────────────────────────────────────────────
// Never write management access keys into the logs.
morgan.token("url", (req) =>
  String(req.originalUrl || req.url).replace(
    /(\/management\/)(?!admin\/)[^/?]+/,
    "$1[redacted]",
  ),
);
if (env.NODE_ENV !== "test") {
  app.use(
    morgan("combined", {
      stream: logger.stream,
      skip: (req) => req.path === "/api/v1/health",
    }),
  );
}

// ─── Static Files ─────────────────────────────────────────────────────────────
app.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"), {
    maxAge: "1d",
    etag: true,
  }),
);

// ─── Audit Middleware ─────────────────────────────────────────────────────────
app.use(auditMiddleware);

// ─── Trust Proxy ──────────────────────────────────────────────────────────────
app.set("trust proxy", 1);

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use("/api/v1", routes);

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use(notFoundHandler);

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use(errorHandler);

module.exports = app;
