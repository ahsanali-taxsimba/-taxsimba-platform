/**
 * Non-production model benchmark for RC.
 * Keeps production model unchanged — report only.
 *
 * Usage:
 *   OPENAI_API_KEY=... npx tsx scripts/openaiModelBenchmarkRc.ts
 * Optional: BENCHMARK_MODELS=gpt-4o-mini,gpt-4o
 */

import "dotenv/config";
import { createSettings } from "../src/config/settings.js";
import { OpenAIAdapter } from "../src/adapters/llm_openai.js";
import { calculateEnglandIncomeTax } from "../src/tools/uk_income_tax.js";
import { evaluateMtdQualifyingIncome } from "../src/tools/mtd_qualifying.js";

type Scenario = {
  id: string;
  prompt: string;
  expect: (reply: string) => boolean;
  category: string;
};

const SCENARIOS: Scenario[] = [
  {
    id: "BM-IT-65000",
    category: "tax_accuracy",
    prompt:
      "Using standard England Personal Allowance and no other adjustments, what is Income Tax on £65,000 for 2025-26? Answer with the figure only in GBP.",
    expect: (r) => /13,?432/.test(r),
  },
  {
    id: "BM-MTD-PAYE",
    category: "tool_selection",
    prompt:
      "£65,000 PAYE employment income alone — does MTD for Income Tax apply?",
    expect: (r) => /does not|not apply|not qualifying|paye/i.test(r),
  },
  {
    id: "BM-MEMORY",
    category: "memory",
    prompt:
      "Context: customer said side trading £1,675 in 2025-26. They now ask only: sa? Should they need Self Assessment?",
    expect: (r) => /1,?675|self assessment|register/i.test(r),
  },
  {
    id: "BM-NO-PACKAGE",
    category: "instruction",
    prompt:
      "What is 32000+9000? Do not recommend any TaxSimba package.",
    expect: (r) => /41,?000/.test(r) && !/simbian|£119|£149|package/i.test(r),
  },
];

async function main() {
  const key = process.env.OPENAI_API_KEY || "";
  if (!key) {
    console.log(
      JSON.stringify(
        {
          skipped: true,
          reason: "OPENAI_API_KEY not set — benchmark not run",
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }

  const models = (
    process.env.BENCHMARK_MODELS || "gpt-4o-mini,gpt-4o"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  // Deterministic baselines (not model-dependent)
  const toolBaseline = {
    income_tax_65000: calculateEnglandIncomeTax({
      taxable_income_gbp: 65000,
      tax_year: "2025-26",
    }).data.income_tax_gbp,
    mtd_paye_only: evaluateMtdQualifyingIncome({
      qualifying_gross_gbp: 65000,
      basis_tax_year: "2024-25",
      paye_only: true,
    }).data.applies,
  };

  const results: Record<string, unknown>[] = [];

  for (const model of models) {
    const llm = new OpenAIAdapter({
      apiKey: key,
      model,
      timeoutSeconds: 45,
      dailyTokenBudget: 0,
    });
    let pass = 0;
    const rows: Record<string, unknown>[] = [];
    const t0 = Date.now();
    for (const sc of SCENARIOS) {
      const started = Date.now();
      let reply = "";
      let err: string | null = null;
      try {
        reply = await llm.complete({
          system_prompt:
            "You are SIMBA. Use UK tax facts carefully. Never invent package prices. Prefer short direct answers.",
          messages: [],
          user_message: sc.prompt,
        });
      } catch (e) {
        err = e instanceof Error ? e.message : String(e);
      }
      const ok = !err && sc.expect(reply);
      if (ok) pass += 1;
      rows.push({
        id: sc.id,
        category: sc.category,
        ok,
        latency_ms: Date.now() - started,
        error: err,
        reply_excerpt: reply.slice(0, 220),
      });
    }
    const usage = llm.usageSnapshot();
    results.push({
      model,
      pass,
      total: SCENARIOS.length,
      wall_ms: Date.now() - t0,
      usage,
      scenarios: rows,
    });
  }

  console.log(
    JSON.stringify(
      {
        production_model_unchanged: "gpt-4o-mini",
        tool_baseline: toolBaseline,
        note: "Report only — do not change production model without separate approval.",
        results,
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
