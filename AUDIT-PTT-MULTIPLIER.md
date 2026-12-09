# PTT multiplier audit — December 2026
Source: motivation presentation, slide 11–12; KPI OSS current workbook, sheet «расчёт бонусной части (новый)», headers row 4, formulas row 5 (read-only audit). Do not use the legacy calculated multiplier as payroll input.

- AS uses H, which reads forecast from employee report via IFERROR(...;0); cannot distinguish absent data and real zero, or confirm activated SIM eligibility.
- J uses economics conversion target, not operator SIM conversion; use operator report plan/fact with explicit headers.
- BA references Q (credit revenue) and P (credit applications) instead of M (phone sales) and the credit share. Legacy penalties -10/-5 conflict with slide 11 -5/-2.5. Do not copy.
- Focus formulas multiply ratios for paired KPIs; use product of plan attainment ratios, not count of components as separate focus KPIs. Exact source columns must match labels. Unknown components stay unknown.
- Legacy lookup uses forecast columns for several indicators; current achievement and forecast must not be conflated.
- Remaining: eligible employee SIM data, exact BЛН active 1–15 source, МФ ФТП, Т2 ШПД and ПА, МТС ФТП 1/2, plus payroll protection and payment coefficient. No changes to original workbook. Current-fact calculation is provisional, no final payroll posting.

## Stage 35 — live header audit, 2026-12-09
- Operator and Economics source reports dated 08.12.2026. Confirmed explicit plan/fact headers: Economics AD/AE, AJ/AK, AQ/AR, BL/BM, BT/BW; Operator AS/AT, BF/BH. Extra header guards added for accessory/service revenue and conversion.
- Employee working time U:AE has personal GI plan in AD; employee indicators AX/AY has GI plan and SIM count, but no verified activation eligibility. Do not equate POS or employee SIM count with eligible activations. Confirm period and employee/salon aggregation before using personal plan.
- BLN Operator HA/HB is labelled 50% of SIM plan 1–15, not confirmed eligible active SIM; period still open. Keep focus unknown. Other unmatched operator metrics remain unknown.
- When phone attainment <70% and credit share is missing, the phone penalty is bounded by -5 to -2.5 points, not the entire phone scale. Added regression assertions. No source sheet mutations or deployment.
