# Design transfer — coverage reconciliation

Source: 7d6cfee81413e0375925a23c54301d2351adca38, tests/q34-role-design-browser.cjs and AUDIT-DESIGN-ACCEPTANCE.md.
Candidate: 82df1787d72bc0cb5280746d96ce6a38c1acdf85. Baseline: b93562f63dd2eff5879985c866fafa9b21ed2990.

The source catalogue has 30 unique screen identifiers. The candidate's independent static menu model exposes 20 of those identifiers in its three demo profiles and 22 in synthetic non-demo menu inputs. Presence is not visual fidelity or backend authorization evidence. The first six visual matrix jobs passing does not prove all 30 surfaces are transferred. The original matrix derives its route list from tabsFor itself, not an independent allowlist. It must not be used to claim complete catalogue coverage.

| Scope | Source identifiers | Required evidence |
|---|---|---|
| 20 demo top-level identifiers | main, point, attach, vmr, bonus, rating, results, dayres, days, analytics, recon, dl, reports, receiptquality, pulse, pivot, auth, access, tariffs, cards | Actual browser routes and screenshot comparison to approved references; report-specific controls and data states |
| 2 identifiers excluded from existing TM demo menu | tmbonus, links | isolated synthetic fixtures of existing authorized paths, no enabling live writes |
| Shell / dialogs | news, notifications, avatar, tasks | explicit open/close, permission and focus checks; news and avatar gate; all affected sizes/themes |
| Secondary report surfaces / mapping | receiptanalytics, managerbonus, tmrating, avatars | map to actual authorized surface; compare each separately; do not assume top-level page exists |

New test design-transfer-menu-contract.cjs: exact menu order and set, six role-title inputs (not six distinct authenticated browser profiles), both layouts, demo/non-demo menu input, 128 possible guest grant subsets for each RTT/UTT and layout. 536 scenarios, 1669 assertions in each revision; run in isolated V8 via an assertion adapter. Both candidate and baseline passed. No changes to permissions or runtime. This test does not verify server authentication, UI geometry, special roles' distinct functional behavior, or any of the absent catalogue surfaces.

Keep all existing suites. Remaining gate: complete actual browser regression; independently test all catalogue surfaces including shell, secondary screens and synthetic authorized paths. Current GitHub runs 48771649723 and 48772614699 both queued, 38 jobs each. Do not publish, modify production or use live data.
