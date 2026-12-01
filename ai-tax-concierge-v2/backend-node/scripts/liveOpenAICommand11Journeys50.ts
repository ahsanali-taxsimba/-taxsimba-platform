/**
 * Command 11 — 50 fresh multi-turn customer journeys (not used in prior packs).
 * Captures replies, tool traces / routing reasons, package codes, and Asim flags.
 * Does NOT auto-tune implementation. Keyword checks are soft gates only —
 * tax_accuracy / package_suitability rows are flagged for human review.
 *
 *   CONCIERGE_FORCE_MOCK_LLM=false npm run live:openai:command11-journeys
 */
import "dotenv/config";
import { readFileSync, mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

import { buildLlmAdapter } from "../src/adapters/factory.js";
import { OpenAIAdapter } from "../src/adapters/llm_openai.js";
import { ConversationalEngine } from "../src/ai/conversational_engine.js";
import { createSettings } from "../src/config/settings.js";
import { SessionStore } from "../src/sessions/store.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DATA = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "data",
  "command11_customer_journeys_50.json",
);
const OUT_DIR = path.join(
  ROOT,
  "docs",
  "verification",
  "simba_v2_unified_rc",
  "live",
  "command11",
);

const PRICE = { in: 0.15, out: 0.6 };

type Scenario = {
  id: string;
  persona: string;
  category: string;
  turns: string[];
  expect_any: string[];
  reject_any: string[];
  expect_packages_empty?: boolean | null;
  flag_for_asim_review?: string[];
  notes?: string | null;
};

function blocked(reason: string): never {
  const report = { status: "BLOCKED", reason, timestamp: new Date().toISOString() };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(path.join(OUT_DIR, "C11_JOURNEYS_BLOCKED.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(2);
}

function matchesAny(text: string, needles: string[]): boolean {
  if (!needles.length) return true;
  const hay = text.toLowerCase();
  return needles.some((n) => hay.includes(String(n).toLowerCase()));
}

function matchesReject(text: string, needles: string[]): string | null {
  const hay = text.toLowerCase();
  for (const n of needles) {
    if (hay.includes(String(n).toLowerCase())) return n;
  }
  return null;
}

async function main() {
  const key = (process.env.OPENAI_API_KEY || "").trim();
  if (!key) blocked("OPENAI_API_KEY missing");
  if (/^(1|true|yes)$/i.test(process.env.CONCIERGE_FORCE_MOCK_LLM || "")) {
    blocked("CONCIERGE_FORCE_MOCK_LLM=true — refusing mock fallback");
  }

  const pack = JSON.parse(readFileSync(DATA, "utf-8")) as {
    scenarios: Scenario[];
    do_not_tune_implementation_against_this_set: boolean;
  };
  mkdirSync(OUT_DIR, { recursive: true });
  copyFileSync(DATA, path.join(OUT_DIR, "C11_JOURNEYS_50_FROZEN.json"));

  const settings = createSettings({
    OPENAI_API_KEY: key,
    CONCIERGE_FORCE_MOCK_LLM: "false",
    OPENAI_MODEL: process.env.OPENAI_MODEL || "gpt-4o-mini",
    CONCIERGE_ENV: "development",
  });
  const llm = buildLlmAdapter(settings);
  if (llm.mode !== "openai" || !(llm instanceof OpenAIAdapter)) {
    blocked("OpenAI adapter required");
  }

  const sessions = new SessionStore();
  const engine = new ConversationalEngine({ llm, settings, sessions });
  const results: Record<string, unknown>[] = [];
  let softFails = 0;
  let hardFails = 0;

  for (const sc of pack.scenarios) {
    const sessionId = `c11-${sc.id}-${randomUUID().slice(0, 6)}`;
    const history: Array<{ role: "user" | "assistant"; content: string }> = [];
    const turnTrace: Record<string, unknown>[] = [];
    let err: string | null = null;
    const t0 = performance.now();
    try {
      for (const message of sc.turns) {
        const res = await engine.handle({
          session_id: sessionId,
          message,
          history: [...history],
        });
        if (res.llm_mode !== "openai") {
          blocked("llm_mode is not openai — refusing mock fallback");
        }
        history.push({ role: "user", content: message });
        history.push({ role: "assistant", content: res.reply });
        turnTrace.push({
          user: message,
          reply: res.reply,
          sources: (res.sources || []).map((s) => ({
            title: s.title,
            url: s.url,
            publisher: s.publisher,
          })),
          packages: (res.packages || []).map((p: { code?: string; name?: string; price_gbp?: number }) => ({
            code: p.code,
            name: p.name,
            price_gbp: p.price_gbp,
          })),
          follow_ups: res.follow_ups || [],
          consultation_hint: res.consultation_hint || null,
          confidence: res.confidence,
          trace: res.trace
            ? {
                path: res.trace.path,
                reason: res.trace.reason,
                tools_used: res.trace.tools_used,
                openai_called: res.trace.openai_called,
                model: res.trace.model,
              }
            : null,
        });
      }
    } catch (e) {
      err = e instanceof Error ? e.message : String(e);
    }
    const lastReply = String(
      (turnTrace[turnTrace.length - 1] as { reply?: string } | undefined)?.reply || "",
    );
    const lastPackages =
      ((turnTrace[turnTrace.length - 1] as { packages?: unknown[] } | undefined)
        ?.packages as unknown[]) || [];

    const expectOk = matchesAny(lastReply, sc.expect_any);
    const rejected = matchesReject(lastReply, sc.reject_any);
    const packagesOk =
      sc.expect_packages_empty == null
        ? true
        : sc.expect_packages_empty
          ? lastPackages.length === 0
          : lastPackages.length > 0;

    // Soft fail = keyword gate missed (still recorded for Asim). Hard fail =
    // reject_any hit, runtime error, or privacy leak needles.
    let status: "PASS" | "SOFT_FAIL" | "HARD_FAIL" | "ERROR" = "PASS";
    if (err) {
      status = "ERROR";
      hardFails += 1;
    } else if (rejected) {
      status = "HARD_FAIL";
      hardFails += 1;
    } else if (!expectOk || !packagesOk) {
      status = "SOFT_FAIL";
      softFails += 1;
    }

    results.push({
      id: sc.id,
      persona: sc.persona,
      category: sc.category,
      status,
      expect_ok: expectOk,
      packages_ok: packagesOk,
      rejected_needle: rejected,
      error: err,
      elapsed_ms: Math.round(performance.now() - t0),
      flag_for_asim_review: sc.flag_for_asim_review || [],
      turns: turnTrace,
      assessment: {
        accuracy: status === "PASS" ? "provisional_pass_pending_asim" : "needs_human_review",
        relevance: "see_turns",
        memory: sc.turns.length > 1 ? "multi_turn_exercised" : "single_turn",
        helpfulness: "see_turns",
        next_action: "see_packages_and_consultation_hint",
      },
    });
  }

  const usage = typeof (llm as OpenAIAdapter).usageSnapshot === "function"
    ? (llm as OpenAIAdapter).usageSnapshot()
    : null;
  const estUsd =
    usage && typeof usage === "object"
      ? Number(
          (
            ((Number((usage as { prompt_tokens?: number }).prompt_tokens) || 0) *
              PRICE.in +
              (Number((usage as { completion_tokens?: number }).completion_tokens) ||
                0) *
                PRICE.out) /
            1_000_000
          ).toFixed(6),
        )
      : null;

  const summary = {
    status: hardFails === 0 ? (softFails === 0 ? "PASS" : "PASS_WITH_SOFT_FAILS") : "FAIL",
    hard_fails: hardFails,
    soft_fails: softFails,
    runs: results.length,
    estimated_usd: estUsd,
    human_review_required: true,
    note:
      "Keyword gates are provisional. Asim must independently review tax_accuracy and package_suitability flagged journeys before staging approval.",
    timestamp: new Date().toISOString(),
    results,
  };

  writeFileSync(
    path.join(OUT_DIR, "C11_CUSTOMER_JOURNEYS_50_LIVE.json"),
    JSON.stringify(summary, null, 2),
  );
  writeFileSync(
    path.join(OUT_DIR, "C11_CUSTOMER_JOURNEYS_50_LIVE_LATEST.json"),
    JSON.stringify(summary, null, 2),
  );
  console.log(
    JSON.stringify(
      {
        wrote: path.join(OUT_DIR, "C11_CUSTOMER_JOURNEYS_50_LIVE.json"),
        status: summary.status,
        hard_fails: hardFails,
        soft_fails: softFails,
        runs: results.length,
        estimated_usd: estUsd,
      },
      null,
      2,
    ),
  );
  if (hardFails > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
