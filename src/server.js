/**
 * HTTP + WebSocket server entry point.
 */
"use strict";

const http   = require("http");
const app    = require("./app");
const logger = require("./utils/logger");
const { attachWebSocket } = require("./routes/stream");
const { server: cfg }     = require("./config");

const httpServer = http.createServer(app);

// Attach WebSocket streaming
attachWebSocket(httpServer);

httpServer.listen(cfg.port, () => {
  logger.info("🚀 RCEE server started", {
    port:        cfg.port,
    environment: cfg.env,
    pid:         process.pid,
  });
  logger.info("Endpoints", {
    http: [
      "POST /execute        — async job submission",
      "POST /execute/sync   — synchronous execution",
      "GET  /jobs           — list all jobs",
      "GET  /jobs/:id       — get job result",
      "GET  /health         — liveness probe",
      "GET  /ready          — readiness probe",
      "GET  /metrics        — execution statistics",
    ],
    websocket: "ws://localhost:" + cfg.port + "/stream  — live streaming output",
  });
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────
function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully…`);
  httpServer.close(() => {
    logger.info("Server closed");
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));
process.on("uncaughtException",  (err) => { logger.error("uncaughtException",  { error: err.message }); process.exit(1); });
process.on("unhandledRejection", (err) => { logger.error("unhandledRejection", { error: String(err) }); process.exit(1); });
