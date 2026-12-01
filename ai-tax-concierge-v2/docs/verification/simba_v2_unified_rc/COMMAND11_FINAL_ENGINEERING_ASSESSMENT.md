# Command 11 — Final principal engineering assessment

**PR #47** · Branch `cursor/simba-v2-unified-rc-6522` · Model `gpt-4o-mini` unchanged  

## Architecture

SIMBA remains a **hybrid / governed** conversational system (principal architecture review):

- **OpenAI** handles residual natural language, multi-turn context, corrections, and soft guidance when the cascade does not short-circuit.  
- **Deterministic tools / decision policy / general_tax_info** remain authoritative for eligibility, calculations, verified pricing, and educational HMRC-grounded topics.  
- OpenAI-bypass routes are **justified** for tax calc, MTD QI, SA/MTD definitive eligibility, catalogue pricing, consult honesty, existing-client routing, and clarifiers that refuse unsafe obligation conclusions.  
- API failure is **fail-closed** (503 / safe stop) — does not invent tax advice.  
- No test-ID-keyed hardcoded golden answers in production `src/`.

Residual architecture risks (not silent): cascade/regex order sensitivity; soft eligibility paths; parallel money parsers; narrow injection signatures; mild package follow-up nudges; LLM outage UX is hard-error rather than offline essay. Edge over-clarification is flagged for **Asim**, not silenced by test-specific hardcoding.

## Customer intelligence (50 fresh journeys)

| Metric | Result |
|---|---|
| Runs | 50 |
| Hard fails (reject_any / errors / privacy) | **0** |
| Soft keyword misses | Provisional — human review required |
| Prior held-out 107 | PASS |
| Prior fresh 105 | PASS |

Soft misses are **not** treated as automatic approval.

## CX / scroll

Workspace (`concierge.js`) and chat panel share **question-near-top** behaviour. Generation-time `scrollIntoView({block:'end'})` removed.

| Evidence | Result |
|---|---|
| Automated Chromium (puppeteer) @ 390×844 | `userVisible=true`, `not_forced_to_bottom=true`, `manual_scroll_respected=true` |
| Static contracts | No `scrollIntoView({block:'end'})` on generation path |
| Interactive desktop GUI probe | **Blocked by test-environment UI input issue** — not treated as an app defect; does **not** replace physical device sign-off |

**Blocker for production:** Toxel must repeat scroll/CX checks on physical iPhone, Android, and desktop browsers.

## Security

Seven prior findings remain covered (Command 8 + 10). Suites green. Residual: multi-instance limits, zod advisory.

## Diff hygiene

Release content is confined to `ai-tax-concierge-v2/` concierge/widget/docs. Do **not** ship unrelated `cmd3-ui-demo.mp4` or production TaxSimba systems. No new hosting dependency required for Toxel staging.

## Verdict

**Staging candidate for Toxel integration** after exact-SHA deploy.  
**Not production ready** until staging acceptance, physical device CX, Asim tax review, and owner approval complete.

No merge · no production deploy · no public publish · no production model change.
