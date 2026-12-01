/** Server-side rate limiting — IP and session buckets, with map caps. */

import { ConciergeError } from "../core/errors.js";

export class RateLimiter {
  readonly maxCalls: number;
  readonly window: number;
  private readonly hits = new Map<string, number[]>();
  private readonly maxKeys: number;
  private readonly envMax?: string;
  private readonly envWindow?: string;

  constructor(
    maxCalls = 30,
    windowSeconds = 60.0,
    maxKeys = 20_000,
    envMax?: string,
    envWindow?: string,
  ) {
    this.maxCalls = maxCalls;
    this.window = windowSeconds;
    this.maxKeys = maxKeys;
    this.envMax = envMax;
    this.envWindow = envWindow;
  }

  private effectiveMax(): number {
    if (this.envMax) {
      const n = Number(process.env[this.envMax]);
      if (Number.isFinite(n) && n > 0) return Math.floor(n);
    }
    return this.maxCalls;
  }

  private effectiveWindow(): number {
    if (this.envWindow) {
      const n = Number(process.env[this.envWindow]);
      if (Number.isFinite(n) && n > 0) return n;
    }
    return this.window;
  }

  check(key: string): void {
    const now = performance.now() / 1000;
    const window = this.effectiveWindow();
    const maxCalls = this.effectiveMax();
    let q = this.hits.get(key);
    if (!q) {
      if (this.hits.size >= this.maxKeys) this.pruneStale(now, window);
      if (this.hits.size >= this.maxKeys) {
        // Drop oldest key to bound memory under abuse.
        const first = this.hits.keys().next().value;
        if (first !== undefined) this.hits.delete(first);
      }
      q = [];
      this.hits.set(key, q);
    }
    while (q.length && now - q[0]! > window) {
      q.shift();
    }
    if (q.length >= maxCalls) {
      throw new ConciergeError(
        "Too many requests. Please wait a moment and try again.",
        { code: "rate_limited", statusCode: 429 },
      );
    }
    q.push(now);
  }

  private pruneStale(now: number, window = this.effectiveWindow()): void {
    for (const [k, q] of this.hits) {
      while (q.length && now - q[0]! > window) q.shift();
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
  20_000,
  "CONCIERGE_CHAT_IP_RATE_MAX",
  "CONCIERGE_CHAT_IP_RATE_WINDOW",
);

/** Per-session comfort limit after ownership is proven. */
export const chatSessionLimiter = new RateLimiter(
  num("CONCIERGE_CHAT_RATE_MAX", 90),
  num("CONCIERGE_CHAT_RATE_WINDOW", 60),
  20_000,
  "CONCIERGE_CHAT_RATE_MAX",
  "CONCIERGE_CHAT_RATE_WINDOW",
);

/** Process-wide soft ceiling. */
export const chatGlobalLimiter = new RateLimiter(
  num("CONCIERGE_CHAT_GLOBAL_RATE_MAX", 600),
  num("CONCIERGE_CHAT_GLOBAL_RATE_WINDOW", 60),
  8,
  "CONCIERGE_CHAT_GLOBAL_RATE_MAX",
  "CONCIERGE_CHAT_GLOBAL_RATE_WINDOW",
);

export const chatConcurrency = new ConcurrencyGate(
  num("CONCIERGE_CHAT_CONCURRENCY", 32),
);

/** Public catalogue / leads / bootstrap. */
export const publicApiLimiter = new RateLimiter(
  num("CONCIERGE_PUBLIC_RATE_MAX", 60),
  num("CONCIERGE_PUBLIC_RATE_WINDOW", 60),
  20_000,
  "CONCIERGE_PUBLIC_RATE_MAX",
  "CONCIERGE_PUBLIC_RATE_WINDOW",
);

/** Stricter lead-specific IP limit. */
export const leadsIpLimiter = new RateLimiter(
  num("CONCIERGE_LEADS_IP_RATE_MAX", 5),
  num("CONCIERGE_LEADS_IP_RATE_WINDOW", 60),
  20_000,
  "CONCIERGE_LEADS_IP_RATE_MAX",
  "CONCIERGE_LEADS_IP_RATE_WINDOW",
);

/** Process-wide lead create ceiling (best-effort single-instance). */
export const leadsGlobalLimiter = new RateLimiter(
  num("CONCIERGE_LEADS_GLOBAL_RATE_MAX", 30),
  num("CONCIERGE_LEADS_GLOBAL_RATE_WINDOW", 60),
  8,
  "CONCIERGE_LEADS_GLOBAL_RATE_MAX",
  "CONCIERGE_LEADS_GLOBAL_RATE_WINDOW",
);

/** Analytics track — IP + global. */
export const analyticsIpLimiter = new RateLimiter(
  num("CONCIERGE_ANALYTICS_IP_RATE_MAX", 60),
  num("CONCIERGE_ANALYTICS_IP_RATE_WINDOW", 60),
  20_000,
  "CONCIERGE_ANALYTICS_IP_RATE_MAX",
  "CONCIERGE_ANALYTICS_IP_RATE_WINDOW",
);

export const analyticsGlobalLimiter = new RateLimiter(
  num("CONCIERGE_ANALYTICS_GLOBAL_RATE_MAX", 400),
  num("CONCIERGE_ANALYTICS_GLOBAL_RATE_WINDOW", 60),
  8,
  "CONCIERGE_ANALYTICS_GLOBAL_RATE_MAX",
  "CONCIERGE_ANALYTICS_GLOBAL_RATE_WINDOW",
);

/** @deprecated Use chatIpLimiter + chatSessionLimiter. Kept for unit tests. */
export const chatLimiter = chatSessionLimiter;

export function resetRateLimitersForTests(): void {
  chatIpLimiter.resetForTests();
  chatSessionLimiter.resetForTests();
  chatGlobalLimiter.resetForTests();
  publicApiLimiter.resetForTests();
  leadsIpLimiter.resetForTests();
  leadsGlobalLimiter.resetForTests();
  analyticsIpLimiter.resetForTests();
  analyticsGlobalLimiter.resetForTests();
}
