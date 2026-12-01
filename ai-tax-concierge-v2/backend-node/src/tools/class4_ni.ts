/**
 * Self-employed Class 4 National Insurance (sole trader profits).
 * Locked RC rates for independent acceptance scenarios.
 */

import type { ToolResult } from "./types.js";

type Class4Rules = {
  lower_profits_limit: number;
  upper_profits_limit: number;
  main_rate: number;
  additional_rate: number;
};

const YEAR_RULES: Record<string, Class4Rules> = {
  "2023-24": {
    lower_profits_limit: 12570,
    upper_profits_limit: 50270,
    main_rate: 0.09,
    additional_rate: 0.02,
  },
  "2024-25": {
    lower_profits_limit: 12570,
    upper_profits_limit: 50270,
    main_rate: 0.06,
    additional_rate: 0.02,
  },
  "2025-26": {
    lower_profits_limit: 12570,
    upper_profits_limit: 50270,
    main_rate: 0.06,
    additional_rate: 0.02,
  },
};

const SOURCE = {
  id: "govuk-class4-ni",
  title: "Self-employed National Insurance rates",
  url: "https://www.gov.uk/self-employed-national-insurance-rates",
  publisher: "GOV.UK / HMRC",
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function class4MainRateForYear(taxYear: string): number | null {
  const rules = YEAR_RULES[taxYear.replace(/\//g, "-")];
  return rules ? rules.main_rate : null;
}

/** Rate-only lookup (no profits) for historical / current main Class 4 rates. */
export function lookupClass4MainRate(args: {
  tax_year: string;
}): ToolResult<{
  tax_year: string;
  main_rate: number;
  main_rate_percent: number;
  additional_rate: number;
}> {
  const taxYear = args.tax_year.replace(/\//g, "-");
  const rules = YEAR_RULES[taxYear];
  if (!rules) {
    return {
      tool_id: "class4_ni_rate",
      status: "needs_clarification",
      tax_year: taxYear,
      data: {
        tax_year: taxYear,
        main_rate: 0,
        main_rate_percent: 0,
        additional_rate: 0,
      },
      summary: `No locked Class 4 main rate for ${taxYear} in this release candidate.`,
      sources: [SOURCE],
      assumptions: [],
      clarification: "Which tax year should I use (2023-24, 2024-25 or 2025-26)?",
      conditional: true,
    };
  }
  const pct = Math.round(rules.main_rate * 100);
  return {
    tool_id: "class4_ni_rate",
    status: "ok",
    tax_year: taxYear,
    data: {
      tax_year: taxYear,
      main_rate: rules.main_rate,
      main_rate_percent: pct,
      additional_rate: rules.additional_rate,
    },
    summary: `The main Class 4 National Insurance rate for ${taxYear} is ${pct}% (additional rate ${(rules.additional_rate * 100).toFixed(0)}% above the upper profits limit).`,
    sources: [SOURCE],
    assumptions: [`Locked RC rate table for ${taxYear}`],
    clarification: null,
    conditional: false,
  };
}

export function calculateClass4Ni(args: {
  annual_profits_gbp: number;
  tax_year: string;
}): ToolResult<{
  profits_gbp: number;
  main_band_gbp: number;
  additional_band_gbp: number;
  class4_ni_gbp: number;
  main_rate: number;
  additional_rate: number;
}> {
  const taxYear = args.tax_year.replace(/\//g, "-");
  const profits = Number(args.annual_profits_gbp);
  if (!Number.isFinite(profits) || profits < 0) {
    return {
      tool_id: "class4_ni",
      status: "needs_clarification",
      tax_year: taxYear,
      data: {
        profits_gbp: profits,
        main_band_gbp: 0,
        additional_band_gbp: 0,
        class4_ni_gbp: 0,
        main_rate: 0,
        additional_rate: 0,
      },
      summary: "I need annual self-employment profits to calculate Class 4 NI.",
      sources: [SOURCE],
      assumptions: [],
      clarification: "What were your annual self-employment profits, and for which tax year?",
      conditional: true,
    };
  }

  const rules = YEAR_RULES[taxYear];
  if (!rules) {
    return {
      tool_id: "class4_ni",
      status: "needs_clarification",
      tax_year: taxYear,
      data: {
        profits_gbp: profits,
        main_band_gbp: 0,
        additional_band_gbp: 0,
        class4_ni_gbp: 0,
        main_rate: 0,
        additional_rate: 0,
      },
      summary: `No locked Class 4 NI rates for ${taxYear} in this release candidate.`,
      sources: [SOURCE],
      assumptions: [],
      clarification: "Which tax year should I use?",
      conditional: true,
    };
  }

  const mainBand = Math.max(
    0,
    Math.min(profits, rules.upper_profits_limit) - rules.lower_profits_limit,
  );
  const additionalBand = Math.max(0, profits - rules.upper_profits_limit);
  const ni = round2(
    mainBand * rules.main_rate + additionalBand * rules.additional_rate,
  );

  return {
    tool_id: "class4_ni",
    status: "ok",
    tax_year: taxYear,
    data: {
      profits_gbp: profits,
      main_band_gbp: mainBand,
      additional_band_gbp: additionalBand,
      class4_ni_gbp: ni,
      main_rate: rules.main_rate,
      additional_rate: rules.additional_rate,
    },
    summary:
      `Class 4 NI on £${profits.toLocaleString("en-GB")} profits for ${taxYear} ` +
      `(main rate ${(rules.main_rate * 100).toFixed(0)}% between £${rules.lower_profits_limit.toLocaleString("en-GB")} and £${rules.upper_profits_limit.toLocaleString("en-GB")}) ` +
      `is £${ni.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Conditional estimate only.`,
    sources: [SOURCE],
    assumptions: [
      "Self-employed sole trader Class 4 only (not Class 2)",
      "Profits figure as supplied",
      `Main Class 4 rate ${(rules.main_rate * 100).toFixed(0)}% for ${taxYear}`,
    ],
    clarification: null,
    conditional: true,
  };
}
