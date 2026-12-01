# SIMBA Unified RC — Toxel deployment package

**Status:** Release candidate for independent acceptance. **Do not treat automated tests as production readiness.**  
**Baseline:** PR #46 `b3d5dc5` + corrective commits on `cursor/simba-v2-unified-rc-6522`.  
**Production model:** remains `gpt-4o-mini` until separate approval.

## Outstanding Toxel dependencies (unresolved without evidence)

1. Exact live Git SHA / image digest currently on taxsimba.co.uk  
2. Reason `GET /api/v1/config` reports `env=development` on the customer domain  
3. Live widget ownership / build lineage (hashes do not match #46 tip)  
4. Full Workspace API path verification (authenticated)  
5. Staging configuration + secrets (`OPENAI_API_KEY`, `CONCIERGE_OPS_TOKEN`, CORS, runtime dir)  
6. Cutover authority and maintenance window  

## Environment requirements

| Variable | Staging/Production |
|---|---|
| `CONCIERGE_ENV` | `staging` or `production` (**not** `development`) |
| `OPENAI_API_KEY` | required |
| `OPENAI_MODEL` | `gpt-4o-mini` (until approved change) |
| `CONCIERGE_FORCE_MOCK_LLM` | `false` |
| `SIMBA_GIT_SHA` | deploy commit SHA |
| `SIMBA_BUILD_TIME` | ISO timestamp |
| `CONCIERGE_CORS_ORIGINS` | explicit origins (no `*`) |
| `CONCIERGE_OPS_TOKEN` | set |
| `CONCIERGE_HMRC_MONITOR_ENABLED` | as agreed |
| `CONCIERGE_CATALOGUE_SYNC_ENABLED` | as agreed |
| `CONCIERGE_RUNTIME_DIR` | writable |
| `WEBSITE_BASE_URL` | `https://www.taxsimba.co.uk` |
| `CONCIERGE_ENFORCE_BOOT_GUARD` | `true` recommended |

Boot guard refuses production-like/customer-host boots with development env, missing key, or force-mock.

## Health checks

```bash
curl -sS https://<host>/api/v1/health | jq .
# Expect: version 0.5.0-rc1 (or later RC), release.git_sha, widget hashes, llm_mode=openai, env≠development
curl -sS https://<host>/api/v1/config | jq '{env,llm_mode,model,product,subtitle}'
```

## Deploy steps (staging first)

1. Build backend-node (`npm ci && npm run build`) from the RC tag/commit.  
2. Ship matching `ai-tax-concierge-v2/widget/**` with the same commit (API + widget must not diverge).  
3. Set env vars above; start Node process.  
4. Run Vitest on the same commit; run optional `npm run live:openai` with staging key.  
5. Browser-check `/widget/chat.html`: welcome topics, permanent WhatsApp/Enquiry/Book Advice under composer, mobile scroll (question near top).  
6. Only after written acceptance: point taxsimba.co.uk upstream to this build.

## SEO / platform protection

- Do not alter Next.js marketing routes, `/api/compat`, registrations, payments, dashboards, sitemaps, or structured data in this RC except SIMBA embed loader consumption of `/widget/embed.js`.  
- `/widget/index.html` redirects to unified `chat.html` (Full Workspace removed).  
- Preserve canonical service URLs used by cards: WhatsApp `wa.me/442080874308`, `/contact-us`, `/tax-consultation-advice`.

## Rollback

See `TOXEL_RC_ROLLBACK.md`.
