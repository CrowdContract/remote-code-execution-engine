/**
 * Health & observability routes.
 *
 * GET /health   — liveness probe (always 200 if process is alive)
 * GET /ready    — readiness probe (checks Docker availability)
 * GET /metrics  — execution statistics
 */
"use strict";

const express  = require("express");
const router   = express.Router();
const { exec } = require("child_process");
const metrics  = require("../utils/metrics");
const { supportedLanguages, server } = require("../config");

router.get("/", (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>RCEE — Remote Code Execution Engine</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #0f0f0f; color: #e0e0e0; font-family: 'Segoe UI', sans-serif; padding: 40px; }
    h1 { color: #76b900; font-size: 2rem; margin-bottom: 6px; }
    .sub { color: #888; margin-bottom: 40px; font-size: 1rem; }
    .badge { display: inline-block; background: #76b900; color: #000; font-size: 0.7rem; font-weight: bold; padding: 2px 8px; border-radius: 4px; margin-left: 10px; vertical-align: middle; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px; }
    .card { background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 8px; padding: 20px; }
    .card h3 { color: #76b900; margin-bottom: 12px; font-size: 0.95rem; text-transform: uppercase; letter-spacing: 1px; }
    .endpoint { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 10px; }
    .method { font-size: 0.7rem; font-weight: bold; padding: 2px 6px; border-radius: 3px; min-width: 44px; text-align: center; margin-top: 2px; }
    .post { background: #1a4a1a; color: #76b900; border: 1px solid #76b900; }
    .get  { background: #1a2a4a; color: #4a9eff; border: 1px solid #4a9eff; }
    .ws   { background: #3a1a4a; color: #c084fc; border: 1px solid #c084fc; }
    .path { font-family: monospace; font-size: 0.9rem; color: #fff; }
    .desc { font-size: 0.8rem; color: #888; margin-top: 2px; }
    .langs { display: flex; gap: 8px; flex-wrap: wrap; }
    .lang { background: #222; border: 1px solid #333; border-radius: 4px; padding: 6px 14px; font-size: 0.85rem; }
    .lang.cuda { border-color: #76b900; color: #76b900; }
    pre { background: #111; border: 1px solid #2a2a2a; border-radius: 6px; padding: 16px; font-size: 0.82rem; overflow-x: auto; color: #ccc; line-height: 1.6; }
    .status { display: flex; align-items: center; gap: 8px; margin-bottom: 30px; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #76b900; animation: pulse 2s infinite; }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
    a { color: #76b900; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <h1>⚡ Remote Code Execution Engine <span class="badge">v2.0</span></h1>
  <p class="sub">Multi-language · Docker-sandboxed · GPU/CUDA-ready · Production-grade</p>

  <div class="status">
    <div class="dot"></div>
    <span style="color:#76b900;font-weight:bold;">Server Online</span>
    <span style="color:#555;">— Node.js ${process.version} · PID ${process.pid} · Uptime ${Math.floor(process.uptime())}s</span>
  </div>

  <div class="grid">
    <div class="card">
      <h3>🌐 HTTP Endpoints</h3>
      <div class="endpoint"><span class="method post">POST</span><div><div class="path">/execute</div><div class="desc">Async job — returns job ID immediately</div></div></div>
      <div class="endpoint"><span class="method post">POST</span><div><div class="path">/execute/sync</div><div class="desc">Synchronous — waits for result</div></div></div>
      <div class="endpoint"><span class="method get">GET</span><div><div class="path">/jobs</div><div class="desc">List all submitted jobs</div></div></div>
      <div class="endpoint"><span class="method get">GET</span><div><div class="path">/jobs/:id</div><div class="desc">Get result of a specific job</div></div></div>
      <div class="endpoint"><span class="method get">GET</span><div><div class="path">/metrics</div><div class="desc">Latency stats (p50/p95/p99)</div></div></div>
      <div class="endpoint"><span class="method get">GET</span><div><div class="path">/health · /ready</div><div class="desc">Liveness &amp; readiness probes</div></div></div>
      <div class="endpoint"><span class="method ws">WS</span><div><div class="path">ws://localhost:3000/stream</div><div class="desc">Live streaming output</div></div></div>
    </div>

    <div class="card">
      <h3>🚀 Supported Languages</h3>
      <div class="langs">
        <div class="lang">JavaScript</div>
        <div class="lang">Python</div>
        <div class="lang">C++</div>
        <div class="lang cuda">⚡ CUDA / GPU</div>
      </div>
      <br/>
      <p style="font-size:0.82rem;color:#666;">Python, C++, and CUDA run in isolated Docker containers with no network access, memory limits, and CPU caps.</p>
    </div>

    <div class="card">
      <h3>🔒 Security</h3>
      <ul style="font-size:0.85rem;color:#aaa;padding-left:18px;line-height:2">
        <li>API Key authentication</li>
        <li>Rate limiting (30 req/min)</li>
        <li>Docker network isolation</li>
        <li>Memory + CPU hard limits</li>
        <li>Fork bomb prevention</li>
        <li>Read-only container filesystem</li>
        <li>Execution timeout (10s)</li>
      </ul>
    </div>
  </div>

  <div class="card" style="margin-bottom:20px;">
    <h3>⚡ Quick Test</h3>
    <pre>curl -X POST http://localhost:3000/execute/sync \\
  -H "Content-Type: application/json" \\
  -d '{"language":"javascript","code":"console.log(\\"Hello NVIDIA!\\")"}'</pre>
  </div>

  <div class="card">
    <h3>🎮 CUDA GPU Example</h3>
    <pre>curl -X POST http://localhost:3000/execute/sync \\
  -H "Content-Type: application/json" \\
  -d '{
    "language": "cuda",
    "code": "#include &lt;stdio.h&gt;\\n__global__ void hello(){ printf(\\"GPU thread %d\\\\n\\", threadIdx.x); }\\nint main(){ hello&lt;&lt;&lt;1,4&gt;&gt;&gt;(); cudaDeviceSynchronize(); }"
  }'</pre>
    <p style="font-size:0.8rem;color:#555;margin-top:10px;">Requires Docker + NVIDIA Container Toolkit</p>
  </div>

  <p style="margin-top:30px;color:#444;font-size:0.8rem;">
    <a href="/health">/health</a> · <a href="/ready">/ready</a> · <a href="/metrics">/metrics</a> · <a href="/jobs">/jobs</a>
  </p>
</body>
</html>`);
});

router.get("/health", (req, res) => {
  res.json({ status: "ok", uptime: process.uptime(), pid: process.pid });
});

router.get("/ready", (req, res) => {
  exec("docker info --format '{{.ServerVersion}}'", (err, stdout) => {
    const dockerOk = !err && stdout.trim().length > 0;
    res.status(dockerOk ? 200 : 503).json({
      status:            dockerOk ? "ready" : "degraded",
      docker:            dockerOk ? "available" : "unavailable",
      supportedLanguages,
      nodeVersion:       process.version,
      environment:       server.env,
    });
  });
});

router.get("/metrics", (req, res) => {
  res.json(metrics.summary());
});

module.exports = router;
