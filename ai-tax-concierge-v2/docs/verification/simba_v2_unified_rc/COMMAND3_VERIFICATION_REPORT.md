# Command 3 — Intelligence Integration & Verification Report

**Branch:** `cursor/simba-v2-unified-rc-6522` (PR #47)  
**Release identity:** `0.5.0-rc2`  
**Baseline ancestry:** PR #46 `b3d5dc5`  
**Production model:** unchanged (`gpt-4o-mini` default) — **not selected/changed**  
**Merge / deploy:** **not performed**

---

## Executive status

| Area | Status |
|---|---|
| OpenAI function-calling loop (code) | **PASS** (implemented + unit/integration covered under mock) |
| Real OpenAI live integration tests | **BLOCKED** (`OPENAI_API_KEY` empty; `CONCIERGE_FORCE_MOCK_LLM=true`) |
| Model benchmark vs stronger models | **BLOCKED** (same credential gap; harness present) |
| Deterministic tax tools + locked figures | **PASS** (Vitest) — Asim sign-off still required |
| Conversation memory / corrections | **PASS** (mock journeys) |
| Package gate / decline / catalogue lookup tool | **PASS** (mock) |
| Unified UI branding + permanent cards | **PASS** (browser screenshots) |
| Conversation screenshots (desktop/mobile emulated) | **PASS** (headless Chrome) |
| Physical device / real iOS Safari keyboard | **NOT TESTED** |
| Live streaming scroll UX on physical devices | **NOT TESTED** |
| Independent Asim acceptance of held-out set | **BLOCKED** (awaiting Asim) |
| Staging rollback drill | **NOT TESTED** (no staging access; procedure documented) |
| Production readiness claim | **NOT CLAIMED** |

---

## 1. Intelligence architecture completed

### What was missing
PR #47 rc1 ran deterministic tools via server-side heuristics and injected text into the prompt. There was **no** OpenAI `tools` / `tool_calls` loop.

### What was implemented (this Command 3 increment)

| File | Role |
|---|---|
| `backend-node/src/adapters/llm_openai.ts` | `completeWithTools` — multi-round Chat Completions function-calling, retries, budget, max rounds |
| `backend-node/src/adapters/llm_mock.ts` | Mock planner executes the same validated tools for CI |
| `backend-node/src/adapters/base.ts` | Adapter contract for tool loop |
| `backend-node/src/tools/openai_defs.ts` | Allow-listed OpenAI tool schemas + tool-use system addendum |
| `backend-node/src/tools/execute_validated.ts` | Zod argument validation, timeout, sanitize, dispatch |
| `backend-node/src/tools/vat_and_deadlines.ts` | VAT threshold + SA deadlines tools |
| `backend-node/src/tools/hmrc_knowledge.ts` | Verified corpus retrieval tool |
| `backend-node/src/tools/package_lookup.ts` | Authoritative catalogue lookup (no invented prices/URLs) |
| `backend-node/src/tools/class4_ni.ts` | Added `class4_ni_rate` historical/current rate lookup |
| `backend-node/src/ai/conversational_engine.ts` | LLM path uses `completeWithTools`; traces `openai_tool_loop` |

### Tool coverage wired into the loop
- `arithmetic_sum`
- `uk_income_tax`
- `class4_ni` / `class4_ni_rate`
- `combined_it_class4`
- `mtd_qualifying_income`
- `vat_registration_threshold`
- `sa_filing_deadlines`
- `hmrc_knowledge_retrieve`
- `taxsimba_package_lookup`

### Safeguards retained
- Locked numeric short-circuit (`tool_compose`) for definitive calculators (no invented figures).
- Decision-policy / security / existing-client / SA-MTD eligibility safeguards retained.
- Package suppression on arithmetic / decline / `!allowPackages`.
- Tool allow-list, JSON size bound, 5s tool timeout, safe error ToolResult.
- Trace fields: `openai_called`, `path`, `tools_used`, `tool_rounds`, `reason`, `model`.

---

## 2. Customer journey evidence (integrated)

Source: `COMMAND3_JOURNEY_EVIDENCE.json` (mock LLM — **not** live OpenAI).

| Journey | Result |
|---|---|
| Self-employed calc → package ask → decline | **PASS** (mock): £4,286 / £1,285.80; packages empty after decline |
| Uber driver SA + info-only | **PASS** (mock) |
| CIS info-only | **PASS** (mock) |
| Landlord MTD + tax-year correction | **PASS** (mock) |
| PAYE-only MTD exclusion | **PASS** (mock) |
| Multiple income PAYE+property | **PASS** (mock) |
| Historical Class 4 rate 2023-24 = 9% | **PASS** |
| Existing customer dashboard channel | **PASS** |
| No paid service arithmetic | **PASS** (£41,000; no packages) |
| Calc then package request | **PASS** (mock) |

Automated suite: `tests/customer_journeys_integrated.test.ts`, `tests/openai_tool_loop.test.ts`.

---

## 3. Unified interface verification

### Browser evidence (headless Chrome against local `0.5.0-rc2`)

| Evidence | Path | Status |
|---|---|---|
| Desktop welcome | `docs/verification/command3_ui/01_desktop_welcome.png` | **PASS** |
| Short answer £41,000 | `.../02_desktop_short_answer.png` | **PASS** |
| Tax calc £13,432 | `.../03_desktop_tax_calc.png` | **PASS** |
| Package context | `.../06_desktop_package_context.png` | **PASS** |
| Mobile emulated welcome | `.../04_mobile_emulated_welcome.png` | **PASS** (emulated) |
| Mobile emulated PAYE/MTD | `.../05_mobile_emulated_paye_mtd.png` | **PASS** (emulated) |
| Slideshow demo | `/opt/cursor/artifacts/cmd3-ui-demo.mp4` | **PASS** (compiled from screenshots) |

### Verified destinations
| Card | Destination |
|---|---|
| WhatsApp | `https://wa.me/442080874308` |
| Enquiry | `https://www.taxsimba.co.uk/contact-us` |
| Book Advice | `https://www.taxsimba.co.uk/tax-consultation-advice` |

### Explicit distinctions
- Mobile tests used **emulated Chromium device metrics (390×844)** — **not** physical device testing.
- Real iOS Safari / Android keyboard open-close: **NOT TESTED**.
- Manual scroll-position preservation during live streaming: **NOT TESTED** (no live streaming session without OpenAI).
- “Full Workspace” text: **PASS** absent on `chat.html`.

---

## 4. Real OpenAI testing

| Item | Status | Evidence |
|---|---|---|
| Credential availability | **BLOCKED** | `OPENAI_API_KEY` length 0; force mock true |
| Live tool-loop against OpenAI | **BLOCKED** | Cannot execute without key |
| Live journey accuracy | **BLOCKED** | — |
| Model benchmark (`npm run benchmark:models`) | **BLOCKED** | Script exited `skipped: OPENAI_API_KEY not set` |
| Production model change | **PASS** (not changed) | Default remains `gpt-4o-mini` |

**Do not treat mock Vitest results as proof of live conversational intelligence.**

---

## 5. Independent acceptance

| Item | Status |
|---|---|
| `HELD_OUT_ACCEPTANCE.md` protected from prompt tuning | **PASS** (unchanged expectations; not used to hardcode replies beyond existing RC tools) |
| Asim review of locked figures | **BLOCKED** / awaiting reviewer |
| Authoritative catalogue verification by owner | **BLOCKED** / awaiting owner confirmation of live package overlay |
| Held-out suite run against live OpenAI RC | **BLOCKED** |

---

## 6. CI, security, release evidence

| Item | Status | Notes |
|---|---|---|
| Local Vitest | **PASS** | **626** tests |
| Security suite | **PASS** | `tests/security_suite.test.ts` 26/26 |
| Build typecheck (`tsconfig.build.json`) | **PASS** | |
| GitHub CI on tip commit | *to be confirmed after push* | |
| Frontend/backend release identity | **PASS** | health `version=0.5.0-rc2` + `release.git_sha` + widget etags |
| Rollback procedure docs | **PASS** documented | `TOXEL_RC_ROLLBACK.md` |
| Rollback drill in non-prod | **NOT TESTED** | No staging cutover access |
| SEO / platform protections | **PASS** (no SEO/canonical/sitemap edits in this increment) | |
| Accidental production deploy | **PASS** avoided | No production access used |

### Outstanding Toxel dependencies (still unresolved)
1. Exact live Git SHA and image digest — **BLOCKED**
2. Reason for `env=development` — **BLOCKED**
3. Live widget ownership / build lineage — **BLOCKED**
4. Full Workspace API path verification — **BLOCKED** (UI entry removed; API lineage still for Toxel)
5. Staging configuration and secrets — **BLOCKED**
6. Cutover authority — **BLOCKED**

---

## 7. Release restrictions compliance

- Continued on existing PR #47 branch — **PASS**
- No parallel SIMBA implementation — **PASS**
- No merge — **PASS**
- No deploy — **PASS**
- No production model change — **PASS**
- No production-readiness claim solely from automated tests — **PASS**

---

## Known limitations

1. Live OpenAI function-calling behaviour is implemented in code but **not proven live** in this environment.
2. Mock tool planner approximates tool selection; live model tool-selection accuracy needs credentialed runs.
3. Physical mobile keyboard / safe-area / orientation: **NOT TESTED**.
4. Streaming scroll UX under live token generation: **NOT TESTED**.
5. Scotland Income Tax tool still returns clarification (by design).
6. Consultation booking may remain stub depending on env flags.
7. Asim held-out sign-off outstanding.

---

## Recommendation

Treat `0.5.0-rc2` on PR #47 as an **engineering release candidate for independent review**, not an approved release.

**Required before any release consideration:**
1. Provide OpenAI credentials in a non-production environment and run live tool-loop + benchmark.
2. Asim sign-off on `HELD_OUT_ACCEPTANCE.md`.
3. Owner catalogue confirmation.
4. Toxel staging deploy + rollback drill + cutover plan.
