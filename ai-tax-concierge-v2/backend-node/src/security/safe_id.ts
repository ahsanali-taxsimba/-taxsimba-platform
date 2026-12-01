/**
 * Strict identifier validation + directory containment for filesystem ops.
 */

import path from "node:path";
import { ConciergeError } from "../core/errors.js";

/** Safe quarantine / overlay IDs: UUID or short alphanumeric slug only. */
const SAFE_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;

export function assertSafeId(id: string, label = "id"): string {
  const raw = String(id || "").trim();
  if (!SAFE_ID.test(raw)) {
    throw new ConciergeError(`Invalid ${label}.`, {
      code: "invalid_id",
      statusCode: 400,
    });
  }
  if (raw.includes("..") || raw.includes("/") || raw.includes("\\") || raw.includes("\0")) {
    throw new ConciergeError(`Invalid ${label}.`, {
      code: "invalid_id",
      statusCode: 400,
    });
  }
  return raw;
}

/**
 * Join baseDir + `${id}.json` and ensure the resolved path stays inside baseDir.
 */
export function containedJsonPath(baseDir: string, id: string): string {
  const safe = assertSafeId(id);
  const root = path.resolve(baseDir);
  const full = path.resolve(root, `${safe}.json`);
  const rel = path.relative(root, full);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new ConciergeError("Invalid path.", {
      code: "path_traversal",
      statusCode: 400,
    });
  }
  return full;
}
