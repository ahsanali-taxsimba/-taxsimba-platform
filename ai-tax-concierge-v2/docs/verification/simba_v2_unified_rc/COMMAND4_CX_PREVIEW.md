# Command 4 — Non-production CX preview options

## A. Desktop engineering preview (available now)

With the RC Node server running:

- URL: `http://127.0.0.1:8091/widget/chat.html`  
- Scope: desktop browsers on the agent/dev machine only  
- **Not reachable from a physical iPhone**

## B. Real iPhone + desktop independent testing (required for CX sign-off)

Choose one:

### Option 1 — Toxel staging (preferred)

1. Deploy RC tip to staging (API + widget).  
2. Provide HTTPS URL to reviewers (Asim / owner).  
3. Test on physical iPhone Safari and desktop Chrome/Safari.  
4. Keep `CONCIERGE_ENV=staging` and non-production OpenAI key.

### Option 2 — Cursor private published preview

1. Bind `OPENAI_API_KEY` for the published app (dedicated test key).  
2. Publish a private Cursor app from the agreed preview folder after commit/push.  
3. Reviewers open via Cursor signed-in private access.  
4. Confirm visibility **private** (not public) for acceptance.

**Current agent status:** physical iPhone preview URL **BLOCKED** until staging host or private publish with secrets is available.

## C. What not to do

- Do not expose production OpenAI keys to preview hosts.  
- Do not publish the preview as public while keys or customer data paths are involved.  
- Do not use production TaxSimba.co.uk for RC acceptance.
