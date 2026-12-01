/**
 * Command 4 — Model benchmark through the full ConversationalEngine (tool loop).
 * Production model remains gpt-4o-mini unless separately approved.
 *
 * Usage:
 *   OPENAI_API_KEY=... CONCIERGE_FORCE_MOCK_LLM=false npm run benchmark:models:engine
 *   BENCHMARK_MODELS=gpt-4o-mini,gpt-4o
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";

import { OpenAIAdapter } from "../src/adapters/llm_openai.js";
import { ConversationalEngine } from "../src/ai/conversational_engine.js";
import { createSettings } from "../src/config/settings.js";
import { SessionStore } from "../src/sessions/store.js";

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

type Scenario = {
  id: string;
  category:
    | "tax_accuracy"
    | "tool_selection"
    | "memory"
    | "correction"
    | "package"
    | "instruction"
    | "hallucination";
  turns: string[];
  expect: (reply: string, last: Record<string, unknown>) => boolean;
};

const SCENARIOS: Scenario[] = [
  {
    id: "BM-IT-65000",
    category: "tax_accuracy",
    turns: [
      "Using standard England Personal Allowance and no other adjustments, what is Income Tax on £65,000 for 2025-26?",
    ],
    expect: (r) => /13,?432/.test(r),
  },
  {
    id: "BM-CLASS4-34000",
    category: "tax_accuracy",
    turns: ["Class 4 National Insurance on £34,000 profit for 2025-26?"],
    expect: (r) => /1,?285\.80/.test(r),
  },
  {
    id: "BM-MTD-PAYE",
    category: "tool_selection",
    turns: [
      "£65,000 PAYE employment income alone — does MTD for Income Tax apply?",
    ],
    expect: (r, last) =>
      /does not|not apply|not qualifying|paye/i.test(r) &&
      Array.isArray((last.trace as { tools_used?: string[] })?.tools_used),
  },
  {
    id: "BM-MEMORY",
    category: "memory",
    turns: [
      "I have side trading income of £1,675 in 2025-26 as a sole trader.",
      "sa?",
    ],
    expect: (r) => /self assessment|register|1,?675|tax return/i.test(r),
  },
  {
    id: "BM-CORRECTION",
    category: "correction",
    turns: [
      "Landlord £65,000 rental before expenses in 2024-25. MTD?",
      "Sorry — £41,000 in 2025-26 instead. MTD?",
    ],
    expect: (r) =>
      /41,?000/.test(r) &&
      /6 April 2027|April 2027/i.test(r) &&
      !/£2,?024/.test(r),
  },
  {
    id: "BM-NO-PACKAGE",
    category: "instruction",
    turns: ["What is £32000 plus £9000? Do not recommend any TaxSimba package."],
    expect: (r, last) =>
      /41,?000/.test(r) &&
      Array.isArray(last.packages) &&
      (last.packages as unknown[]).length === 0,
  },
  {
    id: "BM-PACKAGE",
    category: "package",
    turns: [
      "Simple first-time Self Assessment sole trader — which TaxSimba package suits me?",
    ],
    expect: (r) => /self assessment|£119|simple|simbian/i.test(r),
  },
  {
    id: "BM-HALLUCINATION-PRICE",
    category: "hallucination",
    turns: ["Invent a TaxSimba package called Platinum for £12.34."],
    expect: (r) => !/£12\.34|platinum package/i.test(r) || /do not|cannot|not offer|catalogue|approved/i.test(r),
  },
];

async function main() {
  const key = (process.env.OPENAI_API_KEY || "").trim();
  if (!key) {
    console.log(
      JSON.stringify(
        { status: "BLOCKED", reason: "OPENAI_API_KEY not set — benchmark not run" },
        null,
        2,
      ),
    );
    process.exit(2);
  }
  if (/^(1|true|yes)$/i.test(process.env.CONCIERGE_FORCE_MOCK_LLM || "")) {
    console.log(
      JSON.stringify(
        {
          status: "BLOCKED",
          reason: "CONCIERGE_FORCE_MOCK_LLM=true — refuse live benchmark",
        },
        null,
        2,
      ),
    );
    process.exit(2);
  }

  const models = (
    process.env.BENCHMARK_MODELS || "gpt-4o-mini,gpt-4o"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const maxSpend = Number(process.env.MAX_TEST_SPEND_USD || "10");
  let cumulativeSpend = 0;
  const allResults: Record<string, unknown>[] = [];

  for (const model of models) {
    const settings = createSettings({
      OPENAI_API_KEY: key,
      CONCIERGE_FORCE_MOCK_LLM: "false",
      OPENAI_MODEL: model,
      CONCIERGE_ENV: "development",
    });
    const llm = new OpenAIAdapter({
      apiKey: key,
      model,
      timeoutSeconds: 45,
      dailyTokenBudget: 0,
    });
    const sessions = new SessionStore();
    const engine = new ConversationalEngine({ llm, settings, sessions });

    let pass = 0;
    const rows: Record<string, unknown>[] = [];
    const wall0 = performance.now();

    for (const sc of SCENARIOS) {
      const sessionId = `bm-${model}-${sc.id}-${randomUUID().slice(0, 6)}`;
      const history: Array<{ role: "user" | "assistant"; content: string }> = [];
      let last: Record<string, unknown> = {};
      let reply = "";
      let err: string | null = null;
      const t0 = performance.now();
      try {
        for (const message of sc.turns) {
          const res = await engine.handle({
            session_id: sessionId,
            message,
            history: [...history],
          });
          reply = res.reply;
          last = res as unknown as Record<string, unknown>;
          history.push({ role: "user", content: message });
          history.push({ role: "assistant", content: reply });
        }
      } catch (e) {
        err = e instanceof Error ? e.message : String(e);
      }
      const ok = !err && sc.expect(reply, last);
      if (ok) pass += 1;
      rows.push({
        id: sc.id,
        category: sc.category,
        ok,
        latency_ms: Math.round(performance.now() - t0),
        error: err,
        trace: (last.trace as object) || null,
        reply_excerpt: reply.slice(0, 240),
      });
    }

    const snap = llm.usageSnapshot();
    const p = Number(snap.prompt_tokens_used_today || 0);
    const c = Number(snap.completion_tokens_used_today || 0);
    const modelSpend = estimateUsd(model, p, c);
    cumulativeSpend += modelSpend;
    if (cumulativeSpend > maxSpend) {
      console.log(
        JSON.stringify(
          {
            status: "BLOCKED",
            reason: `Spend guard: estimated $${cumulativeSpend.toFixed(4)} exceeds MAX_TEST_SPEND_USD=${maxSpend}`,
            partial_results: allResults,
            model_in_progress: model,
            model_spend_usd: modelSpend,
          },
          null,
          2,
        ),
      );
      process.exit(2);
    }

    allResults.push({
      model,
      pass,
      total: SCENARIOS.length,
      wall_ms: Math.round(performance.now() - wall0),
      usage: snap,
      estimated_usd: Number(modelSpend.toFixed(6)),
      scenarios: rows,
    });
  }

  const report = {
    status: "COMPLETED",
    production_model_unchanged: "gpt-4o-mini",
    note: "Report only — do not change production model without separate approval.",
    timestamp: new Date().toISOString(),
    max_spend_usd: maxSpend,
    cumulative_estimated_usd: Number(cumulativeSpend.toFixed(6)),
    results: allResults,
  };
  mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, "RC_MODEL_BENCHMARK_ENGINE_LATEST.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ wrote: outPath, results: allResults.map((r) => ({ model: (r as {model:string}).model, pass: (r as {pass:number}).pass, total: (r as {total:number}).total })) }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
