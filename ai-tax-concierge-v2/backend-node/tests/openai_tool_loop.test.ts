import { describe, expect, it } from "vitest";
import { MockLLMAdapter } from "../src/adapters/llm_mock.js";
import { OpenAIAdapter } from "../src/adapters/llm_openai.js";
import { OPENAI_TOOL_DEFINITIONS } from "../src/tools/openai_defs.js";
import { executeValidatedTool } from "../src/tools/execute_validated.js";
import { buildTestApp, api } from "./helpers.js";

describe("openai_tool_loop", () => {
  it("validates and executes income tax tool", async () => {
    const result = await executeValidatedTool("uk_income_tax", {
      taxable_income_gbp: 65000,
      tax_year: "2025-26",
      nation: "england",
    });
    expect(result.status).toBe("ok");
    expect(result.data.income_tax_gbp).toBe(13432);
  });

  it("rejects unknown tools", async () => {
    const result = await executeValidatedTool("invent_tax", { x: 1 });
    expect(result.status).toBe("error");
  });

  it("mock completeWithTools runs arithmetic then composes", async () => {
    const llm = new MockLLMAdapter();
    const out = await llm.completeWithTools!({
      system_prompt: "You are SIMBA",
      messages: [],
      user_message: "What is £32000 plus £9000?",
      tools: OPENAI_TOOL_DEFINITIONS,
      executeTool: (name, args) => executeValidatedTool(name, args),
      maxRounds: 2,
    });
    expect(out.tool_results.map((t) => t.tool_id)).toContain("arithmetic_sum");
    expect(out.content).toMatch(/41,?000/);
    expect(out.rounds).toBeGreaterThanOrEqual(1);
  });

  it("mock completeWithTools computes class4 and combined paths", async () => {
    const llm = new MockLLMAdapter();
    const class4 = await llm.completeWithTools!({
      system_prompt: "SIMBA",
      messages: [],
      user_message: "Class 4 National Insurance on £34000 profit for 2025-26",
      tools: OPENAI_TOOL_DEFINITIONS,
      executeTool: (name, args) => executeValidatedTool(name, args),
    });
    expect(class4.content).toMatch(/1,?285\.80/);

    const combined = await llm.completeWithTools!({
      system_prompt: "SIMBA",
      messages: [],
      user_message:
        "Combined Income Tax and Class 4 on £34000 self-employment profit 2025-26",
      tools: OPENAI_TOOL_DEFINITIONS,
      executeTool: (name, args) => executeValidatedTool(name, args),
    });
    expect(combined.content).toMatch(/5,?571\.80/);
  });

  it("openai adapter exposes completeWithTools", () => {
    const adapter = new OpenAIAdapter({
      apiKey: "sk-test-not-used",
      model: "gpt-4o-mini",
    });
    expect(typeof adapter.completeWithTools).toBe("function");
  });

  it("chat engine traces tool_compose for locked income tax short-circuit", async () => {
    const app = buildTestApp();
    const res = await api(app).post("/api/v1/chat").send({
      session_id: "tool-loop-it-1",
      message:
        "Using standard Personal Allowance and no other adjustments, what is Income Tax on £65,000 in England for 2025-26?",
    });
    expect(res.status).toBe(200);
    expect(res.body.reply).toMatch(/13,?432/);
    expect(res.body.trace?.tools_used).toContain("uk_income_tax");
    expect(res.body.trace?.path).toBe("tool_compose");
    expect(res.body.trace?.openai_called).toBe(false);
  });

  it("chat engine can use openai_tool_loop path via mock for VAT", async () => {
    const app = buildTestApp();
    // Force a path that is not intercepted by eligibility handlers:
    // ask a phrasing that typically falls through to LLM+tools.
    const res = await api(app).post("/api/v1/chat").send({
      session_id: "tool-loop-vat-1",
      message:
        "Please look up the current UK VAT registration threshold for me in verified guidance.",
    });
    expect(res.status).toBe(200);
    expect(res.body.reply).toMatch(/90,?000/);
    // Either tool loop or corpus/clarifier — figure must be present.
    if (res.body.trace?.path === "openai_tool_loop") {
      expect(res.body.trace.tools_used.length).toBeGreaterThan(0);
    }
  });

  it("package lookup tool never invents prices", async () => {
    const result = await executeValidatedTool("taxsimba_package_lookup", {
      circumstance: "simple self assessment first year sole trader",
      prefer_family: "self_assessment",
    });
    expect(["ok", "unavailable"]).toContain(result.status);
    if (result.status === "ok") {
      const pkgs = result.data.packages as Array<Record<string, unknown>>;
      expect(pkgs.length).toBeGreaterThan(0);
      expect(pkgs[0].price_gbp).toBeDefined();
      expect(String(pkgs[0].name)).toMatch(/Self Assessment/i);
    }
  });
});
