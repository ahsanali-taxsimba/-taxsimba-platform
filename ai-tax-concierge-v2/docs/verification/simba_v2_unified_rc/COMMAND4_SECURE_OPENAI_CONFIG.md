# Command 4 — Secure OpenAI configuration (RC environment)

**Target RC:** `0.5.0-rc2` / commit `4d16202` (PR #47)  
**Goal:** enable real OpenAI integration tests without exposing the key in chat, source, GitHub, logs, or browser assets.

---

## 1. Exact secure configuration instructions

### A. Create a dedicated testing key (OpenAI side)

1. In the OpenAI dashboard, create a **new project** or key named e.g. `taxsimba-simba-rc-acceptance` (not the production key).
2. Restrict the key if available (models, rate limits, project budget).
3. Copy the key **only** into Cursor’s secret store (next step).  
   **Never** paste it into Slack, GitHub issues, PR comments, `.env` committed to git, or this chat.

### B. Inject the secret into this Cursor Cloud environment (preferred)

This environment already lists `OPENAI_API_KEY` under injected secret names, but the **value length is currently 0**.

1. Open the Cloud Agents environment secrets UI:  
   https://cursor.com/dashboard/cloud-agents/environments/e/4526575d-ab98-11f1-b532-320a589b8025  
   (or Cursor → Cloud Agents → this environment → Secrets)
2. Set secret name exactly: `OPENAI_API_KEY`
3. Paste the dedicated **non-production** key value there.
4. Optionally set:
   - `CONCIERGE_FORCE_MOCK_LLM` = `false` (or delete/unset it for live runs)
   - `OPENAI_MODEL` = `gpt-4o-mini` (production default — do not change for acceptance unless benchmarking separately)
   - `CONCIERGE_ENV` = `staging` or `development` (never claim production)
5. **Restart / re-run** the Cloud Agent (or a follow-up message) so the new secret is injected into the VM. Secrets set after boot may not appear until a new run.

### C. Verify injection without printing the key

On the agent VM after restart, run only:

```bash
python3 - <<'PY'
import os
k = os.environ.get("OPENAI_API_KEY") or ""
print("openai_key_present", bool(k))
print("openai_key_len", len(k))
print("openai_key_prefix_ok", k.startswith("sk-") if k else False)
print("force_mock", os.environ.get("CONCIERGE_FORCE_MOCK_LLM"))
PY
```

Expected for live acceptance: `openai_key_present True`, `force_mock` empty or `false`.

### D. Hard rules (do not violate)

| Do | Do not |
|---|---|
| Store key only in Cursor environment secrets | Commit `.env` with real keys |
| Use a dedicated RC/test key | Reuse production key |
| Log `sk-...` fingerprints only if already redacted in code | Print full key in chat, CI logs, screenshots |
| Keep browser assets free of secrets | Put `OPENAI_API_KEY` in `NEXT_PUBLIC_*` / widget JS |
| Keep GitHub Actions secrets separate if CI live jobs are added later | Echo secrets in workflow logs |

### E. Local developer machine (optional alternative)

If running outside Cursor Cloud:

```bash
# shell session only — never commit
export OPENAI_API_KEY='…paste locally…'
export CONCIERGE_FORCE_MOCK_LLM=false
export CONCIERGE_ENV=development
export OPENAI_MODEL=gpt-4o-mini
cd ai-tax-concierge-v2/backend-node
npm run live:openai:rc-acceptance
npm run benchmark:models:engine
```

Prefer Cursor secrets over local files. If a local `.env` is used, ensure it is gitignored (already expected) and never attach it to PR evidence.

---

## 2. Does this Cursor environment support secure secret injection?

| Capability | Status |
|---|---|
| Cursor Cloud Agent secret injection by name | **Yes** — `CLOUD_AGENT_INJECTED_SECRET_NAMES` already includes `OPENAI_API_KEY` |
| Value currently available on this VM | **No** — length `0` → live OpenAI **BLOCKED** until user sets the value in the dashboard |
| `CONCIERGE_FORCE_MOCK_LLM` | Currently `true` (forces mock even if a key appears) |
| App Secrets (`bind-app-secrets` / publish-app) | Separate path for **published Cursor apps**; also supports `OPENAI_API_KEY` binding for a published preview backend |
| Network egress to OpenAI | Environment egress is **not restricted** (`allow-all` / unrestricted) |

### Is a persistent staging environment required?

| Need | Recommendation |
|---|---|
| One-shot live API tests + benchmark from this agent | **No** — Cursor secret injection on this environment is sufficient once the key value is set and mock force is disabled |
| Independent CX testing on a **real iPhone** + desktop over the public internet | **Yes, strongly recommended** — use either (a) Cursor **private** published preview with bound secrets, or (b) Toxel **staging** host. Loopback `127.0.0.1` is not reachable from a physical iPhone |
| Production cutover / rollback drill | **Yes** — Toxel staging is required; this agent must not touch production |

---

## 3. After the key is available — run order

1. Confirm key presence (section 1C).  
2. `npm run live:openai:rc-acceptance` → writes sanitised JSON under `docs/verification/simba_v2_unified_rc/live/`  
3. `npm run benchmark:models:engine` → compares models via the **full ConversationalEngine** (tool loop), production model unchanged  
4. Attach reports to independent acceptance pack; Asim reviews `HELD_OUT_ACCEPTANCE.md` separately  

**Mock Vitest results must not be counted as live AI evidence.**
