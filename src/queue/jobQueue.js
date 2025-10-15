/**
 * Async job queue with persistent storage.
 * Jobs survive server restarts via the file-based store.
 */
"use strict";

const { randomUUID } = require("crypto");
const { queue }      = require("../config");
const executor       = require("../executors");
const metrics        = require("../utils/metrics");
const logger         = require("../utils/logger");
const store          = require("../utils/store");

/** @type {Array<() => void>} */
const pending = [];
let activeWorkers = 0;

function drainQueue() {
  while (activeWorkers < queue.concurrency && pending.length > 0) {
    const work = pending.shift();
    activeWorkers++;
    work().finally(() => {
      activeWorkers--;
      drainQueue();
    });
  }
}

function submit(language, code) {
  const id  = randomUUID();
  const job = { id, language, code, status: "queued", createdAt: Date.now() };
  store.set(id, job);
  logger.info("job queued", { jobId: id, language });

  pending.push(async () => {
    job.status    = "running";
    job.startedAt = Date.now();
    store.set(id, job);

    try {
      const result   = await executor.execute(language, code);
      job.stdout     = result.stdout;
      job.stderr     = result.stderr;
      job.exitCode   = result.exitCode;
      job.status     = result.exitCode === 0 ? "done" : "error";
      job.finishedAt = Date.now();
      job.durationMs = job.finishedAt - job.startedAt;

      const metricStatus = result.exitCode === 124 ? "timeout"
                         : result.exitCode === 0   ? "success" : "failed";
      metrics.record(language, job.durationMs, metricStatus);
      logger.info("job finished", { jobId: id, status: job.status, durationMs: job.durationMs });
    } catch (err) {
      job.status     = "error";
      job.stderr     = err.message;
      job.exitCode   = 1;
      job.finishedAt = Date.now();
      job.durationMs = job.finishedAt - job.startedAt;
      metrics.record(language, job.durationMs, "failed");
      logger.error("job error", { jobId: id, error: err.message });
    }
    store.set(id, job);
  });

  drainQueue();
  return job;
}

function getJob(id)  { return store.get(id); }
function listJobs()  {
  return store.list().map(({ id, language, status, createdAt, durationMs }) => ({
    id, language, status, createdAt, durationMs,
  }));
}

module.exports = { submit, getJob, listJobs };
