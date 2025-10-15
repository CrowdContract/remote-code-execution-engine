/**
 * Central configuration — reads from environment variables with safe defaults.
 */
"use strict";

module.exports = {
  server: {
    port: parseInt(process.env.PORT || "3000", 10),
    env: process.env.NODE_ENV || "development",
  },

  execution: {
    // Maximum wall-clock time (ms) a job may run before being killed
    timeoutMs: parseInt(process.env.EXEC_TIMEOUT_MS || "10000", 10),
    // Maximum memory a container may use (Docker --memory flag)
    memoryLimit: process.env.EXEC_MEMORY_LIMIT || "128m",
    // Maximum CPU share (Docker --cpus flag)
    cpuLimit: process.env.EXEC_CPU_LIMIT || "0.5",
    // Directory on the HOST that is bind-mounted into containers
    workDir: process.env.EXEC_WORK_DIR || "/tmp/rcee-jobs",
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_WINDOW_MS || "60000", 10), // 1 minute
    max: parseInt(process.env.RATE_MAX || "30", 10),               // 30 req / min
  },

  queue: {
    concurrency: parseInt(process.env.QUEUE_CONCURRENCY || "4", 10),
  },

  supportedLanguages: ["javascript", "python", "cpp", "cuda"],
};
