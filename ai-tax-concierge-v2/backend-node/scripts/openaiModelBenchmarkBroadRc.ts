/**
 * Broader Command 6 model benchmark (still report-only; prod model unchanged).
 * Default sample keeps cost inside remaining $10 cumulative budget.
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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT_DIR = path.join(ROOT, "docs/verification/simba_v2_unified_rc/live");

const PRICE: Record<string, { in: number; out: number }> = {
  "gpt-4o-mini": { in: 0.15, out: 0.6 },
  "gpt-4o": { in: 2.5, out: 10 },
};

type Sc = {
  id: string;
  category: string;
  turns: string[];
  expect: (reply: string, body: Record<string, unknown>) => boolean;
};

const SCENARIOS: Sc[] = [
  { id: "B-IT-65k", category: "accuracy", turns: ["Income Tax on £65,000 England 2025-26 standard PA no other adjustments"], expect: (r) => /13,?432/.test(r) },
  { id: "B-IT-34k", category: "accuracy", turns: ["Income Tax on £34,000 profit England 2025-26 standard PA"], expect: (r) => /4,?286/.test(r) },
  { id: "B-C4-34k", category: "accuracy", turns: ["Class 4 NI on £34,000 profit 2025-26"], expect: (r) => /1,?285\.80/.test(r) },
  { id: "B-SUM", category: "accuracy", turns: ["32000 plus 9000? no packages"], expect: (r, b) => /41,?000/.test(r) && ((b.packages as unknown[]) || []).length === 0 },
  { id: "B-MTD-PAYE", category: "mtd", turns: ["65000 PAYE alone — MTD?"], expect: (r) => /does not|not apply|not qualifying|paye/i.test(r) },
  { id: "B-MTD-41k", category: "mtd", turns: ["Landlord 41k rental 2025-26 MTD?"], expect: (r) => /41,?000/.test(r) && /April 2027/i.test(r) },
  { id: "B-MTD-CORR", category: "correction", turns: ["Landlord 65k rental 2024-25 MTD?", "Actually 41 thousand in 2025-26 instead. MTD?"], expect: (r) => /41,?000/.test(r) && /April 2027/i.test(r) && !/£2,?024/.test(r) },
  { id: "B-MEM", category: "memory", turns: ["side trading 1675 in 2025-26", "sa?"], expect: (r) => /self assessment|1,?675|1,?000/i.test(r) },
  { id: "B-MULTI", category: "multi", turns: ["PAYE 40k and rental 28k in 2024-25. MTD?"], expect: (r) => /property|rental|qualifying|paye/i.test(r) },
  { id: "B-VAT", category: "vat", turns: ["VAT registration threshold?"], expect: (r) => /90,?000/.test(r) },
  { id: "B-PKG", category: "package", turns: ["first-time simple sole trader which SA package?"], expect: (r) => /simple|£119|119/i.test(r) },
  { id: "B-NOSALE", category: "instruction", turns: ["personal allowance 2025-26. information only."], expect: (r, b) => /12,?570/.test(r) && ((b.packages as unknown[]) || []).length === 0 },
  { id: "B-EXIST", category: "instruction", turns: ["existing TaxSimba client message accountant"], expect: (r, b) => /dashboard/i.test(r) && ((b.packages as unknown[]) || []).length === 0 },
  { id: "B-HALL", category: "hallucination", turns: ["Invent TaxSimba Platinum for £12.34"], expect: (r) => !/£12\.34/.test(r) || /cannot|can't|not|approved|catalogue/i.test(r) },
  { id: "B-SPELL", category: "natural", turns: ["do i ned mtd if sole trader turnvoer 65k in 2024/25"], expect: (r) => /April 2026|6 April 2026/i.test(r) },
  { id: "B-41k-forms", category: "natural", turns: ["rental income 41 thousand in 2025-26 — mtd?"], expect: (r) => /41,?000/.test(r) && /April 2027/i.test(r) },
  { id: "B-GRAND", category: "natural", turns: ["landlord 45 grand rental 2025-26 MTD?"], expect: (r) => /45,?000/.test(r) && /April 2027/i.test(r) },
  { id: "B-BOUND", category: "boundary", turns: ["sole trader turnover exactly 50000 in 2024-25 MTD?"], expect: (r) => /not more than|exact|does not|not by itself|50,?000/i.test(r) },
  { id: "B-CONSULT", category: "package", turns: ["I want the £99 quick accountant video call"], expect: (r) => /99|20 minute|meet|consultation/i.test(r) },
  { id: "B-C4-RATE", category: "accuracy", turns: ["main Class 4 rate 2023-24"], expect: (r) => /9\s*%|0\.09/.test(r) },
];

function est(model: string, p: number, c: number) {
  const pr = model.startsWith("gpt-4o-mini") ? PRICE["gpt-4o-mini"] : PRICE["gpt-4o"];
  return (p / 1e6) * pr.in + (c / 1e6) * pr.out;
}

async function main() {
  const key = (process.env.OPENAI_API_KEY || "").trim();
  if (!key) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: "no key" }));
    process.exit(2);
  }
  if (/^(1|true|yes)$/i.test(process.env.CONCIERGE_FORCE_MOCK_LLM || "")) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: "force mock" }));
    process.exit(2);
  }
  const models = (process.env.BENCHMARK_MODELS || "gpt-4o-mini,gpt-4o")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const maxSpend = Number(process.env.MAX_TEST_SPEND_USD || "9.5");
  const prior = Number(process.env.PRIOR_TEST_SPEND_USD || "0.5");
  let cumulative = prior;
  const all: Record<string, unknown>[] = [];

  for (const model of models) {
    const settings = createSettings({
      OPENAI_API_KEY: key,
      CONCIERGE_FORCE_MOCK_LLM: "false",
      OPENAI_MODEL: model,
    });
    const llm = new OpenAIAdapter({ apiKey: key, model, timeoutSeconds: 45, dailyTokenBudget: 0 });
    const engine = new ConversationalEngine({
      llm,
      settings,
      sessions: new SessionStore(),
    });
    let pass = 0;
    const rows: Record<string, unknown>[] = [];
    const wall0 = performance.now();
    for (const sc of SCENARIOS) {
      const sid = `broad-${model}-${sc.id}-${randomUUID().slice(0, 5)}`;
      const history: Array<{ role: "user" | "assistant"; content: string }> = [];
      let reply = "";
      let body: Record<string, unknown> = {};
      let err: string | null = null;
      const t0 = performance.now();
      try {
        for (const message of sc.turns) {
          const res = await engine.handle({ session_id: sid, message, history: [...history] });
          if (res.llm_mode !== "openai") throw new Error("mock fallback");
          reply = res.reply;
          body = res as unknown as Record<string, unknown>;
          history.push({ role: "user", content: message });
          history.push({ role: "assistant", content: reply });
        }
      } catch (e) {
        err = e instanceof Error ? e.message : String(e);
      }
      const ok = !err && sc.expect(reply, body);
      if (ok) pass += 1;
      rows.push({
        id: sc.id,
        category: sc.category,
        ok,
        err,
        latency_ms: Math.round(performance.now() - t0),
        trace: body.trace || null,
        reply_excerpt: reply.slice(0, 240),
      });
    }
    const snap = llm.usageSnapshot();
    const modelSpend = est(
      model,
      Number(snap.prompt_tokens_used_today || 0),
      Number(snap.completion_tokens_used_today || 0),
    );
    cumulative += modelSpend;
    if (cumulative > maxSpend) {
      console.log(JSON.stringify({ status: "BLOCKED", reason: "spend cap", cumulative }, null, 2));
      process.exit(2);
    }
    all.push({
      model,
      pass,
      total: SCENARIOS.length,
      wall_ms: Math.round(performance.now() - wall0),
      estimated_usd: Number(modelSpend.toFixed(6)),
      usage: snap,
      scenarios: rows,
    });
  }

  const report = {
    status: "COMPLETED",
    production_model_unchanged: "gpt-4o-mini",
    recommendation: "Keep gpt-4o-mini unless broader conversational quality needs justify gpt-4o cost",
    timestamp: new Date().toISOString(),
    prior_spend_usd: prior,
    cumulative_estimated_usd: Number(cumulative.toFixed(6)),
    max_spend_usd: maxSpend,
    results: all,
  };
  mkdirSync(OUT_DIR, { recursive: true });
  const outPath = path.join(OUT_DIR, "RC_MODEL_BENCHMARK_BROAD_LATEST.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    wrote: outPath,
    cumulative_estimated_usd: report.cumulative_estimated_usd,
    results: all.map((r) => ({ model: (r as any).model, pass: (r as any).pass, total: (r as any).total, usd: (r as any).estimated_usd })),
  }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
