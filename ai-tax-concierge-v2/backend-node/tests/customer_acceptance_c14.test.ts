/**
 * Command 14 — customer acceptance defects (systemic, amount-agnostic).
 */
import { describe, expect, it } from "vitest";
import { ConversationalEngine } from "../src/ai/conversational_engine.js";
import { MockLLMAdapter } from "../src/adapters/llm_mock.js";
import {
  authoritativePackageReply,
  reportsBrokenPackageLink,
  scrubInventedPackageUrls,
  toPackageCards,
  verifiedPackageDestination,
} from "../src/ai/recommendations.js";
import { decidePolicy } from "../src/knowledge/decision_policy.js";
import { runToolsForTurn } from "../src/tools/select_and_run.js";
import { emptyFacts } from "../src/sessions/conversation_state.js";

describe("Command 14 customer acceptance", () => {
  it("does not treat bare earned totals as MTD qualifying income", async () => {
    const engine = new ConversationalEngine({ llm: new MockLLMAdapter() });
    for (const amount of ["£51,000", "£37k", "51000"]) {
      const r = await engine.handle({
        session_id: `c14-mtd-${amount}`,
        message: `I earned ${amount} in 2025/26. Do I need Making Tax Digital?`,
      });
      expect(r.response_trace?.reason || r.trace?.reason).toMatch(
        /income_type_missing|intent_clarifier|clarify/i,
      );
      expect(r.reply).toMatch(/PAYE|self-employment|property|income type|figure/i);
      expect(r.reply).not.toMatch(/6 April 2027/);
      expect(r.packages || []).toHaveLength(0);
    }
  });

  it("clarifies income type for bare earned disclosures without assuming self-employment", async () => {
    const engine = new ConversationalEngine({ llm: new MockLLMAdapter() });
    const r = await engine.handle({
      session_id: "c14-bare",
      message: "I earned £48,000 in 2025/26",
    });
    expect(r.reply).toMatch(/PAYE|self-employment|rental|income/i);
    expect(r.reply.toLowerCase()).not.toMatch(/trading allowance/);
  });

  it("answers MTD from labelled qualifying income + tax year", async () => {
    const tools = runToolsForTurn(
      "My qualifying income was £51,000 in 2025/26. Do I need MTD?",
      emptyFacts(),
    );
    const mtd = tools.find((t) => t.tool_id === "mtd_qualifying_income");
    expect(mtd?.status).toBe("ok");
    expect(String(mtd?.summary || "")).toMatch(/6 April 2027/);
  });

  it("keeps package reply, card, price, id and URL on one authoritative recommendation", async () => {
    const engine = new ConversationalEngine({ llm: new MockLLMAdapter() });
    for (const message of [
      "I am a sole trader with several income sources. Which Self Assessment package do you recommend?",
      "I'm a freelance designer with a few income streams. Recommend a package.",
    ]) {
      const r = await engine.handle({
        session_id: `c14-pkg-${message.length}`,
        message,
      });
      expect(r.packages).toHaveLength(1);
      const p = r.packages![0]!;
      expect(p.code).toBe("SA_SMART");
      expect(p.price_gbp).toBe(149);
      expect(p.choose_url).toBe("https://www.taxsimba.co.uk/pricing");
      expect(r.reply).toContain("Self Assessment Smart");
      expect(r.reply).toContain("£149");
      expect(r.reply).toContain("SA_SMART");
      expect(r.reply).toContain(p.choose_url!);
      expect(r.reply).toMatch(/select \*\*Self Assessment Smart\*\*/i);
      expect(r.reply).not.toMatch(/Self Assessment Simple|£119/);
      expect(r.response_trace?.reason || r.trace?.reason).toBe(
        "authoritative_package_card",
      );
    }
  });

  it("uses only verified live package destinations (no soft-404 SKU paths)", () => {
    for (const code of ["SA_SIMPLE", "SA_SMART", "SA_ELITE"]) {
      expect(verifiedPackageDestination(code).path).toBe("/pricing");
    }
    for (const code of ["MTD_STARTER", "MTD_GROWTH", "MTD_COMPLETE"]) {
      expect(verifiedPackageDestination(code).path).toBe("/making-tax-digital");
    }
    const cards = toPackageCards(["SA_SMART", "MTD_STARTER"]);
    expect(cards[0]!.choose_url).toBe("https://www.taxsimba.co.uk/pricing");
    expect(cards[1]!.choose_url).toBe(
      "https://www.taxsimba.co.uk/making-tax-digital",
    );
    expect(
      scrubInventedPackageUrls(
        "Open https://www.taxsimba.co.uk/packages/smart or https://www.taxsimba.co.uk/simbian-comply",
      ),
    ).toBe(
      "Open https://www.taxsimba.co.uk/self-assessment or https://www.taxsimba.co.uk/making-tax-digital",
    );
  });

  it("answers PAYE-only MTD without assuming self-employment", async () => {
    const engine = new ConversationalEngine({ llm: new MockLLMAdapter() });
    const r = await engine.handle({
      session_id: "c14-paye-mtd",
      message:
        "I earn £51,000 PAYE salary only in 2025/26. Do I need Making Tax Digital?",
    });
    expect(r.reply).toMatch(/PAYE|qualifying income|does not apply/i);
    expect(r.reply).not.toMatch(/6 April 2027/);
    expect(r.response_trace?.reason || r.trace?.reason).toBe(
      "deterministic_tool:mtd_qualifying_income",
    );
  });

  it("covers rental, mixed, turnover-vs-profit and occupation variants", async () => {
    const engine = new ConversationalEngine({ llm: new MockLLMAdapter() });
    const rental = await engine.handle({
      session_id: "c14-rent",
      message: "I have rental income of £35,000 gross in 2025/26. Do I need MTD?",
    });
    expect(rental.reply).toMatch(/6 April 2027/);
    const profit = await engine.handle({
      session_id: "c14-profit",
      message:
        "Sole trader profit £18,000 but turnover £42,000 in 2025/26. Do I need MTD?",
    });
    expect(profit.reply).toMatch(/£42,000|6 April 2027/);
    const qi2425 = await engine.handle({
      session_id: "c14-qi2425",
      message: "My qualifying income was £55,000 in 2024/25. Do I need MTD?",
    });
    expect(qi2425.reply).toMatch(/6 April 2026/);
  });

  it("suppresses package cards when the customer reports a broken purchase link", async () => {
    expect(
      reportsBrokenPackageLink("The Get started package link goes to a 404 page"),
    ).toBe(true);
    const engine = new ConversationalEngine({ llm: new MockLLMAdapter() });
    const sid = "c14-404";
    await engine.handle({
      session_id: sid,
      message:
        "I am a sole trader. Which Self Assessment package do you recommend?",
    });
    const r = await engine.handle({
      session_id: sid,
      message: "The Get started package link goes to a 404 page",
    });
    expect(r.packages || []).toHaveLength(0);
    expect(r.reply).toMatch(/self-assessment|making-tax-digital|WhatsApp|Enquiry/i);
    expect(r.reply).not.toMatch(/Self Assessment Simple at £119/);
  });

  it("does not re-ask income type after qualifying income was already labelled", () => {
    const policy = decidePolicy("Do I need MTD?", [
      {
        role: "user",
        content: "My qualifying income was £40,000 in 2025/26",
      },
    ]);
    expect(policy.clarificationClass).not.toBe("income_type_missing");
  });

  it("authoritativePackageReply embeds catalogue identity", () => {
    const cards = toPackageCards(["SA_SIMPLE"]);
    const text = authoritativePackageReply(cards);
    expect(text).toContain("Self Assessment Simple");
    expect(text).toContain("£119");
    expect(text).toContain("SA_SIMPLE");
    expect(text).toContain("https://www.taxsimba.co.uk/pricing");
  });
});
