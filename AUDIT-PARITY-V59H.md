# v59h1 — матрица соответствия функциональности

Baseline: [main @ b93562f](https://github.com/milllumi/super-prodazhnik/blob/b93562f63dd2eff5879985c866fafa9b21ed2990/index.html), [audit @ 73cab19](https://github.com/milllumi/super-prodazhnik/blob/73cab1955307b761ff78077a611130c5ddd0e11e/q34-client-coordinator.js). Сравнение исходников, не эксплуатационная приёмка. Main и audit index имеют разные blob SHA; эталон исторических функций — main. 30 разделов из текущей кандидатной навигации; 33 координаторных read-кандидата. Это не число всех исторических функций и не процент готовности. Статусы partial (19), missing (8), server_candidate (3); нет production-ready. Доступ меню не равен доступу отчёта. Не расширять права ради parity.

| Раздел | Меню для | Read-кандидаты | Статус | Незакрытый объём |
|---|---|---|---|---|
| main | СП ПТТ НОВИЧОК | personal | partial | Личные результаты: исторические поля, период/темп, новичок без подтверждённого источника. |
| point | СП ПТТ НОВИЧОК | point | partial | Защищённый кандидат СП/ПТТ: пять направлений, факт по дням, график/экспорт. Исторический состав, нулевой план и newcomer scope открыты. |
| attach | СП ПТТ НОВИЧОК РТТ УТТ ТМ | attachment, attachmentReview, attachmentHistory | partial | Собственные/разрешённые чеки, месяц/неделя, фильтры, смартфоны/акции, экспорт и подписанный разбор/история. Промо-источник, запись, полный legacy состав и newcomer scope открыты. См. AUDIT-ATTACHMENT-EVIDENCE-V59H.md. |
| vmr | СП ПТТ НОВИЧОК РТТ УТТ ТМ | vmrOfficial, vmrManual, vmrAnalytics, vmrCoach, vmrInbox | partial | Фильтры и отработки, история и запись; ручные замеры исключены из бонуса. |
| bonus | СП ПТТ НОВИЧОК | motivation | partial | Полный расчёт/защита/мультипликатор и рекомендации; подтверждение источников. |
| rating | СП ПТТ НОВИЧОК | sellerRating | partial | СП/ПТТ: семь номинаций, Top-5/первое и своё место, закрепление ПК/мобильное меню, объяснение, защищённые фото выбранной номинации; основной отчёт открывается до вторичного рейтинга. Live source, legacy tie-break/coverage, newcomer scope и измерение реальной производительности открыты. |
| results | РТТ УТТ ТМ | managerPersonal | partial | Месяц по салонам, выбор всех/одной точки, прогноз; ТМ отсутствует. |
| dayres | РТТ УТТ ТМ | dayResults, dayPlan | partial | ТМ demo only; За месяц, полный отчёт, фильтр салона, scoped РТТ/УТТ. |
| days | РТТ УТТ ТМ | — | missing | По дням: тренды, данные по всем точкам и направлениям. |
| cards | РТТ УТТ ТМ | — | missing | Исторические карточки продаж, компактность, сортировка, графики и экспорт. |
| analytics | РТТ УТТ ТМ | — | missing | Аналитика, вклад сотрудников, прогноз/риски месяца, накопление. |
| reports | ТМ | eco, op, dov, dovHistory | partial | Детали продаж, детализация SIM, сопоставления 1С и рег.; реальные источники. |
| recon | РТТ УТТ | — | missing | Сопоставления по подтверждённой территории; две сводные диаграммы. |
| dl | РТТ УТТ ТМ | team | partial | РТТ/УТТ только собственные сотрудники, план/отставание/прогноз, поля и экспорт. |
| tasks | РТТ УТТ ТМ | receiptTasks, receiptHistory, receiptInbox | partial | Реальные назначения, запись и readback, уведомления, фильтр на разбор. |
| receiptanalytics | РТТ УТТ ТМ | receiptAnalytics | partial | Неделя/РТТ/УТТ, причины, комментарии, промо; legacy вложенный маршрут attach. |
| receiptquality | ТМ | — | missing | Журнал расхождений с проверенной областью и источником. |
| managerbonus | РТТ УТТ | rut, rutScenario | partial | Legacy bonus; реальные ручные поля и полный расчёт, без выдуманного результата. |
| tmbonus | ТМ | — | missing | Выполнение/аналитика; ВМР ≥80%, операторский прогноз ≥100%, все точки; экспорт. |
| tmrating | ТМ | tmRating | partial | Отдельная кандидатная навигация; 7 номинаций, подтверждение данных и scope. |
| pulse | ТМ | pulse | partial | Legacy PPTX с выбором темы/отчётов, фильтрами ВМР, 33 базовыми слайдами и дополнительными; не заменять XLSX. |
| pivot | ТМ | — | missing | Сводная таблица, фильтры, проверка missing vs zero. |
| auth | ТМ | — | server_candidate | q34_auth_activity_get; только текущая команда, не историческая принадлежность. |
| access | ТМ | — | missing | Строгий lifecycle выдачи/отзыва, срок, аудит; не переносить legacy глобальное расширение. |
| links | ТМ | — | server_candidate | q34_source_registry_get; без raw IDs и cutover, DATA/SYSTEM/BONUS/KPI. |
| tariffs | ТМ | — | server_candidate | q34_tariff_catalog_get; только чтение, версии/периоды/право изменения отдельно. |
| news | СП ПТТ НОВИЧОК РТТ УТТ ТМ | news | partial | Gate/read acknowledgement, публикация/модерация/вложения; не bypass. |
| notifications | СП ПТТ НОВИЧОК РТТ УТТ ТМ | notifications | partial | Адресные события, unread/delivery не выдумывать, merge с ВМР/чеками. |
| avatar | СП ПТТ НОВИЧОК РТТ УТТ ТМ | avatarSelf | partial | Собственный аватар после новостей, загрузка/удаление с readback. |
| avatars | ТМ | avatarRoster, avatarAdmin | partial | Администрирование фото по подтверждённым правам; запись не включена. |

## Источники и критерии

- Main index.html: tabsFor L5096; syncDesignShell L5187; setTab L5233; GR_SECS L6271; RPTS L6646; rpDetails L7497; cardsLoad L7618; daily month toggle L8014; loadAnalytics L8644; loadPulse L11243; siteReports L11284; srOpen L11310; wp2Build L11392. Дополнительные исторические маршруты (forecast→analytics-risk, attach-analytics/comments, guest, local bonus alias) не считать отдельными разрешениями.
- Audit: q34-client-navigation.js, q34-client-coordinator.js, q34-preview.js. Никаких новых прав/источников/формул в этом этапе.
- Cross-cutting:
- Поиск отчётов: siteReports/srOpen, keyboard, role filter, analytics-risk alias; не раскрывать недоступные маршруты.
- Гостевые разделы: GR_SECS; отдельно scoped grants, срок/отзыв, без legacy tmData.
- Экспорт: реальные Excel/PNG/TSV/PPTX, поля/числа/единицы/права, Safari; не считать demo полным.
- Сессия/первичный вход/PIN recovery; production auth и записи выключены до v60/MIG.
- Системные данные: стабильные ID/история/источники, реальные проверки и сверка начислений.
- При каждом изменении матрицы обновлять ожидаемые роли только с обоснованием и тестами; меню и отчёт проверяются отдельно. Тест регистрирует классификацию каждого раздела и read-кандидата, не проверяет достоверность исторического поля или backend.

## Очередность

v59h2a: seller point/attachment/rating и newcomer scope, сначала typed server contract; v59h2b: manager month/daily/monthly/days/cards/analytics/risk; v59h2c: reports details/SIM/recon/DL; v59h2d: TM bonus/Pulse PPTX; v59h2e: system read adapters, search, guest/write blockers, per-field/export parity and evidence. Затем v60, MIG и финальная приёмка. Последовательность рабочая, не новое согласование бизнес-правил. Реальные записи и публикация запрещены.
