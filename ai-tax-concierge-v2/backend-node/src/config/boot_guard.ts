/**
 * Fail closed when a production-like host is misconfigured.
 * Does not run in unit tests unless CONCIERGE_ENFORCE_BOOT_GUARD=true.
 */

import type { Settings } from "./settings.js";

export type BootGuardResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
};

export function validateProductionLikeBoot(
  settings: Settings,
  opts: { hostname?: string | null; enforce?: boolean } = {},
): BootGuardResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const host = (opts.hostname || process.env.HOSTNAME || "").toLowerCase();
  const looksCustomerHost =
    /taxsimba\.co\.uk$/.test(host) ||
    String(process.env.SIMBA_PUBLIC_HOST || "")
      .toLowerCase()
      .includes("taxsimba.co.uk");

  if (settings.isProductionLike || looksCustomerHost) {
    if (settings.conciergeEnv === "development") {
      errors.push(
        "CONCIERGE_ENV=development is not allowed on staging/production or taxsimba.co.uk hosts.",
      );
    }
    if (settings.conciergeForceMockLlm) {
      errors.push(
        "CONCIERGE_FORCE_MOCK_LLM must be false on staging/production.",
      );
    }
    if (!settings.openaiApiKey.trim()) {
      errors.push("OPENAI_API_KEY is required on staging/production.");
    }
    if (settings.corsOrigins.includes("*")) {
      errors.push("Wildcard CORS is not allowed on staging/production.");
    }
  } else if (settings.conciergeEnv === "development" && looksCustomerHost) {
    errors.push("Customer host detected with development env.");
  }

  if (
    settings.isProductionLike &&
    (!process.env.SIMBA_GIT_SHA && !process.env.GIT_SHA && !process.env.COMMIT_SHA)
  ) {
    warnings.push(
      "No SIMBA_GIT_SHA/GIT_SHA/COMMIT_SHA set — release identity will be unknown.",
    );
  }

  const envEnforce =
    String(process.env.CONCIERGE_ENFORCE_BOOT_GUARD || "")
      .trim()
      .toLowerCase() === "true";
  const enforce =
    opts.enforce !== undefined
      ? opts.enforce
      : envEnforce || settings.isProductionLike;

  return {
    ok: enforce ? errors.length === 0 : true,
    errors,
    warnings,
  };
}

export function assertBootOrThrow(settings: Settings): void {
  const result = validateProductionLikeBoot(settings);
  for (const w of result.warnings) {
    console.warn(`[SIMBA boot] ${w}`);
  }
  if (!result.ok) {
    const msg = result.errors.join(" ");
    throw new Error(`SIMBA boot guard failed: ${msg}`);
  }
}
