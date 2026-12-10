/**
 * Health Route Integration Tests
 * ================================
 *
 * Exercises GET /api/v1/health and GET /api/v1/ready through the real v1 router,
 * the real health service and the real security middleware, with only the Prisma
 * surface mocked. This proves the contract between the service and the route,
 * which the service-stubbed tests in health.route.test.js cannot cover.
 *
 * Prisma is mocked, so these tests need no PostgreSQL instance.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

// Mock the database service so no PostgreSQL instance is required
vi.mock("../services/database.js", () => ({
  default: {
    prisma: {
      $queryRaw: vi.fn(),
    },
  },
}));

import db from "../services/database.js";
import routesV1 from "../routes/v1/index.js";
import { securityMiddleware } from "../middleware/security.js";
import config from "../config/index.js";

const packageJsonPath = join(dirname(fileURLToPath(import.meta.url)), "../../..", "package.json");
const packageVersion = JSON.parse(readFileSync(packageJsonPath, "utf8")).version;

const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

// Mirrors a Prisma P1001, which carries the database host and port
const PRISMA_FAILURE = "Can't reach database server at db.internal:5432";
const PRISMA_DETAIL = "db.internal:5432";
const NOT_READY_MESSAGE = "Database is not ready";

/**
 * Build an app wired the way src/server/index.js wires it, with the rate limiter
 * applied before the versioned router
 * @returns {import('express').Express} The configured Express application
 */
function createApp() {
  const app = express();
  app.use(securityMiddleware);
  app.use(express.json());
  app.use(config.apiPrefix, routesV1);
  return app;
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

/**
 * Build an app on a fresh module graph, so src/server/config/index.js re-reads
 * NODE_ENV and config.isDevelopment is recomputed for this app
 * @param {string|undefined} nodeEnv - Value NODE_ENV takes while the modules load,
 *   or undefined to unset the variable entirely
 * @returns {Promise<{app: import('express').Express, prisma: Object, isDevelopment: boolean}>}
 *   The app, the mocked Prisma surface that app's health service will call, and
 *   the isDevelopment flag the app was built with
 */
async function createAppForEnv(nodeEnv) {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.resetModules();
  const { default: freshDb } = await import("../services/database.js");
  const { default: freshRoutes } = await import("../routes/v1/index.js");
  const { default: freshConfig } = await import("../config/index.js");

  const app = express();
  app.use(express.json());
  app.use(freshConfig.apiPrefix, freshRoutes);
  return { app, prisma: freshDb.prisma, isDevelopment: freshConfig.isDevelopment };
}

describe("Health routes with the real health service", () => {
  beforeEach(() => {
    // Reset implementations as well as call history, so a pending
    // mockResolvedValueOnce queue left by one test cannot leak into the next
    vi.resetAllMocks();
  });

  it("serves GET /api/v1/health with live uptime and the package.json version", async () => {
    const res = await request(createApp()).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe("Success");
    expect(res.body.timestamp).toMatch(ISO_8601);
    expect(res.body.data.status).toBe("ok");
    expect(res.body.data.version).toBe(packageVersion);
    expect(typeof res.body.data.uptime).toBe("number");
    expect(res.body.data.uptime).toBeGreaterThan(0);
  });

  it("serves GET /api/v1/health with 200 even while the database is unavailable", async () => {
    db.prisma.$queryRaw.mockRejectedValue(new Error("Connection refused"));

    const res = await request(createApp()).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("ok");
  });

  /**
   * Issue 2 edge case 3: called immediately after the server starts, the endpoint
   * reports a small positive uptime rather than zero, a negative or a rounded value.
   * process.uptime is pinned so the assertion does not depend on real elapsed time.
   */
  it("serves GET /api/v1/health with a small positive uptime just after startup", async () => {
    const uptime = vi.spyOn(process, "uptime").mockReturnValue(0.004);

    const res = await request(createApp()).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.body.data.uptime).toBe(0.004);
    uptime.mockRestore();
  });

  /**
   * Issue 3 edge case 4: uptime increases over time, measured at two points
   * through the real service, with the clock pinned so the test is deterministic
   */
  it("serves GET /api/v1/health with an uptime that grows between two requests", async () => {
    const uptime = vi.spyOn(process, "uptime").mockReturnValueOnce(1.5).mockReturnValueOnce(62.25);
    const app = createApp();

    const first = await request(app).get("/api/v1/health");
    const second = await request(app).get("/api/v1/health");

    expect(first.body.data.uptime).toBe(1.5);
    expect(second.body.data.uptime).toBe(62.25);
    expect(second.body.data.uptime).toBeGreaterThan(first.body.data.uptime);
    expect(uptime).toHaveBeenCalledTimes(2);
    uptime.mockRestore();
  });

  it("serves GET /api/v1/ready with 200 when the Prisma probe succeeds", async () => {
    db.prisma.$queryRaw.mockResolvedValue([{ 1: 1 }]);

    const res = await request(createApp()).get("/api/v1/ready");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: { status: "ok" },
      message: "Success",
      timestamp: expect.stringMatching(ISO_8601),
    });
  });

  it("answers GET /api/v1/ready with 503 and a non-revealing reason when the database drops mid-operation", async () => {
    db.prisma.$queryRaw
      .mockResolvedValueOnce([{ 1: 1 }])
      .mockRejectedValueOnce(new Error(PRISMA_FAILURE));
    const warnLog = vi.spyOn(console, "warn").mockImplementation(() => {});
    const app = createApp();

    const healthy = await request(app).get("/api/v1/ready");
    const unavailable = await request(app).get("/api/v1/ready");

    expect(healthy.status).toBe(200);
    expect(unavailable.status).toBe(503);
    expect(unavailable.body).toEqual({
      success: false,
      data: null,
      message: NOT_READY_MESSAGE,
      timestamp: expect.stringMatching(ISO_8601),
    });
    expect(JSON.stringify(unavailable.body)).not.toContain(PRISMA_DETAIL);
    warnLog.mockRestore();
  });

  it("keeps answering GET /api/v1/ready with 503 and never 429 under 120 rapid requests", async () => {
    db.prisma.$queryRaw.mockRejectedValue(new Error("Connection refused"));
    // The route logs every readiness failure, which would otherwise print 120 times
    const warnLog = vi.spyOn(console, "warn").mockImplementation(() => {});

    const statuses = await sendRepeatedly(createApp(), "get", "/api/v1/ready", 120);

    expect(statuses).not.toContain(429);
    expect(statuses.every((status) => status === 503)).toBe(true);
    warnLog.mockRestore();
  });

  it("keeps answering GET /api/v1/health with 200 and never 429 under 120 rapid requests", async () => {
    const statuses = await sendRepeatedly(createApp(), "get", "/api/v1/health", 120);

    expect(statuses).not.toContain(429);
    expect(statuses.every((status) => status === 200)).toBe(true);
  });

  it("keeps answering HEAD /api/v1/health with 200 and never 429 under 105 rapid requests", async () => {
    const statuses = await sendRepeatedly(createApp(), "head", "/api/v1/health", 105);

    expect(statuses).not.toContain(429);
    expect(statuses.every((status) => status === 200)).toBe(true);
  });

  it("keeps answering HEAD /api/v1/ready with 200 and never 429 under 105 rapid requests", async () => {
    db.prisma.$queryRaw.mockResolvedValue([{ 1: 1 }]);

    const statuses = await sendRepeatedly(createApp(), "head", "/api/v1/ready", 105);

    expect(statuses).not.toContain(429);
    expect(statuses.every((status) => status === 200)).toBe(true);
  });

  it("still rate limits a flood that is neither GET nor HEAD against the exempt health path", async () => {
    const statuses = await sendRepeatedly(createApp(), "post", "/api/v1/health", 105);

    expect(statuses).toContain(429);
  });
});

describe("Readiness failure detail by environment", () => {
  let warnLog;
  let errorLog;

  beforeEach(() => {
    warnLog = vi.spyOn(console, "warn").mockImplementation(() => {});
    errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    warnLog.mockRestore();
    errorLog.mockRestore();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("withholds the Prisma reason from the 503 body outside development", async () => {
    const { app, prisma } = await createAppForEnv("production");
    prisma.$queryRaw.mockRejectedValue(new Error(PRISMA_FAILURE));

    const res = await request(app).get("/api/v1/ready");

    expect(res.status).toBe(503);
    expect(res.body.message).toBe(NOT_READY_MESSAGE);
    expect(JSON.stringify(res.body)).not.toContain(PRISMA_DETAIL);
  });

  it("returns the Prisma reason in the 503 body in development", async () => {
    const { app, prisma } = await createAppForEnv("development");
    prisma.$queryRaw.mockRejectedValue(new Error(PRISMA_FAILURE));

    const res = await request(app).get("/api/v1/ready");

    expect(res.status).toBe(503);
    expect(res.body.message).toBe(PRISMA_FAILURE);
  });

  /**
   * The third environment state, documented in README.md under GET /ready: an
   * unset NODE_ENV counts as development, because src/server/config/index.js
   * defaults its NODE_ENV read to "development". This pins that default, since
   * it decides whether an operator who never sets NODE_ENV ships the Prisma host
   * and port in an unauthenticated 503 body.
   */
  it("returns the Prisma reason in the 503 body when NODE_ENV is unset", async () => {
    const { app, prisma, isDevelopment } = await createAppForEnv(undefined);
    // Guard: the variable really is absent, not set to an empty string
    expect(process.env.NODE_ENV).toBeUndefined();
    expect(isDevelopment).toBe(true);
    prisma.$queryRaw.mockRejectedValue(new Error(PRISMA_FAILURE));

    const res = await request(app).get("/api/v1/ready");

    expect(res.status).toBe(503);
    expect(res.body.message).toBe(PRISMA_FAILURE);
  });

  it("logs the withheld reason once as a warning, without a stack trace", async () => {
    const { app, prisma } = await createAppForEnv("production");
    prisma.$queryRaw.mockRejectedValue(new Error(PRISMA_FAILURE));

    await request(app).get("/api/v1/ready");

    expect(warnLog).toHaveBeenCalledTimes(1);
    expect(warnLog.mock.calls[0].join(" ")).toContain(PRISMA_DETAIL);
    expect(errorLog).not.toHaveBeenCalled();
  });
});
