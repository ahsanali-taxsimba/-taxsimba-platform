/**
 * Authoritative conversation facts for SIMBA — newest corrections win.
 */

import {
  firstMoneyAmount,
  parseMoneyNearKeyword,
  parseNaturalMoney,
} from "./money_parse.js";

export type ConversationFacts = {
  occupation?: string | null;
  income_sources: string[];
  paye_salary_gbp?: number | null;
  trading_turnover_gbp?: number | null;
  trading_profit_gbp?: number | null;
  property_gross_gbp?: number | null;
  expenses_gbp?: number | null;
  tax_year?: string | null;
  nation?: string | null;
  declined_packages: boolean;
  package_preference?: string | null;
  notes: string[];
  updated_at: string;
};

export function emptyFacts(): ConversationFacts {
  return {
    income_sources: [],
    declined_packages: false,
    notes: [],
    updated_at: new Date().toISOString(),
  };
}

function parseTaxYear(text: string): string | null {
  const m = text.match(/\b(20\d{2})\s*[\/-]\s*(\d{2}|\d{4})\b/);
  if (!m) return null;
  const start = Number(m[1]);
  let end = m[2];
  if (end.length === 4) end = end.slice(2);
  if (Number(end) !== (start + 1) % 100) return null;
  return `${start}-${end.padStart(2, "0")}`;
}

/** Merge a user utterance into facts; later turns overwrite conflicting fields. */
export function updateFactsFromUtterance(
  prev: ConversationFacts,
  utterance: string,
): ConversationFacts {
  const lower = utterance.toLowerCase();
  const next: ConversationFacts = {
    ...prev,
    income_sources: [...prev.income_sources],
    notes: [...prev.notes],
    updated_at: new Date().toISOString(),
  };

  const year = parseTaxYear(utterance);
  if (year) next.tax_year = year;

  if (/\b(not|wasn't|was not|isn't|is not)\s+20\d{2}/i.test(utterance) && year) {
    next.tax_year = year;
  }

  if (/\b(roofer|plumber|driver|landlord|freelancer|consultant|designer|developer)\b/i.test(utterance)) {
    const occ = utterance.match(
      /\b(roofer|plumber|driver|landlord|freelancer|consultant|designer|developer)\b/i,
    );
    if (occ) next.occupation = occ[1]!.toLowerCase();
  }

  if (/\bpaye\b|\bemployment\b|\bsalary\b|\bmain job\b/i.test(lower)) {
    if (!next.income_sources.includes("paye")) next.income_sources.push("paye");
    const amt =
      parseMoneyNearKeyword(utterance, /\b(paye|salary|employment|main job)\b/i) ??
      (/paye|salary|main job/i.test(lower) ? firstMoneyAmount(utterance) : null);
    if (amt != null) next.paye_salary_gbp = amt;
  }

  if (/\bside\b|\bself[- ]?employ|trading|sole trader|turnover|freelance|uber|cis\b/i.test(lower)) {
    if (!next.income_sources.includes("self_employment")) {
      next.income_sources.push("self_employment");
    }
    const amt =
      parseMoneyNearKeyword(
        utterance,
        /\b(side|turnover|trading|self[- ]?employ(?:ed|ment)?|freelance|sole trader)\b/i,
      ) ?? null;
    if (amt != null) next.trading_turnover_gbp = amt;
  }

  if (/\bprofit\b/i.test(lower)) {
    const amt = parseMoneyNearKeyword(utterance, /\bprofit\b/i);
    if (amt != null) next.trading_profit_gbp = amt;
  }

  if (/\b(property|rental|landlord|rent)\b/i.test(lower)) {
    if (!next.income_sources.includes("property")) next.income_sources.push("property");
    const amt = parseMoneyNearKeyword(
      utterance,
      /\b(rent|rental|property|landlord)\b/i,
    );
    if (amt != null) next.property_gross_gbp = amt;
  }

  // Explicit monetary correction without repeating the income label.
  if (
    /\b(instead|correction|correct that|actually|i meant|sorry|not\b.*\b(was|were)|change (that|it) to)\b/i.test(
      lower,
    )
  ) {
    const corr = parseNaturalMoney(utterance);
    if (corr != null && corr >= 100) {
      if (next.income_sources.includes("property") || /\b(property|rental|rent|landlord)\b/i.test(lower)) {
        next.property_gross_gbp = corr;
      } else if (
        next.income_sources.includes("self_employment") ||
        /\b(profit|turnover|trading|self[- ]employ|uber|cis)\b/i.test(lower)
      ) {
        if (/\bprofit\b/i.test(lower)) next.trading_profit_gbp = corr;
        else next.trading_turnover_gbp = corr;
      } else if (next.income_sources.includes("paye") || /\bpaye|salary\b/i.test(lower)) {
        next.paye_salary_gbp = corr;
      } else if (next.property_gross_gbp != null) {
        next.property_gross_gbp = corr;
      } else if (next.trading_profit_gbp != null) {
        next.trading_profit_gbp = corr;
      } else if (next.trading_turnover_gbp != null) {
        next.trading_turnover_gbp = corr;
      }
    }
  }

  if (
    /\b(don't|do not|dont)\s+(want|need).*(package|recommend|sales)|no\s+packages|not\s+packages|stop\s+recommend|information only|do not recommend/i.test(
      lower,
    )
  ) {
    next.declined_packages = true;
  }

  if (/\b(england|scotland|wales|northern ireland)\b/i.test(utterance)) {
    const n = utterance.match(/\b(england|scotland|wales|northern ireland)\b/i);
    if (n) next.nation = n[1]!.toLowerCase().replace(/\s+/g, "_");
  }

  return next;
}

export function factsToPromptBlock(facts: ConversationFacts): string {
  const lines: string[] = ["Authoritative conversation state (corrections already applied):"];
  if (facts.occupation) lines.push(`- Occupation: ${facts.occupation}`);
  if (facts.tax_year) lines.push(`- Tax year: ${facts.tax_year}`);
  if (facts.nation) lines.push(`- Nation: ${facts.nation}`);
  if (facts.income_sources.length) {
    lines.push(`- Income sources: ${facts.income_sources.join(", ")}`);
  }
  if (facts.paye_salary_gbp != null) {
    lines.push(`- PAYE salary: £${facts.paye_salary_gbp}`);
  }
  if (facts.trading_turnover_gbp != null) {
    lines.push(`- Trading turnover (gross): £${facts.trading_turnover_gbp}`);
  }
  if (facts.trading_profit_gbp != null) {
    lines.push(`- Trading profit: £${facts.trading_profit_gbp}`);
  }
  if (facts.property_gross_gbp != null) {
    lines.push(`- Property gross: £${facts.property_gross_gbp}`);
  }
  if (facts.declined_packages) {
    lines.push("- Customer declined package recommendations");
  }
  if (lines.length === 1) {
    lines.push("- No structured facts established yet");
  }
  lines.push(
    "Do not re-ask facts already listed unless the customer contradicts them or genuine ambiguity remains.",
  );
  return lines.join("\n");
}
