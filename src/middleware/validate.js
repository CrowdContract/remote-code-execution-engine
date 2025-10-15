/**
 * Request validation middleware for POST /execute and POST /execute/sync.
 */
"use strict";

const { supportedLanguages } = require("../config");

const MAX_CODE_LENGTH = 64 * 1024; // 64 KB

function validateExecuteRequest(req, res, next) {
  const { language, code } = req.body;

  if (!language || typeof language !== "string") {
    return res.status(400).json({
      error: "Missing or invalid field: language",
      supported: supportedLanguages,
    });
  }

  if (!supportedLanguages.includes(language.toLowerCase())) {
    return res.status(400).json({
      error: `Unsupported language: ${language}`,
      supported: supportedLanguages,
    });
  }

  if (!code || typeof code !== "string") {
    return res.status(400).json({ error: "Missing or invalid field: code" });
  }

  if (code.length > MAX_CODE_LENGTH) {
    return res.status(400).json({
      error: `Code exceeds maximum allowed size of ${MAX_CODE_LENGTH} bytes`,
    });
  }

  // Normalise
  req.body.language = language.toLowerCase();
  next();
}

module.exports = { validateExecuteRequest };
