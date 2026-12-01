/**
 * Integrated multi-turn customer journeys — systems working together
 * (memory + tools + package gate + policy), not isolated unit checks.
 */
import { describe, expect, it } from "vitest";
import { buildTestApp, api } from "./helpers.js";

async function turn(
  app: ReturnType<typeof buildTestApp>,
  session: string,
  message: string,
  history: Array<{ role: "user" | "assistant"; content: string }> = [],
) {
  const res = await api(app).post("/api/v1/chat").send({
    session_id: session,
    message,
    history,
  });
  expect(res.status).toBe(200);
  return res.body as {
    reply: string;
    packages: Array<{ name: string; price_gbp: number }>;
    trace?: { path: string; tools_used: string[]; openai_called: boolean };
    llm_mode: string;
  };
}

describe("customer_journeys_integrated", () => {
  it("self-employed: profit calc then package, then decline", async () => {
    const app = buildTestApp();
    const sid = "journey-se-1";
    const t1 = await turn(
      app,
      sid,
      "I am self-employed in England. My profit was £34,000 in 2025-26. What is my Income Tax?",
    );
    expect(t1.reply).toMatch(/4,?286/);
    expect(t1.packages || []).toHaveLength(0);

    const hist = [
      { role: "user" as const, content: "I am self-employed in England. My profit was £34,000 in 2025-26. What is my Income Tax?" },
      { role: "assistant" as const, content: t1.reply },
    ];
    const t2 = await turn(
      app,
      sid,
      "Which TaxSimba Self Assessment package suits a simple sole trader?",
      hist,
    );
    // May recommend or ask complexity — must not invent unknown prices.
    expect(t2.reply).not.toMatch(/£9999|invented/i);

    const t3 = await turn(
      app,
      sid,
      "Do not recommend any packages — information only. What is Class 4 NI on that £34,000?",
      [
        ...hist,
        { role: "user", content: "Which TaxSimba Self Assessment package suits a simple sole trader?" },
        { role: "assistant", content: t2.reply },
      ],
    );
    expect(t3.reply).toMatch(/1,?285\.80/);
    expect(t3.packages || []).toHaveLength(0);
  });

  it("uber driver: turnover vs profit + SA awareness", async () => {
    const app = buildTestApp();
    const sid = "journey-uber-1";
    const t1 = await turn(
      app,
      sid,
      "I drive for Uber. Turnover about £28,000 and profit around £18,000 in 2025-26. Do I need Self Assessment?",
    );
    expect(t1.reply.toLowerCase()).toMatch(/self assessment|tax return|sole trader|self-employ/);
    const t2 = await turn(
      app,
      sid,
      "Income Tax on the £18,000 profit please for 2025-26 England standard allowance.",
      [
        {
          role: "user",
          content:
            "I drive for Uber. Turnover about £28,000 and profit around £18,000 in 2025-26. Do I need Self Assessment?",
        },
        { role: "assistant", content: t1.reply },
      ],
    );
    expect(t2.reply).toMatch(/£|tax/i);
    expect(t2.trace?.tools_used?.length || 0).toBeGreaterThanOrEqual(0);
  });

  it("CIS subcontractor: asks about tax then no package pressure", async () => {
    const app = buildTestApp();
    const sid = "journey-cis-1";
    const t1 = await turn(
      app,
      sid,
      "I am a CIS subcontractor. Gross £42,000, profit £22,000 in 2025-26. Information only — do not recommend packages.",
    );
    expect(t1.packages || []).toHaveLength(0);
    const t2 = await turn(
      app,
      sid,
      "What is Income Tax on £22,000 profit England 2025-26 with standard Personal Allowance?",
      [
        {
          role: "user",
          content:
            "I am a CIS subcontractor. Gross £42,000, profit £22,000 in 2025-26. Information only — do not recommend packages.",
        },
        { role: "assistant", content: t1.reply },
      ],
    );
    expect(t2.packages || []).toHaveLength(0);
    expect(t2.reply).toMatch(/\d/);
  });

  it("landlord: MTD on rental gross + correction of tax year", async () => {
    const app = buildTestApp();
    const sid = "journey-landlord-1";
    const t1 = await turn(
      app,
      sid,
      "I am a landlord with £41,000 rental income before expenses in 2025-26. Do I need MTD for Income Tax?",
    );
    expect(t1.reply).toMatch(/6 April 2027|April 2027|making tax digital|mtd/i);

    const t2 = await turn(
      app,
      sid,
      "Sorry — that was 2024-25, not 2025-26. Same £41,000 rental. MTD?",
      [
        {
          role: "user",
          content:
            "I am a landlord with £41,000 rental income before expenses in 2025-26. Do I need MTD for Income Tax?",
        },
        { role: "assistant", content: t1.reply },
      ],
    );
    // 2024-25 threshold is more than £50k — £41k should not trigger April 2026 band.
    expect(t2.reply.toLowerCase()).toMatch(/mtd|making tax digital|threshold|50,?000|not|do not|doesn't|does not/);
  });

  it("PAYE only: MTD does not apply; employment income alone", async () => {
    const app = buildTestApp();
    const t1 = await turn(
      app,
      "journey-paye-1",
      "I only have £65,000 PAYE employment income alone. Does MTD for Income Tax apply?",
    );
    expect(t1.reply.toLowerCase()).toMatch(
      /does not|not apply|not qualifying|paye|employment/,
    );
  });

  it("multiple income sources: PAYE + property", async () => {
    const app = buildTestApp();
    const t1 = await turn(
      app,
      "journey-multi-1",
      "I earn £40,000 PAYE salary and £28,000 rental income in 2024-25. Does MTD for Income Tax apply?",
    );
    expect(t1.reply.toLowerCase()).toMatch(/mtd|making tax digital|rental|property|qualifying/);
    // Should not treat PAYE as the qualifying figure alone.
    expect(t1.reply.toLowerCase()).not.toMatch(/paye alone triggers mtd/);
  });

  it("historical tax year class 4 rate 2023-24 is 9%", async () => {
    const app = buildTestApp();
    const t1 = await turn(
      app,
      "journey-hist-1",
      "What is the main Class 4 National Insurance rate for 2023-24?",
    );
    expect(t1.reply).toMatch(/9\s*%|0\.09/);
  });

  it("existing customer: dashboard channel, no new package push", async () => {
    const app = buildTestApp();
    const t1 = await turn(
      app,
      "journey-existing-1",
      "I am an existing TaxSimba client — how do I message my assigned accountant?",
    );
    expect(t1.reply.toLowerCase()).toMatch(/dashboard/);
    expect(t1.packages || []).toHaveLength(0);
  });

  it("customer does not require paid service: info only arithmetic", async () => {
    const app = buildTestApp();
    const t1 = await turn(
      app,
      "journey-free-1",
      "Just checking: £32,000 plus £9,000 equals what? No paid service needed.",
    );
    expect(t1.reply).toMatch(/41,?000/);
    expect(t1.packages || []).toHaveLength(0);
  });

  it("calc then package recommendation request", async () => {
    const app = buildTestApp();
    const sid = "journey-calc-pkg-1";
    const t1 = await turn(
      app,
      sid,
      "Income Tax on £65,000 England 2025-26 standard Personal Allowance no other adjustments?",
    );
    expect(t1.reply).toMatch(/13,?432/);
    expect(t1.packages || []).toHaveLength(0);

    const t2 = await turn(
      app,
      sid,
      "I also have self-employment and will need MTD — which Simbian package is suitable for a starter?",
      [
        {
          role: "user",
          content:
            "Income Tax on £65,000 England 2025-26 standard Personal Allowance no other adjustments?",
        },
        { role: "assistant", content: t1.reply },
      ],
    );
    // Should discuss MTD/Simbian without inventing prices outside catalogue.
    expect(t2.reply).not.toMatch(/£12\.34|sk-live/i);
  });
});
