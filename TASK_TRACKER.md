# SUPER PROдажник — реестр задач
Снимок на 11.12.2026 P3-p/P1-p (в работе). Канонический взвешенный реестр с доказательствами, историей и всеми 109 вехами: [AUDIT-READINESS.md](AUDIT-READINESS.md). Этот файл — индекс незакрытых вех и контрольная точка, не новая методика. Нумерация T01–T17 — навигационные идентификаторы открытых вех, без пересчёта веса. Обновлять вместе с каноническими документами; не удалять историю.
 
## Текущая оценка
78.50% → 78.50%; 92/109, 17 открытых, gates 1/8; 30/30 кандидатов, 30/30 интерактивных, не принятые production-функции. Исторический индекс 72% несопоставим. Дизайн согласован 10.12; actual separate visual branch not merged. Code/test/CI checkpoint de7cf917, [CI 48863516777](https://github.com/milllumi/super-prodazhnik/actions/runs/48863516777) queued. P3-p local raw drift fix: 56/56 direct saved-code assertions, 17 cases; full native and optional unified scenarios not verified. 104/104 server-to-renderer checks, 25 cases (+64/+15), actual server/14 modules with I/O doubles; 24/24 new unified checks, 6 cases, 19 actual modules/6 unused stubs; native CI not verified. See [passport P3-o](AUDIT-PASSPORT.md).
 
| ID | Веха | Статус / следующий критерий |
|---|---|---|
| T01 | Полная числовая приёмка | В работе; T02–T05, сверка всех Q на согласованных данных |
| T02 | Знаменатель смен/атрибуция | Заблокировано до однозначного источника/решения (65/90 и 28/50) |
| T03 | Даты/свежесть/периоды | В работе; доказать периоды, не использовать день без даты |
| T04 | Identity и orphan rows | В работе; авторитетный crosswalk, 4 конфликта, 0/11 bridge, SIM B1 |
| T05 | Агрегаты ТМ и полнота | В работе; 9/11 план и 7/11 трафик, независимый полный состав |
| T06 | Отдельные DATA/SYSTEM/BONUS/KPI | Заблокировано до согласованного назначения |
| T07 | Реальный серверный адаптер всех разделов | В работе; P3 общий provider и все источники |
| T08 | Bootstrap/PIN/login и identity | В работе; реальная авторизация отдельной среды |
| T09 | Реальные права и безопасные записи | В работе; scoped authority, revocation/readback, отдельный контур |
| T10 | Финальный v60 security review | Не выполнено; после интеграции |
| T11 | Полный CI точного HEAD | В работе; queued, сохранить все 38 jobs и suites |
| T12 | Независимая визуальная приёмка | Не выполнено для актуального полного кандидата |
| T13 | Safari/iPad/touch/FPS | Не выполнено; физические проверки и измерения |
| T14 | Реальные Excel/PowerPoint | Не выполнено; открытие/совместимость, Weekly Pulse 33+ слайда |
| T15 | Отдельный URL/API/test environment | Заблокировано до согласования владельцем |
| T16 | Репетиция миграции и отката | Не выполнено; после T06/T15 и приёмки |
| T17 | Разрешение публикации | Отложено владельцем, запрещено до явного согласования |
 
## Статусы и продолжение
- Выполнено и проверено на изолированном уровне: P3-o protected TM sales/SIM server-to-renderer chains (104/104 incl. prior 40 month checks, 24/24 new unified); P3-n month and P3-m journal retained; not live integration.
- Выполнено, требует проверки: P3-o/P3-n actual staging auth, native CI, browser/menu/loading/export entitlement and latency; P3-m orphan/history parity; P1-k formula proof actual provider integration.
- В работе: P3-p/P1-p real reconciliation adapter where authority proven, historical/write parity; local near/plan, export and orphan authority require independent proof; source corrections only with owner approval; P2 исторические поля/записи параллельно.
- Не выполнено / заблокировано / отложено: вехи T01–T17 выше; детальные подэтапы в [ROADMAP](AUDIT-ROADMAP.md), [READINESS](AUDIT-READINESS.md).
- Дизайн-ветку не объединять самовольно; P4 native и независимая visual приёмка, P5 отдельная миграция. Не запускать повторные CI ради числа, не уменьшать тесты. Публикация/merge/main/production/source writes запрещены.

- P3-p: исправлено сравнение сырых снимков до нормализации и ложное расхождение от порядка ключей объекта. 3 новых сценария, 4 утверждения, отрицательный контроль воспроизвёл дефект. Реальный источник и полномочия не подтверждены; P3-p продолжается, вехи не закрыты.

- P3-p2: strict reconciliation and hub scope snapshots, 5276/5276 exact boundary readback, 85/85 hub and 132/132 selected pre-commit V8, hub saved execution pending. +27 assertions/+16 cases; no release milestone closed. Actual authority and source/history/write parity still open.

- P3-p3: actual server route issue/revoke with persisted readback and renewed authority; 59/59 new exact saved-code assertions, 73/73 existing provider regression, three old negative controls. Native/staging/same-session browser and physical storage acceptance still open. T09 not closed. Next P3-p4 isolated authorized grant/reconciliation provider.

- P3-p4: isolated same-session grant dispatch, 53/53 + 57/57 saved-code targeted V8 assertions. Default read-only; explicit confirmation, role, territory, retained CAS lane, readback. T09 not closed; real physical storage/server, UI and native CI open. Next P3-p5.

- P3-p5: same-session grant UI mounted, displayed record verified, stale cleanup fixed; 384/384 saved diagnostics. Native SQLite composition and physical tests added, syntax only, CI queued. T09 not closed; real environment/physical/browser/native acceptance open. Next P3-p6 authorized reconciliation and history parity.

- P3-p6: local reconciliation protected server path and same-session provider, 115/115 saved diagnostic checks (29 cases). Matched SIM 1C only, four sources withheld, no plan/near/export; T07 not closed. Next P3-p7 actual traffic/operator source identity/date and historical parity.

- P3-p7: dated traffic protected source and existing conversion, real read-only snapshot 7/11, 63/110, 47 unknown. 156/156 saved diagnostic checks (50 cases). Operator October withheld. T03/T04/T05/T07 remain open; next P3-p8 historical parity/operator blocker.

- P3-p8: restored explicit report and traffic source/effective dates plus selected-scope coverage in actual isolated local provider notice; 90/90 exact saved direct checks, 24 cases (+14/+3), negative control fails old code. CI 48878074760 queued; optional unified/native/browser not run. December Beeline candidate 11/11 structural name/owner, 105/121 numeric cells, 16 unknown, 0/11 direct Amdox↔territorial code matches; no independent ID bridge or metric equivalence. T03/T04/T07/T11 remain open; no source substitution. Next P3-p9, 78.50%, 92/109, 17 open, gates 1/8. No publication.

- P3-p9: mounted protected same-session local reconciliation with existing three-panel renderer, source/coverage notice, scope-bound selection, no export/plan/near, stale/exit cleanup. 111/111 direct; 153/153 inclusive integrated V8 (16 actual modules, 10 disclosed unused/init stubs), existing model 360573 and view 321489 assertions passed, code/test 146aed6e, native CI 48879564476 queued. Actual browser/staging unconfirmed. Beeline 16 codes/11 shops, 11/16 match KPI codes, no direct territorial bridge; 105/105 observed registration cells reconcile to raw counts, active/inactive not established. T03/T04/T07/T11 open; 78.50%, 92/109, 17 open. Next P3-p10/P1-u, no publication.


## Owner decision 12.12.2026 — STAGING integration and batch execution
Owner explicitly approved all five changes: (1) create a CLOSED test site, isolated API, test accounts and copies of tables; (2) integrate copies of design and functional branches in a third branch, preserve originals and main; (3) allow corrections ONLY in test copies, never working sources; (4) optimize GitHub Actions without reducing the 38-job audit matrix or any required suites; (5) larger batches and independent streams, prioritize closing acceptance criteria instead of repeated micro-checks. Production site, main, existing source tables, credentials, DNS, Pages and deployment remain untouched; final release requires separate explicit approval. The older restriction on creating an isolated test contour is superseded ONLY for this staging purpose. No public staging site: repository is public; no real records, copied sheet IDs, credentials, or privileged endpoint config in GitHub or artifacts. Use synthetic fixtures for CI, loopback-only for local preview, separate private config for real copies. Before wiring a copy, inspect external links/formulas/bound scripts; no production writes or network fallback. Staging branch audit-integration-staging-20261212 from f8de1f5874f3d7da0c1a2e48022365aee74d0f66, design input 265a7baed1ca419b50ffb117f7504f428ad4f55d, main b93562f63dd2eff5879985c866fafa9b21ed2990. Private Drive folder and 3 owner-only copies (DATA main KPI book, December KPI, Beeline) created and permission readback verified; quarantined until cross-links and isolation verified. No hosted URL or deployed API yet. GitHub PR #1 is integration-only draft; overlapping files require three-way reconciliation, no blanket overwrite. Next integrate, smoke, source decisions, actual isolated auth/write acceptance and full 38-job plus design CI. Preserve original test files/suites and historical audit evidence.
