/**
 * Validate OpenAI tool arguments and execute deterministic SIMBA tools.
 * Bounded, allow-listed, never trusts model-invented numbers as authority.
 */

import { z } from "zod";
import { evaluateSimpleSum } from "./arithmetic.js";
import { calculateClass4Ni, lookupClass4MainRate } from "./class4_ni.js";
import { evaluateMtdQualifyingIncome } from "./mtd_qualifying.js";
import { calculateEnglandIncomeTax } from "./uk_income_tax.js";
import { hmrcKnowledgeRetrieve } from "./hmrc_knowledge.js";
import { lookupTaxsimbaPackages } from "./package_lookup.js";
import {
  saFilingDeadlines,
  vatRegistrationThreshold,
} from "./vat_and_deadlines.js";
import { OPENAI_TOOL_NAMES } from "./openai_defs.js";
import type { ToolResult } from "./types.js";
import type { ConversationFacts } from "../sessions/conversation_state.js";

export type ToolExecutionContext = {
  facts?: ConversationFacts;
  default_tax_year?: string;
  timeout_ms?: number;
};

const NationSchema = z
  .enum(["england", "northern_ireland", "wales", "scotland", "unknown"])
  .optional();

function errorResult(toolId: string, message: string): ToolResult {
  return {
    tool_id: toolId,
    status: "error",
    data: {},
    summary: message,
    sources: [],
    assumptions: [],
    clarification: null,
    conditional: true,
  };
}

function sanitizeToolPayload(result: ToolResult): ToolResult {
  // Strip oversized payloads before echoing to the model.
  const summary = String(result.summary || "").slice(0, 2000);
  const dataJson = JSON.stringify(result.data ?? {});
  const data =
    dataJson.length > 8000
      ? ({ truncated: true, note: "tool data truncated for safety" } as Record<
          string,
          unknown
        >)
      : result.data;
  return { ...result, summary, data };
}

function withTimeout<T>(promise: Promise<T>, ms: number, toolId: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Tool ${toolId} timed out after ${ms}ms`));
    }, ms);
    promise
      .then((v) => {
        clearTimeout(timer);
        resolve(v);
      })
      .catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
  });
}

function sumFromArgs(a: number, b: number): ToolResult {
  const result = Math.round((a + b) * 100) / 100;
  return {
    tool_id: "arithmetic_sum",
    status: "ok",
    data: { expression: `${a} + ${b}`, result },
    summary: `£${a.toLocaleString("en-GB")} + £${b.toLocaleString("en-GB")} = £${result.toLocaleString("en-GB")}.`,
    sources: [],
    assumptions: ["Plain arithmetic only — not a tax calculation"],
    clarification: null,
    conditional: false,
  };
}

function combinedItClass4(profits: number, taxYear: string): ToolResult {
  const it = calculateEnglandIncomeTax({
    taxable_income_gbp: profits,
    tax_year: taxYear,
    label: "self-employment profit",
  });
  const ni = calculateClass4Ni({
    annual_profits_gbp: profits,
    tax_year: taxYear,
  });
  if (it.status !== "ok" || ni.status !== "ok") {
    return {
      tool_id: "combined_it_class4",
      status: "needs_clarification",
      tax_year: taxYear,
      data: {},
      summary: "Could not compute combined Income Tax and Class 4 NI with the given inputs.",
      sources: [...it.sources, ...ni.sources],
      assumptions: [...it.assumptions, ...ni.assumptions],
      clarification:
        it.clarification ||
        ni.clarification ||
        "Please confirm annual profits and tax year.",
      conditional: true,
    };
  }
  const combined =
    Number(it.data.income_tax_gbp) + Number(ni.data.class4_ni_gbp);
  const rounded = Math.round(combined * 100) / 100;
  return {
    tool_id: "combined_it_class4",
    status: "ok",
    tax_year: taxYear,
    data: {
      income_tax_gbp: it.data.income_tax_gbp,
      class4_ni_gbp: ni.data.class4_ni_gbp,
      combined_gbp: rounded,
    },
    summary: `Combined Income Tax £${it.data.income_tax_gbp} + Class 4 NI £${ni.data.class4_ni_gbp} = £${rounded.toFixed(2)} (conditional estimate for ${taxYear}).`,
    sources: [...it.sources, ...ni.sources],
    assumptions: [...it.assumptions, ...ni.assumptions],
    clarification: null,
    conditional: true,
  };
}

async function dispatch(
  name: string,
  rawArgs: Record<string, unknown>,
  ctx: ToolExecutionContext,
): Promise<ToolResult> {
  const defaultYear = (ctx.default_tax_year || ctx.facts?.tax_year || "2025-26").replace(
    /\//g,
    "-",
  );

  switch (name) {
    case "arithmetic_sum": {
      const parsed = z
        .object({ a_gbp: z.number().finite(), b_gbp: z.number().finite() })
        .safeParse(rawArgs);
      if (!parsed.success) {
        // Fallback: allow message-style execution when model sent a phrase
        const msg = String(rawArgs.message || rawArgs.expression || "");
        const fromMsg = msg ? evaluateSimpleSum(msg) : null;
        if (fromMsg) return fromMsg;
        return errorResult(
          "arithmetic_sum",
          "Invalid arithmetic arguments — provide two GBP numbers.",
        );
      }
      return sumFromArgs(parsed.data.a_gbp, parsed.data.b_gbp);
    }
    case "uk_income_tax": {
      const parsed = z
        .object({
          taxable_income_gbp: z.number().finite(),
          tax_year: z.string().min(4).optional(),
          nation: NationSchema,
          label: z.string().optional(),
        })
        .safeParse(rawArgs);
      if (!parsed.success) {
        return errorResult("uk_income_tax", "Invalid Income Tax tool arguments.");
      }
      return calculateEnglandIncomeTax({
        taxable_income_gbp: parsed.data.taxable_income_gbp,
        tax_year: (parsed.data.tax_year || defaultYear).replace(/\//g, "-"),
        nation: parsed.data.nation,
        label: parsed.data.label,
      });
    }
    case "class4_ni": {
      const parsed = z
        .object({
          annual_profits_gbp: z.number().finite(),
          tax_year: z.string().min(4).optional(),
        })
        .safeParse(rawArgs);
      if (!parsed.success) {
        return errorResult("class4_ni", "Invalid Class 4 NI tool arguments.");
      }
      return calculateClass4Ni({
        annual_profits_gbp: parsed.data.annual_profits_gbp,
        tax_year: (parsed.data.tax_year || defaultYear).replace(/\//g, "-"),
      });
    }
    case "class4_ni_rate": {
      const parsed = z
        .object({ tax_year: z.string().min(4).optional() })
        .safeParse(rawArgs);
      if (!parsed.success) {
        return errorResult(
          "class4_ni_rate",
          "Invalid Class 4 rate tool arguments.",
        );
      }
      return lookupClass4MainRate({
        tax_year: (parsed.data.tax_year || defaultYear).replace(/\//g, "-"),
      });
    }
    case "combined_it_class4": {
      const parsed = z
        .object({
          annual_profits_gbp: z.number().finite(),
          tax_year: z.string().min(4).optional(),
        })
        .safeParse(rawArgs);
      if (!parsed.success) {
        return errorResult(
          "combined_it_class4",
          "Invalid combined tax tool arguments.",
        );
      }
      return combinedItClass4(
        parsed.data.annual_profits_gbp,
        (parsed.data.tax_year || defaultYear).replace(/\//g, "-"),
      );
    }
    case "mtd_qualifying_income": {
      const parsed = z
        .object({
          qualifying_gross_gbp: z.number().finite().nullable(),
          basis_tax_year: z.string().nullable(),
          paye_only: z.boolean().optional(),
          limited_company_only: z.boolean().optional(),
        })
        .safeParse(rawArgs);
      if (!parsed.success) {
        return errorResult(
          "mtd_qualifying_income",
          "Invalid MTD eligibility tool arguments.",
        );
      }
      return evaluateMtdQualifyingIncome({
        qualifying_gross_gbp: parsed.data.qualifying_gross_gbp,
        basis_tax_year: parsed.data.basis_tax_year
          ? parsed.data.basis_tax_year.replace(/\//g, "-")
          : null,
        paye_only: parsed.data.paye_only,
        limited_company_only: parsed.data.limited_company_only,
      });
    }
    case "vat_registration_threshold": {
      const parsed = z
        .object({ query: z.string().optional() })
        .safeParse(rawArgs);
      if (!parsed.success) {
        return errorResult(
          "vat_registration_threshold",
          "Invalid VAT threshold tool arguments.",
        );
      }
      return vatRegistrationThreshold(parsed.data);
    }
    case "sa_filing_deadlines": {
      const parsed = z
        .object({ tax_year: z.string().optional() })
        .safeParse(rawArgs);
      if (!parsed.success) {
        return errorResult(
          "sa_filing_deadlines",
          "Invalid SA deadline tool arguments.",
        );
      }
      return saFilingDeadlines({
        tax_year: parsed.data.tax_year || defaultYear,
      });
    }
    case "hmrc_knowledge_retrieve": {
      const parsed = z
        .object({
          query: z.string().min(1).max(500),
          tax_year: z.string().optional(),
        })
        .safeParse(rawArgs);
      if (!parsed.success) {
        return errorResult(
          "hmrc_knowledge_retrieve",
          "Invalid HMRC knowledge retrieval arguments.",
        );
      }
      return hmrcKnowledgeRetrieve({
        query: parsed.data.query,
        tax_year: parsed.data.tax_year || defaultYear,
      });
    }
    case "taxsimba_package_lookup": {
      const parsed = z
        .object({
          circumstance: z.string().min(1).max(800),
          prefer_family: z
            .enum(["self_assessment", "mtd", "consultation", "any"])
            .optional(),
          declined_packages: z.boolean().optional(),
        })
        .safeParse(rawArgs);
      if (!parsed.success) {
        return errorResult(
          "taxsimba_package_lookup",
          "Invalid package lookup arguments.",
        );
      }
      return lookupTaxsimbaPackages(parsed.data);
    }
    default:
      return errorResult(name, `Unknown tool "${name}" is not allow-listed.`);
  }
}

/**
 * Execute one allow-listed tool with JSON-arg validation and timeout.
 */
export async function executeValidatedTool(
  name: string,
  rawArgs: Record<string, unknown>,
  ctx: ToolExecutionContext = {},
): Promise<ToolResult> {
  const timeout = ctx.timeout_ms ?? 5_000;
  if (!OPENAI_TOOL_NAMES.has(name)) {
    return errorResult(name, `Tool "${name}" is not allow-listed.`);
  }
  try {
    const result = await withTimeout(dispatch(name, rawArgs, ctx), timeout, name);
    return sanitizeToolPayload(result);
  } catch (exc) {
    return errorResult(
      name,
      exc instanceof Error
        ? `Tool failed safely: ${exc.message}`
        : "Tool failed safely.",
    );
  }
}

/** Compact JSON for feeding tool results back to the model. */
export function toolResultForModel(result: ToolResult): string {
  return JSON.stringify({
    tool_id: result.tool_id,
    status: result.status,
    tax_year: result.tax_year ?? null,
    conditional: result.conditional,
    summary: result.summary,
    data: result.data,
    clarification: result.clarification ?? null,
    assumptions: result.assumptions,
    sources: result.sources.map((s) => ({
      id: s.id,
      title: s.title,
      url: s.url,
    })),
  });
}
