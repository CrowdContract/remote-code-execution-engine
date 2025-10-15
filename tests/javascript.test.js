/**
 * Unit tests for the JavaScript executor.
 * Run with: node --test tests/
 */
"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { execute } = require("../src/executors/javascript");

describe("JavaScript executor", () => {
  it("runs hello world", async () => {
    const result = await execute(`console.log("Hello, World!");`);
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "Hello, World!");
  });

  it("captures multiple console.log calls", async () => {
    const result = await execute(`
      console.log("line1");
      console.log("line2");
      console.log("line3");
    `);
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "line1\nline2\nline3");
  });

  it("returns stderr on syntax error", async () => {
    const result = await execute(`this is not valid javascript !!!`);
    assert.equal(result.exitCode, 1);
    assert.ok(result.stderr.length > 0);
  });

  it("handles runtime errors gracefully", async () => {
    const result = await execute(`throw new Error("boom");`);
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /boom/);
  });

  it("times out on infinite loop", async () => {
    const result = await execute(`while(true){}`);
    assert.equal(result.exitCode, 124);
    assert.match(result.stderr, /timed out/i);
  });

  it("cannot access process or require", async () => {
    const result = await execute(`console.log(typeof process);`);
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "undefined");
  });

  it("supports math operations", async () => {
    const result = await execute(`console.log(Math.sqrt(144));`);
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "12");
  });
});
