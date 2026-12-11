# SUPER PROдажник — постоянный паспорт проекта
Контрольная точка 11.12.2026, P3-p/P1-p (в работе). Этот документ — стабильная точка входа для переноса между чатами, **не сокращённая замена** полного паспорта. Каноническое содержание и вся история решений: [AUDIT-PASSPORT.md](AUDIT-PASSPORT.md). При противоречии действует последнее явно утверждённое владельцем решение. Обновлять канонический паспорт и реестр после каждого существенного рабочего цикла, сохранять историю.
 
## Проект и ограничения
Отдельный будущий сайт на базе GitHub, не замена текущего сайта. GitHub Pages/клиент, Apps Script/сервер, Google Sheets/данные; отдельное будущее назначение и DATA/SYSTEM/BONUS/KPI ещё не утверждены и не созданы. Рабочая ветка audit-v59h2a3-reconcile; параллельная дизайн-ветка audit-design-transfer-123. Базовая main b93562f63dd2eff5879985c866fafa9b21ed2990. Не менять main, рабочие Sheets, production Apps Script, флаги, публикацию или действующий сайт; не переносить production credentials. Разрешение только на конкретную версию и отдельное назначение, которого пока нет.
 
## Канонические разделы
- [Полный паспорт, бизнес-логика, Q01–Q42, архитектура, роли, источники, регламент и история](AUDIT-PASSPORT.md)
- [Ведомость 30 разделов, веса, контрольные вехи, условия релиза](AUDIT-READINESS.md)
- [Реестр задач и текущая точка](TASK_TRACKER.md), [дорожная карта](AUDIT-ROADMAP.md)
- [Результаты тестов](AUDIT-RESULTS.md), [интеграционный журнал](AUDIT-INTEGRATION-RESUME.md)
- [Дизайн и визуальная приёмка](AUDIT-DESIGN-ACCEPTANCE.md), [ведомость дизайна](AUDIT-DESIGN-REVIEW.md)
- [Изоляция нового сайта](AUDIT-SITE-ISOLATION.md), [постоянные правила разработки](AGENTS.md), [CI без деплоя](.github/workflows/audit-regression.yml)
- [Рейтинг: доказательства источников](AUDIT-RATING-SOURCE-V59H.md), [аттачмент](AUDIT-ATTACHMENT-EVIDENCE-V59H.md), [мультипликатор ПТТ](AUDIT-PTT-MULTIPLIER.md), [parity](AUDIT-PARITY-V59H.md)
 
## Порядок продолжения
Прочитать полный канонический паспорт и текущий реестр, сверить HEAD и фактический CI; не начинать проект заново. По команде «Дальше» брать следующий пакет независимых задач по ROADMAP, не снижая проверок. Не считать кандидат/план/макет внедрением. Отмечать реальный результат и ограничения, тестировать с целью, исправлять обнаруженные ошибки, не закрывать веху без достаточного доказательства. Сохранять согласованные формулы/источники/права/дизайн; не повторять отклонённое. Отдельно указывать недоступные сведения. 

## Последняя контрольная точка
Код d7d45a68; проверка сырого снимка локальных «Сопоставлений» до нормализации, 56/56 целевых проверок, native CI 48851253219 queued. Полная готовность 78.50%, 17 открытых вех, допуск 1/8. P3-p не закрыт; далее реальный авторизованный адаптер и история/записи только при доказанной области доступа. См. полный паспорт; публикация запрещена.

P3-p2: checkpoint 75020b4d, CI 48852326824 queued; boundary 5276/5276, hub 85/85, selected 132/132 targeted; exact hub readback execution not yet confirmed. See canonical history. 78.50%, 17 open. Continue P3-p actual authority/provider and historical/write parity.

P3-p3: server grant persisted readback and renewed authority, code/test/CI checkpoint 532db161, 59/59 server chain and 73/73 provider; CI 48853242142 queued. No live grant or same-session browser write acceptance. 78.50%, 17 open; P3-p4 continues actual authorized provider/write wiring.

P3-p4: isolated same-session grant bridge, code/test/CI checkpoint 4bb2cc16, 110/110 targeted assertions in 25 cases; CI 48855162477 queued. Default read-only, real grant/browser/physical CAS not accepted. 78.50%, 17 open; P3-p5 isolated UI and physical composition/authorized reconciliation.

P3-p5: mounted same-session grant editor and native SQLite composition, code/test/CI checkpoint 8382ab08, 384/384 saved diagnostic assertions, native SQLite syntax only, CI 48856313222 queued. 78.50%, 17 open. Next P3-p6 authorized reconciliation/history and actual staging acceptance.

P3-p6: own-only authenticated local reconciliation server/client source path, SIM 1C matched observations only; traffic/operator/date/identity blockers remain, no plan/near/export. Code/test/CI checkpoint c719d265, 115/115 saved diagnostics, CI 48858645427 queued. 78.50%, 17 open. Next P3-p7 traffic/operator and historical parity.

P3-p7: dated traffic integrated into own-only reconciliation candidate; real read-only parser 7/11 shops, 63/110 cells at cutoff 10, 47 unknown; operator October withheld. Code/test/CI checkpoint de7cf917, 156/156 saved diagnostics, CI 48863516777 queued. 78.50%, 17 open. Next P3-p8 historical parity and operator identity/date blocker.

P3-p8: code/test checkpoint f1202e13, actual saved direct 90/90 (24 cases, +14/+3), report/source/effective dates and selected observation coverage restored. CI 48878074760 queued. New December Beeline candidate 11/11 name/owner matches, 105/121 numeric cells, no proven territorial ID bridge or active/inactive semantics; operator withheld. 78.50%, 17 open, gates 1/8. Next P3-p9 independent ID/metric proof and remaining historical/write parity, no publication.

P3-p9: protected local report mounted via existing renderer; same-session opt-in, role guard, no plan/near/export, navigation/logout cleanup. Code/test checkpoint 146aed6e, 111/111 direct + 153/153 inclusive integrated diagnostic (disclosed init/import stubs), legacy model/view regression passed, CI 48879564476 queued. Operator evidence 16 codes/11 salons, 11/16 KPI code matches, 0/11 direct territorial bridge; 105/105 raw-to-pivot registration cells agree, active/inactive unproven. 78.50%, 17 open, gates 1/8. Next P3-p10/P1-u historical/write parity and independent mapping/actual staging. No publication.


## Owner decision 12.12.2026 — STAGING integration and batch execution
Owner explicitly approved all five changes: (1) create a CLOSED test site, isolated API, test accounts and copies of tables; (2) integrate copies of design and functional branches in a third branch, preserve originals and main; (3) allow corrections ONLY in test copies, never working sources; (4) optimize GitHub Actions without reducing the 38-job audit matrix or any required suites; (5) larger batches and independent streams, prioritize closing acceptance criteria instead of repeated micro-checks. Production site, main, existing source tables, credentials, DNS, Pages and deployment remain untouched; final release requires separate explicit approval. The older restriction on creating an isolated test contour is superseded ONLY for this staging purpose. No public staging site: repository is public; no real records, copied sheet IDs, credentials, or privileged endpoint config in GitHub or artifacts. Use synthetic fixtures for CI, loopback-only for local preview, separate private config for real copies. Before wiring a copy, inspect external links/formulas/bound scripts; no production writes or network fallback. Staging branch audit-integration-staging-20261212 from f8de1f5874f3d7da0c1a2e48022365aee74d0f66, design input 265a7baed1ca419b50ffb117f7504f428ad4f55d, main b93562f63dd2eff5879985c866fafa9b21ed2990. Private Drive folder and 3 owner-only copies (DATA main KPI book, December KPI, Beeline) created and permission readback verified; quarantined until cross-links and isolation verified. No hosted URL or deployed API yet. GitHub PR #1 is integration-only draft; overlapping files require three-way reconciliation, no blanket overwrite. Next integrate, smoke, source decisions, actual isolated auth/write acceptance and full 38-job plus design CI. Preserve original test files/suites and historical audit evidence.
