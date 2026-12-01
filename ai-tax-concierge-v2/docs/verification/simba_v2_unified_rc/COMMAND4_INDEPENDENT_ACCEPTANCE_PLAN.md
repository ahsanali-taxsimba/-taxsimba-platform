# Command 4 — Independent acceptance testing plan

**RC under test:** `0.5.0-rc2` · commit `4d16202` · PR #47  
**Production model:** `gpt-4o-mini` (do not change)  
**Merge/deploy:** forbidden in this phase  

---

## Phase 0 — Secure configuration (blocker)

1. Follow `COMMAND4_SECURE_OPENAI_CONFIG.md`.
2. Set dedicated non-production `OPENAI_API_KEY` in Cursor environment secrets.
3. Set `CONCIERGE_FORCE_MOCK_LLM=false` (or unset) for the live acceptance run only.
4. Verify key presence without printing the value.
5. **Stop condition:** if key unavailable → mark live OpenAI **BLOCKED** (not PASSED).

---

## Phase 1 — Real OpenAI integration (agent / staging)

| Step | Command / action | Evidence |
|---|---|---|
| 1.1 Live RC suite | `npm run live:openai:rc-acceptance` | `docs/verification/simba_v2_unified_rc/live/RC_LIVE_ACCEPTANCE_LATEST.json` |
| 1.2 Engine benchmark | `npm run benchmark:models:engine` | `.../live/RC_MODEL_BENCHMARK_ENGINE_LATEST.json` |
| 1.3 Optional legacy harness | `npm run live:openai` | existing verification JSON |

### Must record per turn (sanitised)
- Journey / scenario ID  
- Model id  
- Commit SHA  
- `trace` (`openai_called`, `path`, `tools_used`, `tool_rounds`, `reason`)  
- Expected vs actual excerpt  
- Pass/Fail  
- Latency  

**Do not** count Vitest mock results as live AI evidence.

### Suite coverage map
| Capability | Journey IDs |
|---|---|
| Function calls / tool loop | LIVE-TOOL-LOOP-VAT, BM tool scenarios |
| Conversation memory | LIVE-SE-CALC-MEMORY, LIVE-SHORTCIRCUIT-THEN-NATURAL, BM-MEMORY |
| Tax calculations | LIVE-SE-CALC-MEMORY, BM-IT-65000, BM-CLASS4-34000 |
| MTD eligibility | LIVE-MTD-PAYE, LIVE-MTD-LANDLORD |
| Package recommendations | LIVE-PACKAGE-AFTER-OBLIGATION, BM-PACKAGE |
| Recommendation suppression | LIVE-ARITH-NO-PACKAGE, BM-NO-PACKAGE |
| Short-circuit + natural follow-up | LIVE-SHORTCIRCUIT-THEN-NATURAL (+ mock `shortcircuit_context` tests) |

---

## Phase 2 — Asim tax review (held-out)

1. Provide `HELD_OUT_ACCEPTANCE.md` unchanged (no prompt tuning against it).
2. Asim independently reviews expected figures H-01…H-09.
3. Optionally run the same prompts against live RC and attach actual answers **after** Asim locks expectations.
4. Asim signs PASS / FAIL / CONDITIONAL per row.

---

## Phase 3 — Catalogue owner review

1. Use `COMMAND4_CATALOGUE_VERIFICATION.md`.
2. Owner confirms names, prices, VAT notes, destinations.
3. Owner decides which inclusion bullets may be customer-facing.
4. Confirm consultation booking live vs stub.

---

## Phase 4 — CX browser (desktop + real iPhone)

| Environment | Use |
|---|---|
| Local `http://127.0.0.1:8091/widget/chat.html` | Desktop engineering only |
| Cursor **private** published preview (optional) | Signed-in reviewers; requires bound `OPENAI_API_KEY` |
| Toxel **staging** HTTPS URL | Preferred for real iPhone Safari + desktop |

### CX checklist
- [ ] Welcome: logo, green brand, SIMBA title, optional email  
- [ ] Permanent WhatsApp / Enquiry / Book Advice under composer  
- [ ] WhatsApp opens authorised business number  
- [ ] Short + long answers; reading position  
- [ ] Package card only when relevant  
- [ ] No Full Workspace  
- [ ] iPhone Safari keyboard open/close (physical)  
- [ ] Desktop responsive layout  

Existing engineering screenshots/recording: see `COMMAND4_EVIDENCE_INDEX.md` (emulated mobile ≠ physical).

---

## Phase 5 — Staging rollback drill (Toxel; no production)

Follow `COMMAND4_STAGING_ROLLBACK_DRILL.md` on staging only.

---

## Phase 6 — Gate decision

Release consideration only if:

- Live OpenAI suite **PASS** (not mock)  
- Asim held-out **PASS**  
- Catalogue owner **PASS**  
- Physical CX on staging **PASS** (or explicit waiver)  
- Staging rollback drill **PASS**  
- CI green on RC tip  
- Production model unchanged  

Otherwise remain **not approved for release**.
