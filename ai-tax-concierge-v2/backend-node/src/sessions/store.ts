/** In-memory session store with isolation, ownership, and capacity caps. */

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { ConciergeError } from "../core/errors.js";

function mintOwnerTokenLocal(): { token: string; hash: string } {
  const token = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

export type SessionRecord = {
  session_id: string;
  created_at: Date;
  updated_at: Date;
  history: Array<{ role: string; content: string }>;
  journey_state: Record<string, unknown> | null;
  meta: Record<string, unknown>;
  deleted: boolean;
  owner_token_hash?: string | null;
};

function maxSessions(): number {
  const n = Number(process.env.CONCIERGE_MAX_SESSIONS || 5000);
  return Number.isFinite(n) && n > 100 ? n : 5000;
}

export class SessionStore {
  private readonly sessions = new Map<string, SessionRecord>();

  getOrCreate(sessionId?: string | null): SessionRecord {
    const sid = sessionId || randomUUID();
    const existing = this.sessions.get(sid);
    if (existing && !existing.deleted) return existing;
    this.ensureCapacity();
    const rec: SessionRecord = {
      session_id: sid,
      created_at: new Date(),
      updated_at: new Date(),
      history: [],
      journey_state: null,
      meta: {},
      deleted: false,
      owner_token_hash: null,
    };
    this.sessions.set(sid, rec);
    return rec;
  }

  private ensureCapacity(): void {
    const cap = maxSessions();
    if (this.sessions.size < cap) return;
    // Prefer reclaiming deleted / empty idle sessions first.
    for (const [id, rec] of this.sessions) {
      if (rec.deleted || (rec.history.length === 0 && !rec.owner_token_hash)) {
        this.sessions.delete(id);
        if (this.sessions.size < cap) return;
      }
    }
    // Evict oldest updated empty-ish sessions.
    const ranked = [...this.sessions.values()].sort(
      (a, b) => a.updated_at.getTime() - b.updated_at.getTime(),
    );
    for (const rec of ranked) {
      if (rec.history.length === 0) {
        this.sessions.delete(rec.session_id);
        if (this.sessions.size < cap) return;
      }
    }
    if (this.sessions.size >= cap) {
      throw new ConciergeError(
        "SIMBA cannot start more conversations right now. Please try again later.",
        { code: "session_capacity", statusCode: 503 },
      );
    }
  }

  get(sessionId: string): SessionRecord | null {
    const rec = this.sessions.get(sessionId);
    if (!rec || rec.deleted) return null;
    return rec;
  }

  setOwnerTokenHash(sessionId: string, hash: string): void {
    const rec = this.sessions.get(sessionId);
    if (!rec || rec.deleted) return;
    rec.owner_token_hash = hash;
    rec.updated_at = new Date();
  }

  getOwnerTokenHash(sessionId: string): string | null {
    const rec = this.sessions.get(sessionId);
    if (!rec || rec.deleted) return null;
    return rec.owner_token_hash || null;
  }

  /** Rotate ownership after handoff consume — returns plaintext token once. */
  rotateOwnerToken(sessionId: string): string | null {
    const rec = this.sessions.get(sessionId);
    if (!rec || rec.deleted) return null;
    const minted = mintOwnerTokenLocal();
    rec.owner_token_hash = minted.hash;
    rec.updated_at = new Date();
    return minted.token;
  }

  appendTurn(sessionId: string, role: string, content: string): void {
    const rec = this.sessions.get(sessionId);
    if (!rec || rec.deleted) return;
    rec.history.push({ role, content });
    // Keep up to 60 turns (120 messages) for long conversations.
    rec.history = rec.history.slice(-120);
    rec.updated_at = new Date();
  }

  saveJourney(
    sessionId: string,
    journey: Record<string, unknown> | null,
  ): void {
    const rec = this.sessions.get(sessionId);
    if (!rec || rec.deleted) return;
    rec.journey_state = journey;
    rec.updated_at = new Date();
  }

  delete(sessionId: string): boolean {
    const rec = this.sessions.get(sessionId);
    if (!rec) return false;
    rec.deleted = true;
    rec.history = [];
    rec.journey_state = null;
    rec.meta = {};
    rec.owner_token_hash = null;
    rec.updated_at = new Date();
    return true;
  }

  activeCount(): number {
    let n = 0;
    for (const s of this.sessions.values()) {
      if (!s.deleted) n += 1;
    }
    return n;
  }

  /** Test helper */
  clearAllForTests(): void {
    this.sessions.clear();
  }
}

export const sessionStore = new SessionStore();
