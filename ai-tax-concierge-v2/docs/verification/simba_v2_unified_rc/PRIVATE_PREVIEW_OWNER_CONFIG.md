# Private Cursor preview — owner approval pack

## Purpose
Authenticated, non-production CX preview of PR #47 SIMBA RC for desktop + physical iPhone testing.

## Required owner choices
1. Confirm publish of project `ai-tax-concierge-v2/backend-node` as **`simba-rc-private-preview`**.
2. Set visibility to **private** (or team if offered — never public unrestricted).
3. Accept Cursor publishing terms in the Publish dialog.
4. Add dedicated non-production **`OPENAI_API_KEY`** in the App Secrets secure form (not chat).

## Runtime controls
- `CONCIERGE_FORCE_MOCK_LLM=false` only with the dedicated key  
- `CONCIERGE_ENV=development` (non-prod)  
- No production database URL  
- No live payment / Stripe production keys  
- Synthetic test conversations only  
- Health endpoint must show RC `version` + `release.git_sha` matching the tested tip  

## Verification before approving
- [ ] `/api/v1/health` returns `llm_mode` expected for the bound key  
- [ ] Welcome + permanent contact cards load  
- [ ] General MTD dates answer without income interrogation  
- [ ] Property repairs answer without SA amount probe  
- [ ] Package cards suppressed when customer declines sales  
- [ ] iPhone Safari keyboard / scroll behaviour checked  

## Out of scope
Production deploy, merge to main, production model change, unrestricted public preview.
