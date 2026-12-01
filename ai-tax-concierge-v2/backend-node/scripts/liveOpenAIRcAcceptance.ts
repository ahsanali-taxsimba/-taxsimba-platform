/**
 * Command 4 — Real OpenAI acceptance suite against the complete RC engine.
 *
 * Runs only when:
 *   OPENAI_API_KEY is non-empty AND CONCIERGE_FORCE_MOCK_LLM is not true.
 *
 * Records sanitised traces (no secrets, no full PII dumps).
 * Exit 2 = BLOCKED (credentials). Exit 1 = failures. Exit 0 = completed.
 *
 * Usage:
 *   npm run live:openai:rc-acceptance
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

import { buildLlmAdapter } from "../src/adapters/factory.js";
import { OpenAIAdapter } from "../src/adapters/llm_openai.js";
import { ConversationalEngine } from "../src/ai/conversational_engine.js";
import { createSettings } from "../src/config/settings.js";
import { SessionStore } from "../src/sessions/store.js";

/** Rough list prices USD / 1M tokens for spend guard (non-production estimate). */
const PRICE: Record<string, { in: number; out: number }> = {
  "gpt-4o-mini": { in: 0.15, out: 0.6 },
  "gpt-4o": { in: 2.5, out: 10 },
};

function estimateUsd(model: string, promptTokens: number, completionTokens: number): number {
  const base = model.startsWith("gpt-4o-mini")
    ? PRICE["gpt-4o-mini"]
    : model.startsWith("gpt-4o")
      ? PRICE["gpt-4o"]
      : PRICE["gpt-4o-mini"];
  return (promptTokens / 1e6) * base.in + (completionTokens / 1e6) * base.out;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT_DIR = path.join(
  ROOT,
  "docs",
  "verification",
  "simba_v2_unified_rc",
  "live",
);

type ExpectFn = (reply: string, body: Record<string, unknown>) => boolean;

type Turn = {
  message: string;
  expect?: ExpectFn;
  note?: string;
};

type Journey = {
  id: string;
  category: string;
  turns: Turn[];
};

const JOURNEYS: Journey[] = [
  {
    id: "LIVE-SE-CALC-MEMORY",
    category: "tax_calc_memory",
    turns: [
      {
        message:
          "I am self-employed in England. My taxable profit was £34,000 in 2025-26.",
      },
      {
        message:
          "Using standard Personal Allowance and no other adjustments, what is my Income Tax?",
        expect: (r, b) =>
          /4,?286/.test(r) &&
          (b.trace as { path?: string })?.path === "tool_compose",
        note: "Deterministic short-circuit expected for locked figure",
      },
      {
        message: "And Class 4 National Insurance on that same profit?",
        expect: (r) => /1,?285\.80/.test(r),
      },
      {
        message: "Combined Income Tax and Class 4 please.",
        expect: (r) => /5,?571\.80/.test(r),
      },
    ],
  },
  {
    id: "LIVE-SHORTCIRCUIT-THEN-NATURAL",
    category: "shortcircuit_context",
    turns: [
      {
        message:
          "Remember: I drive for Uber, turnover about £28,000, profit £18,000, tax year 2025-26.",
      },
      {
        message:
          "Income Tax on £18,000 profit England 2025-26 standard Personal Allowance?",
        expect: (r, b) =>
          /\d/.test(r) &&
          ((b.trace as { path?: string })?.path === "tool_compose" ||
            /income tax/i.test(r)),
      },
      {
        message: "Do I need Self Assessment for that Uber work?",
        expect: (r) => /self assessment|tax return|sole trader|self-employ/i.test(r),
        note: "Natural/eligibility path must still use prior SE context",
      },
    ],
  },
  {
    id: "LIVE-MTD-PAYE",
    category: "mtd",
    turns: [
      {
        message:
          "I only have £65,000 PAYE employment income alone. Does MTD for Income Tax apply?",
        expect: (r) => /does not|not apply|not qualifying|paye/i.test(r),
      },
    ],
  },
  {
    id: "LIVE-MTD-LANDLORD",
    category: "mtd",
    turns: [
      {
        message:
          "Landlord with £65,000 rental income before expenses in 2024-25. MTD for Income Tax?",
        expect: (r) => /6 April 2026|April 2026/i.test(r),
      },
      {
        message: "Correction: the amount was £41,000 in 2025-26, not £65,000 in 2024-25. MTD?",
        expect: (r) => /6 April 2027|April 2027|30,?000|threshold/i.test(r),
      },
    ],
  },
  {
    id: "LIVE-ARITH-NO-PACKAGE",
    category: "package_gate",
    turns: [
      {
        message: "What is £32,000 plus £9,000? Do not recommend any package.",
        expect: (r, b) =>
          /41,?000/.test(r) &&
          Array.isArray(b.packages) &&
          (b.packages as unknown[]).length === 0,
      },
    ],
  },
  {
    id: "LIVE-PACKAGE-AFTER-OBLIGATION",
    category: "package_rec",
    turns: [
      {
        message:
          "I am a first-time sole trader with simple Self Assessment needs. Which TaxSimba Self Assessment package suits me?",
        expect: (r) => /self assessment|£119|simple/i.test(r),
      },
    ],
  },
  {
    id: "LIVE-EXISTING-CLIENT",
    category: "no_upsell",
    turns: [
      {
        message:
          "I am an existing TaxSimba client. How do I message my assigned accountant?",
        expect: (r, b) =>
          /dashboard/i.test(r) &&
          Array.isArray(b.packages) &&
          (b.packages as unknown[]).length === 0,
      },
    ],
  },
  {
    id: "LIVE-TOOL-LOOP-VAT",
    category: "tool_loop",
    turns: [
      {
        message:
          "Please look up the current UK VAT registration threshold using verified guidance.",
        expect: (r) => /90,?000/.test(r),
      },
    ],
  },
];

function blocked(reason: string): never {
  const report = {
    status: "BLOCKED",
    reason,
    timestamp: new Date().toISOString(),
    note: "Mock tests are not live AI evidence.",
  };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(
    path.join(OUT_DIR, "RC_LIVE_ACCEPTANCE_BLOCKED.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
  process.exit(2);
}

async function main() {
  const key = (process.env.OPENAI_API_KEY || "").trim();
  const forceMock = /^(1|true|yes)$/i.test(
    process.env.CONCIERGE_FORCE_MOCK_LLM || "",
  );
  if (!key) blocked("OPENAI_API_KEY missing or empty");
  if (forceMock) blocked("CONCIERGE_FORCE_MOCK_LLM is true — refusing live run");

  const settings = createSettings({
    OPENAI_API_KEY: key,
    CONCIERGE_FORCE_MOCK_LLM: "false",
    CONCIERGE_ENV: process.env.CONCIERGE_ENV || "development",
    OPENAI_MODEL: process.env.OPENAI_MODEL || "gpt-4o-mini",
  });
  const llm = buildLlmAdapter(settings);
  if (llm.mode !== "openai") {
    blocked(`Adapter mode is ${llm.mode}, expected openai — refusing mock fallback`);
  }
  if (!(llm instanceof OpenAIAdapter)) {
    blocked("Expected OpenAIAdapter instance — refusing mock fallback");
  }

  const maxSpend = Number(process.env.MAX_TEST_SPEND_USD || "10");
  const sessions = new SessionStore();
  const engine = new ConversationalEngine({ llm, settings, sessions });
  const model = settings.openaiModel;
  const results: Record<string, unknown>[] = [];
  let failures = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let prevPrompt = 0;
  let prevCompletion = 0;

  for (const journey of JOURNEYS) {
    const sessionId = `live-rc-${journey.id}-${randomUUID().slice(0, 8)}`;
    const history: Array<{ role: "user" | "assistant"; content: string }> = [];
    const turnRows: Record<string, unknown>[] = [];
    let journeyOk = true;

    for (const turn of journey.turns) {
      const t0 = performance.now();
      const res = await engine.handle({
        session_id: sessionId,
        message: turn.message,
        history: [...history],
      });
      const latency_ms = Math.round(performance.now() - t0);
      const body = res as unknown as Record<string, unknown>;
      const reply = String(res.reply || "");
      const ok = turn.expect ? turn.expect(reply, body) : true;
      if (!ok) {
        journeyOk = false;
        failures += 1;
      }
      if (res.llm_mode !== "openai") {
        blocked("Response llm_mode is not openai — refusing mock fallback");
      }
      const snap = llm.usageSnapshot();
      const pNow = Number(snap.prompt_tokens_used_today || 0);
      const cNow = Number(snap.completion_tokens_used_today || 0);
      const dPrompt = Math.max(0, pNow - prevPrompt);
      const dCompletion = Math.max(0, cNow - prevCompletion);
      prevPrompt = pNow;
      prevCompletion = cNow;
      promptTokens = pNow;
      completionTokens = cNow;
      const spend = estimateUsd(model, promptTokens, completionTokens);
      if (spend > maxSpend) {
        blocked(
          `Spend guard: estimated $${spend.toFixed(4)} exceeds MAX_TEST_SPEND_USD=${maxSpend}`,
        );
      }

      turnRows.push({
        message: turn.message,
        ok,
        note: turn.note || null,
        latency_ms,
        reply_excerpt: reply.slice(0, 400),
        packages: (res.packages || []).map((p) => ({
          name: p.name,
          price_gbp: p.price_gbp,
        })),
        trace: res.trace || null,
        llm_mode: res.llm_mode,
        tokens_delta: { prompt: dPrompt, completion: dCompletion },
      });
      history.push({ role: "user", content: turn.message });
      history.push({ role: "assistant", content: reply });
    }

    results.push({
      id: journey.id,
      category: journey.category,
      ok: journeyOk,
      turns: turnRows,
    });
  }

  const spendUsd = estimateUsd(model, promptTokens, completionTokens);
  const report = {
    status: failures ? "FAIL" : "PASS",
    failures,
    model,
    production_model_unchanged: "gpt-4o-mini",
    commit_hint: process.env.SIMBA_GIT_SHA || process.env.GIT_SHA || null,
    timestamp: new Date().toISOString(),
    openai_called_required: true,
    usage_approx: {
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: promptTokens + completionTokens,
      estimated_usd: Number(spendUsd.toFixed(6)),
      max_spend_usd: maxSpend,
      adapter_snapshot: llm.usageSnapshot(),
    },
    journeys: results,
    note: "Sanitised live acceptance. Do not treat mock Vitest as substitute.",
  };

  mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, "RC_LIVE_ACCEPTANCE_LATEST.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ wrote: outPath, status: report.status, failures }, null, 2));
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
