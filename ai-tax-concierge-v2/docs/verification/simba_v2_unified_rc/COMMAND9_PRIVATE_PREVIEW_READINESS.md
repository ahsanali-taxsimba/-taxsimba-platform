# Command 9 — Private preview readiness

**Branch tip:** `29529dd5b64ee796e707684643ab144defbb15d3`  
**Functional security tip contained:** `e49a9c64970f287a2d431b9ad2cafe06c2ff2589` (ancestor of `29529dd`)  
**PR:** https://github.com/ahsanali-taxsimba/-taxsimba-platform/pull/47  
**Production model:** unchanged (`gpt-4o-mini`)  
**Merge / production deploy / public publish:** not performed  
**Production readiness claim:** **not made**

---

## 1. Tip confirmation

`29529dd` is the docs pin on Command 8. It **contains** all verified Command 7–8 functional and security corrections via ancestry:

| Commit | Contents |
|---|---|
| `7696921` / Command 7 | General-tax routing, MTD phases, live 107/105 PASS |
| `e49a9c6` | Command 8 security hardening (rate limits, owner tokens, leads caps, secure defaults) |
| `29529dd` | Pins Command 8 report SHA (no behaviour change) |

CI: 5/5 green on `29529dd`.

---

## 2. Publishing security scanner — four original blockers

Re-verification against the shipped tree (adversarial suite + code inspection). Cursor’s publish review runs again on propose/confirm.

| # | Original blocker | Cleared on `e49a9c6`/`29529dd`? | Evidence |
|---|---|---|---|
| 1 | Chat rate limit bypass via rotating `session_id` | **YES** | IP-keyed `chatIpLimiter` independent of session; adversarial test forces 429 under rotation |
| 2 | Session_id alone reads/deletes/continues chat | **YES** | Owner token required; hijack → 403; handoff create requires owner; GET hides existence without token |
| 3 | Unbounded lead disk growth | **YES** | Hard `CONCIERGE_LEADS_MAX`, retention, 503 with email fallback (no silent delete) |
| 4 | Insecure CORS/boot defaults | **YES** | Preview/staging/prod strip `null`/`*`; helmet; boot guard; localhost CORS only with explicit allow |

**Explicit confirmation:** the four original Cursor publish blockers are **cleared in this RC tip**. Residual multi-instance rate-limit sharing is documented below (not one of the four blockers).

---

## 3. Control verification (this tip)

| Control | Status |
|---|---|
| Session ownership / owner token | Verified (HTTP smoke + `security_hardening_cmd8`) |
| Token security (handoff rotate) | Verified |
| IP rate limiting | Verified (per process) |
| Multi-instance shared rate limits | **Limitation:** in-memory limiters are **per Node process**. Single preview instance is OK; multi-instance production needs shared limiter/WAF (see Toxel advisory) |
| Trusted proxy | Off by default; enable only with `CONCIERGE_TRUST_PROXY=true` + hop count |
| Secure environment defaults | Preview treated production-like for CORS/boot |

---

## 4. Isolation from production

Private Cursor preview configuration:

- **No** production database / `DATABASE_URL`
- **No** production Stripe / payment capture
- **No** live SMTP lead delivery unless separately configured (default: local outbox files only)
- Synthetic conversations only
- Dedicated non-production `OPENAI_API_KEY` via App Secrets (not chat, not committed)
- Access: **private** (owner Cursor sign-in only)

---

## 5–7. Preview surface

- Unified customer UI: `/widget/chat.html` (permanent WhatsApp / Enquiry / Book Advice, branding, optional email)
- Not a test harness
- Private HTTPS URL is issued by Cursor hosting after owner confirms **private** publish (open from the app pill / Publish dialog)

---

## 8. Evidence download

`/opt/cursor/artifacts/command8-evidence.zip`

---

## 9. Production advisory

See `TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md` (separate).
