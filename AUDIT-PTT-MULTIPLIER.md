# PTT multiplier audit — December 2026
Source: motivation presentation, slide 11–12; KPI OSS current workbook, sheet «расчёт бонусной части (новый)», headers row 4, formulas row 5 (read-only audit). Do not use the legacy calculated multiplier as payroll input.

- AS uses H, which reads forecast from employee report via IFERROR(...;0); cannot distinguish absent data and real zero, or confirm activated SIM eligibility.
- J uses economics conversion target, not operator SIM conversion; use operator report plan/fact with explicit headers.
- BA references Q (credit revenue) and P (credit applications) instead of M (phone sales) and the credit share. Legacy penalties -10/-5 conflict with slide 11 -5/-2.5. Do not copy.
- Focus formulas multiply ratios for paired KPIs; use product of plan attainment ratios, not count of components as separate focus KPIs. Exact source columns must match labels. Unknown components stay unknown.
- Legacy lookup uses forecast columns for several indicators; current achievement and forecast must not be conflated.
- Remaining: eligible employee SIM data, exact BЛН active 1–15 source, МФ ФТП, Т2 ШПД and ПА, МТС ФТП 1/2, plus payroll protection and payment coefficient. No changes to original workbook. Current-fact calculation is provisional, no final payroll posting.
