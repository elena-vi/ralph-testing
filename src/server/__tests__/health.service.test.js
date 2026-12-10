/**
 * Health Service Tests
 * ========================
 *
 * Tests for the health service that provides uptime and database readiness checks.
 * Covers happy path, edge cases, and error scenarios.
 *
 * Prisma is mocked, so these tests need no PostgreSQL instance.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

// Mock the database service
vi.mock("../services/database.js", () => ({
  default: {
    prisma: {
      $queryRaw: vi.fn(),
    },
  },
}));

import db from "../services/database.js";
import healthService from "../services/health.service.js";

const packageJsonPath = join(dirname(fileURLToPath(import.meta.url)), "../../..", "package.json");
const packageVersion = JSON.parse(readFileSync(packageJsonPath, "utf8")).version;

/**
 * Pin process.uptime() so uptime assertions are deterministic
 * @param {...number} values - Seconds to return from successive calls
 * @returns {void}
 */
const stubUptime = (...values) => {
  const spy = vi.spyOn(process, "uptime");
  values.forEach((value) => spy.mockReturnValueOnce(value));
};

describe("Health Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("getHealth()", () => {
    /**
     * AC-1: getHealth() returns status, uptime in seconds, and version from package.json
     */
    it("returns health status with uptime and version", async () => {
      stubUptime(42.5);

      const health = await healthService.getHealth();

      expect(health).toEqual({
        status: "ok",
        uptime: 42.5,
        version: packageVersion,
      });
    });

    /**
     * AC-1: the reported version is the one recorded in package.json
     */
    it("reports the version recorded in package.json", async () => {
      const health = await healthService.getHealth();

      expect(health.version).toBe(packageVersion);
      expect(health.version).toMatch(/^\d+\.\d+\.\d+/); // semantic versioning
    });

    /**
     * AC-1: uptime is measured in seconds since the process started
     */
    it("reports uptime in seconds, not milliseconds", async () => {
      stubUptime(90);

      const health = await healthService.getHealth();

      expect(health.uptime).toBe(90);
    });

    /**
     * Edge case 1: uptime under one second stays a small positive number
     */
    it("reports a small positive uptime when the server has just started", async () => {
      stubUptime(0.004);

      const health = await healthService.getHealth();

      expect(health.uptime).toBe(0.004);
      expect(health.uptime).toBeGreaterThan(0);
    });

    /**
     * Edge case 2: a long-running process reports days or weeks of uptime
     */
    it("reports uptime spanning weeks for a long-running server", async () => {
      const fourteenDays = 14 * 24 * 60 * 60 + 0.42;
      stubUptime(fourteenDays);

      const health = await healthService.getHealth();

      expect(health.uptime).toBe(fourteenDays);
    });

    /**
     * Edge case 2: uptime grows between calls as the process keeps running
     */
    it("reports increasing uptime across successive calls", async () => {
      stubUptime(1.25, 61.75);

      const first = await healthService.getHealth();
      const second = await healthService.getHealth();

      expect(second.uptime).toBeGreaterThan(first.uptime);
    });

    /**
     * getHealth() does not depend on the database
     */
    it("reports ok without querying the database", async () => {
      db.prisma.$queryRaw.mockRejectedValue(new Error("Connection lost"));

      const health = await healthService.getHealth();

      expect(health.status).toBe("ok");
      expect(db.prisma.$queryRaw).not.toHaveBeenCalled();
    });
  });

  describe("getReady()", () => {
    /**
     * AC-2: getReady() returns { status: 'ok' } when the database query succeeds
     */
    it("returns ready status when database is healthy", async () => {
      db.prisma.$queryRaw.mockResolvedValueOnce([{ now: new Date() }]);

      const ready = await healthService.getReady();

      expect(ready).toEqual({ status: "ok" });
      expect(db.prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });

    /**
     * AC-3 and edge case 3: an unreachable database throws an Error carrying a reason
     */
    it("throws an Error with a human-readable reason when the database is unreachable", async () => {
      db.prisma.$queryRaw.mockRejectedValueOnce(new Error("connect ECONNREFUSED 127.0.0.1:5432"));

      await expect(healthService.getReady()).rejects.toMatchObject({
        message: "Database is not ready",
        reason: "connect ECONNREFUSED 127.0.0.1:5432",
      });
    });

    /**
     * AC-3: the thrown value is a real Error, so callers can treat it as one
     */
    it("throws an instance of Error", async () => {
      db.prisma.$queryRaw.mockRejectedValueOnce(new Error("Database is down"));

      await expect(healthService.getReady()).rejects.toBeInstanceOf(Error);
    });

    /**
     * Edge case 4: a connection timeout also sets reason
     */
    it("throws with the timeout message as the reason when the connection times out", async () => {
      db.prisma.$queryRaw.mockRejectedValueOnce(
        new Error("Timed out fetching a new connection from the connection pool")
      );

      await expect(healthService.getReady()).rejects.toMatchObject({
        reason: "Timed out fetching a new connection from the connection pool",
      });
    });

    /**
     * Edge cases 3 and 4: reason is populated for every kind of database failure
     */
    it.each([
      ["refused connection", "ECONNREFUSED"],
      ["unknown host", "getaddrinfo ENOTFOUND db.internal"],
      ["rejected credentials", "Permission denied for database crm"],
    ])("sets a reason when the database fails with %s", async (_label, message) => {
      db.prisma.$queryRaw.mockRejectedValueOnce(new Error(message));

      await expect(healthService.getReady()).rejects.toMatchObject({
        reason: message,
      });
    });

    /**
     * Edge case 3: a failure with no message still yields a readable reason
     */
    it("falls back to a generic reason when the failure carries no message", async () => {
      db.prisma.$queryRaw.mockRejectedValueOnce(new Error(""));

      await expect(healthService.getReady()).rejects.toMatchObject({
        reason: "Unknown database error",
      });
    });

    /**
     * Edge case 3: a non-Error rejection is still reported with a reason
     */
    it("sets a generic reason when the rejection is not an Error", async () => {
      db.prisma.$queryRaw.mockRejectedValueOnce({ code: "P1001" });

      await expect(healthService.getReady()).rejects.toMatchObject({
        reason: "Unknown database error",
      });
    });

    /**
     * The readiness check actually queries the database
     */
    it("executes a database query to check readiness", async () => {
      db.prisma.$queryRaw.mockResolvedValueOnce([]);

      await healthService.getReady();

      expect(db.prisma.$queryRaw).toHaveBeenCalledTimes(1);
    });
  });
});
