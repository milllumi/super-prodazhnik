# STAGING-2 — consolidated source discrepancy register
Updated 12.12.2026. Scope: approved private test copies only; public repository intentionally contains aggregate evidence and no sheet IDs, real employees, subscriber records, credentials, or privileged URLs. Source books are quarantined until access, external dependencies and bound scripts verified. Never write working sources, never treat blanks/errors as zero, never use fuzzy or name-only identity proof. No release authorization.

## A. Fresh isolation blockers
| ID | Evidence | Required action / acceptance |
|---|---|---|
| S01 | Eight private owner-only copies (3 initial +5 additional); DATA Links B1:B9 contains six private-copy URLs, one blocked credit sentinel, two blanks | Private-to-private connection authorization, check all external dependencies and Apps Script, confirm no production fallback |
| S02 | 9 import anchors REF, desktop connection needed; four distinct pairs: DATA→KPI, DATA→schedule, DATA→October Beeline, KPI→December nonactive | Verify each destination and dependency before owner confirms in desktop; re-read actual values and dates; no access bypass |
| S03 | Plan range A:BV (74) vs existing 68 columns; work time A:BD (56) vs 32 | Prove fields needed downstream and exact approved schema; correct only private copies; no invented columns/values |
| S04 | Credits copy 403 cannotCopyFile | Obtain authorized test snapshot/copy from file owner; leave test link blocked until then; no bypass |
| S05 | DATA Beeline link points to October, last-month KPI link points to February; copies intentionally retain actual source periods | Do not relabel or use as December/November. Confirm proper historical/current source before substitution |
| S06 | 9 target tabs A1:V12 no external-import functions/cell errors; only bounded samples | Full relevant dependency and bound-script review, separate config with explicit allowlist; no API use until proved |

## B. Retained numerical/business blockers (prior evidence, not re-counted in this cycle)
| ID | Issue / evidence | Completion criterion |
|---|---|---|
| S07 | Shift denominator 65/90 disagreements, 25 match; 34 date-only, 15 scope/fallback-only, 16 both | Align approved cutoff and denominator with schedule/time source; explicitly choose actual attendance vs scheduled days only where ambiguity remains; no inference of dismissals |
| S08 | Attribution 28/50 comparable disagreements, 22 match, 5 non-comparable; sale location vs primary-hours salon | Preserve legacy attribution until owner decision / authoritative evidence; reconcile exact territory totals |
| S09 | Plan named aggregate 9/11, 2 missing; traffic 7/11, 4 missing, 63/110 dated observations and 47 unknown | Prove independent full territory and complete dated plan/traffic, reconcile per salon and totals |
| S10 | 4 KPI identity conflicts, 0/11 direct territorial↔operator bridge; 16 operator codes for 11 salons, 11/16 code match, 5 secondary codes | Authoritative exact crosswalk with stable IDs, no label-only merge; resolve orphan/conflict records |
| S11 | December operator registration source 105/105 nonblank observations reproduce 386 raw dated rows, 16 blank; no active/inactive semantics established | Confirm registration vs active/inactive/AS and independent identity; never equate metric or replace October without approval |
| S12 | SIM B1 exclusion empty, HB++/conversion dates, credit dates/promos, plan conversion population, source freshness and orphan rows still unresolved | Approved rule and period proof; preserve missing semantics and exclusions; compare all Q and real bonus cases |
| S13 | DATA/SYSTEM/BONUS/KPI separation incomplete; closed local API synthetic only | Physically separate writable destination per domain, explicit server authorization and readback, verify staging/production isolation |

## Completion standard
One remediation batch per resolved group, not repeated sampling. Record proof, exact scope and original/after test-copy values privately; no production writes. Unresolved data stays unavailable, not zero. Test all historical functions/roles and preserve all CI suites. Owner approval to create staging does not authorize publication or change of business rules.


## STAGING-2b / STAGING-3a — weighted CI, source shape corrections, first protected HTTP report (12.12.2026)
- Start integration ef13e687bf99d3d7ca5241314e8f3e951babcb18, functional f8de1f5874f3d7da0c1a2e48022365aee74d0f66, design 513452da24cfc5cdcbffe37553a9b24e1c0ef93b, main b93562f63dd2eff5879985c866fafa9b21ed2990. Design CI-only delta integrated with second parent in 0a4c27c5ec4472b4f0e6ba1ebdc6f2bf58aa3a25: pinned Playwright cache, weighted 16-shard plan, timing/evidence retention 30 days, explicit failure on missing artifacts. Integration trigger and scoped superseded-push cancellation retained, manual runs independent. On exact git tree path lists V8 planner (native child_process not executed): integration 186 tests/*.cjs, 184 eligible after two established exclusions, 184 unique assignments, deterministic and complete; baseline 129 files, 128 eligible, all unique/deterministic. Historical weight estimated largest shard 630→360 integration, 581→180 baseline, same sum 5560/2305; not measured runtime. Both matrices 38 jobs unchanged; all prior suites retained. Prior CI 48884219864/48884219907 queued.
- STAGING-2b test-copy DATA only: metadata and header verification KPI plan 68 actual columns (named business headings through column 64), working-time 32 (A:E used by direct scoped readers, extra fields through AF); previously import requested 74 and 56 respectively, out of source grid. Checked destination/source identities and private permissions, exact current test link, source grid and validation, compared original formulas. Atomic two-cell batch in private DATA: Plan A1 import A:Bv→A:BP; Working time A2 A:bd→A:AF. Range only; unchanged source pointer, formula function, styles, original cells, no fabricated missing columns. Readback exact, both still REF (desktop connection authorization required). This resolves range-width defect in test copy only, not imported values or semantic completeness. No production formulas changed.
- Newly copied five workbooks inspected in bounded A1:V12 (smaller for narrow tabs) across all 130 tabs: 4447 formula cells, 142 effective error cells (historical Beeline 22, historical KPI 60, nonactive 60). No detected external imports in this bounded sample except five literal IMPORTRANGE in historical KPI sheet Credits row 1 cols A/C/F/Q/R, all REF. Do not copy restricted credit source, authorize only verified private-to-private links, never use historical KPI as current. This is sampled dependency evidence, NOT exhaustive external/bound-script clearance. Connector has no Apps Script or desktop browser capability; four connection pairs and eight private books remain quarantined for real API use. No real data or IDs written into public repo. Existing 65/90 shift, 28/50 attribution, 9/11 plan, 7/11 traffic, 0/11 direct operator bridge unchanged; no business rule selected by guess.
- STAGING-3a commits 60e6cdea710a84b9cb247153ce7e1ece5899ffaa and a3883ca558273aa88336fbe039a472d1cf71c383: actual code for protected loopback API action reconciliation, uses existing management-local-server-provider P.open and exact contract, paired scope/actor validation with disjoint fictional RTT/UTT territories, strict role allowlist, server token and expiry recheck, rejects arbitrary/foreign selection, no near/plan/export, no operator values, explicit synthetic historical fixture date, unknown preserved vs zero. Console shows read-only table and selection with no raw bundle or token display; stale responses, logout/account switch/pagehide and timer expiry clear report, login race cleanup best effort. Existing offline preview remains separate; this is a single report's synthetic HTTP candidate, NOT integrated full historical UI, actual Apps Script/production server or real data acceptance. No new mutation rights or writes enabled. Existing Code.gs/calculation files unchanged. 
- New direct bridge assertions 60/60 and console lifecycle 22/22 (synthetic DOM, mocked fetch/timer); negative control on console before expiry fix fails #13 (stale loading retained). Exact saved reread 60+22 and prior provider direct regression 111/111 28 cases, 14 actual modules, no dependency stubs in direct regression; no native HTTP or browser run for current changes, native server/test syntax checked only. Existing native HTTP test extended across six roles and logout; previous tests retained and new suites added to calculations job, 38 audit jobs and 38 design jobs unchanged. Do not conflate previous 74 native assertions with current HTTP acceptance. Native CI and actual private staging hosting still blocked.
- 78.50→78.50, 92/109, 17 open, release gates 1/8; no completed weighted milestone. Next STAGING-2c/3b: verify actual isolated data authorization and dependency clearance or permitted private snapshot; connect next report and existing protected read/write composition without broadening rights; run full native CI and visual/Office/physical Safari when available, review parallel design delta once per batch. No production deployment/publication.


## STAGING-2c / STAGING-3b — verified design evidence tools, protected TM month and confirmed synthetic grant lifecycle (12.12.2026)
- Start integration a8fe1608f167bab61c60ecd4802f1b52d701c4a4, functional f8de1f5874f3d7da0c1a2e48022365aee74d0f66, design 4f80d4b5134d9c23441d3abaa6cbb778a8b1f24c, main b93562f63dd2eff5879985c866fafa9b21ed2990. Design delta integrated with second parent in 510a3c9154f1547453dbd9f1fd70ecc355557f92: eight exact source blobs and one reconciled workflow; add visual evidence collector, comparison script and their tests, preserve integration push trigger and branch-scoped cancellation, pinned browser cache, both 38-job matrices and all historical suites. No native visual acceptance claimed. Prior CI 48885593774/48885593745 queued at read.
- STAGING-3b: 41421e91949ba7a598530ba7a6249a8c1796f192, d74a9cc2198c7b93afb3cb47a6ff3eeae925e20e, 2eae4bf1412bc77f20993f5bf7077316a7ca55c1, 67b3480820221db4dfee4c8f5b0b639440754e42, d33955285e6725ec3558f20e7536b2400c2823f0. Loopback-only synthetic API access_read/access_prepare/access_commit/access_cancel for TM only, real existing Provider+GrantWriter+typed validator, one fictitious SP, two test shops, explicit dayres/dayplan only, strict request keys, per-session confirmation, no writes before confirmation, same session and revision, shared process-local CAS lane, readback/ack comparison, fail closed on uncertainty (no retry), cancellation and logout/expiry dispose drafts, no live grant or other permissions. In-memory fixture record and lease reset on server restart: NOT durable acceptance or real guest access; no entitlement changes even for demo SP, no Sheets writes. Existing durable SQLite component remains separate; real isolated store and actual permission route acceptance still required. Same console shows history, employee/section/salon/duration confirmation, busy guard, cancel, requires fresh read after write and cleans on session expiry/logout/pagehide. Added HTTP regression for all six roles, forged/cross-session/replay and cancel. 
- Protected month API uses actual management-month-b2a kernel, same-session provider and client, independent TM scope with three fictional shops separate from local and grant fixtures, five directions, all/selected salon, signed observations, zero versus null, incomplete plan totals, never confirmed fact/percent/forecast or export. Console uses text-only table with metric/salon filters, selected and territory totals, session cleanup; no changes to legacy site, business kernels, permissions or production routes. Two reports (reconciliation and month) and one grant-management workflow now have synthetic same-session local API candidates, not actual full production UI/server/hosting.
- Exact saved V8 module readback 71/71 access (24 cases), 122/122 month (16 cases), 52/52 console lifecycle (synthetic DOM, fetch/timers mocked), prior grant writer 185/185 (33 cases), prior month kernel 241/241, total 671 assertions, 15 actual modules, no core module stubs. Negative control before busy fix fails console assertion 30, new code passes. Native HTTP server and expanded tests parse but NOT executed this turn: container Node 22.16 available, git ls-remote GitHub fails DNS; no native exact current checkout. Previous 74 native HTTP checks not reused as acceptance. Added suites to same audit calculation job; preserve all existing test commands. Full native browser, HTTP, SQLite, Office and physical device acceptance pending.
- Sources: no redundant data scan or new source writes. 8 private copies and prior width corrections retained; 9 REF imports require verified private-to-private desktop connection, five external credit imports in historical KPI, restricted credit copy, bound-script/external dependency clearance and actual private hosting unresolved. Do not authorize unverified imports or bypass restricted copying. Numerical reconciliation blockers 65/90 shifts, 28/50 attribution, 9/11 plan, 7/11 traffic and 0/11 direct operator crosswalk retained. Production sources untouched. No real records, copied IDs or secrets in public repo.
- 78.50→78.50%, 92/109, 17 open, release gates 1/8; progress in T07/T09/T11, no new full acceptance milestone. Next STAGING-3c: real local native checkout/runner and complete HTTP+browser evidence; wire next historical read/report (sales/SIM) and an approved isolated durable store without broadening rights; resolve private source authorization with owner after dependency review, and continue visual evidence/CI triage. No publication or changes to main/functional/design branches by this integration work.

## STAGING-3i · 12.12.2026

[Доказательства и ограничения](STAGING-3I.md). S03 остаётся открытым. На синтетических данных проверены A–E для q34TeamHoursRead_ и крайние столбцы плана для kpiResultMoney_. Таблицы не менялись.

## STAGING-3j · 12.12.2026

[Сверка отчётов и доказательства](STAGING-3J.md). Синтетический месяц проверяет состав территории и конфликт планов. S03 не закрыт. В старом пути выявлены H7 (подстановка цели при нуле) и H8 (совпадение по первому слову). Рабочие источники не изменены.

## STAGING-3k · 12.12.2026

[Проверки и границы](STAGING-3K.md). H9 устранён в закрытой модели трёх салонов. Ячейки без привязки к дате или салону блокируют отчёт. Для 11 салонов отдельно проверить итоговые колонки. Рабочие источники не менялись.

## STAGING-3l · 12.12.2026

[Результаты и продолжение](STAGING-3L.md). H9 проверен для 3 и 11 синтетических салонов. H10 исправлен в локальном модуле чтения прав. Проверены 27 комбинаций декабрьской защиты. H5 открыт. Рабочие источники сохранены. Готовность 78,50% → 78,50%. Далее сверка дат, ролевых ограничений и восстановления после потери сессии.

## STAGING-3m · 12.12.2026

[Результаты и продолжение](STAGING-3M.md). H11 исправлен в тестовом источнике для 3 и 11 салонов. Проверены даты сводной, границы доступа РТТ и УТТ, восстановление после потери сессии, смена грейдов и сезонности. H5 открыт. Готовность 78,50% → 78,50%. Рабочие данные и формулы сохранены.

## STAGING-3n · 12.12.2026

[Результаты и продолжение](STAGING-3N.md). H12 исправлен в проверке резервных строк целей, H13 в обработке выхода на стенде. Проверены перестановки, сроки, повторная выдача и смена книги KPI. Пять расхождений H5 разобраны, историческая проверка остаётся открытой. Готовность 78,50% → 78,50%.

## STAGING-3o · 12.12.2026

[Результаты и продолжение](STAGING-3O.md). H14 исправлен в консоли. Проверены потеря сети и смена роли с черновиком, нулевые планы, отсутствие факта, разные даты KPI и смена версии карты. H5 открыт. Готовность 78,50% → 78,50%.

## STAGING-3p · 12.12.2026

[Результаты и продолжение](STAGING-3P.md). H15 исправлен для возврата в консоль с доступным хранилищем и сетью. Проверены АКС+Услуги на границе месяца и расхождения в ячейках при совпадении общей суммы. H5 открыт. Готовность 78,50% → 78,50%.

## STAGING-3q · 12.12.2026

[Результаты и продолжение](STAGING-3Q.md). H16 исправлен для восстановленного документа. Проверены две вкладки, недоступное хранилище, календарные границы операторских показателей и одиночные пропуски в полном месяце. H5 открыт. Готовность 78,50% → 78,50%.

## STAGING-3r · 12.12.2026

[Результаты и продолжение](STAGING-3R.md). H17 исправлен для устаревшей версии при подготовке операции. Проверены параллельное подтверждение, даты кредитных заявок и Sell Out, конфликт плана при заполненном месяце. H5 открыт. Готовность 78,50% → 78,50%.

## STAGING-3s · 12.12.2026

[Результаты и продолжение](STAGING-3S.md). H18 исправлен в управлении разрешениями на границе истории. Проверены независимые процессы, перезапуск, дубли блоков KPI, смешанные состояния планов и пропуски продаж. H5 открыт. Готовность 78,50% → 78,50%.
