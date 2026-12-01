# Command 12 — Final engineering release assurance (read-only)

**Audience:** Toxel · Asim · Owner  
**Mode:** Read-only assurance — **no code changes, no merge, no deploy, no model change** in this command’s review findings.  
**PR:** [#47](https://github.com/ahsanali-taxsimba/-taxsimba-platform/pull/47)  
**Branch:** `cursor/simba-v2-unified-rc-6522`  
**Functional tip SHA reviewed:** `e45d58f59c285e67c89832958afd626b4541c7c8`  
**Docs tip after this assurance commit:** `3d24e67` (documentation only — no application code delta)  
**Functional Command 11 SHA (ancestor):** `d6be014752567241e5a9fbca5360def612c3d9a4`  
**Security Command 10 SHA (ancestor):** `84d2b932…` / Command 8 `e49a9c6…` (both ancestors of tip)  
**Production model:** `gpt-4o-mini` (unchanged)

### Evidence classes used below

| Tag | Meaning |
|---|---|
| **IV** | Independently verified in this Command 12 pass (code inspection and/or suites re-run at tip) |
| **PE** | Prior evidence already committed under this tip’s ancestry (live OpenAI / browser artifacts) — **not** re-executed against tip in CI |
| **NT** | Not tested in this pass |

---

## Final decisions

| Gate | Decision | Rationale |
|---|---|---|
| **Ready for Toxel staging handover** | **YES — with mandatory staging controls** | Tip contains Command 8–11 corrections; CI mock Vitest green; deploy/rollback docs present. Staging must use live OpenAI (not mock), correct CORS, and produce website-embed evidence. |
| **Ready for independent accountant acceptance** | **YES — ready to start; NOT complete** | 50 fresh journeys + held-out/fresh live packs available for Asim. Soft-flagged rows and tax/package suitability remain **human** gates. |
| **Ready for production** | **NO** | Physical device CX/scroll **NOT TESTED**; Asim sign-off incomplete; staging website integration not done; CI Live OpenAI smoke **skipped** on tip; multi-instance rate limits need edge/Redis. |

**Production readiness is not claimed.**

---

## 1. Conversational intelligence

| Requirement | Result | Evidence / commit |
|---|---|---|
| Natural / incomplete / misspelled / unfamiliar questions | **PARTIAL** | **PE:** C11 journeys + held-out/fresh live packs at tip ancestry (`d6be014`+). **IV:** architecture is hybrid governed cascade — not unconstrained LLM. Residual: regex/handler precedence can over-clarify. |
| OpenAI used appropriately (not excessive rigid intercept) | **PARTIAL** | **IV:** Deterministic bypasses justified for calc/eligibility/pricing/compliance (`conversational_engine.ts`). Residual risk: soft eligibility + clarifier cascade can intercept before OpenAI (architecture review). |
| General tax answers without irrelevant personal probes | **PARTIAL** | **PE/IV:** `general_tax_info` path answers educational topics without sales; C11 soft misses / clarifier edge cases remain (e.g. prior soft fails on ambiguous/meta prompts). |
| Memory + corrections | **PARTIAL** | **IV:** `conversation_state` + `money_parse` + cmd11 profit/turnover label fix; suites `money_parse_memory` **32 critical contracts re-run PASS** at tip. Residual: dual parsers / terse corrections. |
| Multi-income, topic change, longer chats | **PARTIAL** | **PE:** multi-turn C11 journeys (50) hard_fails=0. **NT:** long 20+ turn customer sessions on staging website. |
| Concise / calc-only / no packages respected | **PASS** (automated) / **PARTIAL** (CX) | **IV:** `visitorDeclinesSales` includes `not packages`; package gates in recommendations/engine; `helpful_first_no_pressure` PASS. Mild follow-up nudges remain. |
| No fabricated facts / no re-asking answered facts | **PARTIAL** | **IV:** fail-closed LLM errors; grounding patches; memory prompt rules. Residual: LLM residual path can still re-ask or hedge; Asim must review. |

---

## 2. Tax accuracy

| Requirement | Result | Evidence / commit |
|---|---|---|
| Deterministic tools authoritative | **PASS** | **IV:** numeric/MTD tools short-circuit before OpenAI (`conversational_engine.ts`). |
| OpenAI cannot rewrite verified calc results | **PASS** | **IV:** deterministic reply path returns tool summary; OpenAI not invoked on those turns. |
| Turnover / profit / expenses / PAYE / rental distinguished | **PARTIAL** | **IV:** facts model + cmd11 dual-label correction. **PE:** journeys/memory tests. Residual edge phrasing. |
| Tax years, IT, NI, VAT, MTD in supported scope | **PARTIAL** | **PE:** held-out 107 PASS, fresh 105 PASS, tax_intelligence_150 in Vitest ancestry. **NT:** Asim independent certification. |
| Assumptions / exemptions / jurisdiction | **PARTIAL** | Nation fact + clarifiers exist; Scotland/Wales nuances not exhaustively proven live. |
| Unsupported/uncertain → clear, not invented | **PARTIAL** | **IV:** fail-closed 503; escalation prompt; C11 soft miss on meta “offshore trust” uncertainty phrasing (`C11-CJ-41`) — flagged for Asim, not hard fail. |
| Official sources + freshness | **PARTIAL** | Sources attached on many paths; HMRC monitor/quarantine hardened (**IV** cmd10). Live monitor not required for staging smoke. |

---

## 3. Customer guidance and commercial intelligence

| Requirement | Result | Evidence / commit |
|---|---|---|
| Clear useful next step | **PARTIAL** | Cards + follow-ups + consult paths; quality varies by journey (**PE**). |
| Recognises SA, MTD, or both | **PARTIAL** | Eligibility tools + C11 SA/MTD journeys; Asim confirmation required. |
| Suitable packages from authoritative catalogue | **PARTIAL** | Catalogue-gated selection; lowest suitable tier preference (**IV**). |
| No invented prices / inclusions / checkout links | **PASS** (design) | **IV:** catalogue-only package cards; scrub rules in prompts. |
| No unnecessary expensive packages / consults | **PARTIAL** | Anti-push gates strong; soft nudges remain. |
| No unsupported HMRC approval claims | **PASS** (automated reject needles) / **PARTIAL** (human) | Journey reject_any includes HMRC-approved claims; Asim still required. |

---

## 4. Customer experience

| Requirement | Result | Evidence / commit |
|---|---|---|
| One unified SIMBA interface | **PASS** | **IV:** `chat.html` + embed → chat; accessibility markers. |
| TaxSimba branding / logo | **PASS** | **IV:** `taxsimba-logo.svg` in chat.html. |
| Optional email field | **PASS** | **IV:** chat.html / chat-panel. |
| Permanent WhatsApp / Enquiry / Book Advice | **PASS** | **IV:** `sp-service-cards` present. |
| New chat + deletion | **PASS** | **IV:** controls in chat.html; owner-token delete (**PE/IV** security suites). |
| Markdown / tables / links | **PARTIAL** | Rendering present; **NT** exhaustive visual QA on staging. |
| Fixed header + composer | **PASS** | **IV:** CSS/layout contracts. |
| Question near top; answer underneath; no force-to-bottom; manual scroll respected | **PASS** (automated) / **NOT TESTED** (physical) | **IV tip:** no `scrollIntoView({block:'end'})`; `positionQuestionNearTop` in both JS files; scroll contracts re-run PASS. **PE:** puppeteer metrics visible/not-bottom/manual=true. Interactive GUI probe environment-blocked (see `C11_COMPUTER_USE_SCROLL_PROBE.md`). |
| Responsive + mobile keyboard | **NOT TESTED** | **Physical device required** (iPhone Safari, Android Chrome, orientation, keyboard open/close). |

### Explicit physical-device verification list (Toxel)

1. Question stays near top after long answers on iPhone Safari and Android Chrome.  
2. No yank-to-bottom during/after generation or keyboard open/close.  
3. Manual scroll respected both directions.  
4. Header/composer/email/three cards remain usable.  
5. Embed on real TaxSimba staging page matches `/widget/chat.html` behaviour.  
6. New chat / delete / restore continuity on device.

---

## 5. Security and reliability

| Requirement | Result | Evidence / commit |
|---|---|---|
| Seven prior findings still covered | **PASS** | **IV:** cmd8+cmd10 suites re-run PASS at tip; ancestors of `e45d58f`. Findings: chat IP rate limit; session ownership; lead capacity; secure CORS/boot; analytics bounds/ops summary; quarantine containment; lead global/daily quotas. |
| Session ownership / auth | **PASS** | **IV:** owner token tests. |
| Rate limiting / abuse / storage limits | **PASS** (single instance) / **PARTIAL** (distributed) | In-process limiters; **Toxel dependency:** edge/Redis for multi-replica. |
| Privacy / secrets / prompt injection / safe output | **PARTIAL** | Redaction + scrub + CSP/headers (**IV**); injection signatures narrow. |
| OpenAI failure / timeouts / degradation | **PASS** (fail-closed) | **IV:** LLM errors → no invented tax essay. |
| Production cannot silently run mock / insecure defaults | **PASS** (production) / **PARTIAL** (staging) | **IV:** `boot_guard` forbids mock on `production`; requires key unless explicit mock on preview/staging; strips `*`/`null` CORS. **Toxel must set** `CONCIERGE_ENV=staging`, `CONCIERGE_FORCE_MOCK_LLM=false`, `OPENAI_API_KEY`, strict CORS. |

### Toxel infrastructure dependencies

- Shared/global rate limits across replicas (edge or Redis).  
- Shared durable lead store if multiple instances.  
- Correct `CONCIERGE_TRUST_PROXY` hop count behind load balancer.  
- Secrets injection (OpenAI, ops token) — never in git.  
- Staging website origin allowlist for CORS/embed.

---

## 6. Release integrity

| Requirement | Result | Evidence / commit |
|---|---|---|
| Exact PR / branch / full SHA | **PASS** | PR **#47** · `cursor/simba-v2-unified-rc-6522` · **`e45d58f59c285e67c89832958afd626b4541c7c8`** |
| Required functional + security corrections included | **PASS** | **IV:** cmd8/10/11 commits are ancestors of tip. |
| No unrelated app changes | **PASS** (scope) | Changes confined to `ai-tax-concierge-v2/`; untracked `cmd3-ui-demo.mp4` **must not** be shipped. |
| No credentials / customer PII in tree | **PASS** (spot) | **IV:** no secrets in public config; live evidence redacted-style packs. |
| Successful CI on exact tip | **PARTIAL** | **IV:** `Typecheck + Vitest (mock)` **success** on `e45d58f`. **Live OpenAI smoke = skipped** on tip CI — do not treat CI as live OpenAI proof. Live packs are **PE** from Command 11 agent runs committed under ancestry. |
| Website compatibility | **NOT TESTED** | Embed contract documented; staging website proof required. |
| Env / deploy / rollback docs | **PASS** | `COMMAND11_TOXEL_RELEASE_HANDOVER.md`, `TOXEL_RC_DEPLOY.md`, `TOXEL_RC_ROLLBACK.md`. |
| No impact on registrations/payments/SEO/dashboards/data | **PASS** (isolation design) | Concierge path isolated; Toxel must not wire production DB/payments into this RC. |

---

## Remaining defects, assumptions, unsupported scenarios

1. **Physical device scroll/CX** — blocker for production (**NT**).  
2. **Asim tax/package human review** incomplete — soft-flagged C11 rows incl. uncertainty/escalation phrasing.  
3. **Staging website embed** not yet proven.  
4. **CI does not run live OpenAI** on tip — rely on committed PE + staging live smoke.  
5. **Cascade/regex over-clarification** residual (architecture).  
6. **Multi-instance rate limits / lead quotas** need infrastructure.  
7. **zod advisory** via `openai` dependency — mitigated by body limits; deferred upgrade.  
8. Unsupported: offshore trusts, complex CGT/inheritance, partnership edge cases — escalate, don’t invent.  
9. Assumption: Toxel deploys **exact** `e45d58f` (or later Command 12 docs tip if only docs follow) and verifies digest.

---

## GitHub-accessible handover index (mobile-friendly)

Open these files on PR #47 (Files changed / browse branch) — **no Cursor ZIP required**:

1. [COMMAND12_FINAL_RELEASE_ASSURANCE.md](https://github.com/ahsanali-taxsimba/-taxsimba-platform/blob/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/toxel/COMMAND12_FINAL_RELEASE_ASSURANCE.md) *(this document)*  
2. [COMMAND11_TOXEL_RELEASE_HANDOVER.md](https://github.com/ahsanali-taxsimba/-taxsimba-platform/blob/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/toxel/COMMAND11_TOXEL_RELEASE_HANDOVER.md)  
3. [COMMAND11_CHECKLISTS.md](https://github.com/ahsanali-taxsimba/-taxsimba-platform/blob/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/toxel/COMMAND11_CHECKLISTS.md)  
4. [TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md](https://github.com/ahsanali-taxsimba/-taxsimba-platform/blob/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/toxel/TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md)  
5. [TOXEL_RC_DEPLOY.md](https://github.com/ahsanali-taxsimba/-taxsimba-platform/blob/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/toxel/TOXEL_RC_DEPLOY.md)  
6. [TOXEL_RC_ROLLBACK.md](https://github.com/ahsanali-taxsimba/-taxsimba-platform/blob/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/toxel/TOXEL_RC_ROLLBACK.md)  
7. [COMMAND11_FINAL_ENGINEERING_ASSESSMENT.md](https://github.com/ahsanali-taxsimba/-taxsimba-platform/blob/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/verification/simba_v2_unified_rc/COMMAND11_FINAL_ENGINEERING_ASSESSMENT.md)  
8. [COMMAND10_SECURITY_AUDIT_REPORT.md](https://github.com/ahsanali-taxsimba/-taxsimba-platform/blob/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/verification/simba_v2_unified_rc/COMMAND10_SECURITY_AUDIT_REPORT.md)  
9. Live journey evidence: [`live/command11/`](https://github.com/ahsanali-taxsimba/-taxsimba-platform/tree/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/verification/simba_v2_unified_rc/live/command11)  
10. Scroll evidence: [`live/command11/scroll/`](https://github.com/ahsanali-taxsimba/-taxsimba-platform/tree/cursor/simba-v2-unified-rc-6522/ai-tax-concierge-v2/docs/verification/simba_v2_unified_rc/live/command11/scroll)

---

## Staging go / no-go controls (Toxel)

**GO to staging if:** deploy exact tip SHA; `CONCIERGE_ENV=staging`; `CONCIERGE_FORCE_MOCK_LLM=false`; dedicated `OPENAI_API_KEY`; CORS = staging site only; embed `/widget/embed.js` → chat; record health + sample journeys.

**NO-GO to production until:** physical device checklist signed; Asim tax/package sign-off; staging website evidence; owner written approval; production SHA advisory acknowledged.
