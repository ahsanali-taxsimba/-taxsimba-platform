/** Server-side rate limiting — IP and session buckets, with map caps. */

import { ConciergeError } from "../core/errors.js";

export class RateLimiter {
  readonly maxCalls: number;
  readonly window: number;
  private readonly hits = new Map<string, number[]>();
  private readonly maxKeys: number;

  constructor(maxCalls = 30, windowSeconds = 60.0, maxKeys = 20_000) {
    this.maxCalls = maxCalls;
    this.window = windowSeconds;
    this.maxKeys = maxKeys;
  }

  check(key: string): void {
    const now = performance.now() / 1000;
    let q = this.hits.get(key);
    if (!q) {
      if (this.hits.size >= this.maxKeys) this.pruneStale(now);
      if (this.hits.size >= this.maxKeys) {
        // Drop oldest key to bound memory under abuse.
        const first = this.hits.keys().next().value;
        if (first !== undefined) this.hits.delete(first);
      }
      q = [];
      this.hits.set(key, q);
    }
    while (q.length && now - q[0]! > this.window) {
      q.shift();
    }
    if (q.length >= this.maxCalls) {
      throw new ConciergeError(
        "Too many requests. Please wait a moment and try again.",
        { code: "rate_limited", statusCode: 429 },
      );
    }
    q.push(now);
  }

  private pruneStale(now: number): void {
    for (const [k, q] of this.hits) {
      while (q.length && now - q[0]! > this.window) q.shift();
      if (!q.length) this.hits.delete(k);
    }
  }

  /** Test helper */
  size(): number {
    return this.hits.size;
  }

  /** Test helper — clear buckets between adversarial cases. */
  resetForTests(): void {
    this.hits.clear();
  }
}

/** In-flight concurrency gate (per process). */
export class ConcurrencyGate {
  private active = 0;
  constructor(private readonly max: number) {}

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.max) {
      throw new ConciergeError(
        "SIMBA is busy. Please try again in a moment.",
        { code: "concurrency_limited", statusCode: 503 },
      );
    }
    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
    }
  }

  get activeCount(): number {
    return this.active;
  }
}

function num(name: string, fallback: number): number {
  const n = Number(process.env[name] || fallback);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Hard IP limit — cannot be bypassed by rotating session IDs. */
export const chatIpLimiter = new RateLimiter(
  num("CONCIERGE_CHAT_IP_RATE_MAX", 40),
  num("CONCIERGE_CHAT_IP_RATE_WINDOW", 60),
);

/** Per-session comfort limit after ownership is proven. */
export const chatSessionLimiter = new RateLimiter(
  num("CONCIERGE_CHAT_RATE_MAX", 90),
  num("CONCIERGE_CHAT_RATE_WINDOW", 60),
);

/** Process-wide soft ceiling. */
export const chatGlobalLimiter = new RateLimiter(
  num("CONCIERGE_CHAT_GLOBAL_RATE_MAX", 600),
  num("CONCIERGE_CHAT_GLOBAL_RATE_WINDOW", 60),
  8,
);

export const chatConcurrency = new ConcurrencyGate(
  num("CONCIERGE_CHAT_CONCURRENCY", 32),
);

/** Public catalogue / leads / bootstrap. */
export const publicApiLimiter = new RateLimiter(
  num("CONCIERGE_PUBLIC_RATE_MAX", 60),
  num("CONCIERGE_PUBLIC_RATE_WINDOW", 60),
);

/** Stricter lead-specific IP limit. */
export const leadsIpLimiter = new RateLimiter(
  num("CONCIERGE_LEADS_IP_RATE_MAX", 10),
  num("CONCIERGE_LEADS_IP_RATE_WINDOW", 60),
);

/** @deprecated Use chatIpLimiter + chatSessionLimiter. Kept for unit tests. */
export const chatLimiter = chatSessionLimiter;

export function resetRateLimitersForTests(): void {
  chatIpLimiter.resetForTests();
  chatSessionLimiter.resetForTests();
  chatGlobalLimiter.resetForTests();
  publicApiLimiter.resetForTests();
  leadsIpLimiter.resetForTests();
}
