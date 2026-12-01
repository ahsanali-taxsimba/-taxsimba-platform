/** HMRC / GOV.UK knowledge retrieval tool (verified corpus only). */

import { retrieve } from "../knowledge/retrieval.js";
import { verifyRanked } from "../knowledge/verification.js";
import type { ToolResult } from "./types.js";

export function hmrcKnowledgeRetrieve(args: {
  query: string;
  tax_year?: string;
}): ToolResult<{
  excerpts: Array<{
    id: string;
    title: string;
    url: string;
    excerpt: string;
    tax_years: string[];
  }>;
}> {
  const query = String(args.query || "").trim();
  if (!query) {
    return {
      tool_id: "hmrc_knowledge_retrieve",
      status: "needs_clarification",
      tax_year: args.tax_year || null,
      data: { excerpts: [] },
      summary: "A retrieval query is required.",
      sources: [],
      assumptions: [],
      clarification: "What tax topic should I look up in verified HMRC guidance?",
      conditional: true,
    };
  }

  const taxYear = (args.tax_year || "2025-26").replace(/\//g, "-");
  const ranked = retrieve(query, taxYear);
  const sources = verifyRanked(ranked).slice(0, 5);
  const excerpts = sources.map((s) => ({
    id: s.id,
    title: s.title,
    url: s.url,
    excerpt: String(s.excerpt || "").slice(0, 400),
    tax_years: s.tax_years || [],
  }));

  if (!excerpts.length) {
    return {
      tool_id: "hmrc_knowledge_retrieve",
      status: "unavailable",
      tax_year: taxYear,
      data: { excerpts: [] },
      summary:
        "No verified HMRC / GOV.UK corpus match for that query. Do not invent figures — point the customer to GOV.UK.",
      sources: [],
      assumptions: [],
      clarification: null,
      conditional: true,
    };
  }

  return {
    tool_id: "hmrc_knowledge_retrieve",
    status: "ok",
    tax_year: taxYear,
    data: { excerpts },
    summary: excerpts
      .map((e) => `[${e.id}] ${e.title}: ${e.excerpt}`)
      .join(" | ")
      .slice(0, 1200),
    sources: excerpts.map((e) => ({
      id: e.id,
      title: e.title,
      url: e.url,
      publisher: "GOV.UK / HMRC",
    })),
    assumptions: ["Verified TaxSimba corpus only"],
    clarification: null,
    conditional: false,
  };
}
