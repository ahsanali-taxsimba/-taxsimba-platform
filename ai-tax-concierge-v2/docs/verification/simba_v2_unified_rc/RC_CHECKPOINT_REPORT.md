# SIMBA Unified RC — Checkpoint report

**Branch:** `cursor/simba-v2-unified-rc-6522`  
**Baseline:** PR #46 `b3d5dc5` (ancestry includes #35/#45)  
**Version:** `0.5.0-rc1`  
**Production model:** unchanged (`gpt-4o-mini`)  
**Merge/deploy:** not performed  

## Workstream status

| WS | Focus | Status |
|---|---|---|
| 1 | Unified UI + permanent contact cards | Done in widget |
| 2 | OpenAI-led orchestration + tools + trace | Done (hybrid; calc tools deterministic) |
| 3 | Conversation state / corrections | Done (`conversation_state.ts`) |
| 4 | Versioned tax tools | Done (IT, Class 4, MTD, arithmetic) |
| 5 | Package gate / catalogue | Preserved + arithmetic suppression |
| 6 | Model benchmark harness | Script ready (`npm run benchmark:models`) — no prod change |
| 7 | Mobile scroll / composer | Done in chat-panel |
| 8 | CI | `.github/workflows/simba-ci.yml` |
| 9 | Release identity + boot guard | Health `release` + `widget` hashes |
| 10 | Security/privacy | Session delete, scrubbers retained; boot guard |
| 11 | Toxel RC pack | `TOXEL_RC_DEPLOY.md` + `TOXEL_RC_ROLLBACK.md` |

## Tests

- Vitest (mock): **608/608 passed**
- Typecheck: `tsc -p tsconfig.build.json --noEmit` clean
- Live OpenAI / browser E2E on staging: **blocked on Toxel secrets/host**
- Model benchmark live run: **requires OPENAI_API_KEY** (harness only)

## Known limitations

- Full OpenAI tool-calling API (function calling loop) not yet wired — tools run server-side and are injected / composed; openai path uses tool bundle in system prompt.
- VAT obligation calculator beyond corpus retrieval not expanded in this RC.
- Asim must independently review locked calculation expectations (`HELD_OUT_ACCEPTANCE.md`).
- Live widget lineage still unresolved (Toxel).

## Toxel blockers (unresolved)

Live SHA/digest; env=development on customer domain; widget ownership; Full Workspace auth path; staging secrets; cutover authority.
