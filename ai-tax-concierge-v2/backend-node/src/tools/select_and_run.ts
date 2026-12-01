/**
 * Select and run deterministic tools for a turn.
 */

import { evaluateSimpleSum } from "./arithmetic.js";
import { calculateClass4Ni, lookupClass4MainRate } from "./class4_ni.js";
import { evaluateMtdQualifyingIncome } from "./mtd_qualifying.js";
import { calculateEnglandIncomeTax } from "./uk_income_tax.js";
import type { ToolResult } from "./types.js";
import type { ConversationFacts } from "../sessions/conversation_state.js";
import {
  firstMoneyAmount,
  parseMoneyNearKeyword,
  parseNaturalMoney,
} from "../sessions/money_parse.js";

function yearFrom(message: string, facts: ConversationFacts): string {
  const m = message.match(/\b(20\d{2})\s*[\/-]\s*(\d{2})\b/);
  if (m) return `${m[1]}-${m[2]}`;
  return facts.tax_year || "2025-26";
}

export function runToolsForTurn(
  message: string,
  facts: ConversationFacts,
): ToolResult[] {
  const out: ToolResult[] = [];
  const lower = message.toLowerCase();
  const taxYear = yearFrom(message, facts);

  const sum = evaluateSimpleSum(message);
  if (sum) out.push(sum);

  const incomeTaxAsk =
    /(how much (income )?tax|income tax on|income tax\b.{0,40}(£|\d)|calculate (my )?(income )?tax|tax on £\s*[\d,]+|personal allowance.*£|£\s*[\d,]+.*personal allowance|(£|\b\d[\d,]{2,})\b.{0,24}(income tax|taxable)|standard (personal )?allowance)/i.test(
      message,
    ) && !/\bmtd\b|making tax digital|do i need|self assessment\?/i.test(lower);
  const profitAsk =
    /class 4|national insurance rates|class 4 ni|combined (income )?tax and class 4|income tax and class 4/i.test(
      lower,
    );

  if (incomeTaxAsk || (/personal allowance/i.test(lower) && firstMoneyAmount(message) != null)) {
    const income =
      firstMoneyAmount(message) ??
      facts.trading_profit_gbp ??
      facts.paye_salary_gbp;
    if (income != null) {
      const nation =
        facts.nation === "scotland"
          ? "scotland"
          : facts.nation === "wales"
            ? "wales"
            : "england";
      out.push(
        calculateEnglandIncomeTax({
          taxable_income_gbp: income,
          tax_year: taxYear,
          nation,
          label: /self[- ]employ|profit/i.test(message)
            ? "self-employment profit"
            : "income",
        }),
      );
    }
  }

  if (profitAsk || /class 4/i.test(lower)) {
    const rateOnly =
      /\b(rate|rates|percent|percentage|%)\b/i.test(lower) &&
      firstMoneyAmount(message) == null &&
      facts.trading_profit_gbp == null;
    if (rateOnly) {
      out.push(lookupClass4MainRate({ tax_year: taxYear }));
    } else {
      const profits = firstMoneyAmount(message) ?? facts.trading_profit_gbp;
      if (profits != null) {
        out.push(
          calculateClass4Ni({
            annual_profits_gbp: profits,
            tax_year: taxYear,
          }),
        );
      } else if (/\b(rate|rates)\b/i.test(lower)) {
        out.push(lookupClass4MainRate({ tax_year: taxYear }));
      }
    }
  }

  // Combined IT + Class 4 when both requested and profit known
  if (/combined|total (tax|liability)|income tax and class 4/i.test(lower)) {
    const profits = firstMoneyAmount(message) ?? facts.trading_profit_gbp;
    if (profits != null) {
      const it = calculateEnglandIncomeTax({
        taxable_income_gbp: profits,
        tax_year: taxYear,
        label: "self-employment profit",
      });
      const ni = calculateClass4Ni({
        annual_profits_gbp: profits,
        tax_year: taxYear,
      });
      if (it.status === "ok" && ni.status === "ok") {
        const combined =
          Number(it.data.income_tax_gbp) + Number(ni.data.class4_ni_gbp);
        out.push({
          tool_id: "combined_it_class4",
          status: "ok",
          tax_year: taxYear,
          data: {
            income_tax_gbp: it.data.income_tax_gbp,
            class4_ni_gbp: ni.data.class4_ni_gbp,
            combined_gbp: Math.round(combined * 100) / 100,
          },
          summary: `Combined Income Tax £${it.data.income_tax_gbp} + Class 4 NI £${ni.data.class4_ni_gbp} = £${(Math.round(combined * 100) / 100).toFixed(2)} (conditional estimate for ${taxYear}).`,
          sources: [...it.sources, ...ni.sources],
          assumptions: [...it.assumptions, ...ni.assumptions],
          clarification: null,
          conditional: true,
        });
      }
    }
  }

  const mtdAsk = /\bmtd\b|making tax digital/i.test(lower);
  if (mtdAsk) {
    const payeOnly =
      (/\bpaye\b/i.test(lower) &&
        /\bonly\b|alone\b|employment income alone/i.test(lower) &&
        !/\brental|property|sole trader|self[- ]employ|trading|turnover/i.test(
          lower,
        )) ||
      (facts.income_sources.length === 1 &&
        facts.income_sources[0] === "paye" &&
        facts.trading_turnover_gbp == null &&
        facts.property_gross_gbp == null &&
        /\bpaye\b/i.test(lower) &&
        !/\brental|property|trading/i.test(lower));

    // Prefer property / trading / qualifying gross — never the PAYE salary figure.
    let amount: number | null = null;
    const propertyAmt = parseMoneyNearKeyword(
      message,
      /\b(rental|property|rent)\b/i,
    );
    const tradingAmt = parseMoneyNearKeyword(
      message,
      /\b(trading|turnover|self[- ]employ|qualifying)\b/i,
    );
    if (propertyAmt != null) {
      amount = propertyAmt;
    } else if (tradingAmt != null) {
      amount = tradingAmt;
    } else if (!/\bpaye\b|\bsalary\b|\bemployment\b/i.test(lower) || payeOnly) {
      // Never treat a bare unlabelled total (“I earned £X”) as qualifying income.
      // Require trading/property/QI labels in this message, or established facts.
      const labelledInMessage =
        /\b(qualifying income|\bqi\b|turnover|gross|before expenses|self[- ]employ|sole trader|trading|freelance|rental|property|rent)\b/i.test(
          lower,
        );
      if (
        !payeOnly &&
        (facts.trading_turnover_gbp != null || facts.property_gross_gbp != null)
      ) {
        amount =
          (facts.trading_turnover_gbp || 0) + (facts.property_gross_gbp || 0);
      } else if (labelledInMessage && !payeOnly) {
        const msgAmt = parseNaturalMoney(message);
        if (msgAmt != null) amount = msgAmt;
      }
    }

    const basis = parseBasisYear(message) || facts.tax_year;

    out.push(
      evaluateMtdQualifyingIncome({
        qualifying_gross_gbp: payeOnly ? null : amount,
        basis_tax_year: basis || inferBasisFromMessage(message),
        paye_only: Boolean(payeOnly),
        limited_company_only:
          /\blimited company\b|\bltd\b/i.test(lower) &&
          !/\bsole trader\b|\bself[- ]employ/i.test(lower),
      }),
    );
  }

  return out;
}

function parseBasisYear(message: string): string | null {
  const m = message.match(/\b(20\d{2})\s*[\/-]\s*(\d{2})\b/);
  return m ? `${m[1]}-${m[2]}` : null;
}

function inferBasisFromMessage(message: string): string | null {
  if (/2024\s*[\/-]?\s*25|2024-25/i.test(message)) return "2024-25";
  if (/2025\s*[\/-]?\s*26|2025-26/i.test(message)) return "2025-26";
  if (/2026\s*[\/-]?\s*27|2026-27/i.test(message)) return "2026-27";
  return parseBasisYear(message);
}

export function toolBundleForPrompt(tools: ToolResult[]): string {
  if (!tools.length) return "";
  return (
    "DETERMINISTIC TOOL RESULTS (mandatory — do not invent conflicting numbers or prices):\n" +
    tools
      .map(
        (t) =>
          `- [${t.tool_id}] status=${t.status} conditional=${t.conditional}\n  ${t.summary}` +
          (t.clarification ? `\n  Clarification needed: ${t.clarification}` : ""),
      )
      .join("\n")
  );
}
