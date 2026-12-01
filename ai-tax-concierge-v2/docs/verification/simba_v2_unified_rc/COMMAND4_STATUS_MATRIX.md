# Command 4 — Status matrix

**RC tip at preparation:** branch `cursor/simba-v2-unified-rc-6522` · base engineering commit `4d16202` (+ Command 4 prep commits)  
**No merge / no deploy / production model unchanged**

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Secure OpenAI key configuration instructions | **PASS** (docs ready) | `COMMAND4_SECURE_OPENAI_CONFIG.md` |
| 2 | Cursor secret injection support confirmed | **PASS** (capability yes; value empty) | Injected name present; len=0 |
| 2b | Persistent staging required for physical iPhone CX | **PASS** (assessment: recommended/required) | `COMMAND4_CX_PREVIEW.md` |
| 3 | Real OpenAI integration suite prepared | **PASS** (harness ready) | `npm run live:openai:rc-acceptance` |
| 3b | Real OpenAI suite executed | **BLOCKED** | `live/RC_LIVE_ACCEPTANCE_BLOCKED.json` |
| 4 | Short-circuit does not break context | **PASS** (mock regression) | `tests/shortcircuit_context.test.ts` |
| 5 | Model benchmark prepared (engine path) | **PASS** (harness ready) | `npm run benchmark:models:engine` |
| 5b | Model benchmark executed | **BLOCKED** | no key |
| 6 | Non-prod browser preview for real iPhone + desktop | **BLOCKED** (no staging/public HTTPS yet); desktop loopback available | `COMMAND4_CX_PREVIEW.md` |
| 7 | Prior UI screenshots + recording provided | **PASS** | `COMMAND4_EVIDENCE_INDEX.md` |
| 8 | HELD_OUT_ACCEPTANCE.md for Asim | **PASS** (provided; review pending) | `HELD_OUT_ACCEPTANCE.md` |
| 8b | Asim sign-off | **BLOCKED** | awaiting Asim |
| 9 | Catalogue names/prices/destinations vs packages.json | **PASS** (repo catalogue) | `COMMAND4_CATALOGUE_VERIFICATION.md` |
| 9b | Owner inclusion / live overlay confirmation | **BLOCKED** | awaiting owner/Toxel |
| 10 | CI on `4d16202` | **PASS** | 5/5 green |
| 11 | Permanent contact cards functional | **PASS** (hrefs present) | screenshots + `COMMAND4_CONTACT_CARDS.md` |
| 11b | WhatsApp number authorised | **BLOCKED** | awaiting owner confirm of `+44 20 8087 4308` |
| 12 | Staging rollback drill prepared | **PASS** (procedure) | `COMMAND4_STAGING_ROLLBACK_DRILL.md` |
| 12b | Staging rollback drill executed | **NOT TESTED** | no staging access |

## Explicit non-claims

- Mock Vitest ≠ live AI evidence.  
- RC not approved for release.  
- Production not touched.
