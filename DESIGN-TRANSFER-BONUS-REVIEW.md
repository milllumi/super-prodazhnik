# Bonus and TM ranking transfer audit

Reference: 7d6cfee81413e0375925a23c54301d2351adca38; working candidate before this review: 82df1787d72bc0cb5280746d96ce6a38c1acdf85. This review branch is based on the test harness and is not deployed.

The seven source nomination keys and existing seller rating keys are identical. The reference TM nomination view is a distinct turnover ranking: seven nominations, left avatars, top five, first place, units by nomination. Current DL table ranks by summed forecast positions excluding attachment and loans; its plan/fact/forecast columns and source are different. Current managerData_ does not expose a nominated TM turnover-ranking payload. Do not copy the synthetic source fixture, reuse seller credentials/ratings, or relabel DL as TM turnover rating. Legacy tie-break and candidate equal-rank semantics differ; an exact TM screen remains a functional integration blocker, not a CSS issue.

TM bonus: tm-bonus-overview.css is byte-identical to approved source. Existing runtime retains payout, ledger, source checks, official-only VMR and operator data. The separate lab sample only shows three KPIs with demo values; never replace the real ledger with this sample.

RTT/UTT bonus: approved rutCard is a separate preliminary snapshot/scenario renderer and has different data fields/semantics from existing editable calc. Preserve current formulas, values, controls, PDF export and charts. Current fixed min-width tracks (300px and 270px) create overflow risk in narrow card hosts. Added scoped responsive tracks, 44px controls, wrapping labels, local table scroll and mobile export accessible name. No inline scripts changed. Existing cache asset version updated in HTML and service worker. This is a staged improvement, not visual acceptance of the complete RUT scenario screen.

Static contract executed against exact edited content in V8: 34 checks passed. Browser verification, real RUT scenario integration, and true TM turnover rating remain open. No live data or deploy. Existing queued GitHub runs are unchanged.
