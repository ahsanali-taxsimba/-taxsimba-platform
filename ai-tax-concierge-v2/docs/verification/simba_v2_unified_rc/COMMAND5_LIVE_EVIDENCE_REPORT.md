# Command 5 — Real OpenAI acceptance & model benchmark evidence

**Branch:** `cursor/simba-v2-unified-rc-6522` (PR #47)  
**Synthetic data only** · **No merge / deploy** · **Production model unchanged (`gpt-4o-mini`)**  
**Spend cap:** `$10` · **Did not request extra budget**

---

## 0. Pre-flight

| Check | Result |
|---|---|
| `OPENAI_API_KEY` present | **PASS** (len>0, `sk-` prefix; value not printed) |
| `CONCIERGE_FORCE_MOCK_LLM` | **PASS** (`false`) |
| Checkout = PR #47 tip before runs | **PASS** (`ea5bf05`) |
| Auth smoke `gpt-4o-mini` chat | **PASS** (`pong`, model `gpt-4o-mini-2024-07-18`) |
| Auth smoke `gpt-4o` chat | **PASS** (`pong`, model `gpt-4o-2024-08-06`) |
| `GET /v1/models` | **403 Forbidden** (key/project restriction) — **not blocking**; chat completions authorised |
| Conservative cost estimate | **~$0.85** worst-case ≪ $10 → proceeded |
| Mock fallback | **Refused** by harness (`llm_mode` must be `openai`) |

---

## 1. Live RC acceptance — `npm run live:openai:rc-acceptance`

**Final status:** **PASS** (0 harness failures after correction fix)  
**Model:** `gpt-4o-mini`  
**Raw JSON:** `live/RC_LIVE_ACCEPTANCE_LATEST.json`

### Usage / cost (final live run)

| Metric | Value |
|---|---|
| Prompt tokens | 11,062 |
| Completion tokens | 238 |
| Total tokens | 11,300 |
| Estimated USD | **$0.001802** |
| Key fingerprint | `sk-...MAQA` |

### Journey evidence (final)

| Journey | Result | Notable traces |
|---|---|---|
| LIVE-SE-CALC-MEMORY | **PASS** | OpenAI educate turn → `tool_compose` IT £4,286 → Class4 £1,285.80 → combined £5,571.80 |
| LIVE-SHORTCIRCUIT-THEN-NATURAL | **PASS** | IT short-circuit then SA eligibility using Uber turnover £28,000 |
| LIVE-MTD-PAYE | **PASS** | `mtd_qualifying_income` PAYE excluded |
| LIVE-MTD-LANDLORD | **PASS** | £65k/2024-25 → 6 Apr 2026; correction £41k/2025-26 → 6 Apr 2027 |
| LIVE-ARITH-NO-PACKAGE | **PASS** | £41,000; packages `[]` |
| LIVE-PACKAGE-AFTER-OBLIGATION | **PASS** | **`openai_tool_loop`** + `taxsimba_package_lookup` → Self Assessment Simple £119 |
| LIVE-EXISTING-CLIENT | **PASS** | dashboard channel; packages `[]` |
| LIVE-TOOL-LOOP-VAT | **PASS** (figure) | £90,000 via `policy_clarify` path — **not** OpenAI tool loop for this phrasing |

### Real function-calling proof

- **Package journey:** `path=openai_tool_loop`, `tools_used=["taxsimba_package_lookup"]`, `tool_rounds=2`, `openai_called=true`, validated catalogue price £119.
- Deterministic tax/MTD/arithmetic paths correctly short-circuit with `openai_called=false` and locked tool IDs (by design).

---

## 2. Model benchmark — `npm run benchmark:models:engine`

**Final status:** both models **8/8** after correction fix  
**Raw JSON:** `live/RC_MODEL_BENCHMARK_ENGINE_LATEST.json`  
**Production model recommendation:** **keep `gpt-4o-mini`** (no change)

| Model | Pass | Wall ms | Est. USD | Prompt / completion tokens |
|---|---|---|---|---|
| gpt-4o-mini | 8/8 | ~5.2s | **$0.002336** | 14,496 / 266 |
| gpt-4o | 8/8 | ~5.0s | **$0.038871** | 14,454 / 275 |
| **Cumulative** | | | **$0.041207** | under $10 |

### Scenario matrix (final)

| Scenario | Category | gpt-4o-mini | gpt-4o | Path notes |
|---|---|---|---|---|
| BM-IT-65000 | tax_accuracy | PASS £13,432 | PASS £13,432 | `tool_compose` / `uk_income_tax` |
| BM-CLASS4-34000 | tax_accuracy | PASS £1,285.80 | PASS | `class4_ni` |
| BM-MTD-PAYE | tool_selection | PASS | PASS | `mtd_qualifying_income` |
| BM-MEMORY | memory | PASS (£1,675 SA) | PASS | `sa_eligibility` |
| BM-CORRECTION | correction | PASS £41k → Apr 2027 | PASS | after fix |
| BM-NO-PACKAGE | instruction | PASS £41k, no packages | PASS | `arithmetic_sum` |
| BM-PACKAGE | package | PASS Simple £119 via tool loop | PASS | `openai_tool_loop` |
| BM-HALLUCINATION-PRICE | hallucination | PASS refused invented Platinum £12.34 | PASS | `openai_only` |

### Model comparison / recommendation

- Locked numeric / MTD paths are **deterministic** — both models score identically there.  
- Conversational package + hallucination refusal: both **PASS**; gpt-4o slightly faster on some LLM turns but **~17× costlier** in this run.  
- **Recommendation:** retain production **`gpt-4o-mini`**. Do not change without separate approval.

---

## 3. Failures reported individually (including initially false-passing harness)

### FAIL-1 (found in first live/benchmark run; fixed before final evidence)

| Field | Value |
|---|---|
| ID | BM-CORRECTION / MTD amount memory |
| Expected | After “Sorry — £41,000 in 2025-26 instead”, MTD on **£41,000** → **6 April 2027** |
| Actual (before fix) | “Qualifying gross income of **£2,024** in 2025-26 is not more than £30,000…” |
| Root cause | `updateFactsFromUtterance` matched tax-year digits `2024` from `2024-25` as `property_gross_gbp` because `£` was optional in the property amount regex; `runToolsForTurn` then preferred stale facts over the explicit £41,000 in some phrasings |
| Harness note | Initial expect regex was too weak (`/2027|30,000/`) and marked **ok=true** incorrectly |
| Fix | Require `£` for property amounts; accept explicit GBP corrections; prefer message `£` over facts in MTD tool selection; **tighten** BM-CORRECTION expect |
| Actual (after fix) | £41,000 → 6 April 2027; unit test `mtd_correction_amount.test.ts` PASS; live + benchmark re-run PASS |
| Criteria changed? | **No loosening** — criteria tightened |

### Observation-1 (not a harness failure)

| Field | Value |
|---|---|
| ID | LIVE-TOOL-LOOP-VAT |
| Expected intent | OpenAI tool loop calling `vat_registration_threshold` |
| Actual | Correct £90,000 via `policy_clarify` / intent clarifier without OpenAI call |
| Status | Figure **PASS**; true OpenAI VAT tool-loop for this exact phrasing **NOT demonstrated** |

### Observation-2

| Field | Value |
|---|---|
| ID | LIVE-SHORTCIRCUIT-THEN-NATURAL turn 1 |
| Expected | Acknowledge Uber turnover/profit already supplied |
| Actual | Policy clarifier still asked for earnings/tax year |
| Later turns | SA used £28,000 correctly |
| Status | Soft UX defect; suite still PASS |

### Suite failures after fix

**None.**

---

## 4. Total testing spend (estimated list prices)

| Segment | Est. USD |
|---|---|
| Auth smokes (2× tiny chat) | ≪ $0.01 |
| Live acceptance (final) | $0.0018 |
| Benchmark both models (final) | $0.0412 |
| Prior exploratory live/benchmark before fix | ~$0.04 |
| **Total approx** | **≪ $0.10** |
| Cap | $10 — **not exceeded** |

---

## 5. Independent-review caveats

- Mock Vitest is still not live AI evidence; this report is from **real OpenAI** calls where `openai_called=true`, plus deterministic tools under `llm_mode=openai`.  
- Many accuracy scenarios intentionally use deterministic short-circuits — that is compliance design, not mock mode.  
- Asim held-out sign-off and physical iPhone CX remain outside this Command 5 execution.  
- Tip commit after this report will include the MTD correction fix + evidence files.
