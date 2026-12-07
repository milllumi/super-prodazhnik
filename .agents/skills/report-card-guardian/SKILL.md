---
name: report-card-guardian
description: Audit and redesign report cards in SUPER PROдажник using their historical structure and metrics as the baseline, without losing fields, rights, or exports.
---

Read references/cards-contract.md for the «Карточки» report. For other screens, identify the latest stable revision before the relevant redesign and create or refresh a narrowly scoped equivalent checklist.

1. Open both historical and current renderers, data producers and export functions. Inventory for desktop and phone: field and unit, what it means, data source, computation and period, role/filter scope, zero/unknown behavior, accessibility label and export scope. Mark each field as preserved, relocated, or removed with an explicit user decision. Never infer that a missing UI field is obsolete.
2. Keep the historical hierarchy, not the historical CSS: section/context → date and total → chart or table → authorized breakdown with original metrics → original export modes. Use shared theme tokens and spacing. A mobile layout may transpose/wrap cells, not drop data or squeeze numbers into ellipses. Use a single render model for screen, image, text and workbook where feasible.
3. Preserve dates, formulas, section boundaries, and source/role permissions. Do not combine quantities and money, invent zeros for missing observations, or silently change existing calculations to make a chart look smoother. Verify a real zero, unknown, value with units, and a role-limited case. Keep specific approved removals; do not restore obsolete UI just because it exists in the comparison revision.
4. Use synthetic data for side-by-side browser screenshots and export tests, preferably from the same fixture in both versions. Verify 320px and desktop, both schemes and affected themes, and run tests/report-card-contract.cjs plus the actual Cards browser/export fixtures. If changing buttons, bring in report_button_guardian. Report any gaps and get approval before release.
