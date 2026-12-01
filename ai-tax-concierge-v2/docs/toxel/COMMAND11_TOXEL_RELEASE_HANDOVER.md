# Command 11 — Toxel release handover (SIMBA Unified RC)

**Classification:** Staging / integration handover — **not production approval**  
**PR:** https://github.com/ahsanali-taxsimba/-taxsimba-platform/pull/47  
**Branch:** `cursor/simba-v2-unified-rc-6522`  
**Hardening + CX tip (`d6be014` (docs tip `c05705962d643ce3cb27cfcd789298c56a3999db`)):** see `RELEASE_IDENTITY.txt` in the ZIP  
**Production model:** `gpt-4o-mini` (**unchanged**)  
**Merge / production deploy / public publish / alternative hosting:** **not authorised**

---

## 1. Exact release identity

| Field | Value |
|---|---|
| Repository | `ahsanali-taxsimba/-taxsimba-platform` |
| PR | #47 |
| Branch | `cursor/simba-v2-unified-rc-6522` |
| App path | `ai-tax-concierge-v2/backend-node` (+ `ai-tax-concierge-v2/widget`) |
| Node | ≥ 20 |
| Default preview port | `8091` |

Toxel must deploy **this exact commit** to staging first and verify the **customer-facing website embed** against that SHA.

---

## 2. Installation and deployment (staging)

1. Check out branch `cursor/simba-v2-unified-rc-6522` at the approved SHA.  
2. `cd ai-tax-concierge-v2/backend-node && npm ci`  
3. Set environment variables (section 3). **Never commit secrets.**  
4. `npm run start:preview` or process manager equivalent (`HOST=0.0.0.0`, `PORT` as agreed).  
5. Health: `GET /api/v1/health` → `status=ok`, `product=SIMBA`, expected `llm_mode`.  
6. Widget: `/widget/chat.html` (unified UI), embed via `/widget/embed.js`.  
7. Confirm CORS origins include the staging website origin only (no `*`, no `null`).

Rollback: `docs/toxel/TOXEL_RC_ROLLBACK.md`.

---

## 3. Environment variables (names only — no values)

| Name | Required | Notes |
|---|---|---|
| `OPENAI_API_KEY` | Staging live AI | Dedicated testing key recommended |
| `OPENAI_MODEL` | Optional | Default `gpt-4o-mini` — **do not change in production without approval** |
| `CONCIERGE_ENV` | Yes | `staging` / `preview` / `production` |
| `CONCIERGE_FORCE_MOCK_LLM` | Optional | `true` for synthetic demos only |
| `CONCIERGE_CORS_ORIGINS` | Yes on staging/prod | Explicit origins; wildcards stripped |
| `CONCIERGE_OPS_TOKEN` | Staging ops | Header `X-Concierge-Ops-Token` only |
| `CONCIERGE_TRUST_PROXY` | Behind real edge | Enable only with correct hop count |
| `WEBSITE_BASE_URL` | Yes | `https://www.taxsimba.co.uk` (or staging mirror) |
| `CONCIERGE_LEADS_MAX` / `CONCIERGE_LEADS_DAILY_MAX` | Recommended | Capacity + daily quotas |
| Rate limit env family | Optional | `CONCIERGE_CHAT_*`, `CONCIERGE_LEADS_*`, `CONCIERGE_ANALYTICS_*` |
| SMTP_* / `TAXSIMBA_LEADS_INBOX` | Optional | Default writes secure outbox files |

---

## 4. Frontend / backend integration

- **Unified UI:** `/widget/chat.html` + `js/chat-panel.js` + `css/chat-panel.css`  
- **Embed launcher:** `/widget/embed.js` → opens chat.html (no second workspace)  
- **API prefix:** `/api/v1`  
- **Owner token:** clients must send `X-Simba-Owner-Token` after first chat response  
- **Permanent cards:** WhatsApp, Enquiry, Book Advice remain visible  
- **Optional email field:** preserved  
- Protect TaxSimba registration, payments, dashboards, SEO, URLs and other services — this RC is isolated to the concierge app path.

---

## 5. Final engineering assessment (principal review)

### Verified in this RC

| Area | Verdict |
|---|---|
| Hybrid architecture | Deterministic tools authoritative for calc/eligibility/pricing; OpenAI for natural language + context; general_tax_info for educational Qs without sales diversion |
| Session ownership / seven security findings | Command 8 + Command 10 controls still green in adversarial suites |
| Scroll / viewport | ChatGPT-style question-near-top; no `scrollIntoView({block:'end'})` during generation; browser metrics + screenshots |
| Regression | Vitest **664** passed; live held-out **107 PASS**; live fresh **105 PASS** |
| Customer journeys (50 fresh) | **0 hard fails**; soft keyword misses flagged for **Asim** (not auto-cleared) |

### Outstanding (block production until done)

1. **Toxel staging deploy** of exact SHA + real website embed proof  
2. **Physical iPhone / Android / desktop** scroll + CX acceptance (keyboard, orientation)  
3. **Asim independent tax / package suitability review** of flagged journey rows  
4. Multi-instance rate limits / lead counters need edge or shared store in production  
5. `zod` advisory via `openai` dependency — mitigated by body limits; Zod 4 deferred  
6. Owner approval gate after staging evidence  

**Production readiness is not claimed.**

---

## 6. Security

See:

- `docs/verification/simba_v2_unified_rc/COMMAND10_SECURITY_AUDIT_REPORT.md`  
- `docs/toxel/TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md` (updated for Command 8 + 10 classes)  
- Adversarial: `security_hardening_cmd8`, `security_hardening_cmd10`, `security_suite`

Seven prior findings remain resolved: chat IP rate limit, session ownership, lead capacity, secure CORS/boot, analytics bounds/ops summary, quarantine path containment, lead global/daily abuse controls.

---

## 7. Customer intelligence — 50 fresh journeys

- Pack: `backend-node/scripts/data/command11_customer_journeys_50.json` (frozen; not prior F100/held-out)  
- Live results: `docs/verification/simba_v2_unified_rc/live/command11/C11_CUSTOMER_JOURNEYS_50_LIVE.json`  
- Includes personas: sole trader, Uber/delivery, CIS, landlords, freelancers, PAYE+side, multi-income, crypto/CGT, directors, overdue, existing clients, etc.  
- Soft keyword misses ≠ automatic pass — **Asim must review** `flag_for_asim_review` rows.

---

## 8. Scroll / CX evidence

- Contracts: `backend-node/tests/scroll_viewport_stability.test.ts`  
- Live metrics + screenshots: `live/command11/scroll/SCROLL_STABILITY_EVIDENCE.json`  
- Artifacts: `/opt/cursor/artifacts/c11-simba-question-near-top.png`  

Toxel must repeat on physical devices.

---

## 9. Checklists (abbreviated — full copies in ZIP)

- Mobile/desktop acceptance  
- Tax accuracy (Asim)  
- Production smoke (post-staging only)  
- Staging + production **approval gates** (owner sign-off required)

---

## 10. Known limitations / blockers

| Item | Severity | Owner |
|---|---|---|
| Physical device scroll/CX not yet signed off | Blocker for prod | Toxel + owner |
| Asim tax/package human review of C11 journeys | Blocker for prod | Asim |
| Staging website integration evidence | Blocker for prod | Toxel |
| Process-local rate limits | Residual | Ops / edge |
| Zod GHSA via openai | Residual | Eng (non-breaking upgrade later) |

---

## 11. Approval gates

1. CI green on release SHA  
2. Staging deploy of **exact** SHA  
3. Website embed verification evidence  
4. Physical device scroll + CX checklist signed  
5. Asim tax accuracy / package suitability sign-off  
6. Security advisory acknowledged for current production SHA  
7. Owner written approval for production  

Until all gates pass: **HOLD — not production ready.**
