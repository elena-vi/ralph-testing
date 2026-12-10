/**
 * Health Route Tests
 * ========================
 *
 * Tests for the health and ready endpoints.
 * Covers happy path, edge cases, and error scenarios.
 * Mocks the healthService and database to ensure no database is required.
 *
 * Convention: a stubbed service call always resolves with a copy of the payload,
 * `{ ...mockHealth }` rather than `mockHealth`, so the route never holds the
 * object an assertion later compares the response against. Handing over the same
 * object aliases the two, which makes the assertion blind to the route mutating
 * the service's result in place.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

// Mock the database to prevent Prisma client initialization
vi.mock("../services/database.js", () => ({
  default: {
    prisma: {},
  },
}));

// Mock the health service
vi.mock("../services/health.service.js", () => ({
  default: {
    getHealth: vi.fn(),
    getReady: vi.fn(),
  },
}));

import healthService from "../services/health.service.js";
import healthRoutes from "../routes/v1/health.route.js";
import routesV1 from "../routes/v1/index.js";
import { securityMiddleware } from "../middleware/security.js";
import config from "../config/index.js";

// Read from package.json rather than config.version, so the version assertions
// compare the response against the recorded version instead of against the same
// config value the server built the response from
const packageJsonPath = join(dirname(fileURLToPath(import.meta.url)), "../../..", "package.json");
const expectedVersion = JSON.parse(readFileSync(packageJsonPath, "utf8")).version;

/**
 * Create an Express app with the health routes for testing
 * Excludes rate limiting middleware to test route behavior independently
 */
function createTestApp() {
  const app = express();
  app.use(express.json());
  // Mount health routes directly without rate limiting, at the configured prefix
  app.use(config.apiPrefix, healthRoutes);
  return app;
}

/**
 * Create an Express app with security middleware for integration testing
 * Tests the actual rate limiting behavior with the skip function
 * Uses the real route registry to ensure proper middleware ordering
 */
function createTestAppWithSecurity() {
  const app = express();
  // Apply security middleware (includes rate limiting with skip logic)
  app.use(securityMiddleware);
  app.use(express.json());
  // Mount the real routes registry at the configured prefix, the same mount
  // point the rate limiter's exempt paths are derived from
  app.use(config.apiPrefix, routesV1);
  return app;
}

/**
 * Build an app on a fresh module graph, so src/server/config/index.js re-reads
 * NODE_ENV and the health route's config.isDevelopment is recomputed for this app
 * @param {string|undefined} nodeEnv - Value NODE_ENV takes while the modules load,
 *   or undefined to unset the variable entirely
 * @returns {Promise<{app: import('express').Express, service: Object, isDevelopment: boolean}>}
 *   The app, the stubbed health service that app's route calls, and the
 *   isDevelopment flag the app was built with
 */
async function createAppForEnv(nodeEnv) {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.resetModules();
  const { default: freshService } = await import("../services/health.service.js");
  const { default: freshRoutes } = await import("../routes/v1/health.route.js");
  const { default: freshConfig } = await import("../config/index.js");

  const app = express();
  app.use(express.json());
  app.use(freshConfig.apiPrefix, freshRoutes);
  return { app, service: freshService, isDevelopment: freshConfig.isDevelopment };
}

/**
 * Send the same request repeatedly and collect the status codes
 * @param {import('express').Express} app - The application under test
 * @param {string} method - Lowercase HTTP method to send, for example "get" or "post"
 * @param {string} path - Request path
 * @param {number} count - Number of requests to send
 * @returns {Promise<Array<number>>} The status code of every response, in order
 */
async function sendRepeatedly(app, method, path, count) {
  const statuses = [];
  for (let i = 0; i < count; i++) {
    const res = await request(app)[method](path);
    statuses.push(res.status);
  }
  return statuses;
}

describe("Health Routes", () => {
  beforeEach(() => {
    // Reset implementations as well as call history, so a persistent
    // mockResolvedValue set by one test cannot leak into the next
    vi.resetAllMocks();
  });

  describe("GET /api/v1/health", () => {
    /**
     * AC-1: GET /health returns 200 with status, uptime, and version
     */
    it("returns 200 with health status including uptime and version", async () => {
      const mockHealth = {
        status: "ok",
        uptime: 123.45,
        version: expectedVersion,
      };
      healthService.getHealth.mockResolvedValueOnce({ ...mockHealth });

      const app = createTestApp();
      const res = await request(app).get("/api/v1/health");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: mockHealth,
        message: "Success",
        timestamp: expect.any(String),
      });
    });

    /**
     * AC-1: Response body contains correct shape with timestamp in ISO8601 format
     */
    it("returns response with ISO8601 timestamp", async () => {
      const mockHealth = {
        status: "ok",
        uptime: 1.23,
        version: expectedVersion,
      };
      healthService.getHealth.mockResolvedValueOnce({ ...mockHealth });

      const app = createTestApp();
      const res = await request(app).get("/api/v1/health");

      expect(res.status).toBe(200);
      expect(res.body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    });

    /**
     * Issue 2 edge case 3 at the route layer: the route passes a sub-second
     * uptime through to the body as a small positive number rather than
     * rounding or stringifying it. That the service itself does not round is
     * proved against the real service in health.route.integration.test.js and
     * health.service.test.js, which this stubbed test cannot show.
     */
    it("passes a sub-second uptime through to the body unchanged", async () => {
      const mockHealth = {
        status: "ok",
        uptime: 0.004,
        version: expectedVersion,
      };
      healthService.getHealth.mockResolvedValueOnce({ ...mockHealth });

      const app = createTestApp();
      const res = await request(app).get("/api/v1/health");

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(mockHealth);
    });

    /**
     * Issue 1 edge case 2 at the route layer: the route passes a long-running
     * server's uptime through in full, with no clamping of large values. That
     * the service reports such values is proved in health.service.test.js.
     */
    it("passes a multi-week uptime through to the body unchanged", async () => {
      const mockHealth = {
        status: "ok",
        uptime: 86400 * 30, // 30 days in seconds
        version: expectedVersion,
      };
      healthService.getHealth.mockResolvedValueOnce({ ...mockHealth });

      const app = createTestApp();
      const res = await request(app).get("/api/v1/health");

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(mockHealth);
    });

    /**
     * Issue 3 edge case 4: uptime increases over time, measured at two points.
     * The route must read the service on every request rather than answering a
     * second request from a cached first response.
     */
    it("serves a fresh uptime on each request rather than repeating the first", async () => {
      const first = { status: "ok", uptime: 1.25, version: expectedVersion };
      const second = { status: "ok", uptime: 61.75, version: expectedVersion };
      healthService.getHealth
        .mockResolvedValueOnce({ ...first })
        .mockResolvedValueOnce({ ...second });

      const app = createTestApp();
      const firstRes = await request(app).get("/api/v1/health");
      const secondRes = await request(app).get("/api/v1/health");

      expect(firstRes.status).toBe(200);
      expect(secondRes.status).toBe(200);
      expect(firstRes.body.data.uptime).toBe(1.25);
      expect(secondRes.body.data.uptime).toBe(61.75);
      expect(secondRes.body.data.uptime).toBeGreaterThan(firstRes.body.data.uptime);
    });

    /**
     * Edge case: service throws error
     */
    it("returns 500 when health service throws", async () => {
      // The route logs the failure server-side; keep the test output clean
      const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
      healthService.getHealth.mockRejectedValueOnce(new Error("Service error"));

      const app = createTestApp();
      const res = await request(app).get("/api/v1/health");

      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        success: false,
        data: null,
        message: "Failed to retrieve health status",
        timestamp: expect.any(String),
      });
      // The thrown detail is logged rather than returned
      expect(JSON.stringify(res.body)).not.toContain("Service error");
      expect(errorLog).toHaveBeenCalled();
      errorLog.mockRestore();
    });
  });

  describe("GET /api/v1/ready", () => {
    let warnLog;

    beforeEach(() => {
      // The route logs every readiness failure server-side; keep the test output clean
      warnLog = vi.spyOn(console, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
      warnLog.mockRestore();
    });

    /**
     * AC-2: GET /ready returns 200 with status when database is healthy
     */
    it("returns 200 with ready status when database is healthy", async () => {
      const mockReady = { status: "ok" };
      healthService.getReady.mockResolvedValueOnce({ ...mockReady });

      const app = createTestApp();
      const res = await request(app).get("/api/v1/ready");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: mockReady,
        message: "Success",
        timestamp: expect.any(String),
      });
    });

    /**
     * AC-2: Response body shape with timestamp in ISO8601 format
     */
    it("returns response with ISO8601 timestamp", async () => {
      const mockReady = { status: "ok" };
      healthService.getReady.mockResolvedValueOnce({ ...mockReady });

      const app = createTestApp();
      const res = await request(app).get("/api/v1/ready");

      expect(res.status).toBe(200);
      expect(res.body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    });

    /**
     * AC-3: GET /ready returns 503 with a non-revealing message when the database
     * is unavailable. Vitest runs with NODE_ENV=test, so config.isDevelopment is
     * false and the service's raw reason must not reach the body.
     */
    it("returns 503 with a fixed message that withholds the database reason", async () => {
      const error = new Error("Database is not ready");
      error.reason = "Can't reach database server at db.internal:5432";
      healthService.getReady.mockRejectedValueOnce(error);

      const app = createTestApp();
      const res = await request(app).get("/api/v1/ready");

      expect(res.status).toBe(503);
      expect(res.body).toEqual({
        success: false,
        data: null,
        message: "Database is not ready",
        timestamp: expect.any(String),
      });
      expect(JSON.stringify(res.body)).not.toContain("db.internal:5432");
    });

    /**
     * Edge case: whatever reason the service supplies, the body carries the same
     * fixed message outside development
     */
    it("returns the same fixed message for every database failure reason", async () => {
      const scenarios = [
        { reason: "ECONNREFUSED" },
        { reason: "ENOTFOUND" },
        { reason: "Permission denied" },
      ];

      for (const scenario of scenarios) {
        vi.clearAllMocks();
        const error = new Error("Database is not ready");
        error.reason = scenario.reason;
        healthService.getReady.mockRejectedValueOnce(error);

        const app = createTestApp();
        const res = await request(app).get("/api/v1/ready");

        expect(res.status).toBe(503);
        expect(res.body.message).toBe("Database is not ready");
        // No part of the envelope, not just the message, carries the raw reason
        expect(JSON.stringify(res.body)).not.toContain(scenario.reason);
      }
    });

    /**
     * Edge case: an error carrying no reason property still yields the fixed
     * message here, because Vitest runs with NODE_ENV=test and the route only
     * consults err.reason in development. The development fallback is covered
     * separately in "Readiness failure message in development" below.
     */
    it("returns the fixed message for a reason-less failure outside development", async () => {
      // Guard: this test exercises the non-development branch, so say so
      expect(config.isDevelopment).toBe(false);
      const error = new Error("Unexpected error");
      // Intentionally not setting error.reason
      healthService.getReady.mockRejectedValueOnce(error);

      const app = createTestApp();
      const res = await request(app).get("/api/v1/ready");

      expect(res.status).toBe(503);
      expect(res.body).toEqual({
        success: false,
        data: null,
        message: "Database is not ready",
        timestamp: expect.any(String),
      });
    });
  });

  describe("Rate limiting integration - AC-4", () => {
    /**
     * AC-4 and Issue 2 edge case 1: the health endpoint answers 120 requests in
     * quick succession, well past the limit of 100 per window, without a 429
     */
    it("answers 120 rapid health requests with 200 and never 429", async () => {
      const mockHealth = {
        status: "ok",
        uptime: 5.0,
        version: expectedVersion,
      };
      healthService.getHealth.mockResolvedValue({ ...mockHealth });

      const statuses = await sendRepeatedly(
        createTestAppWithSecurity(),
        "get",
        "/api/v1/health",
        120
      );

      expect(statuses).toHaveLength(120);
      expect(statuses.every((status) => status === 200)).toBe(true);
    });

    /**
     * AC-4 and Issue 2 edge case 1: the same for the ready endpoint
     */
    it("answers 120 rapid ready requests with 200 and never 429", async () => {
      healthService.getReady.mockResolvedValue({ status: "ok" });

      const statuses = await sendRepeatedly(
        createTestAppWithSecurity(),
        "get",
        "/api/v1/ready",
        120
      );

      expect(statuses).toHaveLength(120);
      expect(statuses.every((status) => status === 200)).toBe(true);
    });

    /**
     * AC-4: the exemption is not merely "these requests do not count". Once other
     * traffic from the same IP has already used up the window's budget, a health
     * checker must still get an answer, which is the point of the bypass.
     */
    it("answers health and ready once other traffic has exhausted the rate limit", async () => {
      healthService.getHealth.mockResolvedValue({
        status: "ok",
        uptime: 5.0,
        version: expectedVersion,
      });
      healthService.getReady.mockResolvedValue({ status: "ok" });
      const app = createTestAppWithSecurity();

      // POST is not an exempt method, so this flood consumes the window's budget
      const floodStatuses = await sendRepeatedly(app, "post", "/api/v1/health", 105);
      expect(floodStatuses).toContain(429);

      const health = await request(app).get("/api/v1/health");
      const ready = await request(app).get("/api/v1/ready");

      expect(health.status).toBe(200);
      expect(health.body.data).toEqual({
        status: "ok",
        uptime: 5.0,
        version: expectedVersion,
      });
      expect(ready.status).toBe(200);
      expect(ready.body.data).toEqual({ status: "ok" });
    });

    /**
     * Regression test: Near-miss paths like /api/v1/health-check should still be rate limited
     * This verifies exact matching and prevents overly broad skip conditions
     */
    it("near-miss paths like /api/v1/health-check are still rate limited", async () => {
      // Note: this route doesn't exist, but the rate limiter should still trigger
      const statuses = await sendRepeatedly(
        createTestAppWithSecurity(),
        "get",
        "/api/v1/health-check",
        105
      );

      // Verify that at least one 429 response occurs (rate limit hit)
      expect(statuses).toContain(429);
    });

    /**
     * Regression test: a trailing slash still reaches the route and still bypasses
     * the limiter, which Express's default non-strict routing accepts
     */
    it("answers health with a trailing slash with 200 and never 429", async () => {
      healthService.getHealth.mockResolvedValue({
        status: "ok",
        uptime: 5.0,
        version: expectedVersion,
      });

      const statuses = await sendRepeatedly(
        createTestAppWithSecurity(),
        "get",
        "/api/v1/health/",
        120
      );

      expect(statuses.every((status) => status === 200)).toBe(true);
    });

    /**
     * Regression test: a differently cased path still reaches the route and still
     * bypasses the limiter, which Express's default case-insensitive routing accepts
     */
    it("answers health in mixed case with 200 and never 429", async () => {
      healthService.getHealth.mockResolvedValue({
        status: "ok",
        uptime: 5.0,
        version: expectedVersion,
      });

      const statuses = await sendRepeatedly(
        createTestAppWithSecurity(),
        "get",
        "/api/v1/Health",
        120
      );

      expect(statuses.every((status) => status === 200)).toBe(true);
    });

    /**
     * Regression test: Ready endpoint with trailing slash and uppercase
     * Tests both normalizations together
     */
    it("answers ready in upper case with a trailing slash with 200 and never 429", async () => {
      healthService.getReady.mockResolvedValue({ status: "ok" });

      const statuses = await sendRepeatedly(
        createTestAppWithSecurity(),
        "get",
        "/api/v1/READY/",
        120
      );

      expect(statuses.every((status) => status === 200)).toBe(true);
    });
  });

  describe("Response format compliance", () => {
    let warnLog;

    beforeEach(() => {
      // The ready error case below logs server-side; keep the test output clean
      warnLog = vi.spyOn(console, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
      warnLog.mockRestore();
    });

    /**
     * Verify response envelope matches the contract
     */
    it("health response includes success flag and message", async () => {
      const mockHealth = {
        status: "ok",
        uptime: 10.5,
        version: expectedVersion,
      };
      healthService.getHealth.mockResolvedValueOnce({ ...mockHealth });

      const app = createTestApp();
      const res = await request(app).get("/api/v1/health");

      expect(res.body).toHaveProperty("success", true);
      expect(res.body).toHaveProperty("message", "Success");
      expect(res.body).toHaveProperty("data", mockHealth);
      expect(res.body).toHaveProperty("timestamp", expect.any(String));
    });

    /**
     * Verify error response envelope
     */
    it("ready error response has success=false and null data", async () => {
      const error = new Error("Database is not ready");
      error.reason = "Connection timeout";
      healthService.getReady.mockRejectedValueOnce(error);

      const app = createTestApp();
      const res = await request(app).get("/api/v1/ready");

      expect(res.body).toHaveProperty("success", false);
      expect(res.body).toHaveProperty("data", null);
      expect(res.body).toHaveProperty("message", "Database is not ready");
      expect(res.body).toHaveProperty("timestamp", expect.any(String));
    });
  });

  describe("Readiness failure message in development", () => {
    let warnLog;

    beforeEach(() => {
      // The route logs every readiness failure server-side; keep the test output clean
      warnLog = vi.spyOn(console, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
      warnLog.mockRestore();
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    /**
     * In development the route returns the service's own reason, falling back to
     * the fixed message when the error carries none. Vitest runs with
     * NODE_ENV=test, so reaching that branch at all needs an app built on a fresh
     * module graph with NODE_ENV=development, and the service stubbed, because
     * the real service always sets a reason.
     */
    it("falls back to the fixed message in development when the error carries no reason", async () => {
      const { app, service, isDevelopment } = await createAppForEnv("development");
      // Guard: the assertion below only means anything if the development
      // branch is the one the request takes
      expect(isDevelopment).toBe(true);
      service.getReady.mockRejectedValueOnce(new Error("Unexpected error"));

      const res = await request(app).get("/api/v1/ready");

      expect(res.status).toBe(503);
      expect(res.body).toEqual({
        success: false,
        data: null,
        message: "Database is not ready",
        timestamp: expect.any(String),
      });
    });
  });
});
