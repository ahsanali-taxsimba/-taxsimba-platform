/**
 * Deterministic England / Northern Ireland Income Tax calculator (PAYE-style
 * bands on taxable income after Personal Allowance). Scotland not supported
 * in this tool — returns needs_clarification.
 *
 * Figures are independently specified for RC acceptance and must be reviewed
 * by Asim before production claims.
 */

import type { ToolResult } from "./types.js";

export type UkNation = "england" | "northern_ireland" | "wales" | "scotland" | "unknown";

type YearRules = {
  personal_allowance: number;
  basic_rate: number;
  higher_rate: number;
  additional_rate: number;
  basic_band_top: number; // taxable income top of basic (before PA taper complexity)
  higher_band_top: number;
  pa_taper_start: number;
};

/** Standard PA / bands used for the locked RC scenarios (no other adjustments). */
const YEAR_RULES: Record<string, YearRules> = {
  "2023-24": {
    personal_allowance: 12570,
    basic_rate: 0.2,
    higher_rate: 0.4,
    additional_rate: 0.45,
    basic_band_top: 37700,
    higher_band_top: 125140 - 12570,
    pa_taper_start: 100000,
  },
  "2024-25": {
    personal_allowance: 12570,
    basic_rate: 0.2,
    higher_rate: 0.4,
    additional_rate: 0.45,
    basic_band_top: 37700,
    higher_band_top: 125140 - 12570,
    pa_taper_start: 100000,
  },
  "2025-26": {
    personal_allowance: 12570,
    basic_rate: 0.2,
    higher_rate: 0.4,
    additional_rate: 0.45,
    basic_band_top: 37700,
    higher_band_top: 125140 - 12570,
    pa_taper_start: 100000,
  },
};

const SOURCE = {
  id: "govuk-income-tax-rates",
  title: "Income Tax rates and Personal Allowances",
  url: "https://www.gov.uk/income-tax-rates",
  publisher: "GOV.UK / HMRC",
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function personalAllowanceFor(income: number, rules: YearRules): number {
  let pa = rules.personal_allowance;
  if (income > rules.pa_taper_start) {
    const reduction = Math.floor((income - rules.pa_taper_start) / 2);
    pa = Math.max(0, pa - reduction);
  }
  return pa;
}

export function calculateEnglandIncomeTax(args: {
  taxable_income_gbp: number;
  tax_year: string;
  nation?: UkNation;
  label?: string;
}): ToolResult<{
  income_gbp: number;
  personal_allowance_gbp: number;
  taxable_after_pa_gbp: number;
  income_tax_gbp: number;
  nation: UkNation;
  bands: Array<{ name: string; amount_gbp: number; rate: number; tax_gbp: number }>;
}> {
  const taxYear = args.tax_year.replace(/\//g, "-");
  const nation = args.nation || "england";
  const income = Number(args.taxable_income_gbp);

  if (!Number.isFinite(income) || income < 0) {
    return {
      tool_id: "uk_income_tax",
      status: "needs_clarification",
      tax_year: taxYear,
      data: {
        income_gbp: income,
        personal_allowance_gbp: 0,
        taxable_after_pa_gbp: 0,
        income_tax_gbp: 0,
        nation,
        bands: [],
      },
      summary: "I need a non-negative income figure to calculate Income Tax.",
      sources: [SOURCE],
      assumptions: [],
      clarification: "What is the taxable income (or profit) figure, and for which tax year?",
      conditional: true,
    };
  }

  if (nation === "scotland") {
    return {
      tool_id: "uk_income_tax",
      status: "needs_clarification",
      tax_year: taxYear,
      data: {
        income_gbp: income,
        personal_allowance_gbp: 0,
        taxable_after_pa_gbp: 0,
        income_tax_gbp: 0,
        nation,
        bands: [],
      },
      summary:
        "Scottish Income Tax bands differ from England/Northern Ireland. This calculator does not yet cover Scotland.",
      sources: [SOURCE],
      assumptions: [],
      clarification: "Are you a Scottish taxpayer, or should I use England/NI rates?",
      conditional: true,
    };
  }

  const rules = YEAR_RULES[taxYear];
  if (!rules) {
    return {
      tool_id: "uk_income_tax",
      status: "needs_clarification",
      tax_year: taxYear,
      data: {
        income_gbp: income,
        personal_allowance_gbp: 0,
        taxable_after_pa_gbp: 0,
        income_tax_gbp: 0,
        nation,
        bands: [],
      },
      summary: `No locked Income Tax band table for tax year ${taxYear} in this release candidate.`,
      sources: [SOURCE],
      assumptions: [],
      clarification: "Which UK tax year should I use (for example 2025-26)?",
      conditional: true,
    };
  }

  const pa = personalAllowanceFor(income, rules);
  const taxable = Math.max(0, income - pa);
  const bands: Array<{
    name: string;
    amount_gbp: number;
    rate: number;
    tax_gbp: number;
  }> = [];

  let remaining = taxable;
  const basicAmt = Math.min(remaining, rules.basic_band_top);
  if (basicAmt > 0) {
    bands.push({
      name: "basic",
      amount_gbp: basicAmt,
      rate: rules.basic_rate,
      tax_gbp: round2(basicAmt * rules.basic_rate),
    });
    remaining -= basicAmt;
  }
  const higherWidth = rules.higher_band_top - rules.basic_band_top;
  const higherAmt = Math.min(remaining, higherWidth);
  if (higherAmt > 0) {
    bands.push({
      name: "higher",
      amount_gbp: higherAmt,
      rate: rules.higher_rate,
      tax_gbp: round2(higherAmt * rules.higher_rate),
    });
    remaining -= higherAmt;
  }
  if (remaining > 0) {
    bands.push({
      name: "additional",
      amount_gbp: remaining,
      rate: rules.additional_rate,
      tax_gbp: round2(remaining * rules.additional_rate),
    });
  }

  const tax = round2(bands.reduce((s, b) => s + b.tax_gbp, 0));
  const label = args.label || "income";

  return {
    tool_id: "uk_income_tax",
    status: "ok",
    tax_year: taxYear,
    data: {
      income_gbp: income,
      personal_allowance_gbp: pa,
      taxable_after_pa_gbp: taxable,
      income_tax_gbp: tax,
      nation: nation === "unknown" ? "england" : nation,
      bands,
    },
    summary:
      `Under standard England/NI assumptions for ${taxYear} (Personal Allowance £${pa.toLocaleString("en-GB")}, no other adjustments), ` +
      `Income Tax on £${income.toLocaleString("en-GB")} ${label} is £${tax.toLocaleString("en-GB", { minimumFractionDigits: tax % 1 ? 2 : 0, maximumFractionDigits: 2 })}. ` +
      `This is a calculation from locked band tables — not a confirmed HMRC liability.`,
    sources: [SOURCE],
    assumptions: [
      "England or Northern Ireland taxpayer (not Scotland)",
      "Standard Personal Allowance with £100,000 taper only",
      "No Blind Person's Allowance, Marriage Allowance, Gift Aid, pension relief, or other adjustments",
      "Figure treated as taxable income / profit as supplied — not gross turnover unless stated",
    ],
    clarification: null,
    conditional: true,
  };
}
