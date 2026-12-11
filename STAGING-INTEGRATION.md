# Isolated integration — checkpoint 1


## Owner decision 12.12.2026 — STAGING integration and batch execution
Owner explicitly approved all five changes: (1) create a CLOSED test site, isolated API, test accounts and copies of tables; (2) integrate copies of design and functional branches in a third branch, preserve originals and main; (3) allow corrections ONLY in test copies, never working sources; (4) optimize GitHub Actions without reducing the 38-job audit matrix or any required suites; (5) larger batches and independent streams, prioritize closing acceptance criteria instead of repeated micro-checks. Production site, main, existing source tables, credentials, DNS, Pages and deployment remain untouched; final release requires separate explicit approval. The older restriction on creating an isolated test contour is superseded ONLY for this staging purpose. No public staging site: repository is public; no real records, copied sheet IDs, credentials, or privileged endpoint config in GitHub or artifacts. Use synthetic fixtures for CI, loopback-only for local preview, separate private config for real copies. Before wiring a copy, inspect external links/formulas/bound scripts; no production writes or network fallback. Staging branch audit-integration-staging-20261212 from f8de1f5874f3d7da0c1a2e48022365aee74d0f66, design input 265a7baed1ca419b50ffb117f7504f428ad4f55d, main b93562f63dd2eff5879985c866fafa9b21ed2990. Private Drive folder and 3 owner-only copies (DATA main KPI book, December KPI, Beeline) created and permission readback verified; quarantined until cross-links and isolation verified. No hosted URL or deployed API yet. GitHub PR #1 is integration-only draft; overlapping files require three-way reconciliation, no blanket overwrite. Next integrate, smoke, source decisions, actual isolated auth/write acceptance and full 38-job plus design CI. Preserve original test files/suites and historical audit evidence.

## Pending overlapping files (keep functional versions until reconciled)
- card-layout.css
- day-presentation.js
- index.html
- site-loader.css
- site-loader.js
- sw.js
- tests/cards-compact-browser.cjs
- tests/report-action-geometry-browser.cjs
- tests/tasks-presentation-browser.cjs
- tests/theme-attach-browser.cjs
- tm-analytics.css
- tm-period.css

Non-overlapping design files copied by exact blob SHA. This is a partial integration, not a merge-complete or production candidate. All original branches remain immutable. Design workflow on its original push trigger until overlap resolution is complete.
