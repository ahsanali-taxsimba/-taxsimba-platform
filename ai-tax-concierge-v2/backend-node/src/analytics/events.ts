/** Privacy-aware analytics recorder with bounded in-memory retention. */

export type AnalyticsEvent = {
  event: string;
  session_id: string;
  payload: Record<string, unknown>;
  created_at: Date;
};

function maxEvents(): number {
  const n = Number(process.env.CONCIERGE_ANALYTICS_MAX_EVENTS || 2000);
  return Number.isFinite(n) && n >= 100 ? Math.floor(n) : 2000;
}

function retentionMs(): number {
  const mins = Number(process.env.CONCIERGE_ANALYTICS_RETENTION_MINUTES || 180);
  const m = Number.isFinite(mins) && mins >= 5 ? mins : 180;
  return m * 60 * 1000;
}

function sanitizeValue(v: unknown, depth = 0): unknown {
  if (depth > 3) return undefined;
  if (v === null) return null;
  if (typeof v === "string") return v.slice(0, 500);
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (Array.isArray(v)) {
    return v
      .slice(0, 40)
      .map((item) => sanitizeValue(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  if (typeof v === "object") {
    const out: Record<string, unknown> = {};
    let n = 0;
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof k !== "string" || k.length > 40) continue;
      const cleaned = sanitizeValue(val, depth + 1);
      if (cleaned !== undefined) {
        out[k] = cleaned;
        n += 1;
        if (n >= 24) break;
      }
    }
    return out;
  }
  return undefined;
}

export class AnalyticsRecorder {
  private events: AnalyticsEvent[] = [];

  private prune(now = Date.now()): void {
    const cutoff = now - retentionMs();
    this.events = this.events.filter((e) => e.created_at.getTime() >= cutoff);
    const cap = maxEvents();
    if (this.events.length > cap) {
      this.events = this.events.slice(this.events.length - cap);
    }
  }

  record(
    event: string,
    sessionId: string,
    payload: Record<string, unknown>,
  ): void {
    this.prune();
    const safePayload =
      (sanitizeValue(payload || {}) as Record<string, unknown>) || {};
    this.events.push({
      event: String(event).slice(0, 64),
      session_id: String(sessionId || "").slice(0, 128),
      payload: safePayload,
      created_at: new Date(),
    });
    this.prune();
  }

  all(): AnalyticsEvent[] {
    this.prune();
    return [...this.events];
  }

  clear(): void {
    this.events = [];
  }

  size(): number {
    this.prune();
    return this.events.length;
  }

  summary(): Record<string, unknown> {
    this.prune();
    const events = [...this.events];
    const byType: Record<string, number> = {};
    for (const e of events) {
      byType[e.event] = (byType[e.event] || 0) + 1;
    }
    const questions = events
      .filter((e) => e.event === "chat_turn" || e.event === "journey_step")
      .map((e) => String(e.payload.message_redacted || ""));
    const unanswered = events.filter(
      (e) => e.payload.confidence === "low",
    ).length;
    const clicks = events.filter((e) => e.event.endsWith("_click")).length;
    const conversions = events.filter((e) =>
      e.event.endsWith("_conversion_verified"),
    ).length;
    return {
      conversation_volume:
        (byType.chat_turn || 0) + (byType.journey_step || 0),
      event_counts: byType,
      unanswered_or_low_confidence: unanswered,
      action_clicks: clicks,
      verified_conversions: conversions,
      stored_events: events.length,
      max_events: maxEvents(),
      note: "Clicks are not conversions. Only *_conversion_verified events count as completed.",
      sample_redacted_questions: questions.filter(Boolean).slice(0, 10),
      privacy: "Analytics store redacted text only; no raw NI/UTR/email/phone.",
    };
  }
}
