import helmet from "helmet";
import rateLimit from "express-rate-limit";
import config from "../config/index.js";

/**
 * Normalize a request path for comparison
 * Removes trailing slashes and converts to lowercase to account for
 * Express's default case-insensitive and non-strict routing modes
 * @param {string} path - The path to normalize
 * @returns {string} The normalized path
 */
function normalizePath(path) {
  return path.toLowerCase().replace(/\/$/, "");
}

/**
 * Normalized paths that bypass rate limiting, so a health checker polling
 * continuously is never rejected. Derived from the configured API prefix rather
 * than written out, so the bypass follows the mount point in src/server/index.js.
 * Only the exact health and ready endpoints are exempt.
 * @constant {Array<string>}
 */
const RATE_LIMIT_EXEMPT_PATHS = ["health", "ready"].map((endpoint) =>
  normalizePath(`${config.apiPrefix}/${endpoint}`)
);

/**
 * Array of security middleware functions
 * Includes helmet for HTTP headers and rate limiting
 * @constant {Array<Function>}
 */
export const securityMiddleware = [
  // Helmet middleware for securing HTTP headers
  helmet(),

  // Rate limiting to prevent abuse
  // Health and ready endpoints are skipped to allow continuous monitoring
  rateLimit({
    windowMs: config.security.rateLimitWindowMs,
    max: config.security.rateLimitMax,
    message: "Too many requests from this IP, please try again later",
    skip: (req) =>
      // Normalize the path to handle case-insensitive and trailing slash variations,
      // matching Express's default non-strict, case-insensitive routing
      RATE_LIMIT_EXEMPT_PATHS.includes(normalizePath(req.path)),
  }),
];

/**
 * Middleware for logging incoming requests
 * Logs timestamp, HTTP method, and URL path
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
export const requestLogger = (req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.originalUrl}`);
  next();
};
