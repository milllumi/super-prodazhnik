# Дорожная карта аудита — сверка 10.12.2026

Источник правил и истории: [AUDIT-PASSPORT.md](AUDIT-PASSPORT.md). Этот файл — текущий указатель этапов, не замена паспорта или Q01–Q38. База `main` b93562f; проверяемый исходный HEAD d38f70f в `audit-bonus-season-config-v44`; документация сверки в `audit-v59h2a3-reconcile`. Разработка только в audit-ветке. **Новый проект будет отдельным сайтом, а не заменой действующего:** его файлы, конфигурация публикации, service worker и серверное развёртывание должны иметь отдельные назначения. См. [контракт изоляции](AUDIT-SITE-ISOLATION.md). Запрещены merge в main, изменения production, флагов, исходных таблиц и публикация без отдельного согласования.

| Этап | Фактический статус | Приёмка / остаток |
|---|---|---|
| v59h2a2 «Мой салон» | Коммиты a/b/c в истории; контрольная точка подтверждена | Синтетическая роль, экспорт и браузерная матрица; живой источник, историческая полнота и устройства открыты |
| v59h2a3 аттачмент | Коммиты a/b/c1/c2/d в истории; синтетическая регрессия подтверждена | Scoped аналитика, фильтры, экспорт, комментарии/история и усиленная проверка журнала; реальное промо, 7 категорий, импорт/архив и безопасные записи не приняты |
| v59h2a4 рейтинг продавцов | До d1 в исходном HEAD; последний CI успешен | Синтетические роли/фото/верстка; d1-артефакт просмотрен выборочно и матрицей миниатюр, реальный источник, tie-break, покрытие, задержка и newcomer не приняты |
| v59h2a4d2 | CI 48600191834 success 20/20 | Последовательная матрица geometry прошла без ослабления проверок; причина исторической нестабильности не доказана |
| v59h2a4d3 | CI 48602563856 success 20/20 | 114 server seller-rating и 102 client rating assertions. Установлено различие legacy fact→plan pct и кандидата с равными местами; проверены наблюдаемый охват и лимит 24+свой. См. AUDIT-RATING-SOURCE-V59H.md |
| v59h2a4d4 — текущий | Ограниченное read-only чтение живых источников | Найден блокер пустого B1 в SIM-исключениях; установлена цепочка legacy plan pct и округления. 120 seller-rating assertions и 47/47 suites локально; полная эквивалентность/свежесть/покрытие не приняты. Итог CI d3 фиксируется в журнале |
| v59h2a4d5 | Полный A:B и структурная сверка выполнены; числовая приёмка не закрыта | D4 CI 48603840357 success. Реестр: 41/37, конфликты 0, пустой B1 остаётся блокером. 11 салонов сопоставлены; 28 человек планового распределения против 18 ролевых кандидатов; минимум 2 расхождения по фактической территории. Изменение значений между чтениями не позволяет объявить согласованный снимок |
| v59h2a4d6 | Двойная структурная сверка и чистый адаптер выполнены; полного рейтинга ещё нет | D5 CI: 20/20 success. Все 18 кандидатов/24 строки часов дважды, 16 структурно допустимы/2 исключены; сохранение 55 планов по полным знаменателям. Неподключённый SIM-адаптер известной схемы; 167 seller-rating assertions, 47/47 suites локально |
| v59h2a4d7 — приостановлен на DESIGN-4 | D6 и D7 CI 20/20 success; защищённый seller-only кандидат | Явная серверная схема, сравнение сырых A:B и смены конфигурации/прав; настройка не выставлена. Затем сквозная сверка факта продаж, legacy pct и округления; historical scope/newcomer/tie-break не приняты. Рабочие таблицы только читать, не публиковать |
| v59h2b и далее | В очереди | Управленческие отчёты, оставшаяся parity, v60 безопасность, миграция в **отдельное назначение** и самостоятельная приемка нового сайта. Название репозитория/URL/серверного развёртывания согласовать до создания или публикации |

Стандарт: не удалять проверки; расчёты и policy + браузерные роли/темы/размеры, скриншоты с фактическим просмотром, экспорт, отказ в чужом scope и missing≠0. CI не подменяет живую проверку Apps Script, Excel/Safari и авторизацию. Фиксировать каждый результат и сбой в [AUDIT-RESULTS.md](AUDIT-RESULTS.md); готовность 72% сохраняется как историческая оценка, не пересчитывается автоматически. Открытые спорные вопросы: нет; технические пробелы не объявлять закрытыми.

**Текущий приоритет по решению владельца: DESIGN-1 → DESIGN-4.** См. [визуальную приёмку](AUDIT-DESIGN-ACCEPTANCE.md). Дальнейшие интеграции v59h2a4d7/v59h2b и следующие приостановлены до визуального согласования; прежние этапы и регрессии не отменяются.

DESIGN-4a: [ведомость 30 разделов](AUDIT-DESIGN-REVIEW.md) подготовлена; закрытие CI/TM detail и согласование дизайна остаются обязательными.

DESIGN-4b: контрольный CI 48616407758 success; техническая проверка макетов завершена. Ожидается явное визуальное согласование владельца, затем продолжение v59h2a4d7. Публикация не разрешена.

Подготовка возобновления: [AUDIT-INTEGRATION-RESUME.md](AUDIT-INTEGRATION-RESUME.md). Функциональный этап ещё не возобновлён; контрольные CI макетов success.

**Текущий функциональный этап: v59h2a4d8a. DESIGN-4 согласован владельцем 10.12.2026.** D8a: ограниченная двойная сверка 500 строк и полного SIM реестра, дополнительные сравнительные тесты; далее d8b полная сверка. Исторические указания о паузе относятся к состоянию до согласования. Никакого деплоя.

**v59h2a4d8b:** D8a CI success (227 assertions); полный доступный A:K и 7 связанных диапазонов дважды, независимая сверка 16 участников. Raw differences 0 в семи номинациях; 15 расхождений мест screen/ins/sim. Добавлены тесты, новый CI требуется. Далее d8c — доказательства и защищённая совместимость legacy ранжирования, не публикация.

**v59h2a4d8c:** 254 assertions D8b, полный CI ожидается. Приватный чистый legacy comparator всех семи номинаций разработан, источник полной DL evidence и безопасное подключение открыты. Новый CI требуется. Дизайн согласован, публикации нет.

**v59h2a4d8d:** D8b CI success, D8c 298 assertions; подтверждены источники DL и fallback кредитов, чистая полнопопуляционная evidence модель добавлена. Новый CI и строгий source adapter нужны, route не подключён, публикации нет.

**v59h2a4d8e:** D8d 428 assertions; разработан строгий private source adapter и сравнение двух bundles, обновлённые заголовки подтверждены. D8f — полноценная свежая сверка; live route не подключён, публикации нет.

**v59h2a4d8f:** D8e 471 assertions; полный свежий снимок, strict adapter null: 2 orphan rows/1 no-work missing participant. Добавлены null evidence и только offline shadow quarantine без loose-match. D8g — подтвердить новый CI и повторить живую сверку shadow; strict route неизменён, публикации нет.

**v59h2a4d8g:** D8f 492 assertions; private shadow 611/611 DL comparisons, 98/98 ranked rows across 7 nominations on common 16. Strict blocked on identity; aggregate private gate implemented; new CI required. D8h — versioned isolated output/client contract, no deployment.


## Актуальный приоритет — 11.12.2026
Реестр [AUDIT-READINESS.md](AUDIT-READINESS.md) заменяет устаревшие указатели текущего этапа выше, не отменяет их требования и историю. Исторические 72%/14119 не пересчитывать по числу тестов. Новый рабочий индекс 74.3%, отдельный допуск 1/8. Текущие пакеты P1 (источники/решения) и P2 (недостающие функции); далее P3 (интеграция/безопасность), P4 (приёмка), P5 (отдельная миграция/откат/согласование). Запрет публикации сохраняется. Полный latest CI пока queued.

**P1/P2-a:** summary candidate and normalized reconciliation evidence adapter added, 110250/110250 isolated checks; readiness 74.75, one milestone closed; next summary interactive + discrepancy journal, real source proof open. CI 48797741581 queued. No deploy.

**P2-b:** journal candidate + summary interactive with text/XLSX, 119657/119657 targeted saved-code assertions; 75.58%, 30/30 candidates, 23/30 interactive. Next journal interactive/system registries and source proof. CI 48799349520 queued; no deploy.

**P2-c:** journal + auth activity + source registry interactive candidates, 119752/119752 targeted assertions, 76.83%, 26/30 interactive. Next access/tariffs and TM bonus/combined reports; P1 live proof open. CI 48801436363 queued; no deploy.

**P2-d:** access + tariff catalog read-only interactive candidates, 119834/119834 targeted assertions, 77.67%, 28/30 interactive. Next TM bonus and combined reports; source proof and safe writes remain open. CI 48802802250 queued; no deploy.

**P2-e:** TM bonus + combined report interactive read candidates, 127416/127416 targeted assertions, 78.50%, 30/30 interactive candidate milestones. Continue P1 actual source evidence, P2 historical parity/safe writes, P3 provider integration; all open release gates retained. CI 48805100824 queued; no deploy.

**P1-f (11.12.2026):** сохранён регламент владельца и свежая контрольная точка в паспорте (7acc8c6); выполнены парные read-only проверки фактических обновлённых источников: 11/11 structural scope, named plan 9/11, traffic 7/11, четыре identity conflicts, SIM B1 пуст, дата трафика/оператор не подтверждены. Реестр: 78.50% без изменения, 92/109, 17 открытых пунктов, 1/8 gates. Источники и код не изменены. P1 — период конверсии, смены/атрибуция и разрешённые source corrections; P2 — историческая полнота, safe write candidates параллельно; затем P3/P4/P5. Не повторять native CI лишь ради очереди. Запрет merge/deploy/publication и все прежние тесты сохраняются.

**P1-g/P2-f (11.12.2026):** conversion period remains unconfirmed, 10/11 salon matches; isolated grant prepare/confirm/revision/readback candidate implemented (466b411, dcc1d1f, ece66f6); 267/267 targeted saved-code assertions, no live write or UI acceptance. 78.50%, 17 open milestones; next isolated confirmation UI/provider and unresolved shift/attribution/source work, then shared server and integrated acceptance. No publication.

**P2-g (11.12.2026):** isolated access confirmation UI and pre-read authorization correction; 338/338 saved-code targeted assertions; native, durable reconciliation and real provider gates open. P1 shift/attribution decision record retains legacy rules. 78.50%, 17 open; next P3 shared authorized provider candidate and P2 remaining parity/P1 source decisions. No publication.

**P3-a (11.12.2026):** scoped grant/tariff provider and journal contract added, 411/411 targeted saved-code assertions; synthetic shared CAS only, not physical durable storage or actual auth/server acceptance. 78.50%, 17 open; next P3-b isolated persistence/reconciliation and remaining typed read domains, P1/P2 unresolved unchanged. No publication.

**P3-b (11.12.2026):** physical SQLite write lane and provider bridge, 58/58 exact-code native assertions including cross-process contention and reopen, separate recovery harness only. 78.50%, 17 open; P3-c remaining typed read domains/coordinator, real separate authorized provider and P1/P2/P4/P5 still open. No publication.

**P3-c (11.12.2026):** six-section scoped read hub, 97545/97545 targeted saved-code assertions (51 new); existing system UI exercised with DOM doubles, report projections only. 78.50%, 17 open; P3-d shared authorized coordinator bridge to remaining typed reader domains, actual auth/source/transport and P1/P2/P4/P5 still open. No publication.

**P3-d (11.12.2026):** shared read-only coordinator/session bridge, 108/108 limited integration and 26/26 direct bridge checks; exact code loaded with disclosed stubs/clone substitute, full native CI pending. 78.50%, 17 open; P3-e native and remaining domains, real auth/source/write and P1/P2/P4/P5 still open. No publication.

**P3-e (11.12.2026):** authenticated TM territory cross-check and cross-domain role suite, 124/124 limited hub and 241/241 all-reader core assertions; native full core+unified CI pending. 78.50%, 17 open; P3-f remaining trusted identity/partition and report integration, actual source/auth/write and P1/P2/P4/P5 still open. No publication.

**P3-f (11.12.2026):** authenticated grant read and observed team identity, TM bonus as seventh hub section, 73 new assertions; 157/157 limited unified, 59/59 hub, 32/32 grant contract, 241/241 core regression. No actual source/authorization/partition/historical or native full acceptance. 78.50%, 17 open; P3-g combined report shell and source boundary, P1/P2/P4/P5 remain. No publication.

**P3-g (11.12.2026):** TM selected sales details/SIM/reconciliation reports through shared scope and paired snapshots; 132/132 new, 59/59 hub and 4008/4008 shell regressions. Unified extended cases/CI queued. Actual independent source proof, local RTT/UTT integration, P1/P2/P4/P5 open. 78.50%, 17 open. Next P3-h source boundaries and independent evidence. No publication.

**P3-h / P1-h (11.12.2026):** fresh paired operator source and hidden crosswalk evidence, 11/11 operator IDs but 0/11 territorial/POS-ID matches. Corrected raw precision header detection in audit Code.gs, real snapshot 44/44 exact raw numeric values (before 0), 11/11 fixture checks. Period/identity/completeness and full CI unconfirmed. 78.50%, 17 open; P3-i/P1-i authoritative ID/date bridge and local reconciliation. No publication.

**P3-i / P1-i (11.12.2026):** expanded code-bridge evidence 0/11, HB++ source candidate 11/11 forecast but independent date/ID unconfirmed; isolated local RTT/UTT own reconciliation plus 52/52 local, 26/26 direct bridge and 241/241 core checks. Full native CI queued. 78.50%, 17 open; P3-j/P1-j prioritize source decisions, aggregate remediation, actual authority/staging. No publication.

**P3-j / P1-j (11.12.2026):** paired detached snapshots for summary/journal/TM bonus, 76/76 limited saved-code checks (17 new), old code negative control fails, integrated suite not executed, CI 48839307819 queued. Source issues remain; no live source reads or changes. 78.50%, 17 open, 1/8 gates. Next P3-k/P1-k aggregate/source authority and real isolated provider, P2 historical/write parity, P4 native and P5 isolation. No publication.

**P1-k / P3-k (11.12.2026):** fresh plan evidence 9/11 for all 10 days, added optional formula population veto and per-shop raw identity/value cross-check; 15799/15799 actual saved-code harness, 28 new assertions, 209 cases. CI 48842182218 queued. No live provider/authority closure, source changes or publication. 78.50%, 17 open, gates 1/8. Next P3-l/P1-l local near/plan authority, TM partition/manager membership, traffic period/population, remaining P2 write/history. P4/P5 unchanged.

**P3-l / P1-l (11.12.2026):** scoped TM local-manager roster route and independent same-session membership verification, off by default; 24/24 targeted, 182/182 limited integrated checks (33 cases), native CI 48843410377 queued. Traffic 7/11: 3 absent names, 1 blank-owner/ambiguous name, last zero with no numeric observations; source period/identity and actual correction open. 78.50%, 17 open, gates 1/8. Next P3-m/P1-m trusted context/partition and local near/plan evidence, historical/write paths and isolated provider. No publication.

**P3-m / P1-m (11.12.2026):** protected TM server journal, same-session integration, scoped-history notice, 25/25 targeted and 194/194 limited integration (34 cases); CI 48845467549 queued. Fresh bounded source 1672 matching owner/shop/date rows, not full ID/receipt/partition proof. 78.50%, 17 open, gates 1/8. Next P3-n/P1-n complete actual isolated-provider route and historical/write parity; local plan/near and orphan proof remain open. No publication.

**P3-n / P1-n (11.12.2026):** protected TM month server-to-renderer candidate chain, existing six-source reader and formulas; 40/40 end-to-end synthetic checks plus 25/25 new unified session checks, additive CI 48846902406 queued. No actual staging/browser/source completeness or export grant. 78.50%, 17 open, gates 1/8. Next P3-o/P1-o selected report server chain (sales/SIM), historical/write parity; explicit authority/environment unresolved. No publication.

**P3-o / P1-o (11.12.2026):** sales details + SIM protected server-to-renderer candidates, actual formula source parity, 104/104 end-to-end checks (+64), 24/24 new unified, CI 48848875601 queued. Real recon source authority, actual staging/menu wiring, exports and historical/write parity open. 78.50%, 17 open, gates 1/8. Next P3-p/P1-p prioritize independently proven recon adapter and safe historical/write integration. No publication.


**P3-p / P1-p (11.12.2026, in progress):** fixed local own-only reconciliation raw snapshot drift before normalization, 56/56 direct saved-code checks across 17 cases, old negative control fails. CI 48851253219 queued; real authority/history/write and source decisions open. 78.50%, 17 open, gates 1/8. Continue P3-p, no publication.


**P3-p2 / P1-p (11.12.2026):** strict reconciliation snapshot and raw shared-hub context validation, b195823b/8c1c572d/8ef1b5b3/75020b4d; 5276/5276 boundary exact readback, 85/85 hub and 132/132 selected reports pre-commit V8 (hub readback execution unavailable); both negative controls reproduce defects; +27 assertions/+16 cases. CI 48852326824 queued, no native/live acceptance. 78.50%, 92/109, 17 open, gates 1/8. Actual authorized source and history/write parity open. No publication.


**P3-p3 / P1-p (11.12.2026):** actual grant issue/revoke route verifies persisted bytes and renewed authority under lock, exact request, unknown outcome on post-dispatch errors (7fbc97fd); new actual-server/provider/writer synthetic I/O suite badc11ec 59/59 (11 cases), exact saved readback same; previous provider 73/73 (11 cases). Three independent negative controls fail old code. CI registration 532db161 additive, 38 jobs unchanged, 48853242142 queued. Native/staging/same-session browser grant and durable store integration not accepted; 78.50%, 92/109, 17 open, gates 1/8. No publication. Next P3-p4 actual authority and isolated grant/reconciliation wiring.


**P3-p4 / P1-p (11.12.2026):** private isolated grant session transport ee35fc38, coordinator d20630e7, unified accessWrite facade 7f9e1e22. Normal access read-only; opt-in trusted CAS and explicit confirmation; same token, guarded scope and readback. 53/53 transport + 57/57 unified (25 cases), saved V8 reruns; disclosed unused stubs, synthetic I/O. CI 4bb2cc16 adds two suites, 38 jobs unchanged, 48855162477 queued. No live grants/native browser/physical CAS acceptance. 78.50%, 92/109, 17 open, gates 1/8. Next P3-p5 isolated UI/physical server composition or independently authorized reconciliation. No publication.


**P3-p5 / P1-p (11.12.2026):** mounted same-session confirmed grant UI, full displayed snapshot check, cancellation and idempotent cleanup; unified 82/82, confirmed UI 46/46, legacy UI 71/71, writer 185/185 exact saved diagnostic (384/384, 66 cases, +71/+10). Native SQLite composition implemented with physical integration suite, syntax verified only. CI 8382ab08 additive, 38 jobs unchanged, 48856313222 queued. Synthetic DOM/transport/CAS, no browser/physical acceptance; guardian checks pending native/visual. 78.50%, 92/109, 17 open, gates 1/8. Next P3-p6 authorized reconciliation/history and actual staging acceptance. No publication.


**P3-p6 / P1-q (11.12.2026):** own-only RTT/UTT q34_reconciliation_get disabled by default, existing paired six-source projection, matched SIM 1C observations only (zero preserved, other cells null), other four sources explicitly withheld, no near/plan/export or TM grant. Same-session opt-in and existing reconciliation formulas/view; independent own scope before/after. 43/43 server + 72/72 client exact saved diagnostics (115/115, 29 cases); synthetic I/O/prebuilt bundle and unused stubs disclosed, actual live sources/native/browser not accepted. CI c719d265 additive, 38 jobs unchanged, 48858645427 queued. 78.50%, 92/109, 17 open, gates 1/8. Next P3-p7 traffic/operator identity/date and history parity. No publication.


**P3-p7 / P1-r (11.12.2026):** fresh read-only traffic header 01–09 Dec; 11/11 uniquely mapped salons, 7/11 explicit owner observations, 3 missing, 1 duplicate/blank owner. Saved server parser real connector snapshot 63/110 observations at cutoff 10, 47 unknown; actual Apps Script not run. Operator dated headers inspected still October, bridge unverified. Server/client v2 integrates dated traffic, paired raw grid comparison and existing conversion formula; 49/49 + 13/13 + 94/94 saved diagnostics (156/156, 50 cases, +41/+21), synthetic I/O/unused stubs disclosed. CI de7cf917 additive, 38 jobs unchanged, 48863516777 queued. 78.50%, 92/109, 17 open, gates 1/8. Next P3-p8 historical parity and operator source blocker. No publication.


**P3-p8 / P1-s (12.12.2026):** local server candidate now exposes report cutoff, traffic source/effective dates and selected observation coverage, no formula or grant change; f1202e13, 90/90 exact saved direct assertions (24 cases, +14/+3), old negative control fails. CI 48878074760 queued. December Beeline registration candidate 11/11 scoped structural names, 105/121 numeric observations, 16 unknown; independent code bridge and metric equivalence not proven, operator stays withheld. 78.50%, 92/109, 17 open, gates 1/8. Next P3-p9/P1-t independent identity/metric evidence and remaining historical/write parity, actual isolated staging acceptance. No publication.


**P3-p9 / P1-t (12.12.2026):** protected local reconciliation actual renderer integration, explicit isolated unified mount and cleanup, 111/111 direct + 153/153 inclusive integrated diagnostics, legacy model/view suites passed; 146aed6e, CI 48879564476 queued. Beeline current registration source 16 codes / 11 shops, 11/16 KPI codes matched, 0/11 direct territorial bridge, 105/105 raw-to-pivot observed cells match, active/inactive semantics not proven. No new milestone, 78.50%, 17 open, gates 1/8. Next P3-p10/P1-u remaining historical/write parity and actual staging, independent source identity. No publication.


## Owner decision 12.12.2026 — STAGING integration and batch execution
Owner explicitly approved all five changes: (1) create a CLOSED test site, isolated API, test accounts and copies of tables; (2) integrate copies of design and functional branches in a third branch, preserve originals and main; (3) allow corrections ONLY in test copies, never working sources; (4) optimize GitHub Actions without reducing the 38-job audit matrix or any required suites; (5) larger batches and independent streams, prioritize closing acceptance criteria instead of repeated micro-checks. Production site, main, existing source tables, credentials, DNS, Pages and deployment remain untouched; final release requires separate explicit approval. The older restriction on creating an isolated test contour is superseded ONLY for this staging purpose. No public staging site: repository is public; no real records, copied sheet IDs, credentials, or privileged endpoint config in GitHub or artifacts. Use synthetic fixtures for CI, loopback-only for local preview, separate private config for real copies. Before wiring a copy, inspect external links/formulas/bound scripts; no production writes or network fallback. Staging branch audit-integration-staging-20261212 from f8de1f5874f3d7da0c1a2e48022365aee74d0f66, design input 265a7baed1ca419b50ffb117f7504f428ad4f55d, main b93562f63dd2eff5879985c866fafa9b21ed2990. Private Drive folder and 3 owner-only copies (DATA main KPI book, December KPI, Beeline) created and permission readback verified; quarantined until cross-links and isolation verified. No hosted URL or deployed API yet. GitHub PR #1 is integration-only draft; overlapping files require three-way reconciliation, no blanket overwrite. Next integrate, smoke, source decisions, actual isolated auth/write acceptance and full 38-job plus design CI. Preserve original test files/suites and historical audit evidence.
