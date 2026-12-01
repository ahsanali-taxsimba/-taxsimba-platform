/** Ops-route auth — staging/admin token only; never expose in bootstrap. */

import { timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

export function opsTokenConfigured(): boolean {
  return Boolean(process.env.CONCIERGE_OPS_TOKEN?.trim());
}

function tokensEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) {
    // Constant-time-ish reject for length mismatch (compare against self).
    timingSafeEqual(ba, ba);
    return false;
  }
  return timingSafeEqual(ba, bb);
}

export function requireOpsToken(req: Request, res: Response, next: NextFunction): void {
  const expected = process.env.CONCIERGE_OPS_TOKEN?.trim();
  if (!expected) {
    res.status(503).json({
      error: {
        code: "ops_token_not_configured",
        message:
          "CONCIERGE_OPS_TOKEN is not set. Dynamic ops endpoints are disabled until configured in staging secrets.",
        details: {},
      },
    });
    return;
  }
  // Header only — never accept ops tokens via query string (leak risk in logs/URLs).
  const provided = String(req.header("x-concierge-ops-token") || "").trim();
  if (!provided || !tokensEqual(provided, expected)) {
    res.status(401).json({
      error: {
        code: "unauthorized",
        message: "Invalid or missing ops token",
        details: {},
      },
    });
    return;
  }
  next();
}
