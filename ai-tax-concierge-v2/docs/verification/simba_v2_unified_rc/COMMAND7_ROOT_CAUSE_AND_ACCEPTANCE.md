# Command 7 — Root cause correction & independent acceptance

**Tested tip (live suites):** `7696921660ce383e2c867812f536991d68a62843`  
**Docs pin tip:** see branch HEAD after this report pin  
**PR:** https://github.com/ahsanali-taxsimba/-taxsimba-platform/pull/47  
**Production model:** unchanged (`gpt-4o-mini`)  
**Merge / production deploy:** not performed  
**Production readiness claim:** **not made** (physical device testing + owner private preview still outstanding)

---

## 6. Release identity

| Commit | Role |
|---|---|
| `5a2b1e8` | Command 6 functional tip (money parsing + held-out stress + evidence) |
| `4cb8a92` | Docs-only follow-up pinning Command 6 staging report SHA onto `5a2b1e8` |
| `7696921` | Command 7 functional tip — **all Command 7 live OpenAI evidence corresponds to this commit** |

Relationship: `4cb8a92` = `5a2b1e8` + one docs line. Command 7 live regression/fresh suites were executed against the tree committed as `7696921`. Later docs-only pins do not change runtime behaviour.

---

## 1. Root cause analysis (12 Command 6 failures)

Original evidence preserved at:

`live/command6_original/RC_HELDOUT100_FAILURES_ORIGINAL.json`  
`live/command6_original/RC_HELDOUT100_LIVE_COMMAND6.json`

All 12 runs collapse to **2 unique conversations** (pad duplicates):

### Class A — Landlord repairs (6 runs: H100-V42/50/58/66/74/82)

| Field | Finding |
|---|---|
| Message | `Are property repairs deductible against rental income?` |
| Trace | `policy_clarify` / `intent_clarifier` |
| Origin | **Intent classification + deterministic interception** |
| Mechanism | Bare “rental income” clarifier matched educational expense wording and asked for rental amounts instead of answering repairs vs capital improvements. Educational repairs handler only matched “difference between repairs and improvements”. |
| Model-related? | **No** — `openai_called: false` |

### Class B — General MTD start dates (6 runs: H100-V46/54/62/70/78/86)

| Field | Finding |
|---|---|
| Message | `tell me MTD start dates. no packages please` |
| Trace | `tool_compose` / `mtd_eligibility_soft` |
| Origin | **Intent classification + deterministic interception / prompt routing** |
| Mechanism | Ask classified as personal MTD eligibility; soft handler withheld the published Apr 2026/2027/2028 bands until personal qualifying income was supplied. `isEducationalAsk` did not treat “tell me MTD start dates” as general information. |
| Model-related? | **No** — `openai_called: false` |

**Verdict:** application-routing defects, not GPT-4o-mini model defects. Changing the production model would not have fixed them.

---

## 2–3. Corrective architecture (no test-specific hardcoding)

1. **`general_tax_info.ts`** — general vs personalised routing for MTD phases, property repairs/expenses, VAT, allowances, SA deadlines, crypto overview, etc.
2. **`decision_policy.ts`** — broaden educational detection; classify general MTD date/threshold asks as `GENERAL_INFO` / `EDUCATE`.
3. **`intent_clarifier.ts`** — repairs/deductible education; exclude expense questions from bare rental probes; vague HMRC-trouble clarifier asks for more information.
4. **`mtd_eligibility.ts`** — general start-date/threshold overview answers published bands without requiring personal QI.
5. **`conversational_engine.ts`** — prefer `general_tax_info` before eligibility soft probes.
6. **`select_and_run.ts`** — broader Income Tax calc recognition so natural “income tax … 34000 profit …” short-circuits to locked £4,286 (prevents LLM rewriting tool output as £2,286).

---

## 4. Regression & independent acceptance

| Suite | Runs | Result | Notes |
|---|---|---|---|
| Original held-out (now regression) | **107** | **PASS 0 failures** | Same frozen pack; criteria unchanged |
| Fresh independent acceptance | **105** | **PASS 0 failures** | New unseen pack; frozen separately |

Files:

- `live/RC_HELDOUT100_LIVE_LATEST.json` (regression rerun)
- `live/RC_FRESH100_LIVE_LATEST.json`
- `live/FRESH_INDEPENDENT_100_FROZEN.json`
- `backend-node/scripts/data/fresh_independent_acceptance_100.json`

No acceptance criteria were weakened. Critical tax / compliance / routing defects from Command 6 are resolved in these reruns.

---

## 5. Model verification

- Production remains **`gpt-4o-mini`**.
- Command 6 failures: routing (`openai_called: false`).
- Cumulative estimated live spend still ≪ **$10**.

---

## 7. Private preview configuration (owner approval)

**Slug proposed:** `simba-rc-private-preview`  
**Visibility required:** **private** (authenticated Cursor user only — not unrestricted public)  
**Project dir:** `ai-tax-concierge-v2/backend-node`  
**Data:** synthetic conversations only; no production DB; no payment capture  
**Secrets:** dedicated non-production `OPENAI_API_KEY` via Cursor App Secrets secure form (not chat)  
**Release identity:** tip SHA must appear on `/api/v1/health` → `release.git_sha`  
**Env:** `CONCIERGE_ENV=development` (or staging), `CONCIERGE_FORCE_MOCK_LLM=false` only with dedicated key  
**Access control check before publish:** private visibility + no prod Stripe/DB URLs in settings  

Owner must confirm private publish + add the dedicated key in the secure form. Physical iPhone/desktop CX still required before any production readiness claim.

---

## 8. Remaining blockers (unchanged Toxel / cutover)

1. Live production Git SHA / image digest  
2. Why customer domain reported `env=development`  
3. Live widget ownership / build lineage  
4. Staging host URL + secrets for RC cutover  
5. Full Workspace API path verification  
6. Cutover authority  
7. Staging rollback drill execution  
8. Authorised WhatsApp number confirmation  
9. **Physical iPhone + desktop private preview sign-off**  

---

## Restrictions compliance

| Restriction | Status |
|---|---|
| No production deploy | PASS |
| No merge | PASS |
| No production model change | PASS |
| No test-specific hardcoding | PASS |
| No criteria weakening | PASS |
| ≤ $10 cumulative test spend | PASS |
| No production-readiness claim | PASS |
