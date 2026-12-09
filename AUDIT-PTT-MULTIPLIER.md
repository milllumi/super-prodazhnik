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

## Stage 35a — dynamic KPI schema
- PTT source reads now resolve columns at runtime from normalized group and leaf labels, not A1 letters or numeric positions. Reordering within a labeled block, inserting columns, and moving labeled blocks with their operator section are supported. Group labels must remain associated with their columns; an unlabeled column moved outside its block cannot be inferred. Dates resolve from report header rows, salon matches must be exact and unique, duplicate KPI groups require a matching operator section. Unknown/missing/ambiguous inputs remain null; zero remains valid. No forecast fallback.
- 20 assertions added for header movements, repeated operator KPI, absent/duplicate fact, zero, date, salon and employee hours. Source row/header levels remain report-specific; renamed labels or changed header structure require validation and an explicit schema update.
- Remaining migration: salonResults_/RES_SPEC_ uses fixed plan/fact coordinates in KPI OSS; ecoCols_, opColsTargets_, rdoCols_, kpiPrefill_ and pulseData_ still have fixed header anchor/identity positions or positional subcolumn rules. Inspect the external KPI OSS source before changing these business mappings. No publication or source edits.
