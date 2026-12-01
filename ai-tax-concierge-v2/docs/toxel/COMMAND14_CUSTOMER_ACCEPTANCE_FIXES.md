# Command 14 — Critical customer acceptance defects

**Source branch:** `release/simba-unified-v2-final` (PR #48)  
**Defect tip Toxel deployed:** `59bf0c29ec602f9c80ef5d4ec1bb46474814a861`  
**Correction branch:** `cursor/simba-c14-customer-acceptance-6522` → merge into release for new approved SHA  
**Model:** `gpt-4o-mini` (unchanged)  
**Production:** not claimed · no merge to main · no production deploy

Passing automated tests alone does **not** constitute customer acceptance. Physical device re-check and Toxel staging retest remain required.

---

## Root causes (systemic)

| # | Defect | Root cause |
|---|---|---|
| 1 | Bare “earned £X” treated as self-employment | MTD tool short-circuit used unlabelled `parseNaturalMoney` as qualifying income; past-tense “earned” missed by clarifiers; tool path beat `income_type_missing` |
| 2 | MTD not correctly gated on QI + year | Same unlabelled amount path; after fix, labelled QI + year still computes bands correctly |
| 3 | Smart £149 text vs Simple £119 card | Dual pipeline: OpenAI free-text vs catalogue `limitPackageCodes` card; live mode did not sync reply to card |
| 4 | Package click → 404 / broken journey | Soft/hard 404 SKU paths (`/packages/smart`, `/self-assessment-simple`, etc.) are not content pages; CTAs must use verified `/self-assessment` and `/making-tax-digital` only |
| 5 | Broken-link complaint re-attaches package card | No broken-link intent; `recommendForMessage` re-selected SA cards |
| 6 | Question under header | 8px inset + sticky header risk; insufficient scroll-margin |
| 7 | CX preservation | No redesign — branding/email/three cards retained |

---

## Corrections

1. **Income type first:** `select_and_run.ts` refuses bare totals as QI; engine never lets MTD tool beat `policyClarify` / income-type clarifiers; past-tense earn/earned in clarifiers + MTD extractors.  
2. **MTD intelligence:** Labelled qualifying income / turnover / SE / property + tax year still drive deterministic MTD tools.  
3. **One authoritative recommendation:** `authoritativePackageReply` forces reply name/price/code/URL to match the catalogue card (mock + live).  
4. **Verified purchase URLs only:** `verifiedPackageDestination` + URL scrubber; HTTP-probed all SA/MTD cards → 200 with real content.  
5. **Broken link handling:** `reportsBrokenPackageLink` suppresses cards and points to verified pages + WhatsApp/Enquiry/Book Advice.  
6. **Scroll:** header `position: relative`; `topInset = 20`; scroll-margin/padding increased.  
7. **Complex income signals:** “income streams” / “few income” map to Smart-tier selection.

---

## Evidence

- Before: `docs/verification/simba_v2_unified_rc/live/command14/C14_BEFORE_LIVE.json`  
- After: `docs/verification/simba_v2_unified_rc/live/command14/C14_AFTER_LIVE.json`  
- Regression: `tests/customer_acceptance_c14.test.ts` + full Vitest **673** (post-fix)

### After (live OpenAI highlights)

| Turn | Result |
|---|---|
| Bare £51k + MTD? | Clarifies income type — **no** April 2027 invention |
| Then “self-employment turnover…” | MTD from 6 April 2027 via labelled QI |
| Which SA package? | Reply + card same catalogue SKU/price/URL |
| Link 404 complaint | No package card; verified routes + contact cards |
| Unseen “Made about 62k… MTD?” | Clarifies income type |

---

## Remaining limitations / Toxel retest

1. Confirm deployed API + widget SHA match the new approved release tip (digest).  
2. Physical device: question fully below header on iPhone Safari / Android Chrome.  
3. Click every package **Get started** button on staging embed → must open `/self-assessment` or `/making-tax-digital` (200 with content), not soft SKU shells.  
4. Asim still reviews tax/package suitability (lowest-tier vs multi-income edge cases).  
5. Per-SKU checkout is still not a separate live Stripe URL — family pages + register remain the verified journey.  
6. Production still **NO** until staging acceptance, devices, Asim, owner approval.
