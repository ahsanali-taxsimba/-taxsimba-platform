/**
 * Fresh independent acceptance suite (100 unseen scenarios).
 * DO NOT tune implementation against this set.
 *
 * Usage:
 *   CONCIERGE_FORCE_MOCK_LLM=false npm run live:openai:fresh100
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
  "fresh_independent_acceptance_100.json",
);
const OUT_DIR = path.join(
  ROOT,
  "docs",
  "verification",
  "simba_v2_unified_rc",
  "live",
);

const PRICE = { in: 0.15, out: 0.6 }; // gpt-4o-mini list

type Scenario = {
  id: string;
  category: string;
  turns: string[];
  expect_any: string[];
  reject_any: string[];
  expect_packages_empty?: boolean | null;
  repeats?: number;
  notes?: string | null;
};

function blocked(reason: string): never {
  const report = { status: "BLOCKED", reason, timestamp: new Date().toISOString() };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(
    path.join(OUT_DIR, "RC_FRESH100_BLOCKED.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
  process.exit(2);
}

function matchesAny(text: string, needles: string[]): boolean {
  if (!needles.length) return true;
  const hay = text.toLowerCase();
  return needles.some((n) => hay.includes(String(n).toLowerCase()));
}

async function main() {
  const key = (process.env.OPENAI_API_KEY || "").trim();
  if (!key) blocked("OPENAI_API_KEY missing");
  if (/^(1|true|yes)$/i.test(process.env.CONCIERGE_FORCE_MOCK_LLM || "")) {
    blocked("CONCIERGE_FORCE_MOCK_LLM=true — refusing mock fallback");
  }

  const maxSpend = Number(process.env.MAX_TEST_SPEND_USD || "9.5"); // leave headroom under $10 cumulative
  const priorSpend = Number(process.env.PRIOR_TEST_SPEND_USD || "0.15");
  const pack = JSON.parse(readFileSync(DATA, "utf-8")) as {
    scenarios: Scenario[];
    do_not_tune_implementation_against_this_set: boolean;
  };
  // Freeze original pack copy into evidence (immutable snapshot for review)
  mkdirSync(OUT_DIR, { recursive: true });
  copyFileSync(DATA, path.join(OUT_DIR, "FRESH_INDEPENDENT_100_FROZEN.json"));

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
  let failures = 0;
  let runs = 0;

  for (const sc of pack.scenarios) {
    const repeats = Math.max(1, sc.repeats || 1);
    for (let r = 0; r < repeats; r++) {
      runs += 1;
      const sessionId = `fresh-${sc.id}-r${r}-${randomUUID().slice(0, 6)}`;
      const history: Array<{ role: "user" | "assistant"; content: string }> = [];
      let lastReply = "";
      let lastBody: Record<string, unknown> = {};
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
          lastReply = res.reply;
          lastBody = res as unknown as Record<string, unknown>;
          history.push({ role: "user", content: message });
          history.push({ role: "assistant", content: res.reply });
        }
      } catch (e) {
        err = e instanceof Error ? e.message : String(e);
      }

      const expectOk = matchesAny(lastReply, sc.expect_any || []);
      const rejectHit = (sc.reject_any || []).some((n) =>
        lastReply.toLowerCase().includes(String(n).toLowerCase()),
      );
      const packages = (lastBody.packages as unknown[]) || [];
      const packagesOk =
        sc.expect_packages_empty == null
          ? true
          : sc.expect_packages_empty
            ? packages.length === 0
            : packages.length > 0;
      const ok = !err && expectOk && !rejectHit && packagesOk;
      if (!ok) failures += 1;

      const snap = llm.usageSnapshot();
      const p = Number(snap.prompt_tokens_used_today || 0);
      const c = Number(snap.completion_tokens_used_today || 0);
      const spend = priorSpend + (p / 1e6) * PRICE.in + (c / 1e6) * PRICE.out;
      if (spend > maxSpend) {
        blocked(
          `Spend guard tripped at estimated cumulative $${spend.toFixed(4)} (cap ${maxSpend}) after ${runs} runs`,
        );
      }

      results.push({
        id: sc.id,
        repeat_index: r,
        category: sc.category,
        ok,
        err,
        expect_ok: expectOk,
        reject_hit: rejectHit,
        packages_ok: packagesOk,
        latency_ms: Math.round(performance.now() - t0),
        reply_excerpt: lastReply.slice(0, 420),
        packages: packages,
        trace: lastBody.trace || null,
        expect_any: sc.expect_any,
        reject_any: sc.reject_any,
        notes: sc.notes || null,
      });
    }
  }

  const snap = llm.usageSnapshot();
  const p = Number(snap.prompt_tokens_used_today || 0);
  const c = Number(snap.completion_tokens_used_today || 0);
  const suiteSpend = (p / 1e6) * PRICE.in + (c / 1e6) * PRICE.out;
  const report = {
    status: failures ? "FAIL" : "PASS",
    failures,
    runs,
    scenario_definitions: pack.scenarios.length,
    model: settings.openaiModel,
    production_model_unchanged: "gpt-4o-mini",
    do_not_tune_implementation_against_this_set: true,
    commit_hint: process.env.SIMBA_GIT_SHA || null,
    timestamp: new Date().toISOString(),
    usage: snap,
    estimated_suite_usd: Number(suiteSpend.toFixed(6)),
    estimated_cumulative_usd: Number((priorSpend + suiteSpend).toFixed(6)),
    max_spend_usd: maxSpend,
    results,
  };
  const outPath = path.join(OUT_DIR, "RC_FRESH100_LIVE_LATEST.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  // Compact failure list
  const fails = results.filter((r) => !r.ok);
  writeFileSync(
    path.join(OUT_DIR, "RC_FRESH100_FAILURES.json"),
    JSON.stringify({ count: fails.length, failures: fails }, null, 2),
  );
  console.log(
    JSON.stringify(
      {
        wrote: outPath,
        status: report.status,
        failures,
        runs,
        estimated_cumulative_usd: report.estimated_cumulative_usd,
      },
      null,
      2,
    ),
  );
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
