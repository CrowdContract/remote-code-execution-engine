/**
 * Execution routes.
 *
 * POST /execute        — async: enqueue job, return job ID immediately
 * POST /execute/sync   — sync:  run and wait, return result (max 30 s)
 * GET  /jobs           — list all jobs (id, language, status, duration)
 * GET  /jobs/:id       — get full job result
 */
"use strict";

const express  = require("express");
const router   = express.Router();
const queue    = require("../queue/jobQueue");
const executor = require("../executors");
const { validateExecuteRequest } = require("../middleware/validate");
const { execution } = require("../config");

// ── Async execution ──────────────────────────────────────────────────────────

router.post("/execute", validateExecuteRequest, (req, res) => {
  const { language, code } = req.body;
  const job = queue.submit(language, code);

  res.status(202).json({
    jobId:     job.id,
    status:    job.status,
    pollUrl:   `/jobs/${job.id}`,
    message:   "Job queued. Poll pollUrl for results.",
  });
});

// ── Synchronous execution (convenience endpoint) ─────────────────────────────

router.post("/execute/sync", validateExecuteRequest, async (req, res, next) => {
  const { language, code } = req.body;
  const startedAt = Date.now();

  try {
    const result = await executor.execute(language, code);
    res.json({
      language,
      stdout:    result.stdout,
      stderr:    result.stderr,
      exitCode:  result.exitCode,
      durationMs: Date.now() - startedAt,
    });
  } catch (err) {
    next(err);
  }
});

// ── Job management ────────────────────────────────────────────────────────────

router.get("/jobs", (req, res) => {
  res.json({ jobs: queue.listJobs() });
});

router.get("/jobs/:id", (req, res) => {
  const job = queue.getJob(req.params.id);
  if (!job) return res.status(404).json({ error: "Job not found" });

  // Don't leak the raw code in the response
  const { code: _code, ...safe } = job;
  res.json(safe);
});

module.exports = router;
