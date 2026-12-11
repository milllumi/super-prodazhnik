# Regression follow-up — not a release

First run: 48634189401. All six visual jobs completed (120 sessions, 1232 route openings); 15 existing-suite jobs failed and one was cancelled. No claim of full regression or visual fidelity is made.

This commit preserves all existing tests. The same 128 existing suites run on the historical main commit b93562f63dd2eff5879985c866fafa9b21ed2990 and on the candidate, using isolated loopback-only networking. Compare actual logs before attributing failures. No changes to main, deployment, release marker or backend.

Two targeted repairs: visually hidden label remains in its compact export control's bounds; daily matrix derives column geometry from all authorized rows and their total rather than filtered rows, while displayed rows, totals, exported values and original calculation rules remain unchanged. Versioned resource links and service-worker namespace updated. These repairs require new browser evidence; they are not yet certified.
