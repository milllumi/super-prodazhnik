---
name: report-button-guardian
description: Audit and fix the shared button, dropdown and export-control design of SUPER PROдажник when a report screen or action changes.
---

1. Locate the actual renderer for the affected controls. Prefer report-buttons.js/report-buttons.css or the already established control family. Reuse its icons and theme tokens; don't make a new palette, affordance, radius, or spacing system for one report. A scoped exception belongs in a shared variant with a documented reason.
2. Keep roles distinct: primary action, secondary actions, segmented tabs, selected filter, and menu items. Export action labels must distinguish «График», «Карточка», «Текст», «Excel»; icon-only controls must have an accessible name. Retain dates, real zeros, actions, permissions, and counts. Keep typography and dimensions for hover, focus, active, selected, disabled, busy and after redraw. No duplicate button on the same target.
3. Exercise every affected report path, not just a component sandbox: manager/seller where applicable, widths 320–1440, four existing themes and light/dark. Validate keyboard focus, opening/dismissing popovers, selection, the true copy/download target, action count, local horizontal fit, and 44px touch targets. Busy controls must not steal focus or move surrounding layout. Capture desktop and phone examples with synthetic data.
4. Before claiming readiness, run tests/report-buttons-browser.cjs when present, report-specific regression tests, and tests/report-button-policy.cjs when present. Record states not checked. If the configured report_button_guardian can run, use it for an independent review; otherwise complete the same review directly. Do not publish without a separate user's approval.
