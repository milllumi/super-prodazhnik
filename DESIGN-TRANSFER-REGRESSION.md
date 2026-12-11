# Regression follow-up — not a release

First run: 48634189401. All six visual jobs completed (120 sessions, 1232 route openings); 15 existing-suite jobs failed and one was cancelled. No claim of full regression or visual fidelity is made.

This commit preserves all existing tests. The same 128 existing suites run on the historical main commit b93562f63dd2eff5879985c866fafa9b21ed2990 and on the candidate, using isolated loopback-only networking. Compare actual logs before attributing failures. No changes to main, deployment, release marker or backend.

Two targeted repairs: visually hidden label remains in its compact export control's bounds; daily matrix derives column geometry from all authorized rows and their total rather than filtered rows, while displayed rows, totals, exported values and original calculation rules remain unchanged. Versioned resource links and service-worker namespace updated. These repairs require new browser evidence; they are not yet certified.

## Follow-up: chart tooltip and compact empty state

The first run's cards-charts-browser failure was isolated to same-date pointer Y movement in the Style/dark desktop case. The transferred typography increases tooltip height; the prior above/below flip can mask movement when crossing its fit boundary. Hover positioning now uses a continuous clamped vertical offset; pinned/keyboard positioning, chart values, units, selection, exports and date snapping are unchanged. Existing assertions retained; a reverse-movement check was added. The generic empty-state override no longer overrides Cards' compact presentation. These are candidate repairs pending actual browser tests.

Static comparison against the historical main commit confirms aggregate is byte-identical and the forecast alias already routed into analytics there. The failing VMR VM test lacks tipA while the runtime defines it. Keep historical checks; do not modify calculations or bless hashes to obtain a pass.

## Checkpoint 22 — narrow tooltip title repair (2026-12-11)

Confirmed HEAD c5617bbc48383f13a3685cf863eb9e133fba3943, baseline main b93562f63dd2eff5879985c866fafa9b21ed2990. Prior CI 48805915561: first page of 30 jobs queued, no artifacts; not a pass. Existing performance record is component-level only. Parallel functional branch 6f5a95a91ce030beea3207d9628cdb6072dc24cd remains separate; index and SW overlap, only resource versions/cache namespace changed here. No merge or deploy.

Reproduced clipped unbroken tooltip headings in a real isolated Chromium component fixture using the relevant existing CSS rules (five viewport sizes, four preset attributes, two scheme attributes, short and long synthetic headings). Before: 40/80 pass, 40/80 fail; after overflow-wrap:anywhere on the heading: 80/80 pass. All 40 short headings remain one line. This is not a full-theme or real-data acceptance. Existing chart-pointer browser suite receives an additional heading geometry assertion without removing checks. Full regression, visual review, physical-device and 120 fps acceptance remain open. No change to formulas, permissions, source data, handlers, release marker or production.
