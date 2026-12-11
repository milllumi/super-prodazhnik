# Secondary design surfaces — transfer review

The approved preview has ten identifiers outside the existing ordinary demo menu. These are mapped to actual current runtime entry points without adding routes, changing authorization or copying synthetic preview data.

| Preview identifier | Existing entry point | Existing browser coverage to rerun |
|---|---|---|
| news | #btnNews / #newsView / #newsGate | shell-dialog-browser, load-lifecycle-browser |
| notifications | #btnBell / #notifPanel | shell-dialog-browser |
| avatar | #avatarOpen / #profileAvatarDialog | profile-avatars-browser, avatar-first-login |
| tasks | #btnTasks or mobile __tasks / #tasksModal; seller contextual only | tasks-presentation-browser |
| receiptanalytics | Attachment / data-attach-subpage=analytics | receipt-dashboard-browser |
| managerbonus | #m-bonus / #calc, input and summary tabs | load-lifecycle-browser; dedicated visual acceptance still required |
| tmbonus | #m-tmbonus (hidden from ordinary public demo menu) | tm-bonus-overview-browser, tmb-vmr-browser |
| tmrating | candidate nearest equivalent: #m-dl / data-dlv=rate / rpDLTable, not a proven exact equivalent | require separate comparison of preview ranking fields and existing DL table; do not assume interchangeability |
| links | #m-links / tmControlSession('links') | tm-control-links-browser |
| avatars | #avatarOpen -> #profileAvatarDialog / data-av-target for TM | profile-avatars-browser |

Secondary guards: 96 synthetic combinations of six titles, two internal roles, canLinks, visibility and demo flags; actual receipt dashboard gate, avatar credentials and TM control session, including revocation on route/token/epoch changes. Entry-point markers checked. Source logic evaluated in isolated V8, 408 assertions passed; browser fidelity and backend authorization are not established by this test.

Corrected an obsolete exact CSS URL locator in theme-attach-browser.cjs: stylesheet is identified by its pathname and data-renewed-style, requiring exactly one match, retaining both all/not all media assertions and every other test. Versioned resource links caused the old locator to time out. Pending browser rerun.

No runtime changes, no live data, no deployment. Both 38-job comparisons remain queued. This document maps surfaces; it does not certify complete visual transfer.
