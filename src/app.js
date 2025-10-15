/**
 * Express application factory.
 * Separated from server.js so it can be imported in tests without binding a port.
 */
"use strict";

const express      = require("express");
const rateLimit    = require("express-rate-limit");
const { rateLimit: rlCfg } = require("./config");
const executeRoutes  = require("./routes/execute");
const healthRoutes   = require("./routes/health");
const { errorHandler } = require("./middleware/errorHandler");
const { apiKeyAuth }   = require("./middleware/auth");
const logger           = require("./utils/logger");

const app = express();

// ── Body parsing ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: "128kb" }));

// ── Request logging ───────────────────────────────────────────────────────────
app.use((req, _res, next) => {
  logger.debug("incoming request", { method: req.method, path: req.path });
  next();
});

// ── Rate limiting (execution endpoints only) ──────────────────────────────────
const limiter = rateLimit({
  windowMs:        rlCfg.windowMs,
  max:             rlCfg.max,
  standardHeaders: true,
  legacyHeaders:   false,
  message:         { error: "Too many requests, please slow down." },
});
app.use("/execute", limiter);

// ── Authentication (execution + job endpoints) ────────────────────────────────
app.use("/execute", apiKeyAuth);
app.use("/jobs",    apiKeyAuth);

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/", healthRoutes);
app.use("/", executeRoutes);

// ── 404 handler ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use(errorHandler);

module.exports = app;
