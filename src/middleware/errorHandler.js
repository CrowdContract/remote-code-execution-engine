/**
 * Global Express error handler — always returns JSON.
 */
"use strict";

const logger = require("../utils/logger");

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  logger.error("unhandled error", { error: err.message, stack: err.stack });
  res.status(err.status || 500).json({
    error: err.message || "Internal server error",
  });
}

module.exports = { errorHandler };
