/**
 * API Key authentication middleware.
 *
 * Keys are stored in the API_KEYS env var as a comma-separated list.
 * Example: API_KEYS=key-abc123,key-xyz789
 *
 * Pass the key via header:  X-API-Key: key-abc123
 * Or query param:           ?apiKey=key-abc123
 *
 * If API_KEYS is not set, auth is disabled (dev mode).
 */
"use strict";

const logger = require("../utils/logger");

// Load valid keys from env at startup
const RAW_KEYS = process.env.API_KEYS || "";
const VALID_KEYS = new Set(
  RAW_KEYS.split(",")
    .map((k) => k.trim())
    .filter(Boolean)
);

const AUTH_ENABLED = VALID_KEYS.size > 0;

function apiKeyAuth(req, res, next) {
  // Auth disabled in dev if no keys configured
  if (!AUTH_ENABLED) return next();

  const key = req.headers["x-api-key"] || req.query.apiKey;

  if (!key) {
    logger.warn("auth: missing API key", { ip: req.ip, path: req.path });
    return res.status(401).json({ error: "Missing API key. Pass X-API-Key header." });
  }

  if (!VALID_KEYS.has(key)) {
    logger.warn("auth: invalid API key", { ip: req.ip, path: req.path });
    return res.status(403).json({ error: "Invalid API key." });
  }

  next();
}

module.exports = { apiKeyAuth, AUTH_ENABLED };
