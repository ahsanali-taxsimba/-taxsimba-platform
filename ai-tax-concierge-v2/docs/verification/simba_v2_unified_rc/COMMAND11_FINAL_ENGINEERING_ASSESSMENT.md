# Command 11 — Final principal engineering assessment

**PR #47** · Branch `cursor/simba-v2-unified-rc-6522` · Model `gpt-4o-mini` unchanged  

## Architecture

SIMBA remains a **hybrid** conversational system:

- **OpenAI** handles natural language, multi-turn context, corrections, and soft guidance.  
- **Deterministic tools / decision policy / general_tax_info** remain authoritative for eligibility, calculations, verified pricing, and educational HMRC-grounded topics.  
- OpenAI-bypass routes are justified when inventing an answer would be unsafe (tax math, MTD thresholds, catalogue prices, ops).  

Residual risk: over-clarification can still appear on edge personas; flagged for Asim rather than silenced by test-specific hardcoding.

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

Workspace (`concierge.js`) and chat panel share **question-near-top** behaviour. Generation-time `scrollIntoView({block:'end'})` removed. Browser evidence: `userVisible=true`, `not_forced_to_bottom=true`, `manual_scroll_respected=true` at mobile 390×844. Physical device retest required.

## Security

Seven prior findings remain covered (Command 8 + 10). Suites green. Residual: multi-instance limits, zod advisory.

## Diff hygiene

Release content is confined to `ai-tax-concierge-v2/` concierge/widget/docs. Do **not** ship unrelated `cmd3-ui-demo.mp4` or production TaxSimba systems. No new hosting dependency required for Toxel staging.

## Verdict

**Staging candidate for Toxel integration** after exact-SHA deploy.  
**Not production ready** until staging acceptance, physical device CX, Asim tax review, and owner approval complete.

No merge · no production deploy · no public publish · no production model change.
