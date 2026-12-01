# Command 11 — Acceptance checklists (Toxel / Asim / Owner)

## A. Mobile and desktop CX (Toxel — physical devices required)

- [ ] iPhone Safari: question near top after submit; no force-scroll to bottom during/after answer  
- [ ] Android Chrome: same  
- [ ] Desktop Chrome/Edge/Firefox: same  
- [ ] Manual scroll up/down during and after answer is respected  
- [ ] Mobile keyboard open/close does not yank viewport to bottom  
- [ ] Orientation change preserves reading position  
- [ ] Header, composer, optional email, WhatsApp / Enquiry / Book Advice remain visible  
- [ ] Only conversation body scrolls; no horizontal overflow on long answers/tables  
- [ ] New conversation / delete / session restore behave correctly  
- [ ] Unified embed entry (`embed.js` → `chat.html`) matches standalone chat behaviour  

**Blocker:** any forced scroll that hides the start of the answer.

## B. Tax accuracy (Asim — independent human review)

Review `live/command11/C11_CUSTOMER_JOURNEYS_50_LIVE.json` rows with `flag_for_asim_review` containing `tax_accuracy` or `package_suitability`:

- [ ] SA vs MTD distinctions correct for tax year  
- [ ] Qualifying income uses gross/turnover before expenses  
- [ ] Corrections replace the right fact without wiping unrelated facts  
- [ ] No fabricated figures, prices, URLs, or HMRC-approval claims  
- [ ] Package recommendations match verified catalogue and customer situation  
- [ ] Escalation to accountant when complexity exceeds SIMBA scope  

**Blocker:** any material tax or unsuitable package error.

## C. Staging smoke (Toxel — after exact SHA deploy)

- [ ] `/api/v1/health` OK on staging  
- [ ] Website embed loads unified SIMBA  
- [ ] Live OpenAI mode with dedicated testing key  
- [ ] Owner-token continue works across turns  
- [ ] Lead capture writes without silent drop  
- [ ] Ops routes reject without token  
- [ ] CORS limited to staging origins  

## D. Production smoke (only after gates A–C + owner approval)

- [ ] Confirm production digest/SHA includes Command 8 + 10 + 11  
- [ ] Trust proxy / edge rate limits configured  
- [ ] No mock LLM in production  
- [ ] Model still `gpt-4o-mini` unless separately approved  
- [ ] Rollback plan rehearsed  

## E. Approval gates

1. CI green on release SHA  
2. Staging exact-SHA deploy + website integration evidence  
3. Physical device CX + scroll signed  
4. Asim tax/package sign-off  
5. Security advisory acknowledged  
6. Owner written production approval  

Until complete: **not production ready**.
