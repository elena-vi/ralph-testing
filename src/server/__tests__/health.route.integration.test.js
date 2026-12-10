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

import { describe, it, expect, vi, beforeEach } from "vitest";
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
 * Send the same GET request repeatedly and collect the status codes
 * @param {import('express').Express} app - The application under test
 * @param {string} path - Request path
 * @param {number} count - Number of requests to send
 * @returns {Promise<Array<number>>} The status code of every response, in order
 */
async function getRepeatedly(app, path, count) {
  const statuses = [];
  for (let i = 0; i < count; i++) {
    const res = await request(app).get(path);
    statuses.push(res.status);
  }
  return statuses;
}

describe("Health routes with the real health service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it("answers GET /api/v1/ready with 503 and the failure reason when the database drops mid-operation", async () => {
    db.prisma.$queryRaw
      .mockResolvedValueOnce([{ 1: 1 }])
      .mockRejectedValueOnce(new Error("Can't reach database server"));
    const app = createApp();

    const healthy = await request(app).get("/api/v1/ready");
    const unavailable = await request(app).get("/api/v1/ready");

    expect(healthy.status).toBe(200);
    expect(unavailable.status).toBe(503);
    expect(unavailable.body).toEqual({
      success: false,
      data: null,
      message: "Can't reach database server",
      timestamp: expect.stringMatching(ISO_8601),
    });
  });

  it("keeps answering GET /api/v1/ready with 503 and never 429 under 120 rapid requests", async () => {
    db.prisma.$queryRaw.mockRejectedValue(new Error("Connection refused"));
    // The route logs every readiness failure, which would otherwise print 120 times
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const statuses = await getRepeatedly(createApp(), "/api/v1/ready", 120);

    expect(statuses).not.toContain(429);
    expect(statuses.every((status) => status === 503)).toBe(true);
    errorLog.mockRestore();
  });

  it("keeps answering GET /api/v1/health with 200 and never 429 under 120 rapid requests", async () => {
    const statuses = await getRepeatedly(createApp(), "/api/v1/health", 120);

    expect(statuses).not.toContain(429);
    expect(statuses.every((status) => status === 200)).toBe(true);
  });
});
