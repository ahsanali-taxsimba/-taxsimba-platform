# Command 8 — Security hardening & release acceptance

**Functional tip:** `e49a9c64970f287a2d431b9ad2cafe06c2ff2589`  
**PR:** https://github.com/ahsanali-taxsimba/-taxsimba-platform/pull/47  
**Production model:** unchanged (`gpt-4o-mini`)  
**Merge / production deploy / public publish:** not performed  
**Production readiness claim:** **not made**

---

## Original security findings (Cursor publish review)

1. **High — chat rate limit bypass** via rotating `session_id` (limit keyed on `ip:session_id`).
2. **Medium — missing authorisation** — session_id alone allowed handoff/history read, delete, continue.
3. **Medium — unbounded lead disk growth** — no hard capacity; full index rewrite per write.
4. **Low — insecure defaults** — localhost/`null` CORS defaults; boot guard skipped in development; helmet unused.

---

## Root cause analysis

| Finding | Root cause |
|---|---|
| Rate limit | Bucket key included client-chosen session_id; rotating sessions reset the window. In-memory maps uncapped. |
| Session auth | Session UUID treated as capability; handoff create/delete/GET had no owner proof. |
| Leads | No `CONCIERGE_LEADS_MAX` / retention enforcement; capacity failures not modelled. |
| Defaults | Dev CORS (incl. historical `null`) applied unless overridden; preview not treated as externally accessible. |

### Production exposure (read-only assessment)

If the **currently shipped production Node build** is an earlier revision of this same Express surface (`/api/v1/chat`, `/sessions/*`, `/leads`) **without** these Command 8 controls, the four classes **likely apply to production** and should be treated as **urgent remediation** by Toxel/ops. This agent did **not** probe live production. Confirm with production image digest / Git SHA (still an open Toxel blocker).

---

## Corrective changes

1. **Rate limiting** — separate `chatIpLimiter` (cannot bypass by session rotation), session limiter, global ceiling, concurrency gate, limiter map caps, JSON body 256kb.
2. **Session ownership** — high-entropy owner token minted on session bind; required for continue/delete/handoff/GET metadata; handoff consume rotates token; widgets store/send `X-Simba-Owner-Token`.
3. **Leads** — hard max, retention pruning, 503 with explicit email fallback when full (no silent delete), stricter IP lead limiter, ownership when session exists.
4. **Secure defaults** — preview/staging/production treated as externally accessible; strip `null`/`*`; helmet; HSTS when production-like; trust proxy only when `CONCIERGE_TRUST_PROXY=true`; boot guard for preview.

Vitest multi-turn suites may omit owner headers unless `CONCIERGE_ENFORCE_SESSION_AUTH=true` (adversarial tests always set this). Runtime servers always enforce (non-Vitest).

---

## Verification

| Suite | Result |
|---|---|
| Vitest full | **652 passed** |
| Adversarial Command 8 tests | **5/5 passed** |
| Live regression (original 107) | see `RC_HELDOUT100_LIVE_LATEST.json` |
| Fresh independent (105) | see `RC_FRESH100_LIVE_LATEST.json` |
| GitHub CI | tip after push |

Criteria unchanged; no mock substitution for live evidence; no production model change.

---

## Private preview

Re-propose **`simba-rc-private-preview`** as **private** only after this tip is green.  
Require dedicated non-prod `OPENAI_API_KEY` via App Secrets.  
Synthetic data only. No public publishing.

---

## Remaining limitations / blockers

- In-memory rate limits / sessions are **per process** (multi-instance needs shared store / edge WAF).
- Anonymous owner tokens live in browser storage — XSS remains a residual browser risk (standard for SPA).
- Toxel blockers unchanged (live SHA, staging cutover, WhatsApp confirm, physical device CX, Asim tax validation, rollback drill).
- Do not claim production readiness until those complete.
