# Command 4 — Staging rollback drill (no production)

**Authority:** Toxel staging only.  
**Forbidden:** production hosts, production secrets, production DNS cutover.

## Preconditions

- [ ] Staging API + widget already deployable independently of production  
- [ ] Known-good previous staging SHA/image pinned (`PREV_SHA`)  
- [ ] RC candidate SHA pinned (`RC_SHA` = `4d16202` or later tip)  
- [ ] Staging `OPENAI_API_KEY` is a **non-production** key  
- [ ] Health endpoint returns `release.git_sha` and `version`

## Drill steps (record timestamps Europe/London)

1. **Baseline**  
   - `GET https://<staging>/api/v1/health` → note `version`, `git_sha`, `llm_mode`  
   - Open `https://<staging>/widget/chat.html` → confirm chat responds  

2. **Deploy RC**  
   - Deploy `RC_SHA` frontend+backend together  
   - Health shows `0.5.0-rc2` (or newer RC) and matching SHA  
   - Smoke: arithmetic £41,000; Income Tax £13,432; WhatsApp/Enquiry/Book Advice links  

3. **Rollback**  
   - Switch staging upstream/image back to `PREV_SHA` (both API and `/widget/*`)  
   - Target ≤ 5 minutes  

4. **Verify rollback**  
   - Health returns previous `version` / `git_sha`  
   - Chat responds; marketing/compat routes still 200 if present on staging  

5. **Optional re-deploy RC** for continued acceptance  

6. **Record** operator, from-SHA, to-SHA, durations, screenshots of health JSON  

## Evidence template

```
Drill date (Europe/London):
Operator:
Staging host:
PREV_SHA:
RC_SHA:
Deploy RC start/end:
Rollback start/end:
Health before / after RC / after rollback: (attach JSON)
Result: PASS | FAIL
Notes:
```

## Status on this agent

**NOT TESTED** — no staging access from this Cloud Agent. Procedure prepared for Toxel.
