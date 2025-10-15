/**
 * Persistent job store backed by a local JSON file.
 *
 * In production swap this with Redis or PostgreSQL.
 * The interface is identical — just replace the read/write calls.
 *
 * File location: DATA_DIR env var (default: ./data/jobs.json)
 */
"use strict";

const fs   = require("fs");
const path = require("path");
const logger = require("./logger");

const DATA_DIR  = process.env.DATA_DIR || path.join(process.cwd(), "data");
const JOBS_FILE = path.join(DATA_DIR, "jobs.json");

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

/** @type {Map<string, object>} in-memory cache */
let cache = new Map();

// Load existing jobs from disk on startup
function load() {
  try {
    if (fs.existsSync(JOBS_FILE)) {
      const raw  = fs.readFileSync(JOBS_FILE, "utf8");
      const arr  = JSON.parse(raw);
      cache = new Map(arr.map((j) => [j.id, j]));
      logger.info("store: loaded jobs from disk", { count: cache.size });
    }
  } catch (err) {
    logger.warn("store: could not load jobs file", { error: err.message });
  }
}

// Persist cache to disk (debounced — max once per second)
let saveTimer = null;
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.writeFileSync(JOBS_FILE, JSON.stringify([...cache.values()], null, 2));
    } catch (err) {
      logger.warn("store: could not save jobs file", { error: err.message });
    }
  }, 1000);
}

function set(id, job) {
  cache.set(id, job);
  scheduleSave();
}

function get(id) {
  return cache.get(id);
}

function list() {
  return [...cache.values()];
}

// Load on module init
load();

module.exports = { set, get, list };
