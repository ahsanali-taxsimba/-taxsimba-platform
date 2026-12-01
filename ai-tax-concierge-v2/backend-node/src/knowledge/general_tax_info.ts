/**
 * General UK tax information answers (not personalised calculations or eligibility).
 * Prefer these over SA/MTD eligibility probes when the customer asks how rules work.
 */

import {
  DIVIDEND_ALLOWANCE_GBP,
  DIVIDEND_SOURCE,
  LANDLORD_REPAIRS_VS_IMPROVEMENTS,
  MTD_BANDS_FACT,
  MTD_QI_COMBINES,
  MTD_QUARTERLY_NOT_RETURN,
  SA_DEADLINES_ONLINE,
  SA_SOLE_TRADER_MORE_THAN_1000,
  TRADING_ALLOWANCE,
  VAT_THRESHOLD,
} from "./uk_tax_facts.js";
import { MTD_BANDS, MTD_SOURCE_URL } from "./mtd_eligibility.js";

export type GeneralTaxInfoResult = {
  handled: boolean;
  customer_reply: string;
  confidence: "high" | "medium" | "low";
  topic: string;
};

/** Personalised obligation / eligibility cues — general info must yield. */
export function looksLikePersonalisedAssessment(message: string): boolean {
  const m = (message || "").toLowerCase();
  if (
    /\b(do i (need|have to|still need)|am i (required|in|eligible|fine)|should i (register|file)|apply to me|for me\b|my (income|rent|turnover|profit|salary)|i (earn|made|got|have)\b.{0,40}(£|\d)|mtd\?|sa\?)\b/i.test(
      m,
    )
  ) {
    // Still allow pure “tell me the dates” even if “no packages please” appears.
    if (
      /(start dates?|thresholds?|phases?|what are the|tell me (the |about )?(mtd|making tax digital))/i.test(
        m,
      ) &&
      !/(£\s*[\d,]|\b\d{2,3}\s*k\b|my (income|rent|turnover)|i (earn|made))/i.test(m)
    ) {
      return false;
    }
    return true;
  }
  return false;
}

function mtdBandsReply(): string {
  const lines = MTD_BANDS.map(
    (b) =>
      `• more than £${b.threshold_gbp.toLocaleString("en-GB")} qualifying income in ${b.basis_tax_year} → from ${b.commencement}`,
  );
  return (
    "Making Tax Digital for Income Tax is being introduced in phases using qualifying income " +
    "(self-employment and property turnover before expenses — not PAYE salary):\n" +
    lines.join("\n") +
    "\n\nHMRC’s thresholds use exclusive “more than” wording, so exact £50,000 / £30,000 / £20,000 on the matching basis year does not by itself bring you in under that band. " +
    "If you want a personalised start date, tell me your qualifying income and the tax year it relates to.\n\n" +
    `Official guidance: ${MTD_SOURCE_URL}`
  );
}

/**
 * Answer general tax-information questions with verified HMRC/GOV.UK facts.
 * Returns null when the turn needs personalised calculation or eligibility routing.
 */
export function answerGeneralTaxInfo(message: string): GeneralTaxInfoResult | null {
  const lower = (message || "").toLowerCase().trim();
  if (!lower) return null;
  if (looksLikePersonalisedAssessment(lower) && !isPureGeneralMtdOverview(lower)) {
    return null;
  }

  // --- MTD phased introduction / thresholds / QI definition ---
  if (isPureGeneralMtdOverview(lower) || isMtdQiDefinitionAsk(lower)) {
    if (isMtdQiDefinitionAsk(lower) && !isPureGeneralMtdOverview(lower)) {
      return {
        handled: true,
        topic: "mtd_qi",
        confidence: "high",
        customer_reply:
          `${MTD_QI_COMBINES.claim} ` +
          "If you share your self-employment and/or property gross figures for a tax year, I can map them to the published start dates.\n\n" +
          `Official guidance: ${MTD_QI_COMBINES.url}`,
      };
    }
    return {
      handled: true,
      topic: "mtd_phases",
      confidence: "high",
      customer_reply: mtdBandsReply(),
    };
  }

  if (
    /(quarterly updates?).{0,40}(tax return|return)|difference between quarterly|do quarterly updates? replace/i.test(
      lower,
    )
  ) {
    return {
      handled: true,
      topic: "mtd_quarterly",
      confidence: "high",
      customer_reply:
        `${MTD_QUARTERLY_NOT_RETURN.claim} ` +
        `Official guidance: ${MTD_QUARTERLY_NOT_RETURN.url}`,
    };
  }

  // --- Property repairs / allowable expenses / capital improvements ---
  if (
    /\b(repair|repairs|maintenance|redecorat|allowable expense|capital (improvement|expenditure)|improvements?)\b/i.test(
      lower,
    ) &&
    /\b(property|rental|landlord|rent(al)? income|deduct|allowable|expense|capital)\b/i.test(
      lower,
    )
  ) {
    return {
      handled: true,
      topic: "property_repairs",
      confidence: "high",
      customer_reply:
        "For UK property rental income, allowable expenses usually include maintenance and repairs that restore the property toward its original condition " +
        "(for example fixing a leak, replacing a broken boiler like-for-like, or redecorating between tenants). " +
        "Capital improvements and enhancements — work that adds something new or upgrades the property beyond its original condition " +
        "(for example an extension or a higher-specification kitchen) — are generally not deductible against rental income " +
        "(keep records; they may matter later for Capital Gains Tax). " +
        "Borderline cases can be fact-specific — check GOV.UK and consider an accountant for unusual works.\n\n" +
        `Official guidance: ${LANDLORD_REPAIRS_VS_IMPROVEMENTS.url}`,
    };
  }

  // --- Trading allowance ---
  if (
    /trading allowance|£\s*1,?000 (trading|allowance)|tax[- ]free allowance.{0,20}(trading|property)/i.test(
      lower,
    ) ||
    (/allowance/i.test(lower) && /trading|casual sales|side hustle/i.test(lower) && /what|explain|tell|how/i.test(lower))
  ) {
    return {
      handled: true,
      topic: "trading_allowance",
      confidence: "high",
      customer_reply: `${TRADING_ALLOWANCE.claim}\n\nOfficial guidance: ${TRADING_ALLOWANCE.url}`,
    };
  }

  // --- Dividend allowance ---
  if (/dividend allowance|tax on dividends?/i.test(lower) && !/do i need|must i|for me/i.test(lower)) {
    return {
      handled: true,
      topic: "dividend_allowance",
      confidence: "high",
      customer_reply:
        `The UK dividend allowance is £${DIVIDEND_ALLOWANCE_GBP} each year (current GOV.UK). ` +
        "You only pay dividend tax on dividends above that allowance (and after any unused Personal Allowance). " +
        "Whether you must send a Self Assessment return depends on your total income and other circumstances.\n\n" +
        `Official guidance: ${DIVIDEND_SOURCE.url}`,
    };
  }

  // --- VAT threshold (general) ---
  if (
    /\bvat\b/i.test(lower) &&
    /(threshold|register|registration)/i.test(lower) &&
    !/(my turnover|i (earn|made)|£\s*[\d,]{2,}|do i need to register for vat)/i.test(lower)
  ) {
    return {
      handled: true,
      topic: "vat_threshold",
      confidence: "high",
      customer_reply:
        `${VAT_THRESHOLD.claim} ` +
        "That test is normally on a rolling 12-month basis, and there is also a forward-looking test if you expect to exceed the threshold in the next 30 days.\n\n" +
        `Official guidance: ${VAT_THRESHOLD.url}`,
    };
  }

  // --- SA who-must / sole trader £1,000 (general education) ---
  if (
    /(who must|when (do|does) (people|someone)|sole traders? usually).{0,40}(self assessment|tax return)/i.test(
      lower,
    ) ||
    (/self assessment/i.test(lower) && /more than £?\s*1,?000|trading allowance/i.test(lower) && /explain|what|tell|rule/i.test(lower))
  ) {
    return {
      handled: true,
      topic: "sa_who_must",
      confidence: "high",
      customer_reply:
        `${SA_SOLE_TRADER_MORE_THAN_1000.claim} ` +
        "Other situations can also require a return — check GOV.UK for your circumstances.\n\n" +
        `Official guidance: ${SA_SOLE_TRADER_MORE_THAN_1000.url}`,
    };
  }

  // --- Filing vs payment deadlines ---
  if (
    /difference between (filing|payment)|filing.{0,20}payment deadline|payment.{0,20}filing deadline/i.test(
      lower,
    ) ||
    (/self assessment/i.test(lower) && /deadline/i.test(lower) && /(what|when|explain|tell)/i.test(lower) && !/my|do i/i.test(lower))
  ) {
    return {
      handled: true,
      topic: "sa_deadlines",
      confidence: "high",
      customer_reply:
        "The filing deadline is when HMRC must receive your Self Assessment tax return; the payment deadline is when any tax you owe must be paid. " +
        `${SA_DEADLINES_ONLINE.claim}\n\nOfficial guidance: ${SA_DEADLINES_ONLINE.url}`,
    };
  }

  // --- Personal Allowance (general) ---
  if (
    /personal allowance/i.test(lower) &&
    /(what|how much|explain|tell|2025|2026)/i.test(lower) &&
    !/\b(my income|on £|calculate|income tax on)\b/i.test(lower)
  ) {
    return {
      handled: true,
      topic: "personal_allowance",
      confidence: "high",
      customer_reply:
        "For recent UK tax years the standard Personal Allowance is £12,570 (confirm the year on GOV.UK if your circumstances include tapering above higher incomes). " +
        "It reduces taxable income before Income Tax rates apply.\n\n" +
        "Official guidance: https://www.gov.uk/income-tax-rates",
    };
  }

  // --- Crypto: buy vs dispose (general) ---
  if (
    /\b(crypto|bitcoin|ethereum|cryptoassets?)\b/i.test(lower) &&
    /(buy|sell|dispos|cgt|capital gains)/i.test(lower) &&
    !/(i (sold|bought|disposed)|my (gain|crypto)|£\s*[\d,])/i.test(lower)
  ) {
    return {
      handled: true,
      topic: "crypto_general",
      confidence: "high",
      customer_reply:
        "Buying crypto alone is not normally listed as a taxable disposal. Tax more often arises when you dispose of cryptoassets " +
        "(sell, exchange, pay for goods/services, or certain gifts — with exceptions). Frequent trading can be Income Tax instead of Capital Gains Tax.\n\n" +
        "Official guidance: https://www.gov.uk/guidance/check-if-you-need-to-pay-tax-when-you-sell-cryptoassets",
    };
  }

  return null;
}

function isPureGeneralMtdOverview(lower: string): boolean {
  if (!/(mtd|making tax digital)/i.test(lower)) return false;
  // Personal figure + year → personalised eligibility, not overview.
  if (
    /(£\s*[\d,]|\b\d{2,3}\s*k\b)/.test(lower) &&
    /(2024|2025|2026|my |i (earn|made|have)|do i|am i)/i.test(lower)
  ) {
    return false;
  }
  return (
    /(start dates?|introduction dates?|phases?|thresholds?|bands?|when does (mtd|making tax digital|it) start|tell me .{0,48}(mtd|making tax digital)|what (are|is) (the )?(mtd|making tax digital).{0,24}(date|threshold|band|phase))/i.test(
      lower,
    ) ||
    (/tell me (mtd|making tax digital)/i.test(lower) &&
      /(date|threshold|phase|band|start)/i.test(lower))
  );
}

function isMtdQiDefinitionAsk(lower: string): boolean {
  return (
    /(what (is|counts as) qualifying income|what (is|does) qi\b|qualifying income (mean|definition|include)|does paye count (for|toward).{0,12}(mtd|qi|qualifying))/i.test(
      lower,
    )
  );
}

/** Expose bands claim for prompts / tests. */
export const GENERAL_MTD_BANDS_FACT = MTD_BANDS_FACT;
