/**
 * JavaScript executor — uses Node.js vm module for sandboxed execution.
 * No Docker needed; the vm context isolates the user script from the host process.
 */
"use strict";

const { Script, createContext } = require("vm");
const { execution } = require("../config");

/**
 * @param {string} code  - User-supplied JavaScript source
 * @returns {Promise<{stdout: string, stderr: string, exitCode: number}>}
 */
async function execute(code) {
  return new Promise((resolve) => {
    const stdout = [];
    const stderr = [];

    const sandbox = {
      console: {
        log:   (...args) => stdout.push(args.map(String).join(" ")),
        error: (...args) => stderr.push(args.map(String).join(" ")),
        warn:  (...args) => stderr.push("[warn] " + args.map(String).join(" ")),
        info:  (...args) => stdout.push("[info] " + args.map(String).join(" ")),
      },
      Math,
      JSON,
      parseInt,
      parseFloat,
      isNaN,
      isFinite,
      Array,
      Object,
      String,
      Number,
      Boolean,
      Date,
      RegExp,
      Error,
      Map,
      Set,
      Promise,
    };

    const context = createContext(sandbox);

    // Wrap in a timeout via vm option
    try {
      const script = new Script(code);
      script.runInNewContext(context, { timeout: execution.timeoutMs });
      resolve({ stdout: stdout.join("\n"), stderr: stderr.join("\n"), exitCode: 0 });
    } catch (err) {
      if (err.code === "ERR_SCRIPT_EXECUTION_TIMEOUT") {
        resolve({ stdout: "", stderr: `Execution timed out after ${execution.timeoutMs}ms`, exitCode: 124 });
      } else {
        resolve({ stdout: stdout.join("\n"), stderr: err.message, exitCode: 1 });
      }
    }
  });
}

module.exports = { execute };
