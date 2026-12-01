/**
 * Fail closed when a production-like / published preview host is misconfigured.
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
  const published = ["1", "true", "yes"].includes(
    String(process.env.SIMBA_PUBLISHED_PREVIEW || "")
      .trim()
      .toLowerCase(),
  );
  const looksCustomerHost =
    /taxsimba\.co\.uk$/.test(host) ||
    String(process.env.SIMBA_PUBLIC_HOST || "")
      .toLowerCase()
      .includes("taxsimba.co.uk");

  if (settings.isProductionLike || looksCustomerHost || published) {
    if (settings.conciergeEnv === "development" && (looksCustomerHost || published)) {
      errors.push(
        "CONCIERGE_ENV=development is not allowed on staging/production/preview or taxsimba.co.uk hosts.",
      );
    }
    if (settings.conciergeForceMockLlm && settings.conciergeEnv === "production") {
      errors.push("CONCIERGE_FORCE_MOCK_LLM must be false on production.");
    }
    if (
      !settings.openaiApiKey.trim() &&
      !settings.conciergeForceMockLlm
    ) {
      errors.push(
        "OPENAI_API_KEY is required on staging/production/preview unless CONCIERGE_FORCE_MOCK_LLM is explicitly enabled for synthetic demos.",
      );
    }
    if (settings.corsOrigins.includes("*")) {
      errors.push("Wildcard CORS is not allowed on staging/production/preview.");
    }
    if (settings.corsOrigins.includes("null")) {
      errors.push("Opaque CORS origin 'null' is not allowed on staging/production/preview.");
    }
    if (
      settings.isProductionLike &&
      settings.corsOrigins.some((o) => /localhost|127\.0\.0\.1/i.test(o)) &&
      !["1", "true"].includes(
        String(process.env.CONCIERGE_ALLOW_DEV_CORS || "").toLowerCase(),
      )
    ) {
      errors.push(
        "Localhost CORS origins are not allowed on externally accessible environments without CONCIERGE_ALLOW_DEV_CORS=true.",
      );
    }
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
      : envEnforce || settings.isProductionLike || published;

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
