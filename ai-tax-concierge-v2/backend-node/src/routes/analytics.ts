import { Router } from "express";
import type { AppLocals } from "../appTypes.js";
import { AnalyticsTrackSchema } from "../models/schemas.js";
import { requireOpsToken } from "../ops/auth.js";
import {
  analyticsIpLimiter,
  analyticsGlobalLimiter,
  publicApiLimiter,
} from "../security/ratelimit.js";
import { zodValidate } from "./validate.js";

const ALLOWED = new Set([
  "launcher_open",
  "conversation_started",
  "panel_view",
  "topic_click",
  "journey_start",
  "package_click",
  "calculator_click",
  "consultation_click",
  "route_click",
  "registration_click",
  "satisfaction_yes",
  "satisfaction_no",
  "session_deleted",
  "session_handoff_created",
  "session_handoff_consumed",
  "lead_captured",
]);

export function analyticsRouter(): Router {
  const router = Router();

  // Aggregates are ops-only — not a public dump of engagement memory.
  router.get("/analytics/summary", requireOpsToken, (req, res) => {
    const { analytics } = req.app.locals as AppLocals;
    res.json(analytics.summary());
  });

  router.post(
    "/analytics/track",
    zodValidate(AnalyticsTrackSchema),
    (req, res, next) => {
      try {
        publicApiLimiter.check(req.ip || "unknown");
        analyticsIpLimiter.check(req.ip || "unknown");
        analyticsGlobalLimiter.check("analytics-global");
        const body = req.body as {
          session_id: string;
          event: string;
          meta: Record<string, unknown>;
        };
        if (!ALLOWED.has(body.event)) {
          res.json({ accepted: false, reason: "event_not_allowed" });
          return;
        }
        const safeMeta: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(body.meta || {})) {
          if (["code", "id", "path", "label", "panel", "journey"].includes(k)) {
            if (typeof v === "string") safeMeta[k] = v.slice(0, 120);
            else if (typeof v === "number" || typeof v === "boolean") {
              safeMeta[k] = v;
            }
          }
        }
        const { analytics } = req.app.locals as AppLocals;
        analytics.record(body.event, body.session_id, safeMeta);
        res.json({
          accepted: true,
          note: "Engagement event recorded — not a verified registration, purchase or booking",
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
