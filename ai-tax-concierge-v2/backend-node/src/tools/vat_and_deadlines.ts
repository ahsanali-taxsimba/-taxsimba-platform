/** Deterministic VAT threshold and SA deadline tools from verified facts. */

import { SA_DEADLINES_ONLINE, VAT_THRESHOLD } from "../knowledge/uk_tax_facts.js";
import type { ToolResult } from "./types.js";

export function vatRegistrationThreshold(_args?: {
  query?: string;
}): ToolResult<{ threshold_gbp: number; source_url: string }> {
  return {
    tool_id: "vat_registration_threshold",
    status: "ok",
    data: {
      threshold_gbp: 90000,
      source_url: VAT_THRESHOLD.url,
    },
    summary: VAT_THRESHOLD.claim,
    sources: [
      {
        id: VAT_THRESHOLD.id,
        title: VAT_THRESHOLD.title,
        url: VAT_THRESHOLD.url,
        publisher: "GOV.UK / HMRC",
      },
    ],
    assumptions: [VAT_THRESHOLD.applicability],
    clarification: null,
    conditional: false,
  };
}

export function saFilingDeadlines(args?: {
  tax_year?: string;
}): ToolResult<{ tax_year: string | null; claim: string; source_url: string }> {
  const taxYear = args?.tax_year?.replace(/\//g, "-") || null;
  return {
    tool_id: "sa_filing_deadlines",
    status: "ok",
    tax_year: taxYear,
    data: {
      tax_year: taxYear,
      claim: SA_DEADLINES_ONLINE.claim,
      source_url: SA_DEADLINES_ONLINE.url,
    },
    summary: taxYear
      ? `${SA_DEADLINES_ONLINE.claim} (context tax year ${taxYear}).`
      : SA_DEADLINES_ONLINE.claim,
    sources: [
      {
        id: SA_DEADLINES_ONLINE.id,
        title: SA_DEADLINES_ONLINE.title,
        url: SA_DEADLINES_ONLINE.url,
        publisher: "GOV.UK / HMRC",
      },
    ],
    assumptions: [SA_DEADLINES_ONLINE.applicability],
    clarification: null,
    conditional: true,
  };
}
