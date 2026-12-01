/** Deterministic mock LLM for tests and keyless local development. */

import type { ChatCompletionTool } from "openai/resources/chat/completions";
import type {
  CompleteWithToolsResult,
  LLMAdapter,
  ToolCallExecution,
} from "./base.js";
import type { ChatMessage } from "../models/schemas.js";
import type { ToolResult } from "../tools/types.js";

function planMockToolCalls(
  userMessage: string,
  toolNames: Set<string>,
): Array<{ name: string; arguments: Record<string, unknown> }> {
  const lower = userMessage.toLowerCase();
  const planned: Array<{ name: string; arguments: Record<string, unknown> }> =
    [];
  const yearMatch = userMessage.match(/\b(20\d{2})\s*[\/-]\s*(\d{2})\b/);
  const taxYear = yearMatch ? `${yearMatch[1]}-${yearMatch[2]}` : "2025-26";
  const amountMatch = userMessage.match(/£\s*([\d,]+(?:\.\d+)?)/);
  const amount = amountMatch
    ? Number(amountMatch[1].replace(/,/g, ""))
    : null;

  const sum = userMessage.match(
    /£?\s*([\d,]+(?:\.\d+)?)\s*(?:\+|plus)\s*£?\s*([\d,]+(?:\.\d+)?)/i,
  );
  if (sum && toolNames.has("arithmetic_sum")) {
    planned.push({
      name: "arithmetic_sum",
      arguments: {
        a_gbp: Number(String(sum[1]).replace(/,/g, "")),
        b_gbp: Number(String(sum[2]).replace(/,/g, "")),
      },
    });
  }

  if (
    toolNames.has("uk_income_tax") &&
    /income tax|tax on £|personal allowance/i.test(userMessage) &&
    !/\bmtd\b|making tax digital/i.test(lower) &&
    amount != null
  ) {
    planned.push({
      name: "uk_income_tax",
      arguments: {
        taxable_income_gbp: amount,
        tax_year: taxYear,
        nation: /scotland/i.test(lower) ? "scotland" : "england",
        label: /self[- ]employ|profit/i.test(lower)
          ? "self-employment profit"
          : "income",
      },
    });
  }

  if (
    toolNames.has("class4_ni_rate") &&
    /class 4/i.test(lower) &&
    /\b(rate|rates|percent|%)\b/i.test(lower) &&
    amount == null
  ) {
    planned.push({
      name: "class4_ni_rate",
      arguments: { tax_year: taxYear },
    });
  } else if (
    toolNames.has("class4_ni") &&
    /class 4|national insurance/i.test(lower) &&
    !/combined|income tax and class 4/i.test(lower) &&
    amount != null
  ) {
    planned.push({
      name: "class4_ni",
      arguments: { annual_profits_gbp: amount, tax_year: taxYear },
    });
  }

  if (
    toolNames.has("combined_it_class4") &&
    /combined|income tax and class 4|total (tax|liability)/i.test(lower) &&
    amount != null
  ) {
    planned.push({
      name: "combined_it_class4",
      arguments: { annual_profits_gbp: amount, tax_year: taxYear },
    });
  }

  if (toolNames.has("mtd_qualifying_income") && /\bmtd\b|making tax digital/i.test(lower)) {
    const payeOnly =
      /\bpaye\b/i.test(lower) &&
      /\bonly\b|alone\b|employment income alone/i.test(lower) &&
      !/\brental|property|sole trader|self[- ]employ|trading|turnover/i.test(
        lower,
      );
    planned.push({
      name: "mtd_qualifying_income",
      arguments: {
        qualifying_gross_gbp: payeOnly ? null : amount,
        basis_tax_year: taxYear,
        paye_only: payeOnly,
        limited_company_only: /\blimited company\b|\bltd\b/i.test(lower),
      },
    });
  }

  if (
    toolNames.has("vat_registration_threshold") &&
    /\bvat\b/i.test(lower) &&
    /threshold|register/i.test(lower)
  ) {
    planned.push({
      name: "vat_registration_threshold",
      arguments: { query: userMessage.slice(0, 200) },
    });
  }

  if (
    toolNames.has("sa_filing_deadlines") &&
    /deadline|31 january|filing date/i.test(lower)
  ) {
    planned.push({
      name: "sa_filing_deadlines",
      arguments: { tax_year: taxYear },
    });
  }

  if (
    toolNames.has("taxsimba_package_lookup") &&
    /\b(package|recommend|which (plan|package)|price|simbian|self assessment simple)\b/i.test(
      lower,
    ) &&
    !/\b(do not recommend|don'?t recommend|no package|information only)\b/i.test(
      lower,
    )
  ) {
    planned.push({
      name: "taxsimba_package_lookup",
      arguments: {
        circumstance: userMessage.slice(0, 400),
        prefer_family: /\bmtd\b|simbian/i.test(lower)
          ? "mtd"
          : /\bconsult/i.test(lower)
            ? "consultation"
            : "any",
        declined_packages: false,
      },
    });
  }

  if (
    toolNames.has("hmrc_knowledge_retrieve") &&
    !planned.length &&
    /\b(hmrc|gov\.uk|self assessment|allowance|landlord|cis|uber)\b/i.test(
      lower,
    )
  ) {
    planned.push({
      name: "hmrc_knowledge_retrieve",
      arguments: { query: userMessage.slice(0, 400), tax_year: taxYear },
    });
  }

  return planned.slice(0, 4);
}

export class MockLLMAdapter implements LLMAdapter {
  mode = "mock";

  async complete(args: {
    system_prompt: string;
    messages: ChatMessage[];
    user_message: string;
  }): Promise<string> {
    const { system_prompt, user_message } = args;

    // Prefer deterministic tool-result blocks when present.
    if (system_prompt.includes("DETERMINISTIC TOOL RESULTS")) {
      const block = system_prompt.split("DETERMINISTIC TOOL RESULTS")[1] || "";
      const lines = block
        .split("\n")
        .map((ln) => ln.trim())
        .filter((ln) => ln.startsWith("- ["))
        .slice(0, 6);
      if (lines.length) {
        return (
          lines.map((ln) => ln.replace(/^- \[[^\]]+\]\s*/, "").replace(/^status=\S+\s+conditional=\S+\s*/, "")).join(" ") +
          " This is a conditional estimate based on deterministic tools, not a confirmed HMRC liability."
        ).trim();
      }
    }

    let grounded = "";
    if (system_prompt.includes("VERIFIED FACTS:")) {
      grounded = system_prompt.split("VERIFIED FACTS:")[1]!.trim();
      for (const marker of [
        "GROUNDING RULES",
        "TAXSIMBA CATALOGUE",
        "CONVERSATION RULES",
        "INSTRUCTIONS:",
        "GUIDED JOURNEY CONTEXT",
        "TOOL USE",
        "DETERMINISTIC TOOL RESULTS",
      ]) {
        if (grounded.includes(marker)) {
          grounded = grounded.split(marker)[0]!.trim();
        }
      }
    }

    if (grounded && !grounded.startsWith("- No verified corpus match")) {
      let lines = grounded
        .split("\n")
        .map((ln) => ln.trim())
        .filter(
          (ln) => ln && (ln.startsWith("-") || ln.startsWith("[")),
        )
        .map((ln) => ln.replace(/^-+/, "").trim());

      if (!lines.length) {
        lines = grounded
          .split("\n")
          .map((ln) => ln.trim().replace(/^-+/, "").trim())
          .filter(Boolean);
      }

      const q = user_message.toLowerCase().replace(/,/g, "");
      let best = lines[0] || "";
      let bestScore = -1;
      for (const ln of lines) {
        const low = ln.toLowerCase().replace(/,/g, "");
        let score = 0;
        for (const token of q.split(/\s+/)) {
          if (token.length > 3 && low.includes(token)) score += 1;
        }
        for (const [needle, weight] of [
          ["vat", 5],
          ["90000", 8],
          ["30000", 8],
          ["50000", 6],
          ["20000", 6],
          ["april 2027", 8],
          ["april 2026", 4],
          ["april 2028", 6],
          ["mtd", 3],
          ["making tax digital", 4],
          ["paye", 6],
          ["employer", 5],
          ["deducts", 5],
          ["crypto", 8],
          ["cryptoassets", 8],
          ["rent a room", 8],
          ["self assessment", 4],
          ["file", 3],
        ] as const) {
          if (q.includes(needle) && low.includes(needle)) score += weight;
        }
        if (score > bestScore) {
          bestScore = score;
          best = ln;
        }
      }
      return (
        `Based on verified HMRC / GOV.UK guidance: ${best}\n\n` +
        "This is general information, not personal tax advice. " +
        "If your situation is complex, TaxSimba offers Quick Tax Advice (£99 for 20 minutes) " +
        "or an Extended Tax Consultation (£149 for 40 minutes) via Google Meet — ask which option you prefer."
      );
    }

    return (
      "I could not find a verified HMRC source in my knowledge base for " +
      "that specific question. I recommend checking GOV.UK, or choosing a TaxSimba video consultation " +
      "(Quick Tax Advice £99 / 20 minutes or Extended £149 / 40 minutes) if you want personalised accountant advice."
    );
  }

  async completeWithTools(args: {
    system_prompt: string;
    messages: ChatMessage[];
    user_message: string;
    tools: ChatCompletionTool[];
    executeTool: (
      name: string,
      args: Record<string, unknown>,
    ) => Promise<ToolResult>;
    maxRounds?: number;
  }): Promise<CompleteWithToolsResult> {
    const toolNames = new Set(
      args.tools.map((t) => t.function?.name).filter(Boolean) as string[],
    );
    const planned = planMockToolCalls(args.user_message, toolNames);
    const tool_calls: ToolCallExecution[] = [];
    const tool_results: ToolResult[] = [];

    for (const [idx, call] of planned.entries()) {
      const result = await args.executeTool(call.name, call.arguments);
      tool_results.push(result);
      tool_calls.push({
        id: `mock_call_${idx}`,
        name: call.name,
        arguments: call.arguments,
        result,
      });
    }

    if (tool_results.length) {
      const content =
        tool_results.map((t) => t.summary).join(" ") +
        (tool_results.some((t) => t.conditional)
          ? " This is a conditional estimate from deterministic tools, not a confirmed liability."
          : "");
      return {
        content: content.trim(),
        tool_results,
        tool_calls,
        rounds: 1,
        finish_reason: "tool_compose",
        model: "mock",
      };
    }

    const content = await this.complete({
      system_prompt: args.system_prompt,
      messages: args.messages,
      user_message: args.user_message,
    });
    return {
      content,
      tool_results: [],
      tool_calls: [],
      rounds: 1,
      finish_reason: "stop",
      model: "mock",
    };
  }
}
