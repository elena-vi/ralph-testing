import express from "express";
import { successResponse, errorResponse } from "../../utils/response.js";
import healthService from "../../services/health.service.js";
import config from "../../config/index.js";

const router = express.Router();

/**
 * Reason returned with a 503 outside development
 * The service's own reason carries the underlying driver text, and Prisma
 * connection errors put the database host, port, name and username in it. This
 * endpoint is unauthenticated and exempt from rate limiting, so that detail is
 * logged server-side instead of being returned, matching the policy the global
 * error handler in src/server/index.js already applies.
 * @constant {string}
 */
const NOT_READY_MESSAGE = "Database is not ready";

/**
 * Choose the message for a 503 readiness response
 * @param {Error} err - The error thrown by the readiness check
 * @returns {string} The service's reason in development, the fixed reason otherwise
 */
function readinessFailureMessage(err) {
  if (config.isDevelopment) {
    return err.reason || NOT_READY_MESSAGE;
  }
  return NOT_READY_MESSAGE;
}

/**
 * GET /health
 * Returns the server health status including uptime and version.
 * This endpoint is not rate limited to allow continuous monitoring.
 */
router.get("/health", async (req, res) => {
  try {
    const health = await healthService.getHealth();
    res.status(200).json(successResponse(health));
  } catch (err) {
    console.error(err);
    res.status(500).json(errorResponse("Failed to retrieve health status"));
  }
});

/**
 * GET /ready
 * Returns the server readiness status, specifically database connectivity.
 * Returns 503 if the database is unavailable.
 * This endpoint is not rate limited to allow continuous monitoring.
 */
router.get("/ready", async (req, res) => {
  try {
    const ready = await healthService.getReady();
    res.status(200).json(successResponse(ready));
  } catch (err) {
    // One warning line rather than a stack, because a health checker polling a
    // down database would otherwise fill the log. The reason is kept here only.
    console.warn(`Readiness check failed: ${err.reason || err.message}`);
    // Return 503 for database/readiness errors, not 500
    res.status(503).json(errorResponse(readinessFailureMessage(err)));
  }
});

export default router;
