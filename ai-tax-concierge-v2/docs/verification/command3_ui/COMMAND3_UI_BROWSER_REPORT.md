# Command 3 UI browser report

**Method:** Headless Google Chrome (puppeteer-core) against `http://127.0.0.1:8091/widget/chat.html`  
**Backend:** `0.5.0-rc2`, `llm_mode=mock`  
**Mobile:** Chromium device metrics **390×844 emulated** — **not** physical device testing.

## Results

| Check | Status | Evidence |
|---|---|---|
| Ask SIMBA opens | **PASS** | `01_desktop_welcome.png` |
| TaxSimba logo + green branding | **PASS** | welcome + conversation shots |
| SIMBA — Your Digital Tax Assistant | **PASS** | header |
| Optional email field | **PASS** | all screenshots |
| Permanent WhatsApp / Enquiry / Book Advice under composer | **PASS** | all screenshots |
| Short answer (£41,000) | **PASS** | `02_desktop_short_answer.png` |
| Long tax answer (£13,432) | **PASS** | `03_desktop_tax_calc.png` |
| Contextual package discussion | **PASS** | `06_desktop_package_context.png` |
| Follow-up questions | **PASS** | multi-turn desktop + mobile shots |
| No Full Workspace | **PASS** | page text search `hasFullWorkspace=false` |
| Contact destinations | **PASS** | WhatsApp `wa.me/442080874308`; Enquiry `/contact-us`; Book Advice `/tax-consultation-advice` |
| Desktop layout | **PASS** | 1280×900 viewport |
| Mobile emulated layout | **PASS** | `04_` / `05_` |
| Physical device testing | **NOT TESTED** | — |
| Real iOS Safari / Android keyboard | **NOT TESTED** | — |
| Live streaming scroll-position lock | **NOT TESTED** | requires live OpenAI stream |
| Tables rendering (Markdown tables) | **NOT TESTED** | no table-producing live turn in this pass |

## Demo video

`/opt/cursor/artifacts/cmd3-ui-demo.mp4` — slideshow compiled from the screenshots above (not a live interaction capture).
