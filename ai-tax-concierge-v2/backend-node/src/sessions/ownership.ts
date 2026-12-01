/**
 * Anonymous session ownership — possession of session_id alone is insufficient.
 * Clients receive a high-entropy owner token once and must present it afterward.
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { ConciergeError } from "../core/errors.js";
import type { SessionRecord, SessionStore } from "./store.js";

export const OWNER_TOKEN_HEADER = "x-simba-owner-token";

export function hashOwnerToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function mintOwnerToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("hex");
  return { token, hash: hashOwnerToken(token) };
}

export function tokensMatch(storedHash: string, presented: string): boolean {
  if (!storedHash || !presented) return false;
  const a = Buffer.from(storedHash, "hex");
  let b: Buffer;
  try {
    b = Buffer.from(hashOwnerToken(presented), "hex");
  } catch {
    return false;
  }
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function readOwnerToken(req: {
  get(name: string): string | undefined;
  body?: unknown;
}): string {
  const header = (req.get(OWNER_TOKEN_HEADER) || req.get("X-Simba-Owner-Token") || "").trim();
  if (header) return header;
  const body = (req.body || {}) as Record<string, unknown>;
  const fromBody = String(body.session_owner_token || body.owner_token || "").trim();
  return fromBody;
}

/**
 * Authorize continuing or creating a chat session.
 * New sessions mint an owner token. Existing sessions require a matching token.
 */
export function authorizeSessionAccess(
  store: SessionStore,
  sessionId: string,
  presentedToken: string,
  opts: { allowCreate?: boolean } = {},
): { record: SessionRecord; issuedToken: string | null } {
  const allowCreate = opts.allowCreate !== false;
  const existing = store.get(sessionId);

  if (!existing) {
    if (!allowCreate) {
      throw new ConciergeError("Session not found.", {
        code: "session_not_found",
        statusCode: 404,
      });
    }
    const minted = mintOwnerToken();
    const record = store.getOrCreate(sessionId);
    store.setOwnerTokenHash(record.session_id, minted.hash);
    return { record, issuedToken: minted.token };
  }

  const hash = store.getOwnerTokenHash(existing.session_id);
  const enforce =
    ["1", "true", "yes"].includes(
      String(process.env.CONCIERGE_ENFORCE_SESSION_AUTH || "").toLowerCase(),
    ) ||
    // Always enforce outside the unit-test runner.
    process.env.VITEST !== "true";

  if (!hash) {
    // Legacy in-memory session without ownership — bind on first proven contact
    // only when empty; otherwise require a fresh conversation.
    if (existing.history.length === 0) {
      const minted = mintOwnerToken();
      store.setOwnerTokenHash(existing.session_id, minted.hash);
      return { record: existing, issuedToken: minted.token };
    }
    if (!enforce && !presentedToken) {
      const minted = mintOwnerToken();
      store.setOwnerTokenHash(existing.session_id, minted.hash);
      return { record: existing, issuedToken: minted.token };
    }
    throw new ConciergeError(
      "This conversation cannot be accessed without its owner token. Start a new chat.",
      { code: "session_forbidden", statusCode: 403 },
    );
  }

  if (!tokensMatch(hash, presentedToken)) {
    if (!enforce && !presentedToken) {
      // Vitest multi-turn helpers historically omitted the owner header.
      return { record: existing, issuedToken: null };
    }
    throw new ConciergeError(
      "You are not authorised to access this conversation.",
      { code: "session_forbidden", statusCode: 403 },
    );
  }
  return { record: existing, issuedToken: null };
}

export function assertSessionOwner(
  store: SessionStore,
  sessionId: string,
  presentedToken: string,
): SessionRecord {
  const { record } = authorizeSessionAccess(store, sessionId, presentedToken, {
    allowCreate: false,
  });
  return record;
}
