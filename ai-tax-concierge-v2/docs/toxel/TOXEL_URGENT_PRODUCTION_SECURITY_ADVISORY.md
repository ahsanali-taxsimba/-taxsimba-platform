# URGENT — Production security advisory (Toxel)

**Classification:** Urgent remediation / verification  
**Source RC:** PR #47 tip `29529dd` (hardening in `e49a9c6`)  
**Scope:** Read-only code assessment — **no intrusive production testing was performed**  
**Audience:** Toxel / TaxSimba ops / security owners  

---

## Summary

If the **live production** Node SIMBA / AI Tax Concierge service is running an Express build **without** the Command 8 hardening from `e49a9c6`, the following classes of issue **likely still affect production** and should be verified against the live image digest / Git SHA immediately.

Do **not** treat private Cursor preview as production remediation.

---

## Affected endpoints (pre-hardening surface)

| Endpoint | Risk if unpatched |
|---|---|
| `POST /api/v1/chat` | Rate-limit bypass by rotating `session_id`; unbounded session creation / OpenAI spend risk |
| `POST /api/v1/journeys/start` / `advance` | Same rate-limit / session patterns |
| `POST /api/v1/sessions/handoff` | Create handoff using only `session_id` → history exposure via consume |
| `POST /api/v1/sessions/handoff/consume` | Returns full conversation history for a valid handoff token |
| `POST /api/v1/sessions/delete` | Delete conversation with only `session_id` |
| `GET /api/v1/sessions/:session_id` | Metadata confirmation without ownership proof |
| `POST /api/v1/leads` | Unbounded on-disk lead growth if no hard cap |

---

## Required verification (read-only / controlled)

1. Confirm **exact production Git SHA / container digest** for the Node concierge service.  
2. Diff against `e49a9c6` for presence of:
   - IP-keyed chat rate limiter (not `ip:session_id` only)
   - Session owner-token checks on chat continue / delete / handoff / GET
   - Lead hard capacity + retention
   - Production CORS without `null` / `*` / unintended localhost
3. Confirm whether production sets `CONCIERGE_TRUST_PROXY` correctly behind the real edge.  
4. Confirm lead storage path is not world-readable and SMTP is the approved channel only.  
5. Review access logs for anomalous `session_id` cardinality per IP (indicator of limit bypass).

---

## Recommended remediation

1. **Deploy** the Command 8 security hardening (`e49a9c6` or later on PR #47) to **staging first**, then production, under normal change control.  
2. Ensure widgets send `X-Simba-Owner-Token` (updated `chat-panel.js` / `concierge.js`).  
3. For **multi-instance** production: place shared rate limiting at the edge (or Redis) — in-process maps alone do not coordinate across replicas.  
4. Rotate any suspected exposed session/handoff material if abuse is confirmed.  
5. Keep production model **`gpt-4o-mini`** unless a separate model change is approved.  

---

## What this advisory is not

- Not a production outage declaration  
- Not authority to merge PR #47 without owner acceptance  
- Not a claim that production was live-tested for exploitability  

**Contact path:** TaxSimba ops / Toxel on-call with this advisory + production SHA evidence.
