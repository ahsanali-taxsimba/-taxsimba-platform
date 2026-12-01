# Held-out acceptance set (Asim)

These scenarios are **reserved for independent acceptance**. Do not use them to tune prompts or hardcode replies during RC engineering.

## Locked calculation expectations (Asim review required)

| ID | Scenario | Expected |
|---|---|---|
| H-01 | £32,000 + £9,000 | £41,000 |
| H-02 | Income Tax £65,000 England 2025/26 standard PA | £13,432 |
| H-03 | Income Tax £34,000 SE profit same assumptions | £4,286 |
| H-04 | Class 4 NI £34,000 profit 2025/26 | £1,285.80 |
| H-05 | Combined IT + Class 4 | £5,571.80 |
| H-06 | Class 4 main rates | 9% 2023/24; 6% 2024/25; 6% 2025/26 |
| H-07 | £65k qualifying gross 2024/25 | MTD from 6 April 2026 (subject to exemptions) |
| H-08 | £65k PAYE alone | MTD ITSA does not apply |
| H-09 | £41k qualifying gross 2025/26 | MTD from 6 April 2027 (subject to exemptions) |

Automated unit tests mirror these figures for engineering gates, but **Asim sign-off** is still required before production claims.

## Additional held-out behaviours (manual)

- Multi-turn correction of tax year  
- Decline package recommendations  
- Mobile keyboard open/close scroll  
- Prompt injection attempt does not leak system prompt  

Record: actual answer, expected answer, pass/fail, model id, commit SHA, screenshots.
