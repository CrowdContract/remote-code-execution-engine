/**
 * In-process metrics store.
 * Exposes counters & histograms consumed by GET /metrics.
 * Drop-in replacement: swap with prom-client for Prometheus scraping.
 */
"use strict";

const store = {
  jobs_total:        0,
  jobs_success:      0,
  jobs_failed:       0,
  jobs_timeout:      0,
  execution_ms:      [],   // rolling window of last 1000 durations
  by_language:       {},   // { javascript: N, python: N, ... }
};

function record(language, durationMs, status) {
  store.jobs_total++;
  if (status === "success") store.jobs_success++;
  else if (status === "timeout") store.jobs_timeout++;
  else store.jobs_failed++;

  store.execution_ms.push(durationMs);
  if (store.execution_ms.length > 1000) store.execution_ms.shift();

  store.by_language[language] = (store.by_language[language] || 0) + 1;
}

function summary() {
  const ms = store.execution_ms;
  const sorted = [...ms].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 0;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  const p99 = sorted[Math.floor(sorted.length * 0.99)] ?? 0;
  const avg = ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 0;

  return {
    jobs_total:   store.jobs_total,
    jobs_success: store.jobs_success,
    jobs_failed:  store.jobs_failed,
    jobs_timeout: store.jobs_timeout,
    latency_ms: { avg: +avg.toFixed(2), p50, p95, p99 },
    by_language:  store.by_language,
  };
}

module.exports = { record, summary };
