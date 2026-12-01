import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { randomUUID } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { api, buildTestApp } from "./helpers.js";
import { sessionStore } from "../src/sessions/store.js";
import {
  RateLimiter,
  resetRateLimitersForTests,
} from "../src/security/ratelimit.js";
import { createSettings } from "../src/config/settings.js";
import { validateProductionLikeBoot } from "../src/config/boot_guard.js";
import { captureLead, leadsCapacityStatus } from "../src/leads/store.js";
import { DATA_DIR } from "../src/paths.js";

describe("Command 8 security hardening", () => {
  beforeEach(() => {
    sessionStore.clearAllForTests();
    resetRateLimitersForTests();
    process.env.CONCIERGE_ENFORCE_SESSION_AUTH = "true";
  });

  afterEach(() => {
    delete process.env.CONCIERGE_ENFORCE_SESSION_AUTH;
    delete process.env.CONCIERGE_LEADS_MAX;
    resetRateLimitersForTests();
  });

  it("session_id alone cannot continue, delete, or hand off a conversation", async () => {
    const app = buildTestApp();
    const sid = `own-${randomUUID()}`;
    const first = await api(app)
      .post("/api/v1/chat")
      .send({ session_id: sid, message: "What is VAT threshold?" });
    expect(first.status).toBe(200);
    const token = first.body.session_owner_token;
    expect(token).toMatch(/^[a-f0-9]{64}$/i);

    const hijack = await api(app)
      .post("/api/v1/chat")
      .send({ session_id: sid, message: "follow up about my rental income 41k" });
    expect(hijack.status).toBe(403);

    const ok = await api(app)
      .post("/api/v1/chat")
      .set("X-Simba-Owner-Token", token)
      .send({ session_id: sid, message: "remind me the VAT figure" });
    expect(ok.status).toBe(200);
    expect(ok.body.reply).toMatch(/90,?000/);

    const del = await api(app)
      .post("/api/v1/sessions/delete")
      .send({ session_id: sid });
    expect(del.status).toBe(403);

    const handoff = await api(app)
      .post("/api/v1/sessions/handoff")
      .send({ session_id: sid });
    expect(handoff.status).toBe(403);

    const meta = await api(app).get(`/api/v1/sessions/${sid}`);
    expect(meta.body.found).toBe(false);

    const ownedMeta = await api(app)
      .get(`/api/v1/sessions/${sid}`)
      .set("X-Simba-Owner-Token", token);
    expect(ownedMeta.status).toBe(200);
    expect(ownedMeta.body.found).toBe(true);

    const ownedDel = await api(app)
      .post("/api/v1/sessions/delete")
      .set("X-Simba-Owner-Token", token)
      .send({ session_id: sid });
    expect(ownedDel.status).toBe(200);
    expect(ownedDel.body.deleted).toBe(true);
  });

  it("handoff consume rotates owner token and old token fails", async () => {
    const app = buildTestApp();
    const sid = `ho-${randomUUID()}`;
    const first = await api(app)
      .post("/api/v1/chat")
      .send({ session_id: sid, message: "Personal Allowance?" });
    expect(first.status).toBe(200);
    const token = first.body.session_owner_token as string;
    expect(token).toBeTruthy();

    const created = await api(app)
      .post("/api/v1/sessions/handoff")
      .set("X-Simba-Owner-Token", token)
      .send({ session_id: sid, draft: "hello" });
    expect(created.status).toBe(201);
    const ht = created.body.handoff_token as string;

    const consumed = await api(app)
      .post("/api/v1/sessions/handoff/consume")
      .send({ handoff_token: ht });
    expect(consumed.status).toBe(200);
    const rotated = consumed.body.session_owner_token as string;
    expect(rotated).toBeTruthy();
    expect(rotated).not.toBe(token);

    const oldTokenChat = await api(app)
      .post("/api/v1/chat")
      .set("X-Simba-Owner-Token", token)
      .send({ session_id: sid, message: "still me?" });
    expect(oldTokenChat.status).toBe(403);

    const newTokenChat = await api(app)
      .post("/api/v1/chat")
      .set("X-Simba-Owner-Token", rotated)
      .send({ session_id: sid, message: "still me with new token" });
    expect(newTokenChat.status).toBe(200);
  });

  it("IP rate limit cannot be bypassed by rotating session IDs", async () => {
    const limiter = new RateLimiter(5, 60);
    const ip = `203.0.113.${Math.floor(Math.random() * 200)}`;
    for (let i = 0; i < 5; i++) limiter.check(`${ip}`);
    expect(() => limiter.check(`${ip}`)).toThrow(/Too many requests/);
    expect(() => limiter.check(`${ip}.other`)).not.toThrow();

    const app = buildTestApp();
    let saw429 = false;
    for (let i = 0; i < 120; i++) {
      const res = await api(app)
        .post("/api/v1/chat")
        .send({
          session_id: randomUUID(),
          message: "What is Personal Allowance?",
        });
      if (res.status === 429) {
        saw429 = true;
        expect(res.body.error?.code).toBe("rate_limited");
        break;
      }
    }
    expect(saw429).toBe(true);
  });

  it("lead capture refuses when at hard capacity without silent delete", async () => {
    process.env.CONCIERGE_LEADS_MAX = "2";
    const dir = path.join(DATA_DIR, "runtime", "leads");
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "leads_index.json"), "[]");

    const a = await captureLead({
      session_id: "cap-a",
      email: `a-${randomUUID()}@example.com`,
      follow_up_permission: true,
      query: "help a",
    });
    const b = await captureLead({
      session_id: "cap-b",
      email: `b-${randomUUID()}@example.com`,
      follow_up_permission: true,
      query: "help b",
    });
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    const status = leadsCapacityStatus();
    expect(status.max).toBe(2);
    expect(status.count).toBe(2);
    expect(status.at_capacity).toBe(true);
    const c = await captureLead({
      session_id: "cap-c",
      email: `c-${randomUUID()}@example.com`,
      follow_up_permission: true,
      query: "help c",
    });
    expect(c.ok).toBe(false);
    if (!c.ok) {
      expect(c.code).toBe("leads_capacity");
      expect(c.statusCode).toBe(503);
      expect(c.error).toMatch(/capacity|email info@taxsimba/i);
    }
    expect(leadsCapacityStatus().count).toBe(2);
  });

  it("secure defaults strip null/wildcard CORS on preview/production", () => {
    const preview = createSettings({
      CONCIERGE_ENV: "preview",
      CONCIERGE_CORS_ORIGINS: "https://www.taxsimba.co.uk,null,*",
      CONCIERGE_FORCE_MOCK_LLM: true,
      OPENAI_API_KEY: "",
    });
    expect(preview.corsOrigins).not.toContain("null");
    expect(preview.corsOrigins).not.toContain("*");
    expect(preview.isProductionLike).toBe(true);

    const boot = validateProductionLikeBoot(preview, { enforce: true });
    expect(boot.ok).toBe(true);

    const bad = createSettings({
      CONCIERGE_ENV: "production",
      CONCIERGE_FORCE_MOCK_LLM: true,
      OPENAI_API_KEY: "sk-test",
    });
    const bootProd = validateProductionLikeBoot(bad, { enforce: true });
    expect(bootProd.ok).toBe(false);
  });
});
