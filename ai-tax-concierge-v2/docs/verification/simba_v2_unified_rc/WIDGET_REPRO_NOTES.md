# Widget reproduction notes (live vs RC)

Live TaxSimba.co.uk widget hashes (Command 1) did **not** match any PR tip, including #46.

RC reproduces the approved UX using:

- Official TaxSimba logo (`/widget/assets/taxsimba-logo.svg`)  
- Green brand tokens (`#017540` / `#014732`)  
- Title **SIMBA — Your Digital Tax Assistant**  
- Optional email field  
- Permanent WhatsApp / Enquiry / Book Advice cards **under the composer**  
- Verified destinations: `https://wa.me/442080874308`, `https://www.taxsimba.co.uk/contact-us`, `https://www.taxsimba.co.uk/tax-consultation-advice`  

## Unresolved differences vs live (pending Toxel)

- Exact live welcome card layout / docked pill styling (live embed was a larger divergent file)  
- Any host-only Next.js mobile-menu SIMBA dock behaviour outside `/widget`  
- Pixel-perfect match to production screenshots until Toxel provides the intentional widget SHA  

Full Workspace UI (`widget/index.html` workspace shell) is redirected to unified `chat.html`.
