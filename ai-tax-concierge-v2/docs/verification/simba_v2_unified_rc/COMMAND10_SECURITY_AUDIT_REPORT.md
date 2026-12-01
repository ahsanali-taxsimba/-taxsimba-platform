# Command 10 — Comprehensive security audit and hardening

**Product:** SIMBA (AI Tax Concierge V2, Node)  
**PR:** #47 (`cursor/simba-v2-unified-rc-6522`)  
**Scope:** Isolated non-production RC only — no merge, no production deploy, no public publish  
**Tested commit (hardening):** `84d2b93` — docs tip containing it: `638a152`  

---

## 1. Newly identified publish blockers — corrected

| Finding | Severity | Root cause | Correction |
|---|---|---|---|
| Analytics unbounded / unrate-limited + public summary | High | In-memory event array uncapped; `GET /analytics/summary` unauthenticated; track endpoint without dedicated limits | Bounded retention (`CONCIERGE_ANALYTICS_MAX_EVENTS` / retention minutes); payload sanitisation; IP + global analytics rate limiters; summary requires ops token |
| Quarantine path traversal | Low–Medium | `approveQuarantine` / `rejectQuarantine` joined raw `:id` into filesystem paths | `assertSafeId` + `containedJsonPath`; ops approve/reject reject `..`, separators, encoded traversal; persist path also contained |
| Lead IP-rotation abuse | High | Per-IP limits only; no process-wide / daily quotas beyond hard capacity | `leadsGlobalLimiter`; daily quota (`CONCIERGE_LEADS_DAILY_MAX`); tighter IP defaults; 24h fingerprint duplicate protection retained |

---

## 2. Full endpoint audit (summary)

| Surface | AuthZ | Abuse controls | Notes |
|---|---|---|---|
| `POST /chat` | Owner token after create | IP + session + global + concurrency | OpenAI cost gated by rate/concurrency |
| `POST /journeys/start\|advance` | Owner token | IP + session + global | Aligned with chat global bucket |
| `GET/POST sessions/*` | Owner / single-use handoff | Public API limiter | Existence not confirmed without token |
| `POST /leads` | Session owner if session exists | IP + global + capacity + daily + duplicate | Failures explicit (no silent drop) |
| `POST /analytics/track` | Allow-listed events | Public + analytics IP/global | Meta key filter |
| `GET /analytics/summary` | Ops token | Ops auth timing-safe | No public dump |
| `/ops/*` | Ops token (header only) | Disabled (503) if unset | Timing-safe compare |
| Catalogue / bootstrap / health / config | Public read | Public limiter | `safePublicConfig` — no secrets |
| Widget static | Public | Helmet / CSP frame-ancestors for embed | No API secrets in assets |

Also reviewed: prompt-injection scrubbing, PII redaction in analytics, CORS strip of `null`/`*` on production-like envs, JSON body 256kb limit, HSTS on production-like, session store caps (prior Command 8).

---

## 3. Adversarial regression evidence

- `tests/security_hardening_cmd10.test.ts` — traversal, analytics auth/bounds/rate, lead global + daily + duplicate, ops auth  
- Prior: `security_hardening_cmd8.test.ts`, `security_suite.test.ts`  
- Full Vitest: **660 passed / 54 files** after hardening  

Live OpenAI suites re-run under Command 10 evidence folder (see `live/command10/`).

---

## 4. Multi-instance / infrastructure dependencies

In-process rate limiters and analytics memory are **per Node process**. Multi-replica deployments need edge or Redis-coordinated limits for hard global guarantees. Documented residual — not claimed solved in-app alone.

Lead daily/capacity counters are file-backed on local `DATA_DIR` — shared durable store required across replicas.

---

## 5. Residual risks (accepted for private preview)

1. Process-local rate limits / analytics maps (see §4).  
2. `zod` advisory GHSA-mrhx-c7xc-m3w5 via `openai` dependency — mitigated by 256kb body limit + schema key/size caps; Zod 4 force-upgrade deferred (breaking).  
3. Handoff tokens remain bearer capability until single use / expiry — expected design.  
4. Private preview must keep `CONCIERGE_FORCE_MOCK_LLM` or bound `OPENAI_API_KEY`; production model remains `gpt-4o-mini` unless separately approved.  
5. No production penetration test performed (not authorised).

---

## 6. Functionality preservation

Unified SIMBA UI, branding, conversation behaviour, tax intelligence, package recommendations, and three permanent contact cards were not redesigned. Unrelated TaxSimba payments / registration / SEO / dashboards untouched.

---

## 7. Publishing posture

- Private HTTPS preview only after scanner clearance  
- No public publishing  
- No production deployment / merge / production model change  
- **Not production-ready** until security verification, independent tax validation, and physical device testing complete
