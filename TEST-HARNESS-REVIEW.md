# Test harness repair — isolated review branch

The existing full candidate and historical baseline comparisons are still queued. This branch is separate so it does not start a third 38-job run or invalidate either comparison. No application, CSS, backend, formulas, deployment, or release markers have changed.

Five test files repair clear fixture/selector problems: load the production chart escaping helper in three VM fixtures; preserve threshold/gradient/scope assertions and add exact tooltip encoding coverage; use the actual warm_ function declaration without assuming the obsolete parameter signature; give TM tool fixture LAST and production pivot dependency; explicitly test forced requests superseding earlier responses, and separately test the existing default coalescing contract. No test cases removed or assertions muted. These changes remain unverified until the tests are executed. Do not automatically accept mismatched calculation checksums, reintroduce deleted routes, or downgrade geometry expectations.

Review source commit 82df1787d72bc0cb5280746d96ce6a38c1acdf85. Await actual baseline and candidate results before merging this test-only branch and re-running the full suite.
