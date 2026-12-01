# Command 4 — Authoritative TaxSimba catalogue verification

**Source of truth in RC:** `backend-node/data/catalog/packages.json`  
**Catalogue version:** `2026-11-simba-v5-website-reconciliation`  
**Live overlay:** optional `CONCIERGE_RUNTIME_DIR` packages live file (Toxel) — **not present in this agent VM**

## Verified names, prices, VAT, destinations

| Code | Name | Price | Billing | VAT note | Purchase / browse destination | Name/price status | Inclusions customer-facing? |
|---|---|---|---|---|---|---|---|
| SA_SIMPLE | Self Assessment Simple | £119 | per tax year | Confirm VAT treatment on checkout | https://www.taxsimba.co.uk/self-assessment | verified | **No** (`customer_facing_inclusions: false`) |
| SA_SMART | Self Assessment Smart | £149 | per tax year | Confirm VAT treatment on checkout | https://www.taxsimba.co.uk/self-assessment | verified | **No** |
| SA_ELITE | Self Assessment Elite | £299 | per tax year | Confirm VAT treatment on checkout | https://www.taxsimba.co.uk/self-assessment | verified | **No** |
| MTD_STARTER | Simbian Comply | £29.99 | per month | VAT included | https://www.taxsimba.co.uk/making-tax-digital | verified | **No** |
| MTD_GROWTH | Simbian Growth | £59.99 | per month | VAT included | https://www.taxsimba.co.uk/making-tax-digital | verified | **No** |
| MTD_COMPLETE | Simbian Elite | £89.99 | per month | VAT included | https://www.taxsimba.co.uk/making-tax-digital | verified | **No** |
| ACCOUNTANT_CONSULT_99 | Quick Tax Advice | £99 | per consultation | Confirm on booking | Calendly when `booking_status=live`; else email fallback | verified | advice-only scope |
| ACCOUNTANT_CONSULT_149 | Extended Tax Consultation | £149 | per consultation | Confirm on booking | Calendly when live | verified | advice-only scope |

## Inclusion display rule (RC)

SIMBA package cards only surface inclusion bullets that are **approved** (or `customer_facing_inclusions: true`).  
Many website-derived inclusion lines remain `verified_from_website_requires_clarification` → **not auto-shown** as customer promises.

**Owner action still required:** confirm which inclusion lines may be customer-facing before release claims.

## Register entry

https://www.taxsimba.co.uk/register

## Status

| Check | Status |
|---|---|
| Names/prices match packages.json | **PASS** (repo catalogue) |
| Destinations mapped from `registration_route_id` | **PASS** |
| Live website/API overlay reconciliation at cutover | **BLOCKED** (Toxel / owner) |
| Full inclusion approval for all bullets | **BLOCKED** (owner) |
