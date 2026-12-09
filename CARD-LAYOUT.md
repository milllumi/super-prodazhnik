# Кнопки внутри карточек

Данные и действия не делят один слой. Для общих карточек с экспортом `.hx` штатная
панель `.xt[data-rb-tools]` всегда находится в обычном потоке, не поверх заголовка,
таблицы или диаграммы. На ПК сохраняем отдельную колонку действий, если у карточки
уже есть явные слоты сетки. Остальные карточки используют переносимый ряд на всю
ширину. На узком экране действия переносятся ниже заголовка там, где есть отдельный
слот шапки. Не резервируем место под кнопки отступом с фиксированным числом пикселей.

- Подпись действия выравниваем по центру. В навигации с иконками и счётчиками,
  списках выбора и раскрываемых строках сохраняем самостоятельные ячейки:
  счётчик или значение не являются частью подписи кнопки.
- Стиль берём из текущей темы. Для касания сохраняем высоту 44 px,
  для клавиатуры не удаляем обводку фокуса.
- «График», «Карточка», «Текст», «Excel» и «Салоны» всегда называют разные
  существующие получатели экспорта. Не добавляем режимов, которых не было.
- Снимок карточки и Excel используют те же данные. Сам ряд действий не попадает
  в изображение. Правила ролей и исходные вычисления не меняются.
- Не проверяем перекрытие только по ширине страницы. Проверяем каждую кнопку
  относительно соседних кнопок, карточки, заголовка и видимого блока данных.

Проверки: `tests/card-layout-browser.cjs` (все разделы ТМ, 320/390/1440 px,
Classic/Pixel/Style/Comic, светлая и тёмная схемы, синтетические данные),
`tests/report-buttons-browser.cjs`, `tests/report-action-geometry-browser.cjs`,
`tests/report-button-policy.cjs`, `tests/report-card-contract.cjs`.

## Compact action rail

- Shared rail keeps one relevant action visible and groups the rest under «⋯» in each card. Prefer the actual graph when present, otherwise the full card PNG; a standalone chart still exposes its own action. «Салоны» remains a separate PNG action, now in the same card's overflow.
- The toolbar owns no data. Existing handlers, Excel permissions, cards' selected dates, clipboard fallbacks and table cells are not replaced. A card's overflow contains only supported actions. Dynamic chart buttons are reconciled on redraw; no action is copied or registered twice.
- Daily summary: direct full-table PNG plus optional text/Excel in «Экспорт». Tabs, dates and salon scope stay separate. Both daily tabs use the same positions and keep copy disabled while the plan loads.
- At rest the rail occupies its own header area, never a plot or table cell. The native top-layer disclosure overlays only while open. Theme surface/border/focus are inherited; touch targets are 44 px. Opening doesn't reflow content. Supports Enter, Tab/arrow navigation, Escape, click outside and focus return.
- QA: test the report families across widths and presets, inspect the open panel, and verify PNG (full card vs chart vs salon breakdown), clipboard text, Excel, and loading/permission conditions.
