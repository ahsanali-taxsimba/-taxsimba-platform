import { describe, expect, it } from "vitest";
import { answerGeneralTaxInfo } from "../src/knowledge/general_tax_info.js";
import { decidePolicy, isEducationalAsk } from "../src/knowledge/decision_policy.js";
import { answerAmbiguousIntent } from "../src/knowledge/intent_clarifier.js";
import { ConversationalEngine } from "../src/ai/conversational_engine.js";
import { MockLLMAdapter } from "../src/adapters/llm_mock.js";
import { createSettings } from "../src/config/settings.js";
import { SessionStore } from "../src/sessions/store.js";

describe("general_tax_info_routing", () => {
  it("answers property repairs without SA/MTD income probe", async () => {
    const msg = "Are property repairs deductible against rental income?";
    expect(isEducationalAsk(msg)).toBe(true);
    expect(decidePolicy(msg).mode).toBe("EDUCATE");
    const g = answerGeneralTaxInfo(msg);
    expect(g?.topic).toBe("property_repairs");
    expect(g?.customer_reply).toMatch(/repair|allowable|capital|improvement/i);
    expect(g?.customer_reply).not.toMatch(/Roughly how much rental/i);

    const engine = new ConversationalEngine({
      llm: new MockLLMAdapter(),
      settings: createSettings({ CONCIERGE_FORCE_MOCK_LLM: "true" }),
      sessions: new SessionStore(),
    });
    const res = await engine.handle({ session_id: "g1", message: msg, history: [] });
    expect(res.trace?.reason).toMatch(/general_tax_info:property_repairs/);
    expect(res.reply).toMatch(/repairs|capital|allowable/i);
    expect(res.reply).not.toMatch(/Roughly how much rental/i);
  });

  it("answers general MTD start dates without requiring personal QI", async () => {
    const msg = "tell me MTD start dates. no packages please";
    expect(decidePolicy(msg).mode).toBe("EDUCATE");
    const g = answerGeneralTaxInfo(msg);
    expect(g?.topic).toBe("mtd_phases");
    expect(g?.customer_reply).toMatch(/April 2026/);
    expect(g?.customer_reply).toMatch(/April 2027/);
    expect(g?.customer_reply).toMatch(/April 2028/);
    expect(g?.customer_reply).not.toMatch(/once I know your qualifying income/i);

    const engine = new ConversationalEngine({
      llm: new MockLLMAdapter(),
      settings: createSettings({ CONCIERGE_FORCE_MOCK_LLM: "true" }),
      sessions: new SessionStore(),
    });
    const res = await engine.handle({ session_id: "g2", message: msg, history: [] });
    expect(res.trace?.reason).toMatch(/general_tax_info:mtd_phases/);
    expect(res.reply).toMatch(/April 2026/);
    expect(res.packages?.length || 0).toBe(0);
  });

  it("still personalises MTD when income + year are supplied", async () => {
    const msg = "Landlord 41k rental 2025-26. MTD?";
    expect(answerGeneralTaxInfo(msg)).toBeNull();
    expect(decidePolicy(msg).askType).toBe("MTD_QUESTION");
  });

  it("does not let bare rental clarifier steal expense questions", () => {
    const a = answerAmbiguousIntent(
      "Are property repairs deductible against rental income?",
    );
    expect(a?.customer_reply || "").toMatch(/repair|capital|allowable/i);
    expect(a?.customer_reply || "").not.toMatch(/Roughly how much rental/i);
  });

  it("covers other general subjects without personal probes", () => {
    expect(answerGeneralTaxInfo("What is the VAT registration threshold?")?.customer_reply).toMatch(
      /90,?000/,
    );
    expect(answerGeneralTaxInfo("explain personal allowance")?.customer_reply).toMatch(/12,?570/);
    expect(
      answerGeneralTaxInfo("If I only buy crypto and never sell, CGT?")?.customer_reply,
    ).toMatch(/dispos|buy/i);
  });

  it("short-circuits natural income-tax phrasing with locked £4,286", async () => {
    const { runToolsForTurn } = await import("../src/tools/select_and_run.js");
    const { emptyFacts, updateFactsFromUtterance } = await import(
      "../src/sessions/conversation_state.js"
    );
    const msg = "income tax england 34000 profit 2025-26 standard PA";
    const facts = updateFactsFromUtterance(emptyFacts(), msg);
    const tools = runToolsForTurn(msg, facts);
    const it = tools.find((t) => t.tool_id === "uk_income_tax");
    expect(it?.status).toBe("ok");
    expect(String(it?.data.income_tax_gbp)).toMatch(/4286/);

    const engine = new ConversationalEngine({
      llm: new MockLLMAdapter(),
      settings: createSettings({ CONCIERGE_FORCE_MOCK_LLM: "true" }),
      sessions: new SessionStore(),
    });
    const res = await engine.handle({ session_id: "g3", message: msg, history: [] });
    expect(res.trace?.reason).toMatch(/deterministic_tool:uk_income_tax/);
    expect(res.reply).toMatch(/4,?286/);
    expect(res.reply).not.toMatch(/2,?286/);
  });
});
