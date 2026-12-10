#!/usr/bin/env bash
set -uo pipefail
mkdir -p audit-transfer-results
# Publication-specific preflight requires a new release marker; no publication is requested.
mapfile -t all < <(git ls-files 'tests/*.cjs' | grep -v -E '^tests/(release-notice-preflight|design-transfer-visual)\.cjs$' | sort)
printf 'Suite inventory: %s; shard %s of 16\n' "${#all[@]}" "$SHARD"
failed=0
for i in "${!all[@]}"; do
  (( i % 16 == SHARD )) || continue
  testfile="${all[i]}"
  name="$(basename "$testfile" .cjs)"
  echo "::group::$name"
  if timeout 600s node "$testfile" > "audit-transfer-results/$name.log" 2>&1; then
    printf 'PASS %s\n' "$name" | tee -a audit-transfer-results/summary.txt
  else
    printf 'FAIL %s\n' "$name" | tee -a audit-transfer-results/summary.txt
    failed=1
  fi
  cat "audit-transfer-results/$name.log"
  echo "::endgroup::"
done
exit "$failed"
