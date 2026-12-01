import { Router } from "express";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { AppLocals } from "../appTypes.js";
import { VERSION, releaseIdentity } from "../version.js";
import { taxYearLabel } from "../knowledge/tax_year.js";
import { runtimePaths } from "../ops/runtime_paths.js";
import { opsTokenConfigured } from "../ops/auth.js";
import { WIDGET_DIR } from "../paths.js";

function widgetEtag(rel: string): string | null {
  try {
    const full = path.join(WIDGET_DIR, rel);
    if (!existsSync(full)) return null;
    const buf = readFileSync(full);
    return createHash("sha256").update(buf).digest("hex").slice(0, 16);
  } catch {
    return null;
  }
}

export function healthRouter(): Router {
  const router = Router();

  router.get("/health", (req, res) => {
    const { settings } = req.app.locals as AppLocals;
    const mode = settings.useMockLlm ? "mock" : "openai";
    const identity = releaseIdentity();
    res.json({
      status: "ok",
      version: VERSION,
      phase: 3,
      product: "SIMBA",
      subtitle: "Your Digital Tax Assistant",
      llm_mode: mode,
      current_tax_year: taxYearLabel(),
      mock_notice: mode === "mock" ? "MOCK MODE — not live OpenAI." : null,
      release: identity,
      env: settings.conciergeEnv,
      widget: {
        embed_js: widgetEtag("embed.js"),
        chat_panel_js: widgetEtag("js/chat-panel.js"),
        concierge_js: widgetEtag("js/concierge.js"),
      },
      dynamic_systems: {
        hmrc_monitor_enabled:
          String(process.env.CONCIERGE_HMRC_MONITOR_ENABLED || "")
            .trim()
            .toLowerCase() === "true",
        catalogue_sync_enabled:
          String(process.env.CONCIERGE_CATALOGUE_SYNC_ENABLED || "")
            .trim()
            .toLowerCase() === "true",
        catalogue_live_overlay: existsSync(runtimePaths.catalogLive()),
        ops_token_configured: opsTokenConfigured(),
      },
    });
  });

  router.get("/config", (req, res) => {
    const { settings } = req.app.locals as AppLocals;
    res.json(settings.safePublicConfig());
  });

  return router;
}
