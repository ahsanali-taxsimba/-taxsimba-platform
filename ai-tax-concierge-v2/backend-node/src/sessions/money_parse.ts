/**
 * Natural UK money parsing for conversation memory.
 * Distinguishes monetary amounts from tax-year digits without requiring £.
 */

/** Tax-year token patterns that must never be treated as money. */
const TAX_YEAR_TOKEN =
  /\b20\d{2}\s*[\/-]\s*(?:\d{2}|\d{4})\b|\b20\d{2}\s*\/\s*20\d{2}\b/gi;

/** Mask tax-year spans so digit extractors cannot read 2024 from 2024-25. */
export function maskTaxYears(text: string): string {
  return text.replace(TAX_YEAR_TOKEN, " «TAX_YEAR» ");
}

function scale(n: number, suffix?: string | null): number | null {
  if (!Number.isFinite(n)) return null;
  const s = (suffix || "").toLowerCase();
  if (s === "k" || s === "thousand" || s === "grand") {
    if (n < 1000) n *= 1000;
  }
  return Math.round(n * 100) / 100;
}

type Candidate = { value: number; rank: number };

/**
 * Parse natural money expressions to GBP.
 * Supports: £41,000 | 41,000 | 41000 | 41k | 41 thousand | 45 grand | 41.5k
 * Never treats tax-year digits (2024-25) as money.
 */
export function parseNaturalMoney(text: string): number | null {
  const masked = maskTaxYears(text);
  const candidates: Candidate[] = [];

  const consider = (raw: string, suffix: string | null | undefined, rank: number) => {
    const n = scale(Number(String(raw).replace(/,/g, "")), suffix);
    if (n == null) return;
    // Lone 20xx without money suffix/£ is almost certainly a year fragment.
    if (n >= 2000 && n <= 2099 && rank < 2) return;
    if (n < 1) return;
    candidates.push({ value: n, rank });
  };

  for (const m of masked.matchAll(/£\s*([\d,]+(?:\.\d+)?)\s*(k|thousand|grand)?\b/gi)) {
    consider(m[1], m[2], 3);
  }
  for (const m of masked.matchAll(/\b([\d,]+(?:\.\d+)?)\s*(k|thousand|grand)\b/gi)) {
    consider(m[1], m[2], 2);
  }
  for (const m of masked.matchAll(/\b([\d,]{3,}(?:\.\d+)?)\b/g)) {
    // Plain numbers with at least 3 digits (or grouped thousands) — avoid "2 properties"
    consider(m[1], null, 1);
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => b.rank - a.rank || b.value - a.value);
  return candidates[0]!.value;
}

/**
 * Find money near a keyword. Prefers amounts after the keyword, then closest.
 */
export function parseMoneyNearKeyword(
  text: string,
  keywordRe: RegExp,
): number | null {
  const masked = maskTaxYears(text);
  const re = new RegExp(
    keywordRe.source,
    keywordRe.flags.includes("i") ? "gi" : "g",
  );
  type Hit = { value: number; dist: number; after: boolean; rank: number };
  const hits: Hit[] = [];

  let km: RegExpExecArray | null;
  while ((km = re.exec(masked))) {
    const keyStart = km.index;
    const keyEnd = km.index + km[0].length;
    const start = Math.max(0, keyStart - 40);
    const end = Math.min(masked.length, keyEnd + 48);
    const window = masked.slice(start, end);

    const local: Array<{ value: number; index: number; rank: number }> = [];
    for (const m of window.matchAll(/£\s*([\d,]+(?:\.\d+)?)\s*(k|thousand|grand)?\b/gi)) {
      const v = scale(Number(m[1].replace(/,/g, "")), m[2]);
      if (v != null) local.push({ value: v, index: start + (m.index || 0), rank: 3 });
    }
    for (const m of window.matchAll(/\b([\d,]+(?:\.\d+)?)\s*(k|thousand|grand)\b/gi)) {
      const v = scale(Number(m[1].replace(/,/g, "")), m[2]);
      if (v != null) local.push({ value: v, index: start + (m.index || 0), rank: 2 });
    }
    for (const m of window.matchAll(/\b([\d,]{3,}(?:\.\d+)?)\b/g)) {
      const v = scale(Number(m[1].replace(/,/g, "")), null);
      if (v == null || (v >= 2000 && v <= 2099)) continue;
      local.push({ value: v, index: start + (m.index || 0), rank: 1 });
    }
    for (const L of local) {
      const after = L.index >= keyEnd;
      const dist = after
        ? L.index - keyEnd
        : Math.max(0, keyStart - (L.index + 1));
      hits.push({ value: L.value, dist, after, rank: L.rank });
    }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => {
    if (a.after !== b.after) return a.after ? -1 : 1;
    if (a.rank !== b.rank) return b.rank - a.rank;
    return a.dist - b.dist;
  });
  return hits[0]!.value;
}

/** First plausible money amount in text after masking tax years. */
export function firstMoneyAmount(text: string): number | null {
  return parseNaturalMoney(text);
}
