/** Safe arithmetic for explicit customer sums — never invents tax. */

import type { ToolResult } from "./types.js";

export function evaluateSimpleSum(
  message: string,
): ToolResult<{ expression: string; result: number }> | null {
  const m = message.match(
    /£?\s*([\d,]+(?:\.\d+)?)\s*(?:\+|plus)\s*£?\s*([\d,]+(?:\.\d+)?)\s*(?:(?:=|equals?)\s*£?\s*([\d,]+(?:\.\d+)?))?/i,
  );
  if (!m) return null;
  const a = Number(String(m[1]).replace(/,/g, ""));
  const b = Number(String(m[2]).replace(/,/g, ""));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const result = Math.round((a + b) * 100) / 100;
  const claimed = m[3] ? Number(String(m[3]).replace(/,/g, "")) : null;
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
