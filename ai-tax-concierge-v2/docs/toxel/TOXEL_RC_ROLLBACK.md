# SIMBA Unified RC — Rollback procedure

## Preconditions

- Previous known-good image/SHA pinned before cutover.  
- No destructive SIMBA database migrations in this RC (in-memory sessions + runtime overlay files only).  
- Runtime overlays (`CONCIERGE_RUNTIME_DIR`) preserved across rollback.

## Procedure (target ≤ 5 minutes)

1. Switch nginx/upstream (or container tag) back to the previous pinned SHA/image for **both** API and `/widget/*`.  
2. Confirm `GET /api/v1/health` returns the previous `version` / `release.git_sha`.  
3. Confirm homepage embed loads and `/api/v1/chat` responds.  
4. Confirm marketing `/api/compat` and registration flows still 200.  
5. Record rollback time, from-SHA, to-SHA, and operator.

## Staging drill (required before production cutover)

Execute the procedure on staging: deploy RC → verify → roll back → verify previous health → re-deploy RC if needed. Attach timestamps to the acceptance pack.

## Data notes

- Browser `localStorage` chat history is device-local; rollback does not restore it.  
- Server session store is in-memory unless Toxel adds shared store — expect session reset on process recycle.
