# Command 6 — Independent intelligence stress test evidence

**Commit:** (see tip after push)  
**PR #47** · **No merge / no production deploy** · **Prod model unchanged**

## Memory regression

Natural money parser distinguishes amounts from tax years. Unit tests cover:

41000, 41,000, 41k, 41 thousand, £41,000, 45 grand, multi-income corrections.

## Held-out live 100

- Frozen pack: `live/HELDOUT_LIVE_100_FROZEN.json`  
- Result: **FAIL 12 / 107 runs** (2 unique defect classes; details in staging readiness report)  
- Failures preserved: `live/RC_HELDOUT100_FAILURES.json`  
- **No implementation tuning against held-out set**

## Broader benchmark

- gpt-4o-mini **20/20**, gpt-4o **20/20**  
- Recommend keep **gpt-4o-mini**  
- Cumulative test spend still ≪ $10

## Evidence files for download

See `/opt/cursor/artifacts/command6-evidence.zip` and repo paths under `docs/verification/simba_v2_unified_rc/`.
