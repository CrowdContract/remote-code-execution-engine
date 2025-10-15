/**
 * Generic Docker-based executor.
 * Writes user code to a temp file, bind-mounts it into a container,
 * runs it with strict resource limits, and captures stdout/stderr.
 *
 * Requires Docker to be installed and the daemon to be running.
 */
"use strict";

const { execFile } = require("child_process");
const fs           = require("fs");
const path         = require("path");
const os           = require("os");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);

const { execution } = require("../config");
const logger        = require("../utils/logger");

/**
 * Language → Docker image + run command factory.
 * Each entry returns the argv array passed to `docker run`.
 */
const RUNNERS = {
  python: (hostFile) => ({
    image: "python:3.11-slim",
    cmd:   ["python", "/code/solution.py"],
    file:  { host: hostFile, container: "/code/solution.py" },
  }),

  cpp: (hostFile) => ({
    image: "gcc:13",
    // Compile then run in one shell command
    cmd:   ["sh", "-c", "g++ -O2 -o /tmp/a.out /code/solution.cpp && /tmp/a.out"],
    file:  { host: hostFile, container: "/code/solution.cpp" },
  }),

  cuda: (hostFile) => ({
    // nvidia/cuda image — GPU access requires `--gpus all` and nvidia-container-toolkit
    image: "nvidia/cuda:12.3.0-devel-ubuntu22.04",
    cmd:   ["sh", "-c", "nvcc -o /tmp/a.out /code/solution.cu && /tmp/a.out"],
    file:  { host: hostFile, container: "/code/solution.cu" },
    gpus:  true,
  }),
};

/**
 * @param {string} language
 * @param {string} code
 * @returns {Promise<{stdout: string, stderr: string, exitCode: number}>}
 */
async function execute(language, code) {
  const runner = RUNNERS[language];
  if (!runner) throw new Error(`No Docker runner for language: ${language}`);

  // Write code to a temp file
  const tmpDir  = fs.mkdtempSync(path.join(os.tmpdir(), "rcee-"));
  const ext     = { python: "py", cpp: "cpp", cuda: "cu" }[language];
  const srcFile = path.join(tmpDir, `solution.${ext}`);
  fs.writeFileSync(srcFile, code, "utf8");

  const { image, cmd, file, gpus } = runner(srcFile);

  // Build docker run argv
  const dockerArgs = [
    "run",
    "--rm",
    "--network", "none",                          // no internet access
    "--memory",  execution.memoryLimit,
    "--cpus",    execution.cpuLimit,
    "--pids-limit", "64",                         // prevent fork bombs
    "--read-only",                                // read-only root fs
    "--tmpfs", "/tmp:size=64m",                   // writable /tmp only
    "-v", `${srcFile}:${file.container}:ro`,      // bind-mount source
  ];

  if (gpus) dockerArgs.push("--gpus", "all");

  dockerArgs.push(image, ...cmd);

  logger.debug("docker run", { dockerArgs });

  try {
    const { stdout, stderr } = await execFileAsync("docker", dockerArgs, {
      timeout: execution.timeoutMs,
      maxBuffer: 1024 * 1024, // 1 MB output cap
    });
    return { stdout: stdout.trim(), stderr: stderr.trim(), exitCode: 0 };
  } catch (err) {
    const timedOut = err.killed || err.signal === "SIGTERM";
    return {
      stdout:   (err.stdout || "").trim(),
      stderr:   timedOut
        ? `Execution timed out after ${execution.timeoutMs}ms`
        : (err.stderr || err.message || "").trim(),
      exitCode: timedOut ? 124 : (err.code ?? 1),
    };
  } finally {
    // Clean up temp directory
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  }
}

module.exports = { execute };
