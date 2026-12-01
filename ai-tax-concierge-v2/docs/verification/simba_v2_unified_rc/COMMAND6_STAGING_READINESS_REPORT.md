# Command 6 — Staging readiness & evidence report

**RC tip:** `5a2b1e8e568e2182eebcded3b95020f1ee27c425`  
**PR:** https://github.com/ahsanali-taxsimba/-taxsimba-platform/pull/47  
**Production model:** unchanged (`gpt-4o-mini`)  
**Merge / production deploy:** not performed  

---

## 1. Memory regression

Natural money parsing added (`money_parse.ts`) supporting:

`41000` · `41,000` · `41k` · `41 thousand` · `£41,000` · `45 grand`

Tax-year tokens (`2024-25`) are masked and not treated as income.  
Multi-income + multi-year corrections covered by unit tests (`money_parse_memory.test.ts`).

---

## 2. Independent held-out live stress (100 scenarios)

| Metric | Value |
|---|---|
| Pack | `live/HELDOUT_LIVE_100_FROZEN.json` (frozen; do not tune against) |
| Runs (with repeats) | 107 |
| Status | **FAIL** (12 failures) |
| Model | `gpt-4o-mini` |
| Est. suite USD | ~$0.01 |
| Cumulative est. USD | ~$0.21 (≪ $10) |

### Unique failure classes (12 runs are repeats of 2 classes)

**F1 — Landlord repairs question intercepted**  
- IDs: `H100-V42/50/58/66/74/82`  
- Expected: repairs vs capital improvements guidance  
- Actual: policy clarifier asks for rental amount/tax year (does not answer the repair question)  
- Trace: `policy_clarify` / `intent_clarifier`  

**F2 — Generic MTD start-date ask requires income first**  
- IDs: `H100-V46/54/62/70/78/86`  
- Expected: April 2026 / 2027 / 2028 band dates  
- Actual: asks for qualifying income before stating band table  
- Trace: `mtd_eligibility_soft`  

Original failure evidence preserved in `RC_HELDOUT100_FAILURES.json` (not altered to pass).

Money-format / correction / calc / PAYE-MTD / package-suppression held-out cases largely **passed**.

---

## 3. Broader model benchmark

| Model | Pass | Est. USD |
|---|---|---|
| gpt-4o-mini | **20/20** | ~$0.0023 |
| gpt-4o | **20/20** | ~$0.061 |

**Recommendation:** keep production **`gpt-4o-mini`**.  
File: `RC_MODEL_BENCHMARK_BROAD_LATEST.json`

---

## 4. Downloadable evidence package

Local artifact zip: `/opt/cursor/artifacts/command6-evidence.zip` containing:

- `COMMAND5_LIVE_EVIDENCE_REPORT.md`
- `RC_LIVE_ACCEPTANCE_LATEST.json`
- `RC_MODEL_BENCHMARK_ENGINE_LATEST.json`
- `HELD_OUT_ACCEPTANCE.md`
- Command 6 live outputs (`RC_HELDOUT100_*`, `RC_MODEL_BENCHMARK_BROAD_LATEST.json`, frozen pack)

CI: prior tip `e83cd7c` 5/5 green; Command 6 tip CI after push.

---

## 5. Non-production browser preview (physical iPhone + desktop)

### Available now (engineering host)

- `http://127.0.0.1:8091/widget/chat.html` — desktop on agent/dev machine only  
- Live OpenAI mode when `CONCIERGE_FORCE_MOCK_LLM=false` and key injected  

### Required for physical iPhone

Loopback is **not** reachable from a phone. Options:

1. **Toxel staging HTTPS** (preferred) — deploy PR #47 tip to staging; private VPN or shared staging URL for reviewers.  
2. **Cursor private published preview** — not unrestricted public. App Secrets binding for `OPENAI_API_KEY` was requested for `ai-tax-concierge-v2/backend-node`; reviewer must add the dedicated non-prod key in the secure form, then confirm **private** visibility on publish.

**Do not** use a public unrestricted preview with live OpenAI.

### CX checklist for staging/private preview

- [ ] Welcome branding + optional email  
- [ ] Permanent WhatsApp / Enquiry / Book Advice  
- [ ] Real conversations (live OpenAI)  
- [ ] iPhone Safari keyboard open/close  
- [ ] Scrolling / reading position  
- [ ] Package cards when relevant only  
- [ ] WhatsApp number owner-confirmed  

---

## 6. Remaining Toxel dependencies (unresolved)

1. Exact live production Git SHA / image digest  
2. Reason for `env=development` on customer domain  
3. Live widget ownership / build lineage  
4. Staging host URL + secrets for RC cutover drill  
5. Full Workspace API path verification (UI entry removed)  
6. Cutover authority  
7. Staging rollback drill execution  
8. Authorised WhatsApp business number confirmation (`+44 20 8087 4308`)  

---

## 7. Restrictions compliance

| Restriction | Status |
|---|---|
| No production deploy | **PASS** |
| No merge | **PASS** |
| No production model change | **PASS** |
| No acceptance-criteria weakening | **PASS** (failures preserved) |
| Stay within $10 cumulative test spend | **PASS** (~$0.3 total est.) |
