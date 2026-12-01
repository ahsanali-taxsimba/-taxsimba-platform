/**
 * OpenAI Chat Completions tool definitions for SIMBA.
 * Models may request these tools; execution is always server-side + validated.
 */

import type { ChatCompletionTool } from "openai/resources/chat/completions";

export const OPENAI_TOOL_DEFINITIONS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "arithmetic_sum",
      description:
        "Add two explicit GBP amounts. Use for plain arithmetic only — never for tax liability.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          a_gbp: { type: "number", description: "First amount in GBP" },
          b_gbp: { type: "number", description: "Second amount in GBP" },
        },
        required: ["a_gbp", "b_gbp"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "uk_income_tax",
      description:
        "Deterministic England/NI/Wales Income Tax on taxable income after standard Personal Allowance. Do not invent rates. Scotland returns clarification.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          taxable_income_gbp: { type: "number" },
          tax_year: {
            type: "string",
            description: "UK tax year like 2025-26",
          },
          nation: {
            type: "string",
            enum: ["england", "northern_ireland", "wales", "scotland", "unknown"],
          },
          label: { type: "string" },
        },
        required: ["taxable_income_gbp", "tax_year"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "class4_ni",
      description:
        "Deterministic Class 4 National Insurance on annual self-employment profits for a tax year.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          annual_profits_gbp: { type: "number" },
          tax_year: { type: "string" },
        },
        required: ["annual_profits_gbp", "tax_year"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "class4_ni_rate",
      description:
        "Look up the locked main Class 4 National Insurance rate for a tax year (no profits required).",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          tax_year: { type: "string" },
        },
        required: ["tax_year"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "combined_it_class4",
      description:
        "Combined England Income Tax and Class 4 NI on the same self-employment profit figure.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          annual_profits_gbp: { type: "number" },
          tax_year: { type: "string" },
        },
        required: ["annual_profits_gbp", "tax_year"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "mtd_qualifying_income",
      description:
        "Evaluate Making Tax Digital for Income Tax using qualifying gross (sole trader + property turnover before expenses). PAYE alone is not qualifying.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          qualifying_gross_gbp: { type: ["number", "null"] },
          basis_tax_year: { type: ["string", "null"] },
          paye_only: { type: "boolean" },
          limited_company_only: { type: "boolean" },
        },
        required: ["qualifying_gross_gbp", "basis_tax_year"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "vat_registration_threshold",
      description:
        "Return the authoritative UK VAT registration threshold from verified TaxSimba knowledge.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "sa_filing_deadlines",
      description:
        "Return Self Assessment online filing and payment deadline guidance from verified knowledge.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          tax_year: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "hmrc_knowledge_retrieve",
      description:
        "Retrieve verified HMRC / GOV.UK knowledge excerpts for a tax question. Use before stating thresholds or rules.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          query: { type: "string" },
          tax_year: { type: "string" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "taxsimba_package_lookup",
      description:
        "Look up verified TaxSimba package names, prices, VAT treatment, inclusions and checkout destinations. Never invent catalogue data.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          circumstance: {
            type: "string",
            description:
              "Customer circumstance summary, e.g. simple SA, MTD landlord, CIS, Uber.",
          },
          prefer_family: {
            type: "string",
            enum: ["self_assessment", "mtd", "consultation", "any"],
          },
          declined_packages: { type: "boolean" },
        },
        required: ["circumstance"],
      },
    },
  },
];

export const OPENAI_TOOL_NAMES = new Set(
  OPENAI_TOOL_DEFINITIONS.map((t) => t.function.name),
);

export const TOOL_USE_SYSTEM_ADDENDUM = `
TOOL USE (mandatory for numbers and catalogue facts):
- Call tools for arithmetic, Income Tax, Class 4 NI, MTD eligibility, VAT thresholds, SA deadlines, HMRC knowledge retrieval, and TaxSimba package prices/inclusions.
- Never invent numerical calculations, tax rates, thresholds, package prices, or service inclusions.
- After tool results arrive, compose a natural answer that uses ONLY those results for figures.
- If a tool returns needs_clarification, ask that clarification — do not guess.
- If the customer declined packages, do not call taxsimba_package_lookup or recommend services.
- Conditional tool estimates are not confirmed liabilities — say so briefly.
`;
