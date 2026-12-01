/** Safe arithmetic for explicit customer sums — never invents tax. */

import type { ToolResult } from "./types.js";

export function evaluateSimpleSum(
  message: string,
): ToolResult<{ expression: string; result: number }> | null {
  const m = message.match(
    /£?\s*([\d,]+(?:\.\d+)?)\s*(k|thousand|grand)?\s*(?:\+|plus)\s*£?\s*([\d,]+(?:\.\d+)?)\s*(k|thousand|grand)?\s*(?:(?:=|equals?)\s*£?\s*([\d,]+(?:\.\d+)?)\s*(k|thousand|grand)?)?/i,
  );
  if (!m) return null;
  const scale = (n: number, suf?: string) => {
    const s = (suf || "").toLowerCase();
    if ((s === "k" || s === "thousand" || s === "grand") && n < 1000) return n * 1000;
    return n;
  };
  const a = scale(Number(String(m[1]).replace(/,/g, "")), m[2]);
  const b = scale(Number(String(m[3]).replace(/,/g, "")), m[4]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const result = Math.round((a + b) * 100) / 100;
  const claimed = m[5]
    ? scale(Number(String(m[5]).replace(/,/g, "")), m[6])
    : null;
  const okClaim = claimed == null || claimed === result;
  return {
    tool_id: "arithmetic_sum",
    status: "ok",
    data: {
      expression: `${a} + ${b}`,
      result,
    },
    summary: okClaim
      ? `£${a.toLocaleString("en-GB")} + £${b.toLocaleString("en-GB")} = £${result.toLocaleString("en-GB")}.`
      : `£${a.toLocaleString("en-GB")} + £${b.toLocaleString("en-GB")} = £${result.toLocaleString("en-GB")} (not £${claimed}).`,
    sources: [],
    assumptions: ["Plain arithmetic only — not a tax calculation"],
    clarification: null,
    conditional: false,
  };
}
