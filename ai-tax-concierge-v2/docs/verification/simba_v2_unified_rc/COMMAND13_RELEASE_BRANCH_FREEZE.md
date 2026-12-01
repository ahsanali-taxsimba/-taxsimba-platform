# Command 13 — Final consolidated Toxel release branch

| Field | Value |
|---|---|
| Branch | `release/simba-unified-v2-final` |
| Freeze source tip (PR #47) | `e7284ccb0d5bb2710d972a7ef5332e259f977304` |
| GitHub | https://github.com/ahsanali-taxsimba/-taxsimba-platform/tree/release/simba-unified-v2-final |
| Model | `gpt-4o-mini` unchanged |
| Merge to main | **No** |
| Production deploy | **No** |

## Pre-branch verification

1. **PR #47 tip** `e7284cc` includes Commands 1–12 functional/docs ancestors (cmd1 `dc54442` … cmd12 docs).  
2. **No blind merge** of older SIMBA PRs — content already consolidated on #47.  
3. Feature contracts present: unified chat, scroll positioning, memory, tax/MTD tools, catalogue packages, branding + 3 cards, cmd8+cmd10 security.  
4. Diff vs PR #47 base: only `ai-tax-concierge-v2/` + `.github/workflows/simba-ci.yml`.  
5. No tracked secrets; untracked `cmd3-ui-demo.mp4` and runtime probe file **not** shipped.  
6. Regression/security suites and live OpenAI results recorded below after Command 13 verification.

## Authorisation notice for Toxel

**Only** `release/simba-unified-v2-final` is authorised for SIMBA staging and acceptance. Previous SIMBA branches/PRs must not be deployed separately.

## Command 13 verification (release branch)

| Check | Result |
|---|---|
| Vitest (full) | **664/664 PASS** |
| `tsc -p tsconfig.build.json` (CI typecheck) | **PASS** |
| `npm run typecheck` (includes audit scripts) | **FAIL (pre-existing scripts TS)** — not used by CI; not a release blocker |
| Security cmd8 + cmd10 + `security_suite` | **PASS** (13 + 26) |
| Live OpenAI smoke (`npm run live:openai`) | **COMPLETED** · `all_live=true` · connectivity OK · model `gpt-4o-mini` |
| Live accuracy soft flags (Asim) | `sa_register`, `sa_paper`, `property_allowance` |
| Browser scroll evidence re-run | contracts PASS; Chromium metrics refreshed |
| Secrets / unrelated files | untracked mp4 + runtime probe **excluded** from release |

Evidence: `docs/verification/simba_v2_unified_rc/live/command13/C13_LIVE_OPENAI_SMOKE.json`

## Freeze

Application code frozen at PR #47 tip `e7284cc`. Command 13 adds documentation + verification evidence only. Any later defect fix requires a **new approved release SHA**.
