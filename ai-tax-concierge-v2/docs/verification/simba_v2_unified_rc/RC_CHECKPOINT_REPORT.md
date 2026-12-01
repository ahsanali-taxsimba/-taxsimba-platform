# SIMBA Unified RC — Checkpoint report

**Branch:** `cursor/simba-v2-unified-rc-6522`  
**Baseline:** PR #46 `b3d5dc5` (ancestry includes #35/#45)  
**Version:** `0.5.0-rc2` (Command 3 intelligence integration on PR #47)  
**Production model:** unchanged (`gpt-4o-mini`)  
**Merge/deploy:** not performed  

## Workstream status

| WS | Focus | Status |
|---|---|---|
| 1 | Unified UI + permanent contact cards | Done in widget |
| 2 | OpenAI-led orchestration + validated tool loop + trace | Done (`completeWithTools` + allow-listed tools) |
| 3 | Conversation state / corrections | Done (`conversation_state.ts`) |
| 4 | Versioned tax tools | Done (IT, Class 4 + rates, MTD, arithmetic, VAT/deadlines) |
| 5 | Package gate / catalogue tool | Done (`taxsimba_package_lookup`) |
| 6 | Model benchmark harness | Script ready — live run **BLOCKED** (no key) |
| 7 | Mobile scroll / composer | Done in chat-panel; physical keyboard **NOT TESTED** |
| 8 | CI | `.github/workflows/simba-ci.yml` |
| 9 | Release identity + boot guard | Health `release` + `widget` hashes |
| 10 | Security/privacy | Session delete, scrubbers retained; boot guard; security suite PASS |
| 11 | Toxel RC pack | `TOXEL_RC_DEPLOY.md` + `TOXEL_RC_ROLLBACK.md` |

## Tests

- Vitest (mock): **626/626 passed**
- Typecheck: `tsc -p tsconfig.build.json --noEmit` clean
- Integrated journeys: `tests/customer_journeys_integrated.test.ts`
- Tool loop: `tests/openai_tool_loop.test.ts`
- Live OpenAI / staging E2E: **BLOCKED** (`OPENAI_API_KEY` empty)
- Model benchmark live run: **BLOCKED**
- Browser evidence: `docs/verification/command3_ui/` + `COMMAND3_VERIFICATION_REPORT.md`

## Known limitations

- Live OpenAI tool-loop behaviour is implemented but **not proven** without credentials.
- Physical iOS/Android keyboard and orientation: **NOT TESTED**.
- Streaming scroll-position UX under live generation: **NOT TESTED**.
- Asim must independently review locked calculation expectations (`HELD_OUT_ACCEPTANCE.md`).
- Live widget lineage still unresolved (Toxel).
- Staging rollback drill: **NOT TESTED**.

## Toxel blockers (unresolved)

Live SHA/digest; env=development on customer domain; widget ownership; Full Workspace auth path; staging secrets; cutover authority.
