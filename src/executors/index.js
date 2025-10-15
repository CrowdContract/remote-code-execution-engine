/**
 * Executor router — picks the right backend for each language.
 *
 * JavaScript runs in-process via the vm sandbox (fast, no Docker needed).
 * Python, C++, and CUDA run inside Docker containers (isolated, safe).
 */
"use strict";

const jsExecutor     = require("./javascript");
const dockerExecutor = require("./docker");

/**
 * @param {string} language
 * @param {string} code
 * @returns {Promise<{stdout: string, stderr: string, exitCode: number}>}
 */
async function execute(language, code) {
  switch (language) {
    case "javascript":
      return jsExecutor.execute(code);

    case "python":
    case "cpp":
    case "cuda":
      return dockerExecutor.execute(language, code);

    default:
      throw new Error(`Unsupported language: ${language}`);
  }
}

module.exports = { execute };
