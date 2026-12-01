# URGENT — Production security advisory (Toxel)

**Classification:** Urgent remediation / verification  
**Source RC:** PR #47 (Command 8 `e49a9c6` + Command 10 hardening on tip after this advisory update)  
**Scope:** Read-only code assessment — **no intrusive production testing was performed**  
**Audience:** Toxel / TaxSimba ops / security owners  

---

## Summary

If the **live production** Node SIMBA / AI Tax Concierge service is running an Express build **without** Command 8 (`e49a9c6`) and Command 10 hardening, the issue classes below **likely still affect production** and should be verified against the live image digest / Git SHA immediately.

Do **not** treat private Cursor preview as production remediation.

---

## Affected endpoints (pre-hardening surface)

### Command 8 class (session / chat / leads capacity)

| Endpoint | Risk if unpatched |
|---|---|
| `POST /api/v1/chat` | Rate-limit bypass by rotating `session_id`; unbounded session creation / OpenAI spend risk |
| `POST /api/v1/journeys/start` / `advance` | Same rate-limit / session patterns |
| `POST /api/v1/sessions/handoff` | Create handoff using only `session_id` → history exposure via consume |
| `POST /api/v1/sessions/handoff/consume` | Returns full conversation history for a valid handoff token |
| `POST /api/v1/sessions/delete` | Delete conversation with only `session_id` |
| `GET /api/v1/sessions/:session_id` | Metadata confirmation without ownership proof |
| `POST /api/v1/leads` | Unbounded on-disk lead growth if no hard cap |

### Command 10 class (analytics / quarantine / lead abuse)

| Endpoint / area | Risk if unpatched |
|---|---|
| `POST /api/v1/analytics/track` | Unrate-limited engagement ingestion; memory growth under bot flood |
| `GET /api/v1/analytics/summary` | Unauthenticated aggregate dump of redacted conversation analytics |
| `POST /api/v1/ops/hmrc/quarantine/:id/approve\|reject` | Path traversal via crafted `:id` if ops token leaked or mis-set; unsafe join into quarantine dir |
| `POST /api/v1/leads` | IP-rotation bypass of per-IP limits; no daily / process-global intake quota |

---

## Required verification (read-only / controlled)

1. Confirm **exact production Git SHA / container digest** for the Node concierge service.  
2. Diff against Command 8 + Command 10 for presence of:
   - IP-keyed chat rate limiter (not `ip:session_id` only)
   - Session owner-token checks on chat continue / delete / handoff / GET
   - Lead hard capacity + retention + **daily quota** + **global process limiter**
   - Analytics event cap / retention + track rate limits + **ops-auth summary**
   - Quarantine `containedJsonPath` / `assertSafeId`
   - Production CORS without `null` / `*` / unintended localhost
3. Confirm whether production sets `CONCIERGE_TRUST_PROXY` correctly behind the real edge.  
4. Confirm lead storage path is not world-readable and SMTP is the approved channel only.  
5. Review access logs for anomalous `session_id` cardinality per IP and analytics track volume.  
6. Confirm `CONCIERGE_OPS_TOKEN` is set only in secured staging/ops secret stores (never in bootstrap JSON).

---

## Recommended remediation

1. **Deploy** Command 8 + Command 10 security hardening from PR #47 to **staging first**, then production, under normal change control.  
2. Ensure widgets send `X-Simba-Owner-Token` (updated `chat-panel.js` / `concierge.js`).  
3. For **multi-instance** production: place shared rate limiting at the edge (or Redis) — in-process maps alone do not coordinate across replicas; lead daily counters need shared durable storage.  
4. Rotate any suspected exposed session/handoff/ops material if abuse is confirmed.  
5. Keep production model **`gpt-4o-mini`** unless a separate model change is approved.  
6. Track dependency residual: `zod` GHSA via `openai` — body-size + schema caps mitigate; plan non-breaking upgrade path.

---

## What this advisory is not

- Not a production outage declaration  
- Not authority to merge PR #47 without owner acceptance  
- Not a claim that production was live-tested for exploitability  
- Not a claim of production readiness  

**Contact path:** TaxSimba ops / Toxel on-call with this advisory + production SHA evidence.
