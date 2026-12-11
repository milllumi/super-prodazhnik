# SUPER PROдажник — реестр задач
Снимок на 11.12.2026 P3-m/P1-m. Канонический взвешенный реестр с доказательствами, историей и всеми 109 вехами: [AUDIT-READINESS.md](AUDIT-READINESS.md). Этот файл — индекс незакрытых вех и контрольная точка, не новая методика. Нумерация T01–T17 — навигационные идентификаторы открытых вех, без пересчёта веса. Обновлять вместе с каноническими документами; не удалять историю.
 
## Текущая оценка
78.50% → 78.50%; 92/109, 17 открытых, gates 1/8; 30/30 кандидатов, 30/30 интерактивных, не принятые production-функции. Исторический индекс 72% несопоставим. Дизайн согласован 10.12; actual separate visual branch not merged. Code checkpoint 40122ba, [CI 48845467549](https://github.com/milllumi/super-prodazhnik/actions/runs/48845467549) queued. 25/25 targeted and 194/194 limited integration (34 cases, 19 actual modules/10 unused stubs, two unrelated scenarios omitted only in harness); native CI not verified. See [passport P3-m](AUDIT-PASSPORT.md).
 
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
- Выполнено и проверено на ограниченном уровне: P3-m protected server journal and scoped notice (25/25 targeted, 194/194 limited integration); P1-m 1672 structural owner/shop/date matches in bounded source. Prior P3-l and P1-k checks retained, plan 9/11 and traffic 7/11 open. Not live integration.
- Выполнено, требует проверки: P3-m and P3-l native CI, live isolated authorization and read cost, orphan/history parity; P1-k formula proof actual provider integration.
- В работе: P3-n/P1-n complete actual isolated provider route and historical/write parity; local near/plan and orphan authority require new independent proof; source corrections only with owner approval; P2 исторические поля/записи параллельно.
- Не выполнено / заблокировано / отложено: вехи T01–T17 выше; детальные подэтапы в [ROADMAP](AUDIT-ROADMAP.md), [READINESS](AUDIT-READINESS.md).
- Дизайн-ветку не объединять самовольно; P4 native и независимая visual приёмка, P5 отдельная миграция. Не запускать повторные CI ради числа, не уменьшать тесты. Публикация/merge/main/production/source writes запрещены.
