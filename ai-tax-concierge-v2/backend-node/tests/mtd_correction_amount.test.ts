import { describe, expect, it } from "vitest";
import {
  emptyFacts,
  updateFactsFromUtterance,
} from "../src/sessions/conversation_state.js";
import { runToolsForTurn } from "../src/tools/select_and_run.js";

describe("mtd_correction_amount", () => {
  it("does not treat tax-year digits as property gross", () => {
    let facts = emptyFacts();
    facts = updateFactsFromUtterance(
      facts,
      "Landlord £65,000 rental before expenses in 2024-25. MTD?",
    );
    expect(facts.property_gross_gbp).toBe(65000);
    expect(facts.tax_year).toBe("2024-25");
  });

  it("correction updates amount and year for MTD tool", () => {
    let facts = emptyFacts();
    facts = updateFactsFromUtterance(
      facts,
      "Landlord £65,000 rental before expenses in 2024-25. MTD?",
    );
    facts = updateFactsFromUtterance(
      facts,
      "Sorry — £41,000 in 2025-26 instead. MTD?",
    );
    expect(facts.property_gross_gbp).toBe(41000);
    expect(facts.tax_year).toBe("2025-26");

    const tools = runToolsForTurn(
      "Sorry — £41,000 in 2025-26 instead. MTD?",
      facts,
    );
    const mtd = tools.find((t) => t.tool_id === "mtd_qualifying_income");
    expect(mtd?.status).toBe("ok");
    expect(mtd?.summary).toMatch(/£41,?000/);
    expect(mtd?.summary).toMatch(/6 April 2027|April 2027/);
    expect(mtd?.summary).not.toMatch(/£2,?024/);
  });
});
