# Журнал результатов — контрольная сверка 10.12.2026

| Проверка | Доказательство | Итог / предел |
|---|---|---|
| HEAD и изоляция | `git merge-base origin/main origin/audit-bonus-season-config-v44` → b93562f63dd2eff5879985c866fafa9b21ed2990; `git rev-list --count origin/main..HEAD` → 365; HEAD d38f70fb029e7edaec66824572bcf83391eb8a52 | v59h2a2a/b/c и v59h2a3a/b/c1/c2/d — предки HEAD. Работа ведётся в отдельной локальной ветке audit-v59h2a3-reconcile, без правки main |
| Предыдущий этап v59h2a2 | 8db0f1f, b3379b1, dbda9c2; [паспорт](AUDIT-PASSPORT.md) | Реально сохранён в истории, не восстановлен по тексту чата |
| Аттачмент v59h2a3 | bf49080, fe2254d, b7e1372, 8615b22, 2baa382; [ограничения источника и записи](AUDIT-ATTACHMENT-EVIDENCE-V59H.md) | Синтетический кандидат и регрессия, не live/production acceptance |
| CI на текущем исходном HEAD | [Run 48596472810](https://github.com/milllumi/super-prodazhnik/actions/runs/48596472810), conclusion success, 20/20 jobs; calculations 149330398584, report-action-geometry 149330400057, q34-preview 149330400326 | Отдельный сбой геометрии предыдущего run 48595329006 не воспроизвёлся здесь; причина нестабильности ещё не установлена |
| Локальная регрессия | Node v24.22.3; все 47 suites из `.github/workflows/audit-regression.yml`, запущены последовательно `node tests/<suite>.cjs`; каждый exit 0 | 47/47; receipt analytics 332, client receipts 127, client point 47, parity 586. Browser suites локально не запускались; CI использует Node 22 |
| Граница данных | `Code.gs` и [паспорт](AUDIT-PASSPORT.md) | Флаги/production не включались; промо без источника не доказано. Реальный Apps Script, Sheets, устройства и Excel не проверены |

Никакие результаты новых тестов не прибавлены к условному индексу 14119. Следующая запись должна отделять синтетические и живые доказательства, а частичный/нестабильный CI не называть приёмкой.
