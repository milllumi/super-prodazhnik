#!/usr/bin/env bash
set -euo pipefail
[[ ${SHARD:-} =~ ^([0-9]|1[0-5])$ ]] || { echo 'Invalid SHARD (expected 0..15)' >&2; exit 2; }
script_dir=$(cd "$(dirname "$0")" && pwd)
mkdir -p audit-transfer-results
node "$script_dir/design-qa-plan.test.cjs" > audit-transfer-results/planner.log
node "$script_dir/design-qa-plan.cjs" > audit-transfer-results/plan.tsv
: > audit-transfer-results/summary.txt
printf 'suite\telapsed_ms\texit_code\n' > audit-transfer-results/timings.tsv
printf 'source=%s\nshard=%s\nnode=%s\n' "$(git rev-parse HEAD)" "$SHARD" "$(node -v)" > audit-transfer-results/manifest.txt
printf 'Suite inventory: %s; shard %s of 16\n' "$(wc -l < audit-transfer-results/plan.tsv)" "$SHARD"
failed=0
while IFS=$'\t' read -r shard weight testfile; do
  [[ "$shard" == "$SHARD" ]] || continue
  name="$(basename "$testfile" .cjs)"
  echo "::group::$name"
  start=$(date +%s%3N)
  rc=0
  timeout --kill-after=15s 600s node "$testfile" > "audit-transfer-results/$name.log" 2>&1 || rc=$?
  end=$(date +%s%3N)
  printf '%s\t%s\t%s\n' "$testfile" "$((end-start))" "$rc" >> audit-transfer-results/timings.tsv
  if (( rc == 0 )); then
    printf 'PASS %s\n' "$name" | tee -a audit-transfer-results/summary.txt
  else
    printf 'FAIL %s\n' "$name" | tee -a audit-transfer-results/summary.txt
    failed=1
  fi
  cat "audit-transfer-results/$name.log"
  echo '::endgroup::'
done < audit-transfer-results/plan.tsv
exit "$failed"
