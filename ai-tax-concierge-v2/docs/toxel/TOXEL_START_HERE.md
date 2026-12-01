# TOXEL — START HERE (SIMBA Unified V2 Final)

**This is the ONLY branch authorised for SIMBA staging deployment and acceptance testing.**  
Do **not** deploy older SIMBA branches or PRs separately (`cursor/simba-v2-*`, historical stacks, Cursor preview builds).  
Source of truth: consolidated PR [#47](https://github.com/ahsanali-taxsimba/-taxsimba-platform/pull/47) tip frozen onto this release branch.

> **Command 14:** Customer-acceptance corrections (income-type gate, MTD QI, authoritative packages, verified URLs, broken-link handling, scroll inset) ship via `cursor/simba-c14-customer-acceptance-6522` into this release. Deploy the **new approved tip SHA** after merge — not `59bf0c2` alone. See [COMMAND14_CUSTOMER_ACCEPTANCE_FIXES.md](./COMMAND14_CUSTOMER_ACCEPTANCE_FIXES.md).

| Field | Value |
|---|---|
| **Release branch** | `release/simba-unified-v2-final` |
| **Application freeze SHA (PR #47 tip)** | `e7284ccb0d5bb2710d972a7ef5332e259f977304` |
| **Authorised release tip SHA** | `85de17ef9e02b7229e6e17ee05f5273e1135e782` |
| **GitHub branch URL** | https://github.com/ahsanali-taxsimba/-taxsimba-platform/tree/release/simba-unified-v2-final |
| **Production model** | `gpt-4o-mini` (**do not change**) |
| **Product** | SIMBA — Your Digital Tax Assistant |
| **Scope** | `ai-tax-concierge-v2/` + SIMBA CI workflow only |
| **Production ready?** | **NO** until staging, physical devices, Asim, and owner approval |

> **Freeze rule:** After verification, treat this SHA as frozen. Any defect fix must be documented, retested, and assigned a **new approved release SHA** on this branch (or a successor `release/…` authorised in writing). Do not silently patch staging.

---

## 1. What this release contains (Commands 1–12)

Verified ancestry of PR #47 tip — **do not re-merge** older PRs (would risk duplicates):

| Capability | Status on freeze SHA |
|---|---|
| Unified SIMBA chat (`embed.js` → `chat.html`); no separate full workspace entry | Included |
| Question near top / answer under question / stable scroll / manual scroll respected | Included (device re-test still required) |
| Conversational intelligence + multi-turn memory | Included |
| Tax calculation + MTD eligibility corrections | Included |
| Package recommendations from authoritative catalogue + guidance | Included |
| TaxSimba branding + WhatsApp / Enquiry / Book Advice cards | Included |
| All seven security corrections (cmd8 + cmd10) | Included |
| Command 12 release assurance matrix | Included |

**Not included / must not be deployed from this RC:** SEO, payments, registration, dashboards, or unrelated TaxSimba app changes (diff vs PR #47 base is confined to SIMBA paths).

---

## 2. Deployment and environment

Build from **this branch + exact SHA** only:

```bash
git fetch origin release/simba-unified-v2-final
git checkout release/simba-unified-v2-final
git rev-parse HEAD   # must match approved freeze SHA (update if a new approved SHA is issued)
cd ai-tax-concierge-v2/backend-node
npm ci && npm run build && npm test
# ship matching ai-tax-concierge-v2/widget/** from the same SHA
```

| Variable | Required value |
|---|---|
| `CONCIERGE_ENV` | `staging` (later `production` only after approval) |
| `OPENAI_API_KEY` | staging-dedicated key |
| `OPENAI_MODEL` | `gpt-4o-mini` |
| `CONCIERGE_FORCE_MOCK_LLM` | `false` |
| `SIMBA_GIT_SHA` | deploy SHA |
| `SIMBA_BUILD_TIME` | ISO timestamp |
| `CONCIERGE_CORS_ORIGINS` | staging site origin(s) only — **no `*`** |
| `CONCIERGE_OPS_TOKEN` | strong secret |
| `CONCIERGE_RUNTIME_DIR` | writable |
| `CONCIERGE_ENFORCE_BOOT_GUARD` | `true` recommended |
| `CONCIERGE_TRUST_PROXY` | correct hop count behind LB |
| `WEBSITE_BASE_URL` | staging / later production site |

Health:

```bash
curl -sS https://<host>/api/v1/health | jq .
curl -sS https://<host>/api/v1/config | jq '{env,llm_mode,product,subtitle}'
# Expect: llm_mode=openai, env=staging (not development), git_sha matches freeze
```

Embed: website loads `/widget/embed.js` → unified `/widget/chat.html` from **this** build.

More detail: [TOXEL_RC_DEPLOY.md](./TOXEL_RC_DEPLOY.md)

---

## 3. Staging acceptance checklist (Toxel)

- [ ] Exact freeze SHA deployed (API + widget match)
- [ ] `llm_mode=openai` (not mock)
- [ ] `/api/v1/health` and `/api/v1/config` OK
- [ ] Website embed shows one unified SIMBA UI
- [ ] TaxSimba logo; optional email; WhatsApp / Enquiry / Book Advice always visible
- [ ] New chat + delete + continue-session (owner token) work
- [ ] Sample multi-turn journeys (memory, correction, calc, MTD, package decline)
- [ ] Ops routes reject without token; CORS limited to staging
- [ ] Lead capture works; no silent drops under normal load
- [ ] Record evidence (screenshots / short notes) against this SHA

---

## 4. Physical device and scroll testing (mandatory)

Automated scroll contracts and Chromium metrics exist; **they do not replace real phones**.

- [ ] iPhone Safari: question near top; answer under it; **no force-scroll to bottom**
- [ ] Android Chrome: same
- [ ] Desktop Chrome / Edge / Firefox: same
- [ ] Manual scroll respected during and after generation
- [ ] Mobile keyboard open/close does not yank to bottom
- [ ] Orientation change does not break reading position
- [ ] Header / composer / email / three cards remain usable
- [ ] Embed on real staging page matches standalone chat

**Blocker for production:** any forced scroll that hides the start of the answer.

Full list: [COMMAND11_CHECKLISTS.md](./COMMAND11_CHECKLISTS.md) §A

---

## 5. Live OpenAI verification

| Layer | Status |
|---|---|
| Historical live packs on PR #47 ancestry (held-out / fresh / C11 journeys) | Available under `docs/verification/.../live/` |
| Command 13 release-branch live re-run | **DONE** — `C13_LIVE_OPENAI_SMOKE.json` · 33 single-turn + multiturn · all live · soft flags: `sa_register`, `sa_paper`, `property_allowance` (Asim) |
| Vitest on release branch | **664/664 PASS**; security suites PASS; build typecheck PASS |
| Staging live smoke with **staging** OpenAI key | **Outstanding until Toxel deploys** |

Staging must run at least:

```bash
cd ai-tax-concierge-v2/backend-node
CONCIERGE_FORCE_MOCK_LLM=false npm run live:openai
# optional broader: live:openai:rc-acceptance
```

Confirm answers are live model output, not mock templates.

---

## 6. Asim — tax and package acceptance

Review Command 11 journey evidence (flagged rows especially):

https://github.com/ahsanali-taxsimba/-taxsimba-platform/tree/release/simba-unified-v2-final/ai-tax-concierge-v2/docs/verification/simba_v2_unified_rc/live/command11

- [ ] SA vs MTD distinctions correct for tax year  
- [ ] Qualifying income uses gross/turnover before expenses  
- [ ] Corrections update the right facts without wiping others  
- [ ] No fabricated figures, prices, URLs, or “HMRC approved” claims  
- [ ] Packages match catalogue and situation; decline-sales respected  
- [ ] Complex / unsupported scenarios escalate (offshore trusts, etc.)  

**Blocker:** material tax error or unsuitable package recommendation.

---

## 7. Outstanding security and infrastructure (Toxel)

1. Edge / Redis (or equivalent) **shared** rate limits across replicas  
2. Shared durable lead store if multiple instances  
3. Correct `CONCIERGE_TRUST_PROXY` behind load balancer  
4. Secrets only via vault/platform — never git  
5. Production cannot use mock LLM (`boot_guard` enforces)  
6. Acknowledge [TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md](./TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md)

---

## 8. Production security advisory (summary)

- Prior customer-facing hosts showed insecure defaults (`env=development`, possible mock LLM, weak CORS).  
- This RC hardens chat rate limits, session ownership, lead abuse caps, analytics bounds, quarantine path containment, and boot guards.  
- **Do not cut over production** until advisory items, staging proof, devices, and Asim are complete.

Full text: [TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md](./TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md)

---

## 9. Rollback

1. Keep previous known-good image/SHA tagged before cutover.  
2. Point upstream back to previous digest; verify `/api/v1/health`.  
3. Do not leave mixed API/widget SHAs.  

Detail: [TOXEL_RC_ROLLBACK.md](./TOXEL_RC_ROLLBACK.md)

---

## 10. Production approval conditions (all required)

1. CI green on the **approved freeze SHA**  
2. Staging exact-SHA deploy + website embed evidence  
3. Physical device CX / scroll signed  
4. Asim tax + package sign-off  
5. Security advisory + infrastructure controls acknowledged  
6. Owner **written** production approval  
7. Model remains `gpt-4o-mini` unless separately approved  

Until then: **not production ready**. No merge to `main` from this instruction set. No production deploy from this document alone.

---

## Related docs (all on GitHub — no Cursor ZIP)

- [COMMAND12_FINAL_RELEASE_ASSURANCE.md](./COMMAND12_FINAL_RELEASE_ASSURANCE.md)  
- [COMMAND11_TOXEL_RELEASE_HANDOVER.md](./COMMAND11_TOXEL_RELEASE_HANDOVER.md)  
- [COMMAND11_CHECKLISTS.md](./COMMAND11_CHECKLISTS.md)  
- [RELEASE_IDENTITY.txt](./RELEASE_IDENTITY.txt)  
- [README.md](./README.md) (toxel folder index)
