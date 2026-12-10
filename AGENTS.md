# SUPER PROдажник

- The replacement project is a separate future site, not an update to the currently running site. Audit work may use audit branches here, but any eventual site or Apps Script deployment needs its own destination, configuration and explicit owner approval. Never copy a build over the existing site's files, change its publication branch, or reuse its production deployment/API credentials. See AUDIT-SITE-ISOLATION.md.
- For changes to report buttons, action toolbars, navigation tabs, dropdowns, dates or export controls, use the project skill **report-button-guardian**. When project subagents are available, ask **report_button_guardian** for an independent UI review before release. If not, follow the same checks directly.
- Keep production release steps explicit. Tests, screenshots and previews must not use real staff data or trigger a notification broadcast.
- For a redesigned card, use **report-card-guardian** and, when available, the project subagent **report_card_guardian**. Preserve historical fields, formulas, authorised scope, and export, except where a user decision explicitly changes them. Rebuilding the visual layer is not approval to simplify the data.
