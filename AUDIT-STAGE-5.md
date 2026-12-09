# Audit stage 5 — report readability

Scope: forecast, attachment, TM bonus, analytics risk and KPI. Shared status ink in card-layout.css uses theme tokens; thresholds and data/renderers are untouched. Small labels now use 12px in these scoped stylesheets. Mobile forecast and attachment controls use 44px where the prior rule was smaller. Existing four presets and light/dark remain in place.

Acceptance pending: all four presets × light/dark × 320/390/1440px; verify numeric columns, long labels, plot legends, selected filters, keyboard focus, 44px targets, export and no page overflow. In particular check contrast on actual rendered surfaces; token mixing is not proof of WCAG compliance. Use synthetic data only. No production release or Apps Script deployment.
