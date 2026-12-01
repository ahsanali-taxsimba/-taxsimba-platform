# Command 4 — Permanent contact cards

## Destinations in RC widget (`chat.html` / `embed.js`)

| Card | Label | Destination in code |
|---|---|---|
| WhatsApp | Message Us | `https://wa.me/442080874308` → **+44 20 8087 4308** |
| Enquiry | Send a Request | `https://www.taxsimba.co.uk/contact-us` |
| Book Advice | Consultation | `https://www.taxsimba.co.uk/tax-consultation-advice` |

## Verification status

| Check | Status |
|---|---|
| Cards permanently under composer (not menu-only) | **PASS** (UI screenshots) |
| Enquiry / Book Advice URLs resolve to TaxSimba site paths | **PASS** (code + href inspection) |
| WhatsApp number matches authorised business number | **BLOCKED** pending owner confirmation (`+44 20 8087 4308`) |
| Cards remain visible after conversation starts | **PASS** (conversation screenshots) |

Owner confirmation was requested via Cursor environment setup action `confirm-whatsapp-business-number`.
