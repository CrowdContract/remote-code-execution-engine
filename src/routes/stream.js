/**
 * WebSocket streaming endpoint.
 * Clients connect to ws://host/stream and send:
 *   { language: "javascript", code: "..." }
 *
 * The server streams stdout/stderr lines back in real time as JSON frames:
 *   { type: "stdout", data: "Hello World" }
 *   { type: "stderr", data: "some error" }
 *   { type: "done",   exitCode: 0, durationMs: 123 }
 *   { type: "error",  message: "..." }
 */
"use strict";

const { WebSocketServer } = require("ws");
const { spawn }           = require("child_process");
const { Script, createContext } = require("vm");
const fs                  = require("fs");
const path                = require("path");
const os                  = require("os");
const { execution, supportedLanguages } = require("../config");
const { AUTH_ENABLED }    = require("../middleware/auth");
const logger              = require("../utils/logger");

const MAX_CODE_LENGTH = 64 * 1024;

function send(ws, obj) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj));
}

/**
 * Stream JavaScript execution via vm (in-process).
 */
async function streamJS(ws, code) {
  const start = Date.now();
  const stdout = [];
  const sandbox = {
    console: {
      log:   (...a) => { const line = a.map(String).join(" "); stdout.push(line); send(ws, { type: "stdout", data: line }); },
      error: (...a) => { send(ws, { type: "stderr", data: a.map(String).join(" ") }); },
      warn:  (...a) => { send(ws, { type: "stderr", data: "[warn] " + a.map(String).join(" ") }); },
    },
    Math, JSON, parseInt, parseFloat, isNaN, isFinite,
    Array, Object, String, Number, Boolean, Date, RegExp, Error, Map, Set, Promise,
  };
  try {
    const script = new Script(code);
    script.runInNewContext(createContext(sandbox), { timeout: execution.timeoutMs });
    send(ws, { type: "done", exitCode: 0, durationMs: Date.now() - start });
  } catch (err) {
    const timedOut = err.code === "ERR_SCRIPT_EXECUTION_TIMEOUT";
    send(ws, { type: "stderr", data: err.message });
    send(ws, { type: "done", exitCode: timedOut ? 124 : 1, durationMs: Date.now() - start });
  }
}

/**
 * Stream Docker-based execution (Python / C++ / CUDA).
 */
function streamDocker(ws, language, code) {
  const start  = Date.now();
  const ext    = { python: "py", cpp: "cpp", cuda: "cu" }[language];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rcee-"));
  const src    = path.join(tmpDir, `solution.${ext}`);
  fs.writeFileSync(src, code, "utf8");

  const IMAGES = {
    python: { image: "python:3.11-slim",                        cmd: ["python", "/code/solution.py"],                                                    file: "/code/solution.py" },
    cpp:    { image: "gcc:13",                                   cmd: ["sh", "-c", "g++ -O2 -o /tmp/a.out /code/solution.cpp && /tmp/a.out"],             file: "/code/solution.cpp" },
    cuda:   { image: "nvidia/cuda:12.3.0-devel-ubuntu22.04",    cmd: ["sh", "-c", "nvcc -o /tmp/a.out /code/solution.cu && /tmp/a.out"],                 file: "/code/solution.cu", gpus: true },
  };

  const { image, cmd, file, gpus } = IMAGES[language];
  const args = [
    "run", "--rm", "--network", "none",
    "--memory", execution.memoryLimit,
    "--cpus",   execution.cpuLimit,
    "--pids-limit", "64",
    "--read-only", "--tmpfs", "/tmp:size=64m",
    "-v", `${src}:${file}:ro`,
  ];
  if (gpus) args.push("--gpus", "all");
  args.push(image, ...cmd);

  const proc = spawn("docker", args, { timeout: execution.timeoutMs });

  proc.stdout.on("data", (d) => d.toString().split("\n").filter(Boolean).forEach((line) => send(ws, { type: "stdout", data: line })));
  proc.stderr.on("data", (d) => d.toString().split("\n").filter(Boolean).forEach((line) => send(ws, { type: "stderr", data: line })));

  proc.on("close", (code, signal) => {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    const exitCode = signal === "SIGTERM" ? 124 : (code ?? 1);
    send(ws, { type: "done", exitCode, durationMs: Date.now() - start });
  });

  // Kill on WS close
  ws.on("close", () => { try { proc.kill(); } catch (_) {} });
}

/**
 * Attach WebSocket server to the HTTP server.
 * @param {import('http').Server} httpServer
 */
function attachWebSocket(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: "/stream" });

  wss.on("connection", (ws, req) => {
    logger.info("ws: client connected", { ip: req.socket.remoteAddress });

    ws.on("message", (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); }
      catch { return send(ws, { type: "error", message: "Invalid JSON" }); }

      const { language, code, apiKey } = msg;

      // Auth check
      if (AUTH_ENABLED) {
        const { VALID_KEYS } = require("../middleware/auth");
        if (!apiKey || !VALID_KEYS?.has(apiKey)) {
          send(ws, { type: "error", message: "Invalid or missing API key" });
          return ws.close();
        }
      }

      if (!language || !supportedLanguages.includes(language)) {
        return send(ws, { type: "error", message: `Unsupported language. Supported: ${supportedLanguages.join(", ")}` });
      }
      if (!code || typeof code !== "string" || code.length > MAX_CODE_LENGTH) {
        return send(ws, { type: "error", message: "Missing or oversized code field" });
      }

      send(ws, { type: "started", language });

      if (language === "javascript") {
        streamJS(ws, code);
      } else {
        streamDocker(ws, language, code);
      }
    });

    ws.on("close", () => logger.info("ws: client disconnected"));
    ws.on("error", (err) => logger.error("ws: error", { error: err.message }));
  });

  logger.info("WebSocket streaming enabled at ws://host/stream");
  return wss;
}

module.exports = { attachWebSocket };
