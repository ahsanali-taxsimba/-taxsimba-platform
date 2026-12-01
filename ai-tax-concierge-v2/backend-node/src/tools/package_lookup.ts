/** Verified TaxSimba package catalogue lookup tool. */

import { allPackagesFlat, formatPackageLine } from "../catalog/service.js";
import { selectPackagesForMessage } from "../ai/package_selection.js";
import type { ToolResult } from "./types.js";

function verifiedDestination(pkg: Record<string, unknown>): string | null {
  const route = String(pkg.registration_route_id || "");
  if (route === "sa_packages") return "https://www.taxsimba.co.uk/self-assessment";
  if (route === "mtd_packages") return "https://www.taxsimba.co.uk/making-tax-digital";
  if (route === "register") return "https://www.taxsimba.co.uk/register";
  if (String(pkg.family) === "consultation" || String(pkg.code).startsWith("ACCOUNTANT_CONSULT_")) {
    return null; // booking URLs only when consultation booking is live
  }
  return null;
}

function publicPackageSlice(code: string): Record<string, unknown> | null {
  const pkg = allPackagesFlat()[code];
  if (!pkg) return null;
  const statuses = pkg.inclusion_item_statuses as Record<string, string> | undefined;
  const rawInclusions = Array.isArray(pkg.inclusions)
    ? pkg.inclusions.map(String)
    : [];
  let inclusions: string[] | null = null;
  if (pkg.customer_facing_inclusions) {
    inclusions = rawInclusions;
  } else if (statuses) {
    const approved = rawInclusions.filter((line) => {
      const st = String(statuses[line] || "").toLowerCase();
      return st === "approved" || st.startsWith("approved_");
    });
    inclusions = approved.length ? approved : null;
  }
  return {
    code: String(pkg.code),
    name: String(pkg.name),
    price_gbp: pkg.price_gbp,
    billing: String(pkg.billing || ""),
    vat_note: String(pkg.vat_note || ""),
    family: String(pkg.family || ""),
    checkout_url: verifiedDestination(pkg),
    inclusions,
    description: String(pkg.description || ""),
  };
}

export function lookupTaxsimbaPackages(args: {
  circumstance: string;
  prefer_family?: "self_assessment" | "mtd" | "consultation" | "any";
  declined_packages?: boolean;
}): ToolResult<{
  packages: Array<Record<string, unknown>>;
  blocked: boolean;
  block_reason: string | null;
}> {
  if (args.declined_packages) {
    return {
      tool_id: "taxsimba_package_lookup",
      status: "ok",
      data: { packages: [], blocked: true, block_reason: "customer_declined" },
      summary:
        "Customer declined package recommendations — no catalogue cards should be shown.",
      sources: [],
      assumptions: [],
      clarification: null,
      conditional: false,
    };
  }

  const circumstance = String(args.circumstance || "").trim();
  if (!circumstance) {
    return {
      tool_id: "taxsimba_package_lookup",
      status: "needs_clarification",
      data: { packages: [], blocked: true, block_reason: "missing_circumstance" },
      summary: "Package lookup needs a customer circumstance summary.",
      sources: [],
      assumptions: [],
      clarification:
        "What is the customer’s main tax situation (Self Assessment, MTD, consultation)?",
      conditional: true,
    };
  }

  let codes = selectPackagesForMessage(circumstance);
  const prefer = args.prefer_family || "any";
  if (prefer !== "any") {
    codes = codes.filter((c) => {
      const p = allPackagesFlat()[c];
      return p && String(p.family) === prefer;
    });
  }

  const packages = codes
    .map((c) => publicPackageSlice(c))
    .filter((p): p is Record<string, unknown> => Boolean(p));

  if (!packages.length) {
    return {
      tool_id: "taxsimba_package_lookup",
      status: "unavailable",
      data: {
        packages: [],
        blocked: true,
        block_reason: "catalogue_match_unavailable",
      },
      summary:
        "No verified TaxSimba package match is available for that circumstance. Do not invent a package, price or checkout URL.",
      sources: [],
      assumptions: [],
      clarification: null,
      conditional: true,
    };
  }

  const lines = packages.map((p) => {
    const flat = allPackagesFlat()[String(p.code)];
    return flat ? formatPackageLine(flat) : String(p.name);
  });

  return {
    tool_id: "taxsimba_package_lookup",
    status: "ok",
    data: { packages, blocked: false, block_reason: null },
    summary: `Verified TaxSimba package match(es): ${lines.join("; ")}. Use only these names, prices, VAT notes and destinations.`,
    sources: [],
    assumptions: ["Catalogue baseline packages.json / live overlay only"],
    clarification: null,
    conditional: false,
  };
}
