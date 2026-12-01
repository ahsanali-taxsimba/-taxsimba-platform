# TOXEL — START HERE (SIMBA Unified V2 Final)

**This is the ONLY branch authorised for SIMBA staging deployment and acceptance testing.**  
Do **not** deploy older SIMBA branches or PRs separately (`cursor/simba-v2-*`, historical stacks, Cursor preview builds).  
Do **not** keep staging on superseded tip `59bf0c2`.

| Field | Value |
|---|---|
| **Release branch** | `release/simba-unified-v2-final` |
| **GitHub branch URL** | https://github.com/ahsanali-taxsimba/-taxsimba-platform/tree/release/simba-unified-v2-final |
| **Authorised deployment SHA** | `7e95ecd9d762b7a8bfcd1ed896c49f2a8cf170e3` |
| **Command 14 merge commit** | `8ea00ed6dc01ff1e0a0debbeacb39eeb65596908` |
| **Prior application freeze (PR #47)** | `e7284ccb0d5bb2710d972a7ef5332e259f977304` |
| **PR merged into release** | [#49](https://github.com/ahsanali-taxsimba/-taxsimba-platform/pull/49) |
| **Production model** | `gpt-4o-mini` (**do not change**) |
| **Product** | SIMBA — Your Digital Tax Assistant |
| **Scope** | `ai-tax-concierge-v2/` + SIMBA CI workflow only |
| **Production ready?** | **NO** |

> **Freeze rule:** Deploy this authorised SHA only. Any later defect fix needs a new approved release tip on **this same branch**. No new release branch. No merge to `main`. No production deploy from this document.

Command 14 detail: [COMMAND14_CUSTOMER_ACCEPTANCE_FIXES.md](./COMMAND14_CUSTOMER_ACCEPTANCE_FIXES.md)

---

## Command 14 — targeted staging acceptance checklist

Retest these on the **exact authorised SHA** (API + widget digest must match):

### A. Income classification & MTD (not only £51k)

- [ ] Bare “I earned £X in 2025/26 — MTD?” → asks income type; does **not** invent April 2027  
- [ ] PAYE-only salary + MTD? → PAYE is not qualifying income  
- [ ] Rental gross above/below £30k in 2025/26 → correct MTD band  
- [ ] Mixed PAYE + SE turnover → uses trading/property QI, not PAYE salary  
- [ ] Profit vs turnover → MTD uses turnover/gross  
- [ ] Occupation variants (Uber / landlord / freelancer) behave correctly  
- [ ] Labelled “qualifying income £X in 2024/25” → April 2026 when > £50k  

### B. Package recommendation consistency

- [ ] Reply name, price, package ID and card match (one catalogue recommendation)  
- [ ] SA “Get started” opens `https://www.taxsimba.co.uk/pricing` (packages visible)  
- [ ] MTD “Get started” opens `https://www.taxsimba.co.uk/making-tax-digital`  
- [ ] Customer can see the named package on that page and continue to Register  
- [ ] Broken/404 link complaint does **not** re-attach the same package card  

**Known website limitation (Toxel / TaxSimba site):** Register SPA (`/register?role=SA|MTD`) does **not** preserve SKU into checkout. SIMBA correctly names the package; the customer must select that package on Pricing / MTD, then register. There is no verified per-SKU Stripe checkout URL. Do not treat a marketing page 200 alone as a completed purchase proof — exercise the click path through Register.

### C. Customer experience

- [ ] Unified SIMBA chat only (no separate full workspace)  
- [ ] TaxSimba logo / branding preserved  
- [ ] Optional email field present  
- [ ] WhatsApp, Enquiry, Book Advice permanently visible  
- [ ] Latest question fully below fixed header; answer underneath; no force-scroll to bottom  
- [ ] Physical device re-check (iPhone Safari + Android Chrome)  

### D. Deploy identity

- [ ] `/api/v1/health` shows `llm_mode=openai`, `env=staging`, git SHA = authorised tip  
- [ ] Widget build hashes match the same tip  

---

## Deployment and environment

```bash
git fetch origin release/simba-unified-v2-final
git checkout release/simba-unified-v2-final
git rev-parse HEAD   # must equal authorised deployment SHA above
cd ai-tax-concierge-v2/backend-node
npm ci && npm run build && npm test
# ship matching ai-tax-concierge-v2/widget/** from the same SHA
```

| Variable | Required value |
|---|---|
| `CONCIERGE_ENV` | `staging` |
| `OPENAI_API_KEY` | staging-dedicated key |
| `OPENAI_MODEL` | `gpt-4o-mini` |
| `CONCIERGE_FORCE_MOCK_LLM` | `false` |
| `SIMBA_GIT_SHA` | authorised deployment SHA |
| `SIMBA_BUILD_TIME` | ISO timestamp |
| `CONCIERGE_CORS_ORIGINS` | staging origins only — **no `*`** |
| `CONCIERGE_OPS_TOKEN` | strong secret |
| `CONCIERGE_RUNTIME_DIR` | writable |
| `CONCIERGE_ENFORCE_BOOT_GUARD` | `true` recommended |
| `CONCIERGE_TRUST_PROXY` | correct hop count behind LB |

Health:

```bash
curl -sS https://<host>/api/v1/health | jq .
curl -sS https://<host>/api/v1/config | jq '{env,llm_mode,product,subtitle}'
```

More: [TOXEL_RC_DEPLOY.md](./TOXEL_RC_DEPLOY.md) · Rollback: [TOXEL_RC_ROLLBACK.md](./TOXEL_RC_ROLLBACK.md)  
Security: [TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md](./TOXEL_URGENT_PRODUCTION_SECURITY_ADVISORY.md)

---

## Production approval conditions (all required)

1. CI green on authorised SHA  
2. Staging exact-SHA deploy + website embed evidence  
3. Physical device CX / scroll signed  
4. Asim tax + package sign-off  
5. Security advisory + infrastructure controls acknowledged  
6. Owner **written** production approval  
7. Confirmed purchase journey acceptable given current TaxSimba register SKU limitation (or website fix shipped)

Until then: **not production ready**. No merge to `main`. No production deploy.
