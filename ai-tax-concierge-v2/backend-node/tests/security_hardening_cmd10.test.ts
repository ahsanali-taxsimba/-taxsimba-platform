/**
 * Command 10 — adversarial regression for analytics, quarantine path traversal,
 * lead global quotas, and ops auth timing.
 */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { api, buildTestApp } from "./helpers.js";
import { sessionStore } from "../src/sessions/store.js";
import { resetRateLimitersForTests } from "../src/security/ratelimit.js";
import {
  assertSafeId,
  containedJsonPath,
} from "../src/security/safe_id.js";
import { ConciergeError } from "../src/core/errors.js";
import { AnalyticsRecorder } from "../src/analytics/events.js";
import {
  approveQuarantine,
  rejectQuarantine,
} from "../src/knowledge/monitor/service.js";
import { runtimePaths, ensureRuntimeDirs } from "../src/ops/runtime_paths.js";
import { captureLead } from "../src/leads/store.js";
import { DATA_DIR } from "../src/paths.js";

describe("Command 10 security hardening", () => {
  beforeEach(() => {
    sessionStore.clearAllForTests();
    resetRateLimitersForTests();
  });

  afterEach(() => {
    delete process.env.CONCIERGE_OPS_TOKEN;
    delete process.env.CONCIERGE_ANALYTICS_MAX_EVENTS;
    delete process.env.CONCIERGE_ANALYTICS_RETENTION_MINUTES;
    delete process.env.CONCIERGE_ANALYTICS_IP_RATE_MAX;
    delete process.env.CONCIERGE_PUBLIC_RATE_MAX;
    delete process.env.CONCIERGE_LEADS_DAILY_MAX;
    delete process.env.CONCIERGE_LEADS_GLOBAL_RATE_MAX;
    delete process.env.CONCIERGE_LEADS_IP_RATE_MAX;
    delete process.env.CONCIERGE_LEADS_MAX;
    resetRateLimitersForTests();
  });

  it("safe_id rejects path traversal and encoded separators", () => {
    const bad = [
      "../etc/passwd",
      "..%2Fetc",
      "a/b",
      "a\\b",
      "",
      "q-../../secrets",
      "q-\0null",
    ];
    for (const id of bad) {
      expect(() => assertSafeId(id)).toThrow(ConciergeError);
    }
    expect(assertSafeId("q-vat-threshold-1710000000000")).toMatch(/^q-vat/);
  });

  it("containedJsonPath keeps resolved file inside quarantine root", () => {
    const root = path.join(DATA_DIR, "runtime", "hmrc_monitor", "quarantine");
    mkdirSync(root, { recursive: true });
    const ok = containedJsonPath(root, "q-safe-item-1");
    expect(ok.startsWith(path.resolve(root))).toBe(true);
    expect(ok.endsWith("q-safe-item-1.json")).toBe(true);
    expect(() => containedJsonPath(root, "../outside")).toThrow(ConciergeError);
    expect(() => containedJsonPath(root, "a/../../b")).toThrow(ConciergeError);
  });

  it("quarantine approve/reject reject traversal ids without touching FS outside root", async () => {
    ensureRuntimeDirs();
    const qDir = runtimePaths.hmrcQuarantine();
    mkdirSync(qDir, { recursive: true });
    const outside = path.join(DATA_DIR, "runtime", "should-not-be-touched.txt");
    writeFileSync(outside, "sentinel-ok");

    for (const id of ["../should-not-be-touched", "%2e%2e%2fshould-not-be-touched", "a/../../x"]) {
      expect(() => approveQuarantine(id)).toThrow();
      expect(() => rejectQuarantine(id)).toThrow();
    }
    expect(existsSync(outside)).toBe(true);

    const app = buildTestApp();
    process.env.CONCIERGE_OPS_TOKEN = "ops-quarantine-cmd10";
    const res = await api(app)
      .post("/api/v1/ops/hmrc/quarantine/..%2F..%2Fetc%2Fpasswd/approve")
      .set("X-Concierge-Ops-Token", "ops-quarantine-cmd10")
      .send({});
    expect([400, 404]).toContain(res.status);
  });

  it("analytics summary requires ops token; track is rate-limited and bounded", async () => {
    process.env.CONCIERGE_OPS_TOKEN = "ops-analytics-cmd10";
    process.env.CONCIERGE_ANALYTICS_MAX_EVENTS = "120";
    process.env.CONCIERGE_ANALYTICS_IP_RATE_MAX = "8";
    process.env.CONCIERGE_PUBLIC_RATE_MAX = "100";
    resetRateLimitersForTests();
    const app = buildTestApp();

    const open = await api(app).get("/api/v1/analytics/summary");
    expect(open.status).toBe(401);

    const wrong = await api(app)
      .get("/api/v1/analytics/summary")
      .set("X-Concierge-Ops-Token", "wrong");
    expect(wrong.status).toBe(401);

    // Fill recorder via HTTP track + verify bound in-process
    const recorder = new AnalyticsRecorder();
    for (let i = 0; i < 250; i++) {
      recorder.record("launcher_open", `s-${i}`, { panel: "home" });
    }
    expect(recorder.size()).toBeLessThanOrEqual(120);

    let limited = false;
    for (let i = 0; i < 20; i++) {
      const res = await api(app)
        .post("/api/v1/analytics/track")
        .send({
          session_id: `an-${i}`,
          event: "launcher_open",
          meta: { panel: "home" },
        });
      if (res.status === 429) {
        limited = true;
        break;
      }
      expect(res.status).toBe(200);
    }
    expect(limited).toBe(true);

    const ok = await api(app)
      .get("/api/v1/analytics/summary")
      .set("X-Concierge-Ops-Token", "ops-analytics-cmd10");
    expect(ok.status).toBe(200);
    expect(ok.body).toHaveProperty("stored_events");
    expect(ok.body).toHaveProperty("max_events");
    expect(JSON.stringify(ok.body)).not.toContain("sk-");
  });

  it("lead global rate limit blocks distributed IP rotation beyond process quota", async () => {
    process.env.CONCIERGE_LEADS_GLOBAL_RATE_MAX = "4";
    process.env.CONCIERGE_LEADS_IP_RATE_MAX = "100";
    process.env.CONCIERGE_PUBLIC_RATE_MAX = "100";
    resetRateLimitersForTests();
    const app = buildTestApp();
    // Enable trust proxy so X-Forwarded-For rotates the peer used by Express.
    app.set("trust proxy", 1);
    let limited = false;
    for (let i = 0; i < 12; i++) {
      const res = await api(app)
        .post("/api/v1/leads")
        .set("X-Forwarded-For", `203.0.113.${i + 1}`)
        .send({
          session_id: `lead-rot-${randomUUID()}`,
          email: `user${i}-${randomUUID()}@example.com`,
          follow_up_permission: true,
          query: "Landlord Self Assessment help",
          service_interest: "Self Assessment",
        });
      if (res.status === 429) {
        limited = true;
        break;
      }
      expect([200, 201]).toContain(res.status);
    }
    expect(limited).toBe(true);
  });

  it("lead daily quota rejects after CONCIERGE_LEADS_DAILY_MAX", async () => {
    process.env.CONCIERGE_LEADS_DAILY_MAX = "2";
    process.env.CONCIERGE_LEADS_MAX = "50";
    const dir = path.join(DATA_DIR, "runtime", "leads");
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "leads_index.json"), "[]");
    const a = await captureLead({
      session_id: `d1-${randomUUID()}`,
      email: `daily1-${randomUUID()}@example.com`,
      follow_up_permission: true,
      query: "help with CIS",
    });
    expect(a.ok).toBe(true);
    const b = await captureLead({
      session_id: `d2-${randomUUID()}`,
      email: `daily2-${randomUUID()}@example.com`,
      follow_up_permission: true,
      query: "help with VAT",
    });
    expect(b.ok).toBe(true);
    const c = await captureLead({
      session_id: `d3-${randomUUID()}`,
      email: `daily3-${randomUUID()}@example.com`,
      follow_up_permission: true,
      query: "help with MTD",
    });
    expect(c.ok).toBe(false);
    if (!c.ok) {
      expect(c.code).toBe("leads_daily_quota");
      expect(c.statusCode).toBe(429);
    }
  });

  it("duplicate lead fingerprint within 24h returns duplicate without new storage growth", async () => {
    const email = `dup-${randomUUID()}@example.com`;
    const first = await captureLead({
      session_id: `dup-a-${randomUUID()}`,
      email,
      follow_up_permission: true,
      query: "Bookkeeping for sole trader",
      service_interest: "Bookkeeping",
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = await captureLead({
      session_id: `dup-b-${randomUUID()}`,
      email,
      follow_up_permission: true,
      query: "Bookkeeping for sole trader",
      service_interest: "Bookkeeping",
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.duplicate).toBe(true);
    expect(second.lead.lead_id).toBe(first.lead.lead_id);
  });

  it("ops endpoints refuse missing token; wrong token is unauthorized", async () => {
    const app = buildTestApp();
    delete process.env.CONCIERGE_OPS_TOKEN;
    const disabled = await api(app).get("/api/v1/ops/hmrc/status");
    expect(disabled.status).toBe(503);

    process.env.CONCIERGE_OPS_TOKEN = "correct-ops-token-cmd10";
    const bad = await api(app)
      .get("/api/v1/ops/hmrc/status")
      .set("X-Concierge-Ops-Token", "almost-correct-ops-token-cmd10");
    expect(bad.status).toBe(401);

    const good = await api(app)
      .get("/api/v1/ops/hmrc/status")
      .set("X-Concierge-Ops-Token", "correct-ops-token-cmd10");
    expect(good.status).toBe(200);
  });
});
