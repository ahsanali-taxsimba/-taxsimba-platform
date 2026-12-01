import { describe, expect, it } from "vitest";
import {
  firstMoneyAmount,
  maskTaxYears,
  parseNaturalMoney,
} from "../src/sessions/money_parse.js";
import {
  emptyFacts,
  updateFactsFromUtterance,
} from "../src/sessions/conversation_state.js";
import { runToolsForTurn } from "../src/tools/select_and_run.js";

describe("money_parse_memory", () => {
  it.each([
    ["£41,000", 41000],
    ["41,000", 41000],
    ["41000", 41000],
    ["41k", 41000],
    ["41 thousand", 41000],
    ["45 grand", 45000],
    ["£41.5k", 41500],
  ])("parses %s → %s", (text, expected) => {
    expect(parseNaturalMoney(text)).toBe(expected);
  });

  it("does not treat tax-year digits as money", () => {
    expect(maskTaxYears("in 2024-25 and 2025/26")).not.toMatch(/2024-25/);
    expect(parseNaturalMoney("tax year 2024-25")).toBeNull();
    expect(firstMoneyAmount("Landlord rental in 2024-25")).toBeNull();
  });

  it("stores property gross from natural formats without £", () => {
    for (const phrase of [
      "Landlord rental income 41000 in 2024-25",
      "Landlord rental income 41,000 in 2024-25",
      "Landlord rental income 41k in 2024-25",
      "Landlord rental income 41 thousand in 2024-25",
      "Landlord £41,000 rental in 2024-25",
    ]) {
      const facts = updateFactsFromUtterance(emptyFacts(), phrase);
      expect(facts.property_gross_gbp).toBe(41000);
      expect(facts.tax_year).toBe("2024-25");
    }
  });

  it("handles multi-income and multi-year corrections", () => {
    let facts = emptyFacts();
    facts = updateFactsFromUtterance(
      facts,
      "PAYE salary 40k and rental 28 thousand in 2024-25",
    );
    expect(facts.paye_salary_gbp).toBe(40000);
    expect(facts.property_gross_gbp).toBe(28000);
    expect(facts.tax_year).toBe("2024-25");

    facts = updateFactsFromUtterance(
      facts,
      "Correction: rental was 41k in 2025-26 instead",
    );
    expect(facts.property_gross_gbp).toBe(41000);
    expect(facts.tax_year).toBe("2025-26");
    expect(facts.paye_salary_gbp).toBe(40000);

    const tools = runToolsForTurn(
      "Does MTD apply? rental 41k in 2025-26",
      facts,
    );
    const mtd = tools.find((t) => t.tool_id === "mtd_qualifying_income");
    expect(mtd?.summary).toMatch(/£41,?000/);
    expect(mtd?.summary).toMatch(/6 April 2027|April 2027/);
    expect(mtd?.summary).not.toMatch(/£2,?024/);
  });

  it("45 grand property correction path", () => {
    let facts = emptyFacts();
    facts = updateFactsFromUtterance(
      facts,
      "I am a landlord with 65k rental in 2024-25. MTD?",
    );
    expect(facts.property_gross_gbp).toBe(65000);
    facts = updateFactsFromUtterance(
      facts,
      "Actually make that 45 grand in 2025-26 instead",
    );
    expect(facts.property_gross_gbp).toBe(45000);
    expect(facts.tax_year).toBe("2025-26");
  });
});
