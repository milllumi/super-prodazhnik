# Реестр готовности и критический путь — 11.12.2026
База оценки: `7fedae724e235f6de2724d43a779b2c23751b5a5`. Это инженерная оценка по паспорту/ведомости дизайна, а не процент от трудозатрат, не оценка времени до релиза и не сертификация безопасности. Исторические 72%/14119 остаются в архиве. Старая и новая оценки методологически несопоставимы; ретроспективный прирост не вычислять. Веса предложены в разговоре 11.12; это рабочая методика, не новое бизнес-правило. Все прежние требования Q/технические правила и тесты действуют. Не публиковать.

## Фиксированная шкала
Каждый бинарный пункт имеет равный вес внутри направления; 1 = конкретная инженерная веха подтверждена указанным доказательством, 0 = ещё нет достаточного доказательства. Проектный индекс = сумма (вес направления × доля его закрытых пунктов). Не увеличивать за число проверок, коммитов, повторных запусков или косметических подшагов. Не округлять до подсчёта суммы. Новый объём отражать явной версией методики, не менять знаменатель молча. При обнаружении регрессии/недействительности доказательства пункт может вернуться к 0. Условные вехи разработки не равны полной функциональной приёмке. Учитывать общие блокеры один раз в плане работ; разные независимые контрольные признаки (код/источник/права/тест) не означают разные задачи исправления. По каждому обновлению фиксировать изменившиеся пункты, основание, остаток, индекс, условия релиза.

| Направление | Вес | Закрыто | Баллы |
|---|---:|---:|---:|
| Дизайн | 15% | 4/4 | 15.00 |
| Функционал | 25% | 60/60 | 25.00 |
| Расчёты | 20% | 8/10 | 16.00 |
| Источники и интеграция | 15% | 5/10 | 7.50 |
| Авторизация и безопасность | 10% | 7/10 | 7.00 |
| Тестирование | 10% | 6/10 | 6.00 |
| Подготовка к релизу | 5% | 2/5 | 2.00 |
| Итого | 100% | 92/109 | 78.50 |

## Реестр 30 разделов
Кандидат = имеется содержательный защищённый/расчётный код с регрессионным доказательством хотя бы основного сценария; макет сам по себе не даёт балл. Интерактив = имеется изолированный функциональный read/workflow с типизированным кандидатом и тестами (синтетический допустим); не утверждает запись, полноту исторических полей, реальную авторизацию или интеграцию. Для объединённого «Отчёты» не засчитывать отдельный отчёт «Сопоставления» вторично как полный интерактив. Для журнала расхождений не засчитывать автоматически журнал чеков. Все 30 разделов покрыты дизайн-ведомостью; 30/30 кандидатов, 30/30 интерактивных. Оценка по записи в паспорте, не новая полная проверка каждого файла и маршрута.

| Раздел | Кандидат | Интерактив | Доказательство (раздел паспорта) | Остаток |
|---|---:|---:|---|---|
| Результаты | 1 | 1 | v59d3a, v59g1 | Полный legacy состав, период, новичок и живое чтение |
| Мой салон | 1 | 1 | v59h2a1–a2c | Полный исторический состав, живой scope, новичок |
| Аттачмент | 1 | 1 | v59h2a3a–d | Промо, архив, безопасная запись, все поля |
| ВМР | 1 | 1 | v58g1–g6, v59g2b | Записи/назначения, официальное покрытие, фильтры |
| Мой бонус | 1 | 1 | v58e-c2/c3, v59d3a/c, v59g2a/b | Источники и итоговая сверка СП/ПТТ |
| Рейтинг продавцов | 1 | 1 | v59h2a4a–d8i | Orphan/identity, строгий источник, все роли |
| Месяц | 1 | 1 | v59h2b2a–c2b | Полный scope, живой сервер, финальная матрица |
| Итоги дня | 1 | 1 | v59d1–d2, v59h2b3a–c-e | Реальные план/факт и календарь, период |
| По дням | 1 | 1 | v59h2b4a–c | Живой источник, историческая полнота |
| Карточки | 1 | 1 | v59h2b5a–c-d | Знаменатель смен, все карточки и источники |
| Аналитика | 1 | 1 | v59h2b6a–c-d8 | Атрибуция, смены, подтверждение данных |
| Отчёты | 1 | 1 | v59h2c1d/e, c2a–d, P2-e, a1bfdd9 | Native графики и полная историческая parity, provider, актуальные данные |
| Сопоставления | 1 | 1 | v59h2c2a–d-a | Адаптер, права, источники, свежая полная CI |
| Сотрудники ДЛ | 1 | 1 | v58d, v59d3b, v59g1 | Исторические поля, scoped факты и идентичность |
| Задания | 1 | 1 | v58h1c–g, v59e2, v59g2a/c | Реальные назначения, запись и адресные события |
| Аналитика чеков | 1 | 1 | v58h1, v59h2a3 | Промо, причины, запись, историческая полнота |
| Журнал расхождений | 1 | 1 | P2-b, P2-c, 80c99ec | Независимое подтверждение partition, ревизии, источник и native приёмка |
| Бонус РТТ/УТТ | 1 | 1 | v58e-c4/c5, v59d3e, v59g2b | Ручной ввод, источник и итоговая сверка |
| Бонус ТМ | 1 | 1 | v58g6, P2-e, 3ac4187 | Сверка всех Q и мотивации, реальные источники, интеграция, native и payroll |
| Рейтинг ТМ | 1 | 1 | v58e-b2, v59e1, v59g1 | Источники и территория, полный рейтинг |
| Weekly Pulse | 1 | 1 | v58f1/f2, v59g2b/c | Исторические 33 слайда, PPTX и дополнительные отчёты |
| Сводная таблица | 1 | 1 | P1/P2-a, P2-b, d9cda07 | Native матрица, фактическая доставка, PNG/исторические поля, источник и реальная приёмка |
| Входы | 1 | 1 | v58h2e, P2-c, 80c99ec | Живая авторизация, native приёмка, исторический состав не подтверждён |
| Доступы | 1 | 1 | v56/v57, v58h2g/h, P2-d, 16af03a | Безопасная выдача/отзыв с подтверждением, реальный provider, native приёмка |
| Ссылки | 1 | 1 | v58h2d, P2-c, 80c99ec | Физическая изоляция, реальные подключения и native приёмка |
| Группы тарифов | 1 | 1 | v58h2f, P2-d, 16af03a | Безопасное администрирование, effective date, реальная интеграция, native приёмка |
| Новости | 1 | 1 | v59f1/f2, v59g1 | Реальная отметка чтения, модерация/вложения |
| Уведомления | 1 | 1 | v58g5/h1g, v59f2, v59g1 | Адресная доставка, readback, без broadcast |
| Мой аватар | 1 | 1 | v58h2a/b, v59g3c2a | Реальная загрузка/удаление, gate |
| Аватары сотрудников | 1 | 1 | v58h2b/c, v59g2c | Реальное администрирование и readback |

## Дизайн — контрольные пункты
- [x] Визуальная концепция согласована — DESIGN-4
- [x] 30/30 разделов имеют визуальную реализацию — AUDIT-DESIGN-REVIEW
- [x] Роли, темы, схемы и responsive проверены на дизайн-кандидате — DESIGN-3/4; CI 48616407758
- [x] Общие стандарты кнопок/карточек/таблиц зафиксированы — AGENTS, DESIGN-4

## Расчёты — контрольные пункты
- [x] Основные утверждённые решения Q01–Q42 перенесены — v25–v42; последующие уточнения
- [x] Ядро СП/ПТТ, защита, мультипликатор и сезонность — v39–v54, v58e-c2/c3
- [x] Ядро РТТ/УТТ и ручной административный блок — v12–v38, v58e-c4/c5
- [x] Кандидат правил ВМР и операторских KPI/бонуса — v33–v35, v58g6
- [x] Планы, месячные/дневные расчёты и динамика — v59h2b1–b4
- [x] Чеки, SIM, категории и первичные расчётные контракты — v58h1, v59h2b5/c1/c2
- [x] Семь номинаций и legacy comparator — v59h2a4d8
- [x] Явные missing/zero, точные пороги и signed observations — v47, v59h2b/c
- [ ] Полная числовая приёмка всех правил на согласованных источниках — Открыто
- [ ] Решены знаменатель смен и атрибуция вклада — v59h2b6c-d7

## Источники и интеграция — контрольные пункты
- [x] Реестр DATA/SYSTEM/BONUS/KPI и схемы-кандидаты — v58h2d
- [x] Ограниченные read-only сверки исходных схем — v59h2b1, c1–c2b
- [x] Парные чтения и проверка ревизий — v59h2b1e, c2d-a
- [x] Raw/pivot SIM сверка в пределах проверенного пакета — c2b-2
- [x] Контракты строгой идентичности и quarantine/withhold — v58e, c2a–d
- [ ] Все реальные даты/свежесть/периоды подтверждены — Открыто
- [ ] Все identity-конфликты и orphan rows устранены — Открыто
- [ ] ТМ aggregate populations и полнота источников подтверждены — Открыто
- [ ] Физически отдельные DATA/SYSTEM/BONUS/KPI настроены — MIG
- [ ] Сквозной реальный серверный адаптер всех разделов принят — Открыто

## Авторизация и безопасность — контрольные пункты
- [x] Ролевая навигация и отсутствие чужих разделов в кандидате — v59c, DESIGN-3
- [x] Scope/территориальная фильтрация кандидатов — v55–v58e, c2a
- [x] Версионированный жизненный цикл сессии — v58h2g, v59b
- [x] Кандидат выдачи/отзыва scoped grants — v56/v57
- [x] Защищённые read DTO и закрытие legacy обходов в audit — v58h2h, v59a
- [x] Контракт записи, revocation/readback на mocks — v59e3a/b
- [x] Минимизация идентификаторов и fail-closed regression — v58h2, c2d-a
- [ ] Реальный bootstrap/PIN/login и стабильная идентичность — Открыто
- [ ] Реальная матрица разрешений и безопасных записей в отдельном контуре — Открыто
- [ ] Финальный v60 security review — Открыто

## Тестирование — контрольные пункты
- [x] Исторический полный CI с подтверждёнными результатами — 48749838568, 38 jobs
- [x] Расчётные регрессии зарегистрированы — audit-regression
- [x] Изолированные source/DTO/permission тесты — d4g, c2d-a
- [x] Исторические native матрицы ролей/тем/размеров — DESIGN-4, b6c, c2c-d4a
- [x] Фактические native PNG/XLSX/clipboard проверки на исторической версии — c2c-d4a, b6c-d5
- [x] Аддитивный стандарт и локальный Chromium компонентной проверки — d4f, d4g
- [ ] Полный CI актуального кандидата — Queued
- [ ] Независимая визуальная приёмка актуального полного отчёта — Открыто
- [ ] Safari/iPad/физические touch и измерение FPS — Открыто
- [ ] Реальное приложение Excel/PowerPoint — Открыто

## Подготовка к релизу — контрольные пункты
- [x] Контракт изоляции нового сайта — AUDIT-SITE-ISOLATION
- [x] No-deploy процесс и неизменная main — AGENTS, audit workflow
- [ ] Согласованы отдельные назначение/API и тестовая среда — Открыто
- [ ] Репетиция миграции и отката — MIG
- [ ] Финальное разрешение владельца на конкретную версию — Не получено; запрет публикации

## Условия допуска к релизу (независимо от проектного индекса)
- [x] Согласован визуальный дизайн кандидата (DESIGN-4, 10.12).
- [ ] Полная функциональная parity всех 30 разделов, включая реальные записи, исторический PPTX и все нужные форматы.
- [ ] Источники и расчёты подтверждены; неполнота не выдаётся за факт; решения по сменам/атрибуции.
- [ ] Реальная авторизация и разрешённые записи/отказы, v60 security.
- [ ] Полная CI текущей версии; 38 jobs и все старые плюс добавленные suites сохранены.
- [ ] Полная визуальная приёмка, Safari/iPad/Excel/PowerPoint и FPS по паспорту.
- [ ] Отдельный контур, миграция и репетиция отката без касания действующего сайта.
- [ ] Явное согласование владельца на публикацию конкретной версии/назначения.
1/8 условий выполнено. Это не 12,5% объёма разработки; релиз заблокирован. Разрешение владельца не предполагается из готовности к проверке.

## Приоритетный план без дублирования
| Пакет | Содержание и критерий завершения | Зависимость |
|---|---|---|
| P1 — источники/решения | c2d-b provider adapter; 9/11 план и 7/11 трафик, четыре identity конфликта, stale operator/undated traffic, plan conversion; SIM exclusion B1, orphan rows, кредитные даты/промо, период; 65/90 смены и 28/50 атрибуция; единая ведомость доказательств, явное решение владельца только где реально нужен выбор, без самовольных записей | Сейчас; параллельно с P2 |
| P2 — недостающие функции | Два раздела без достаточного функционального кандидата и восемь без достаточного интерактива (пересечение учтено); завершить общую оболочку отчётов/детали SIM, Бонус ТМ, сводную, журнал, входы, доступы, ссылки, тарифы; закрыть оставшиеся исторические поля, действия, 33+ слайда Weekly Pulse, write paths и newcomer в существующих разделах. Проверять пакетами, не бесконечно шлифовать одну страницу | P1 для реального источника; кандидаты можно делать параллельно |
| P3 — общий сервер/безопасность | Один согласованный интеграционный контракт для всех разделов, строгий серверный scope/session, безопасные чтения/записи, отказ при изменении прав, v60; тесты на изолированной среде без реальных сотрудников | P1/P2; реальные среда/разрешения отдельного контура |
| P4 — интегрированная приёмка | Полная матрица CI точного HEAD, визуальное сравнение и доступность, native touch/Safari/Office/FPS; устранять подтверждённые дефекты, не менять одобренный дизайн; старые тесты не удалять. Не задерживать P1/P2 только из-за очереди CI, но не закрывать gate | Начать CI-диагностику параллельно; финальная после P3 |
| P5 — миграция/готовность к релизу | DATA/SYSTEM/BONUS/KPI, отдельные repo/URL/API/cache, безопасная копия, сверка схем, dry-run и rollback, проверка main/production неизменны. Назначение согласовать до создания/публикации; отчёт о готовности и отдельное разрешение | P1–P4; подготовка изоляции параллельно |
Ни один пакет не разрешает деплой. Старые подэтапы сохраняются в паспорте как доказательства и требования, а не копируются в отдельные повторные задачи. Приоритет P1+P2. CI latest 48795679385 queued, docs 48795835100 queued; последняя доказанная full native success 48749838568 до d4b. Проверка не выявила подтверждённой причины очереди. Никаких обещаний срока. Источники/публикация/main/флаги не изменены.

## P1/P2-a — обновление 11.12.2026
- Проверенный код `a9ffcdd7467f2e99f5941b57fc335dd3a944289b`: summary 94479/94479, source adapter 15771/15771, повторно на сохранённом коде. Закрыт ровно один пункт «Сводная таблица — кандидат»; вес 25/60 = 0.4167 балла. Индекс 74.75 (+0.4167), 29/30 кандидатов, 22/30 интерактивов. Остальные знаменатели и 1/8 release gates без изменений. Адаптер не закрывает общий пункт всех реальных источников или авторизации: он принимает доверенные нормализованные доказательства, а не сам читает книги. Новая CI 48797741581 queued. Следом — UI сводной таблицы и самостоятельный журнал расхождений, затем системные реестры. Проверить реальные источники и решения отдельно; не публиковать.

## P2-b — обновление 11.12.2026
- Коммиты 4348167380768676a6f51826187b8bbfb6017a37 и d9cda07f16c0699720e9d71fe7e1795ce57a94b7. Самостоятельный кандидат журнала расхождений (2920/2920, 432 сценария), интерактив сводной таблицы (1229/1229, 72 сценария; DOM doubles, реальная генерация байтов XLSX). На сохранённом коде пять suites: 119657/119657, включая прежние 94479 summary, 15771 source, 5258 boundary. Повторные проверки не суммировать с предыдущим запуском. Два контрольных пункта закрыты: журнал — кандидат, сводная — изолированный интерактив. Индекс 75.583333, +0.833333; 30/30 кандидатов, 23/30 интерактивов, функционал 53/60. Не 30 рабочих разделов. Все 1/8 release gates без изменений. CI 48799349520 queued; реальный DOM/browser/clipboard/Excel, independent review, PNG and source proof остаются открыты. Следом UI журнала, системные реестры и P1 live proof в разрешённом read-only scope; не публиковать.

## P2-c — обновление 11.12.2026
- Коммит 80c99ec862119f3515e1b66ba1af53ebcb202001: журнал, входы, ссылки получили изолированные интерактивные read-кандидаты. 95/95 новых assertions, 10 положительных комбинаций и дополнительные deny/race tests; шесть suites на сохранённом коде 119752/119752. Три пункта интерактива закрыты, функционал 56/60, кандидаты 30/30, интерактивы 26/30, индекс 76.833333/100 (+1.25). Release gates 1/8 неизменны. Остались интерактивы Отчёты, Бонус ТМ, Доступы, Группы тарифов. Источник/реальный auth/native/permissions не закрыты. CI 48801436363 queued. Не публиковать.

## P2-d — обновление 11.12.2026
- Коммит 16af03a2e182e7be8f1352873f4f6baf13313188: доступы и группы тарифов получили изолированные интерактивные read-кандидаты. 82/82 новых assertions, 11 положительных комбинаций и дополнительные deny/race tests; семь suites на сохранённом коде 119834/119834. Два пункта интерактива закрыты, функционал 58/60, кандидаты 30/30, интерактивы 28/30, индекс 77.666667/100 (+0.833333). Release gates 1/8 неизменны. Остались интерактивы Отчёты и Бонус ТМ. Безопасные записи, реальный provider/auth, актуальные источники, native/Office и independent review остаются открыты. CI 48802802250 queued. Не публиковать.

## P2-e — обновление 11.12.2026
- Коммиты 3ac4187d925c5483b43c71e54da47920e9ffee08 и a1bfdd9ab8453b38942e1a3d4eb0e6ab7221820a: Бонус ТМ (3574/3574, 160 сценариев) и общая оболочка отчётов (4008/4008, 324 сценария) получили изолированные интерактивные кандидаты. Девять связанных suites на сохранённом коде 127416/127416. Два пункта интерактива закрыты, функционал 60/60 (100% именно контрольных вех кандидатов, НЕ полной реализации/приёмки), кандидаты 30/30, интерактивы 30/30, индекс 78.5/100 (+0.833333). Release gates 1/8 неизменны. Остатки всех строк реестра действуют. P1 — реальные source/identity/period/population и согласованные бизнес-решения; P2 — историческая полнота, safe writes, export/graphs; P3 — сквозной provider/авторизация. CI 48805100824 queued, полной актуальной браузерной приёмки нет. Не публиковать.


## P1-f — checkpoint 11.12.2026
Паспорт: [P1-f, 7acc8c6](https://github.com/milllumi/super-prodazhnik/blob/7acc8c6f0bbc6554887781a91f0cbd4214957eea/AUDIT-PASSPORT.md#p1-f--continuity-checkpoint-and-fresh-independent-source-evidence-11122026). Свежие парные чтения main 14:27:18.077Z и KPI 14:29:33.431Z: 11/11 структурных салонов и заголовков плана; агрегат плана 9/11, трафика 7/11 (воспроизведены по 10/10 дней); 4/4 локальных конфликтов кодов KPI сохраняются; B1 SIM пуст; дата трафика не доказана, Детали оператор октябрьские. Сырые сведения не сохранены. Пункты источников/расчётов не закрыты. Код, тесты, дизайн, источники и права не менялись. CI 48805614014 queued, предыдущий 48805100824 первые 30 задач queued, исторический full CI 48749838568. Новых тестовых прогонов в этом цикле нет.
- Индекс до/после: 78.50 → 78.50, 92/109, 17 открытых контрольных пунктов (расчёты 2, источники 5, безопасность 3, тестирование 4, релиз 3), 5 пакетов. 1/8 release gates. Без двойного зачёта, веса/знаменатели сохранены.
- Выполнено/проверено: bounded paired source audit, перенос паспорта. Выполнено/требует проверки: все функциональные и интерактивные кандидаты, историческая полнота и live приёмка отдельно. В работе: P1 и P2. Не выполнено: P3–P5. Заблокировано: исправление исходных формул/кодовых привязок без согласования; свежая native CI пока не подтверждена. Отложено владельцем: публикация; никакого merge/deploy. Следующее: P1 проверка периода конверсии, решение по сменам/атрибуции, P2 исторические поля и безопасные write-кандидаты, далее P3–P5 по зависимости.

## P1-g / P2-f — 11.12.2026
- Conversion: stable read-only source revision 14:59:48.634Z, 10/11 salon names plus one named TM; all eleven observed percentages manually entered, no independently verified period/population. Keep missing and aggregate unverified; no source changes. Grant isolated mutation lifecycle module/test added, 185/185 (33 scenarios) exact saved-code readback; existing access/tariffs 82/82 (11 scenarios) rerun. No live operations/UI or final native acceptance, no change of policy. CI additive ece66f6, [{"id":48809005736,"status":"queued","conclusion":null}]. Index 78.50 → 78.50, 92/109, 17 open milestones, 1/8 gates; no new closed milestone. Next P2 isolated confirmation UI/provider, P1 shifts/attribution/source issues, then P3 shared provider/durable reconciliation and P4/P5. Main/source/production/publication untouched.

## P2-g / P1 decision record — 11.12.2026
- Isolated guest grant UI added, unauthorized pre-read defect corrected, three targeted saved-code suites 338/338 (54 scenarios); actual native geometry/keyboard/touch, real provider and write acceptance remain open. CI additive 7f7db9c, [{"id":48809856309,"status":"queued","conclusion":null}]. Existing shift and attribution differences classified from prior evidence only, no new source proof or owner decision; retain existing rules. Index 78.50 → 78.50, 92/109, 17 open, release gates 1/8. Next P3 shared authorized provider/durable reconciliation candidate, P2 historical completeness, P1 source decisions. No production/source/main/deploy changes.

## P3-a — 11.12.2026
- Scoped host-side system adapter, grant writer/UI journal integration and atomic persistent-lane contract added; exact saved-code targeted 411/411 in 65 scenarios (73 new provider checks, 338 previous regressions). Test-only shared memory store; physical durable storage, trusted authorization bootstrap, real data/transport, all 30 domains, recovery and native acceptance remain open. CI [{"id":48811042538,"status":"queued","conclusion":null}]. Index 78.50 → 78.50, 92/109, 17 open, gates 1/8. Next P3-b isolated persistent server/reconciliation harness and remaining read domains; P1/P2 unresolved unchanged. No main/source/production/deploy changes.

## P3-b — 11.12.2026
- Physical Node-only isolated SQLite store and provider bridge added, 58/58 native assertions across 8 scenarios with exact GitHub blob matching (36 store, 22 integration); 8 competing processes: 1 winner, 7 denied; lock survives process exit and reopened instance. Prior 411 synthetic assertions not repeated. Test-only offline recovery proof callback, no actual independent evidence/auth/recovery policy; local filesystem not production. CI additive d473c1b [{"id":48812355835,"status":"queued","conclusion":null}]. Index 78.50 → 78.50, 92/109, 17 open, 1/8 gates. Next P3-c typed read domains and coordinator, P1/P2 open unchanged. No main/source/site/deploy changes.

## P3-c — 11.12.2026
- Six-section typed host-side hub (auth, links, access, tariffs, summary, discrepancy), independent domain rights, cross-route and stale-response fixes. System UI mounted on DOM doubles; summary/discrepancy typed projection only, no raw packet exposure, no real coordinator/transport/authorization acceptance. Saved code 97545/97545 targeted assertions, 51 new, 1995 reported scenarios. CI additive 8f58af9 [{"id":48813249145,"status":"queued","conclusion":null}]. Index 78.50 → 78.50, 92/109, 17 open, 1/8 gates. Next P3-d existing reader/coordinator integration, parallel P1/P2 unresolved. No main/source/site/deploy changes.

## P3-d — 11.12.2026
- Shared opt-in read-only session composition with existing coordinator, six hub sections and existing registry; system contracted reads use same session, other trusted source inputs remain fixtures. 108/108 in 17 scenarios on 19 exact saved sources with four unused reader stubs and JSON clone substitute; direct bridge 26/26 on all 15 actual coordinator sources with clone substitute (overlapping, not summed). Full native integration CI registered 5bf1ffb [{"id":48815165201,"status":"queued","conclusion":null}], not accepted. No live auth/source or write acceptance. Index 78.50 → 78.50, 92/109, 17 open, 1/8 gates. Next P3-e native no-stub and remaining domain lifecycle, P1/P2 unchanged. No publication.

## P3-e — 11.12.2026
- Shared hub now attests TM territory from same authenticated q34_data_get, rejects foreign grant/summary/discrepancy shops and scope drift. Extended hub suite 124/124 (21 cases, four unused reader stubs, JSON clone substitute); cross-domain core suite 241/241 (8 cases, all 15 actual reader/coordinator dependencies, no reader stubs, JSON clone substitute). Full native core+unified suite CI additive 96f74f8 [{"id":48816216598,"status":"queued","conclusion":null}], not accepted. No live source/auth/write or all-domain acceptance. Index 78.50 → 78.50, 92/109, 17 open, 1/8 gates. Next P3-f trusted employee/partition boundary and remaining management report integration, P1/P2 unchanged. No publication.

## P3-f — 11.12.2026
- Same-session q34_grant_get contract replaces injected grant callback; observed worked seller roster binds targets and system seller membership, no historical/complete roster or discrepancy partition proof. Seventh hub section TM bonus via existing formula, scoped full territory, normalized fixture packets only. 157/157 unified limited harness, 59/59 hub, 32/32 new grant contract, 241/241 core regression; 73 new assertions, four unused stubs in unified run, clone substitute in core/unified, no native acceptance. CI additive 0ffea46 [{"id":48817571764,"status":"queued","conclusion":null}]. Index 78.50 → 78.50, 92/109, 17 open, 1/8 gates. Next P3-g combined sales/SIM/reconciliation and source evidence. No publication.

## P3-g — 11.12.2026
- Combined TM reports sales/SIM/reconciliation wired via selected tab and paired normalized packet snapshots, existing calculation unchanged. Scope/owner, period, plan/export rights, date/identity/population withholding and stale result protection. 132/132 new, hub 59/59, shell 4008/4008; total 4199 (4067 rerun), synthetic providers. Additional unified integration cases and full CI 48818956302 queued, not accepted; no live source completeness, local manager integration or real server acceptance. Index 78.50→78.50, 92/109, 17 open, 1/8 gates. Next P3-h actual source proof and local reconciliation, P1/P2/P4/P5 unresolved. No publication.

## P3-h / P1-h — 11.12.2026
- New paired real source proof: main 15:56:29.433Z, KPI 15:29:34.305Z; 11/11 unique RDO names and 11/11 labelled operator code crosswalk via я ЛИСТ, 0/11 direct territorial code match or POS_ID match. BЛН four forecast columns day 6, no independently verified month/year. Fixed actual raw precision header defect in audit Code.gs 8828244: 0/44 → 44/44 raw values, no unintended cell changes, 11/11 new fixture assertions saved 1110b37. Full CI not verified. Index 78.50 → 78.50, 92/109, 17 open, 1/8 gates. Next verify exact operator-territorial bridge, period, HB++, local reconciliation; no live writes/publish.

## P3-i / P1-i — 11.12.2026
- Full mapping A:AJ negative bridge check, 11/11 unique name matches but 0/11 operator code/POS_ID match. HB++ candidate located in Операторские таргеты GO (11/11 numeric forecast), primary BO2 day 2; overall header day 10 not proof, no actual period/identity or bonus approval. Local reconciliation for RTT/UTT own-only isolated candidate with existing paired source boundary; nearby/plan withheld pending actual rights, no live change. 52/52 local, 26/26 direct bridge, 241/241 core regression; native integrated scenarios added, CI 48824585158 queued. Index 78.50 → 78.50, 92/109, 17 open, 1/8 gates. Next prioritize remaining source decisions and aggregate remediation, no publication.

## P3-j / P1-j — 11.12.2026
- Paired immutable-copy report reads for summary, discrepancy and TM bonus: de65d8e, 6c251f5, 461f715. 59/59 baseline, negative control fails assertion 47, new and saved readback 76/76 (23 cases, 17 added; not additive). Actual hub/models; three unused dependencies stubbed. Unified suite expectation updated, not executed; native CI [48839307819](https://github.com/milllumi/super-prodazhnik/actions/runs/48839307819) queued. No formula/source/role/UI changes; performance of extra reads pending. No new live source proof. Index 78.50→78.50, 92/109, 17 open, 1/8 gates. P1 unresolved: 9/11 plan, 7/11 traffic, 4 identity conflicts, missing dates, 0/11 operator bridge, HB++ day 2 vs 10, SIM B1, shifts/attribution. P3-k/P1-k next: authoritative aggregate and scope evidence, real isolated provider; P2/P4/P5 unchanged. No publication.

## P1-k / P3-k — 11.12.2026
- Fresh paired stable plan F31:Q41: 10/10 SUM F:N covers 9/11, matches 9 totals but never 11; omitted O:P nonzero 10/10. Structural aliases only, no new territorial ID/period proof. Traffic ten SUMIF confirmed; prior 7/11/date unresolved. Added optional strict formula proof veto and per-shop raw identity/value cross-check (e90ba44, de867bc, e97b3f, 58e04ce). Saved code 15799/15799, 209 cases (+28 assertions, +17 cases), six actual modules, non-native harness; actual plan structural inspection confirms 10/10 omissions. Negative control previous adapter fails on per-shop mismatch. CI 48842182218 queued. No source writes, formula changes, live provider/authority or publication. Index 78.50→78.50; 92/109, 17 open, gates 1/8. Next P3-l/P1-l scope/near/plan, TM partition/membership, traffic and source decisions; P2/P4/P5 remain.

## P3-l / P1-l — 11.12.2026
- TM current manager roster scope route + strict same-session client validation (aa01a27, ec9ae8d, 865eb62, 7c40cd8); off by default, flags untouched, no new live permissions. 24/24 targeted server/contract harness and 182/182 limited integrated saved-code checks in 33 cases (19 real modules, ten unused stubs, two selected-report cases excluded only in diagnostic harness; native suite unchanged). CI 48843410377 queued. Fresh stable traffic source 7/11; three names absent, one blank owner and ambiguity, last aggregate zero with no numeric observations; date/identity not proven. No source correction or deployment. Index 78.50→78.50, 92/109, 17 open, 1/8 gates. Next P3-m/P1-m context/partition/local authority and historical/write parity, isolated provider; P2/P4/P5 unchanged.

## P3-m / P1-m — 11.12.2026
- TM protected server discrepancy route and same-session client projection, no callback raw packet or global import history; off by default, unauthorized/undated rows withheld and explicit notice in candidate journal. 25/25 targeted and 194/194 limited saved-code integration (34 cases, 19 actual modules, ten unused stubs, two unrelated scenarios omitted only in harness). Transport envelope issue reproduced/fixed 83f9bca; final code 40122ba, CI 48845467549 queued. Fresh paired main source D:E/H rows 1–3001: 1672/1672 matching owner/shop labels and valid typed current-period dates; 11 headers, no complete tail/ID/session proof. Near/plan and orphan authority still unresolved, no source changes or live deployment. 78.50→78.50, 92/109, 17 open, gates 1/8. Next P3-n/P1-n actual isolated provider and historical/write parity, no repeated source scans without new evidence.

## P3-n / P1-n — 11.12.2026
- TM protected month route + same-session provider and existing renderer/controller chain, six existing source readers and approved calculation candidate reused; disabled by default, TM only, export rights withheld in isolated candidate. 40/40 server-to-renderer checks in 10 synthetic cases (actual business modules, Apps Script/session I/O doubles), exact saved-code readback same checks; 25/25 new unified cases (6 cases, 20 actual modules, two unused initialization stubs, JSON clone substitute). Additive CI suite; 48846902406 queued. No new live source scan, live authorization, browser, Excel or production acceptance. Code checkpoint 175704a. Existing source blockers unchanged, no source changes or deployment. 78.50→78.50, 92/109, 17 open, gates 1/8. Next P3-o/P1-o selected report server chains and historical/write parity; authority/test environment decisions remain.

## P3-o / P1-o — 11.12.2026
- TM protected sales details and SIM tariffs server route, existing exact projection source + parity checks, separate four-source SIM read, independent session scope, aggregate-only responses and existing table renderer. Off by default, no new role/export permission. 104/104 existing+new end-to-end checks, 25 cases (+64/+15), actual server/14 modules with I/O doubles; 24/24 new unified checks, 6 cases, 19 actual modules/6 unused initialization stubs. Full native suite retained; CI 48848875601 queued. Code checkpoint f0fcb38. No live data scan/real auth/browser/production acceptance. Existing reconciliation/identity/period and source coverage blockers retained. 78.50→78.50, 92/109, 17 open, gates 1/8. Next P3-p/P1-p reconciliation authority and historical/write parity, no publication.


## P3-p / P1-p — 11.12.2026 (in progress)
- Local reconciliation raw drift fix 01a752b6, regressions d7d45a68: 52/52 baseline, old code negative control fails #53, 56/56 direct checks (17 cases), saved readback identical, V8 diagnostic with unused report shell stub, optional unified scenarios not run locally. Native suite unchanged; CI 48851253219 queued. No live source/auth/browser acceptance or source/role/formula changes. 78.50→78.50, 92/109, 17 open, gates 1/8. P3-p remains open for actual authorized reconciliation and history/write parity. No publication.


**P3-p2 / P1-p (11.12.2026):** strict reconciliation snapshot and raw shared-hub context validation, b195823b/8c1c572d/8ef1b5b3/75020b4d; 5276/5276 boundary exact readback, 85/85 hub and 132/132 selected reports pre-commit V8 (hub readback execution unavailable); both negative controls reproduce defects; +27 assertions/+16 cases. CI 48852326824 queued, no native/live acceptance. 78.50%, 92/109, 17 open, gates 1/8. Actual authorized source and history/write parity open. No publication.


**P3-p3 / P1-p (11.12.2026):** actual grant issue/revoke route verifies persisted bytes and renewed authority under lock, exact request, unknown outcome on post-dispatch errors (7fbc97fd); new actual-server/provider/writer synthetic I/O suite badc11ec 59/59 (11 cases), exact saved readback same; previous provider 73/73 (11 cases). Three independent negative controls fail old code. CI registration 532db161 additive, 38 jobs unchanged, 48853242142 queued. Native/staging/same-session browser grant and durable store integration not accepted; 78.50%, 92/109, 17 open, gates 1/8. No publication. Next P3-p4 actual authority and isolated grant/reconciliation wiring.


**P3-p4 / P1-p (11.12.2026):** private isolated grant session transport ee35fc38, coordinator d20630e7, unified accessWrite facade 7f9e1e22. Normal access read-only; opt-in trusted CAS and explicit confirmation; same token, guarded scope and readback. 53/53 transport + 57/57 unified (25 cases), saved V8 reruns; disclosed unused stubs, synthetic I/O. CI 4bb2cc16 adds two suites, 38 jobs unchanged, 48855162477 queued. No live grants/native browser/physical CAS acceptance. 78.50%, 92/109, 17 open, gates 1/8. Next P3-p5 isolated UI/physical server composition or independently authorized reconciliation. No publication.


**P3-p5 / P1-p (11.12.2026):** mounted same-session confirmed grant UI, full displayed snapshot check, cancellation and idempotent cleanup; unified 82/82, confirmed UI 46/46, legacy UI 71/71, writer 185/185 exact saved diagnostic (384/384, 66 cases, +71/+10). Native SQLite composition implemented with physical integration suite, syntax verified only. CI 8382ab08 additive, 38 jobs unchanged, 48856313222 queued. Synthetic DOM/transport/CAS, no browser/physical acceptance; guardian checks pending native/visual. 78.50%, 92/109, 17 open, gates 1/8. Next P3-p6 authorized reconciliation/history and actual staging acceptance. No publication.


**P3-p6 / P1-q (11.12.2026):** own-only RTT/UTT q34_reconciliation_get disabled by default, existing paired six-source projection, matched SIM 1C observations only (zero preserved, other cells null), other four sources explicitly withheld, no near/plan/export or TM grant. Same-session opt-in and existing reconciliation formulas/view; independent own scope before/after. 43/43 server + 72/72 client exact saved diagnostics (115/115, 29 cases); synthetic I/O/prebuilt bundle and unused stubs disclosed, actual live sources/native/browser not accepted. CI c719d265 additive, 38 jobs unchanged, 48858645427 queued. 78.50%, 92/109, 17 open, gates 1/8. Next P3-p7 traffic/operator identity/date and history parity. No publication.


**P3-p7 / P1-r (11.12.2026):** fresh read-only traffic header 01–09 Dec; 11/11 uniquely mapped salons, 7/11 explicit owner observations, 3 missing, 1 duplicate/blank owner. Saved server parser real connector snapshot 63/110 observations at cutoff 10, 47 unknown; actual Apps Script not run. Operator dated headers inspected still October, bridge unverified. Server/client v2 integrates dated traffic, paired raw grid comparison and existing conversion formula; 49/49 + 13/13 + 94/94 saved diagnostics (156/156, 50 cases, +41/+21), synthetic I/O/unused stubs disclosed. CI de7cf917 additive, 38 jobs unchanged, 48863516777 queued. 78.50%, 92/109, 17 open, gates 1/8. Next P3-p8 historical parity and operator source blocker. No publication.


## STAGING-1 — owner-approved acceleration package (12.12.2026)
- Actual staging integration merge candidate e349ce3410291d52ec032f1542092cb5efe00c99 (design parent 265a7baed1ca419b50ffb117f7504f428ad4f55d; functional ancestry f8de1f5874f3d7da0c1a2e48022365aee74d0f66). 49 non-overlapping design blobs copied, all 12 overlapping files reconciled provisionally; exact tree verification 515 files, union of both branch file paths intact, 261 existing test paths retained, no changes to Code.gs or audit-spec business logic. Four merged browser suites syntax checked; counts 23/30→33, 7/8→8, 24/33→34, 45/45→45; reconcile incompatible old select/plot assertions to approved direct selection and adaptive plot; actual browser regression not run yet. CSS/loader reviewed, day calculation protections retained, index 44 non-overlap design hunks and 12 conflict hunks resolved; 4 inline scripts parse, 27 asset refs synchronized, staging-only cache version. These are candidate changes, not visual acceptance.
- Closed local Node staging infrastructure implemented in staging/server.cjs, console.html/js and server.test.cjs. Native Node HTTP 74/74 with six fictional roles, gate, loopback-only, session/logout/expiry/invalid actor, origin, allowlist, symlink rejection, no production index/SW/Code.gs delivery. Exact Git blob hashes match native files. Separate API is synthetic only; q34-preview offline session remains separate; no live application API/auth/role/write claim. Test runner stopped after tests. No hosted URL. Container could not clone GitHub (DNS); connector has no private hosting/deployment/runner cancellation settings. Do not publish, do not expose real copies in GitHub/CI, don't tunnel local HTTP gate. Need actual secured staging destination and API integration, real read/write tests only against verified isolated copies.
- Three private spreadsheet copies and private folder created, owner-only permissions confirmed; no original changes, no copy IDs in public repo. Cross-link/bound script check and safe configuration must precede connecting any copy. Actual DATA/SYSTEM/BONUS/KPI separation incomplete. CI optimization on integration branch only: full audit 38 jobs retained, appended HTTP suite to calculations job; full design workflow 32 regression shards (16×2) + 6 visual jobs retained, integration trigger added; branch-scoped superseded push concurrency, manual runs independent. No manual cancellation/runner changes to originals; native integrated CI pending. No new complete weighted milestone: 78.50%, 92/109, 17 open, release gates 1/8; T06/T15 owner approval blocker partially lifted, environment acceptance and four-source split remain open.
- Next larger batch STAGING-2: full integrated CI and defect triage; ensure all user-approved historical functions, real isolated provider/session and test-copy source isolation, consolidated discrepancy register (shift 65/90, attribution 28/50, plan 9/11, traffic 7/11, operator identity 0/11 direct), then full visual/device/Office/security/migration acceptance. All prior testing and business requirements retained. Work in integration branch; originals and main immutable. Publication separately authorized only.


## STAGING-2a — isolate spreadsheet dependency graph and sync modal/boot design (12.12.2026)
- Start integration 4536fc2788378ce3be4ab31413239980a7e27061; functional f8de1f5874f3d7da0c1a2e48022365aee74d0f66, design 900755d88ad077a9e2d138ce172904c4e972b289, main b93562f63dd2eff5879985c866fafa9b21ed2990. Owner approval STAGING-1 only; no main/production/deploy/real source mutations. Incorporated design delta in merge candidate 1d9e33623e4c772341977f7b37b5075ceb463ee2 (new design parent). Six files including exact new component test, modal/boot cleanup and cache revision; two shell hunks and three loader hunks applied, 4 nonempty inline script blocks + JS syntax passed; exact extracted three modal dependencies, loader and test equal design head. Design branch's 152/152 component smoke is historical evidence for matching code, not a new integrated browser run; default 760-case suite retained via existing glob. Native local HTTP smoke 74/74 rerun, four file Git blobs identical to existing staging files. Full integrated CI 48882543156 queued at read; no design workflow run confirmed. No new deployment or hosted URL.
- Private source work: initial bounded A1:V12 sample of 36 tabs across three copies (16 DATA, 11 KPI, 9 December Beeline), 1227 formula cells, 9 IMPORTRANGE, 7 URL cells. DATA 8 import anchors reference its Links B2/B3/B5; KPI one literal import nonactive. Links B1/B2 refer current December KPI, B3 exact December schedule, B5 October Beeline, B7 VMR, B8 credit, B9 labeled last month but actual February KPI. Copied five additional sources (schedule, October Beeline, VMR, February KPI, December nonactive register); 8 total private owner-only copies readback confirmed, same private folder, no copy IDs in public repository. Credit source copy denied 403 cannotCopyFile, no workaround/permission bypass; explicitly blocked in DATA copy. Data copy Links B1,B2,B3,B5,B7,B8,B9 written in one batch, six links now only private copies and B8 literal blocked sentinel; no old URL or stale hyperlink in the seven cells; row labels preserved. KPI copy nonactive A1 changed only IMPORTRANGE source ID to exact private registry, original range retained; first batch rejected invalid sheetId atomically, metadata re-read, correct sheetId verified and write/readback passed; format unchanged. Original DATA Links and original KPI formula read before and after, no copy IDs present. No production source writes by us. No change of period, metric, threshold or business formula; October and February deliberately remain historical/quarantined, December registration candidate not substituted.
- All 9 checked import anchors now REF with explicit Sheets message 'Please use a desktop web browser to connect this sheet.' Four distinct source-destination pairs (DATA↔KPI, DATA↔schedule, DATA↔October, KPI↔nonactive) require desktop owner authorization after source dependency verification. No authorization workaround. 8 original DATA formulas preserved exactly. 9 target tabs metadata verified; two range/shape discrepancies: plan requests 74 cols vs 68 existing, work time 56 vs 32; others fit. Bounded A1:V12 scan of all nine target tabs found no direct external-import formulas or cell errors there; not exhaustive nested dependency/bound-script clearance. All eight books remain quarantined for API use. No real staff/IDs/credentials persisted. Consolidated [STAGING-SOURCE-REMEDIATION.md](STAGING-SOURCE-REMEDIATION.md) separates historical numerical discrepancies, fresh isolation blockers and decisions. No claim data accuracy or accepted source because copy access alone is insufficient.
- 78.50→78.50, 92/109, 17 open, release gates 1/8; T02–T07, T15 remain open. Next STAGING-2b: finish external dependency and bound-script checks, unblock authorized private-to-private imports in desktop (or approved isolated value snapshots only where permitted), prove source shape/semantics and complete crosswalk, consolidate remaining business questions once (not repeated scans). Parallel STAGING-3 actual isolated provider/session and safe writes, using synthetic data until sources pass; native full CI/browser and physical Office/Safari remain required. Do not publish.


## STAGING-2b / STAGING-3a — weighted CI, source shape corrections, first protected HTTP report (12.12.2026)
- Start integration ef13e687bf99d3d7ca5241314e8f3e951babcb18, functional f8de1f5874f3d7da0c1a2e48022365aee74d0f66, design 513452da24cfc5cdcbffe37553a9b24e1c0ef93b, main b93562f63dd2eff5879985c866fafa9b21ed2990. Design CI-only delta integrated with second parent in 0a4c27c5ec4472b4f0e6ba1ebdc6f2bf58aa3a25: pinned Playwright cache, weighted 16-shard plan, timing/evidence retention 30 days, explicit failure on missing artifacts. Integration trigger and scoped superseded-push cancellation retained, manual runs independent. On exact git tree path lists V8 planner (native child_process not executed): integration 186 tests/*.cjs, 184 eligible after two established exclusions, 184 unique assignments, deterministic and complete; baseline 129 files, 128 eligible, all unique/deterministic. Historical weight estimated largest shard 630→360 integration, 581→180 baseline, same sum 5560/2305; not measured runtime. Both matrices 38 jobs unchanged; all prior suites retained. Prior CI 48884219864/48884219907 queued.
- STAGING-2b test-copy DATA only: metadata and header verification KPI plan 68 actual columns (named business headings through column 64), working-time 32 (A:E used by direct scoped readers, extra fields through AF); previously import requested 74 and 56 respectively, out of source grid. Checked destination/source identities and private permissions, exact current test link, source grid and validation, compared original formulas. Atomic two-cell batch in private DATA: Plan A1 import A:Bv→A:BP; Working time A2 A:bd→A:AF. Range only; unchanged source pointer, formula function, styles, original cells, no fabricated missing columns. Readback exact, both still REF (desktop connection authorization required). This resolves range-width defect in test copy only, not imported values or semantic completeness. No production formulas changed.
- Newly copied five workbooks inspected in bounded A1:V12 (smaller for narrow tabs) across all 130 tabs: 4447 formula cells, 142 effective error cells (historical Beeline 22, historical KPI 60, nonactive 60). No detected external imports in this bounded sample except five literal IMPORTRANGE in historical KPI sheet Credits row 1 cols A/C/F/Q/R, all REF. Do not copy restricted credit source, authorize only verified private-to-private links, never use historical KPI as current. This is sampled dependency evidence, NOT exhaustive external/bound-script clearance. Connector has no Apps Script or desktop browser capability; four connection pairs and eight private books remain quarantined for real API use. No real data or IDs written into public repo. Existing 65/90 shift, 28/50 attribution, 9/11 plan, 7/11 traffic, 0/11 direct operator bridge unchanged; no business rule selected by guess.
- STAGING-3a commits 60e6cdea710a84b9cb247153ce7e1ece5899ffaa and a3883ca558273aa88336fbe039a472d1cf71c383: actual code for protected loopback API action reconciliation, uses existing management-local-server-provider P.open and exact contract, paired scope/actor validation with disjoint fictional RTT/UTT territories, strict role allowlist, server token and expiry recheck, rejects arbitrary/foreign selection, no near/plan/export, no operator values, explicit synthetic historical fixture date, unknown preserved vs zero. Console shows read-only table and selection with no raw bundle or token display; stale responses, logout/account switch/pagehide and timer expiry clear report, login race cleanup best effort. Existing offline preview remains separate; this is a single report's synthetic HTTP candidate, NOT integrated full historical UI, actual Apps Script/production server or real data acceptance. No new mutation rights or writes enabled. Existing Code.gs/calculation files unchanged. 
- New direct bridge assertions 60/60 and console lifecycle 22/22 (synthetic DOM, mocked fetch/timer); negative control on console before expiry fix fails #13 (stale loading retained). Exact saved reread 60+22 and prior provider direct regression 111/111 28 cases, 14 actual modules, no dependency stubs in direct regression; no native HTTP or browser run for current changes, native server/test syntax checked only. Existing native HTTP test extended across six roles and logout; previous tests retained and new suites added to calculations job, 38 audit jobs and 38 design jobs unchanged. Do not conflate previous 74 native assertions with current HTTP acceptance. Native CI and actual private staging hosting still blocked.
- 78.50→78.50, 92/109, 17 open, release gates 1/8; no completed weighted milestone. Next STAGING-2c/3b: verify actual isolated data authorization and dependency clearance or permitted private snapshot; connect next report and existing protected read/write composition without broadening rights; run full native CI and visual/Office/physical Safari when available, review parallel design delta once per batch. No production deployment/publication.
