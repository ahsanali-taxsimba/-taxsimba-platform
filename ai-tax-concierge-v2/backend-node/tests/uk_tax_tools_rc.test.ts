/**
 * Independently specified RC calculation scenarios.
 * Expected figures reserved for Asim review — do not tune prompts to pass.
 */

import { describe, expect, it } from "vitest";
import { evaluateSimpleSum } from "../src/tools/arithmetic.js";
import {
  calculateClass4Ni,
  class4MainRateForYear,
} from "../src/tools/class4_ni.js";
import { evaluateMtdQualifyingIncome } from "../src/tools/mtd_qualifying.js";
import { calculateEnglandIncomeTax } from "../src/tools/uk_income_tax.js";
import { buildTestApp, api } from "./helpers.js";

describe("RC arithmetic + tax tools (independent expectations)", () => {
  it("£32,000 + £9,000 = £41,000", () => {
    const r = evaluateSimpleSum("£32,000 + £9,000 = £41,000");
    expect(r?.status).toBe("ok");
    expect(r?.data.result).toBe(41000);
  });

  it("Income Tax on £65,000 England 2025/26 = £13,432", () => {
    const r = calculateEnglandIncomeTax({
      taxable_income_gbp: 65000,
      tax_year: "2025-26",
      nation: "england",
    });
    expect(r.status).toBe("ok");
    expect(r.data.income_tax_gbp).toBe(13432);
  });

  it("Income Tax on £34,000 SE profit 2025/26 = £4,286", () => {
    const r = calculateEnglandIncomeTax({
      taxable_income_gbp: 34000,
      tax_year: "2025-26",
      nation: "england",
      label: "self-employment profit",
    });
    expect(r.status).toBe("ok");
    expect(r.data.income_tax_gbp).toBe(4286);
  });

  it("Class 4 NI on £34,000 profit 2025/26 = £1,285.80", () => {
    const r = calculateClass4Ni({
      annual_profits_gbp: 34000,
      tax_year: "2025-26",
    });
    expect(r.status).toBe("ok");
    expect(r.data.class4_ni_gbp).toBe(1285.8);
  });

  it("Combined IT + Class 4 on £34,000 = £5,571.80", () => {
    const it = calculateEnglandIncomeTax({
      taxable_income_gbp: 34000,
      tax_year: "2025-26",
    });
    const ni = calculateClass4Ni({
      annual_profits_gbp: 34000,
      tax_year: "2025-26",
    });
    expect(
      Math.round((it.data.income_tax_gbp + ni.data.class4_ni_gbp) * 100) / 100,
    ).toBe(5571.8);
  });

  it("Historical main Class 4 rates 9% / 6% / 6%", () => {
    expect(class4MainRateForYear("2023-24")).toBe(0.09);
    expect(class4MainRateForYear("2024-25")).toBe(0.06);
    expect(class4MainRateForYear("2025-26")).toBe(0.06);
  });

  it("£65,000 qualifying gross in 2024-25 → MTD from 6 April 2026", () => {
    const r = evaluateMtdQualifyingIncome({
      qualifying_gross_gbp: 65000,
      basis_tax_year: "2024-25",
    });
    expect(r.status).toBe("ok");
    expect(r.data.applies).toBe(true);
    expect(r.data.start_date).toBe("6 April 2026");
  });

  it("£65,000 PAYE alone does not trigger MTD", () => {
    const r = evaluateMtdQualifyingIncome({
      qualifying_gross_gbp: 65000,
      basis_tax_year: "2024-25",
      paye_only: true,
    });
    expect(r.data.applies).toBe(false);
    expect(r.data.paye_excluded).toBe(true);
  });

  it("£41,000 qualifying gross in 2025-26 → MTD from 6 April 2027", () => {
    const r = evaluateMtdQualifyingIncome({
      qualifying_gross_gbp: 41000,
      basis_tax_year: "2025-26",
    });
    expect(r.status).toBe("ok");
    expect(r.data.applies).toBe(true);
    expect(r.data.start_date).toBe("6 April 2027");
  });
});

describe("RC chat path uses deterministic tools (mock)", () => {
  it("chat: sum and income tax scenarios return tool figures without packages", async () => {
    const app = buildTestApp();
    const sum = await api(app)
      .post("/api/v1/chat")
      .send({
        session_id: "rc-sum",
        message: "Does £32,000 + £9,000 = £41,000?",
        history: [],
      });
    expect(sum.status).toBe(200);
    expect(sum.body.reply).toMatch(/41,?000/);
    expect(sum.body.packages).toEqual([]);
    expect(sum.body.trace?.tools_used).toContain("arithmetic_sum");

    const tax = await api(app)
      .post("/api/v1/chat")
      .send({
        session_id: "rc-it",
        message:
          "Income Tax on £65,000 in England for 2025/26, standard Personal Allowance, no other adjustments?",
        history: [],
      });
    expect(tax.status).toBe(200);
    expect(tax.body.reply).toMatch(/13,?432/);
    expect(tax.body.packages).toEqual([]);
    expect(tax.body.trace?.openai_called).toBe(false);
  });

  it("chat: PAYE-only MTD and qualifying MTD", async () => {
    const app = buildTestApp();
    const paye = await api(app)
      .post("/api/v1/chat")
      .send({
        session_id: "rc-paye-mtd",
        message:
          "£65,000 PAYE employment income alone — does that trigger MTD for Income Tax?",
        history: [],
      });
    expect(paye.status).toBe(200);
    expect(paye.body.reply.toLowerCase()).toMatch(/does not apply|not qualifying|paye/);

    const qual = await api(app)
      .post("/api/v1/chat")
      .send({
        session_id: "rc-qual-mtd",
        message:
          "My qualifying gross income was £65,000 in 2024-25. When does MTD start?",
        history: [],
      });
    expect(qual.status).toBe(200);
    expect(qual.body.reply).toMatch(/6 April 2026/);
  });
});
