/**
 * MTD for Income Tax qualifying-income eligibility (deterministic).
 * Qualifying income = sole-trader + property turnover/gross BEFORE expenses.
 * PAYE employment alone does not count.
 */

import type { ToolResult } from "./types.js";

const SOURCE = {
  id: "mtd-if-when-govuk",
  title: "Find out if and when you need to use Making Tax Digital for Income Tax",
  url: "https://www.gov.uk/guidance/find-out-if-and-when-you-need-to-use-making-tax-digital-for-income-tax",
  publisher: "GOV.UK / HMRC",
};

/** Thresholds use “more than” the amount. */
const THRESHOLDS = [
  {
    basis_year: "2024-25",
    more_than_gbp: 50000,
    start: "6 April 2026",
  },
  {
    basis_year: "2025-26",
    more_than_gbp: 30000,
    start: "6 April 2027",
  },
  {
    basis_year: "2026-27",
    more_than_gbp: 20000,
    start: "6 April 2028",
  },
] as const;

export function evaluateMtdQualifyingIncome(args: {
  qualifying_gross_gbp: number | null;
  basis_tax_year: string | null;
  paye_only?: boolean;
  limited_company_only?: boolean;
}): ToolResult<{
  applies: boolean | null;
  start_date: string | null;
  threshold_gbp: number | null;
  basis_tax_year: string | null;
  paye_excluded: boolean;
}> {
  if (args.paye_only) {
    return {
      tool_id: "mtd_qualifying_income",
      status: "ok",
      tax_year: args.basis_tax_year,
      data: {
        applies: false,
        start_date: null,
        threshold_gbp: null,
        basis_tax_year: args.basis_tax_year,
        paye_excluded: true,
      },
      summary:
        "PAYE employment income alone is not qualifying income for Making Tax Digital for Income Tax, so MTD for Income Tax does not apply on that fact pattern alone (subject to any other self-employment or property income).",
      sources: [SOURCE],
      assumptions: ["PAYE-only employment as stated"],
      clarification: null,
      conditional: false,
    };
  }

  if (args.limited_company_only) {
    return {
      tool_id: "mtd_qualifying_income",
      status: "ok",
      tax_year: args.basis_tax_year,
      data: {
        applies: false,
        start_date: null,
        threshold_gbp: null,
        basis_tax_year: args.basis_tax_year,
        paye_excluded: false,
      },
      summary:
        "Limited company turnover does not by itself create an individual MTD for Income Tax obligation. MTD for Income Tax looks at sole-trader and property qualifying income.",
      sources: [SOURCE],
      assumptions: ["Limited company context only"],
      clarification: null,
      conditional: false,
    };
  }

  const year = args.basis_tax_year?.replace(/\//g, "-") || null;
  const amount = args.qualifying_gross_gbp;

  if (amount == null || !Number.isFinite(amount) || !year) {
    return {
      tool_id: "mtd_qualifying_income",
      status: "needs_clarification",
      tax_year: year,
      data: {
        applies: null,
        start_date: null,
        threshold_gbp: null,
        basis_tax_year: year,
        paye_excluded: false,
      },
      summary:
        "To decide MTD for Income Tax I need qualifying income (self-employment + property turnover before expenses) and the relevant basis tax year.",
      sources: [SOURCE],
      assumptions: [],
      clarification:
        "What was your qualifying income (sole trader and/or property turnover before expenses), and for which tax year?",
      conditional: true,
    };
  }

  const row = THRESHOLDS.find((t) => t.basis_year === year);
  if (!row) {
    return {
      tool_id: "mtd_qualifying_income",
      status: "needs_clarification",
      tax_year: year,
      data: {
        applies: null,
        start_date: null,
        threshold_gbp: null,
        basis_tax_year: year,
        paye_excluded: false,
      },
      summary: `No locked MTD threshold row for basis year ${year}.`,
      sources: [SOURCE],
      assumptions: [],
      clarification: "Which basis tax year should I use (2024-25, 2025-26, or 2026-27)?",
      conditional: true,
    };
  }

  const applies = amount > row.more_than_gbp;
  return {
    tool_id: "mtd_qualifying_income",
    status: "ok",
    tax_year: year,
    data: {
      applies,
      start_date: applies ? row.start : null,
      threshold_gbp: row.more_than_gbp,
      basis_tax_year: year,
      paye_excluded: false,
    },
    summary: applies
      ? `Qualifying gross income of £${amount.toLocaleString("en-GB")} in ${year} is more than £${row.more_than_gbp.toLocaleString("en-GB")}, so MTD for Income Tax normally starts from ${row.start}, subject to exemptions. Quarterly updates do not replace the annual tax return.`
      : `Qualifying gross income of £${amount.toLocaleString("en-GB")} in ${year} is not more than £${row.more_than_gbp.toLocaleString("en-GB")}, so that threshold does not by itself bring you into MTD from ${row.start}.`,
    sources: [SOURCE],
    assumptions: [
      "Qualifying income = self-employment + property turnover/gross before expenses",
      "PAYE salary excluded",
      "Subject to HMRC exemptions and GOV.UK confirmation",
    ],
    clarification: null,
    conditional: true,
  };
}
