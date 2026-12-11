#!/usr/bin/env bash
# Independent no-deploy Linux regression runner; works from macOS with Docker.
set -euo pipefail
branch=audit-design-transfer-123
baseline=b93562f63dd2eff5879985c866fafa9b21ed2990
source_repo=${QA_SOURCE:-https://github.com/milllumi/super-prodazhnik.git}
parallel=${QA_PARALLEL:-2}
case "$parallel" in 1|2|3|4) ;; *) echo 'QA_PARALLEL must be 1..4' >&2; exit 2;; esac
for tool in git docker; do command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 2; }; done
docker info >/dev/null 2>&1 || { echo 'Docker is not running' >&2; exit 2; }
work=$(mktemp -d "${TMPDIR:-/tmp}/super-design-qa.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
# A fresh clone never modifies a developer checkout or the remote.
git clone --no-checkout --single-branch --branch "$branch" "$source_repo" "$work/seed"
branch_head=$(git -C "$work/seed" rev-parse "refs/remotes/origin/$branch")
candidate=${1:-$branch_head}
[[ "$candidate" =~ ^[0-9a-f]{40}$ ]] || { echo 'Pass a full commit SHA' >&2; exit 2; }
git -C "$work/seed" merge-base --is-ancestor "$candidate" "$branch_head" || { echo 'SHA not in design branch' >&2; exit 2; }
git -C "$work/seed" merge-base --is-ancestor "$baseline" "$candidate" || { echo 'Historical main not ancestor of candidate' >&2; exit 2; }
output=${QA_OUTPUT:-"$PWD/super-design-qa-$(date -u +%Y%m%dT%H%M%SZ)-${candidate:0:8}"}
mkdir -p "$output"
output=$(cd "$output" && pwd)
[[ -z "$(ls -A "$output")" ]] || { echo 'Output already used; choose a fresh QA_OUTPUT' >&2; exit 2; }
for version in candidate baseline; do
  sha=$candidate; [[ "$version" != baseline ]] || sha=$baseline
  git clone --quiet --no-checkout --no-hardlinks "$work/seed" "$work/$version"
  git -C "$work/$version" checkout --quiet --detach "$sha"
  git -C "$work/$version" remote remove origin
  git -C "$work/$version" ls-files 'tests/*.cjs' | grep -v -E '^tests/(release-notice-preflight|design-transfer-visual)\.cjs$' | LC_ALL=C sort > "$output/inventory-$version.txt"
done
# Keep the existing CI suite enumeration/timeout semantics, including baseline.
mkdir "$work/qa"
for script in design-transfer-regression.sh design-qa-plan.cjs design-qa-plan.test.cjs; do
  cp "$work/candidate/.github/scripts/$script" "$work/qa/$script"
done
mkdir "$work/build"
cat > "$work/build/Dockerfile" <<'DOCKER'
FROM mcr.microsoft.com/playwright:v1.56.1-noble
RUN npm install --ignore-scripts --no-save --package-lock=false --prefix /opt/super-qa playwright@1.56.1
ENV NODE_PATH=/opt/super-qa/node_modules
DOCKER
image=super-design-qa:playwright-1.56.1
docker build -t "$image" "$work/build"
image_id=$(docker image inspect --format '{{.Id}}' "$image")
{
  printf 'candidate=%s\nbaseline=%s\nbranch=%s\nbranch_head=%s\nimage=%s\n' "$candidate" "$baseline" "$branch" "$branch_head" "$image_id"
  printf 'candidate_suites=%s\nbaseline_suites=%s\nexpected_jobs=38\n' "$(wc -l < "$output/inventory-candidate.txt" | tr -d ' ')" "$(wc -l < "$output/inventory-baseline.txt" | tr -d ' ')"
  docker image inspect --format 'platform={{.Os}}/{{.Architecture}}' "$image_id"
} > "$output/manifest.txt"
run_job() {
  local name=$1 version=$2 shard=$3 role=$4 scheme=$5 rc=0
  local dest="$output/$name"
  mkdir -p "$dest"
  # The only mounted data are detached source, the existing CI script and evidence.
  # No credentials or developer home, no external network while tests run.
  docker run --rm --network none --init --shm-size=1g \
    --mount "type=bind,src=$work/$version,dst=/src,readonly" \
    --mount "type=bind,src=$work/qa,dst=/qa,readonly" \
    --mount "type=bind,src=$dest,dst=/out" \
    -e "SHARD=$shard" -e "DESIGN_ROLE=$role" -e "DESIGN_SCHEME=$scheme" \
    "$image_id" bash -c '
      set -uo pipefail
      mkdir /work && cp -a /src/. /work/ && cd /work || exit 125
      git config --global --add safe.directory /work
      printf "node=%s playwright=%s\n" "$(node -v)" "$(node -p "require(\"playwright/package.json\").version")"
      rc=0
      if [[ -n "$SHARD" ]]; then
        bash /qa/design-transfer-regression.sh || rc=$?
        cp -a audit-transfer-results/. /out/ || exit 125
      else
        (node .github/scripts/design-qa-visual-evidence.test.cjs && node tests/design-transfer-visual.cjs) || rc=$?
        cp -a audit-transfer-visual/. /out/ || exit 125
      fi
      exit "$rc"
    ' > "$dest/runner.log" 2>&1 || rc=$?
  printf '%s\t%s\n' "$name" "$rc" > "$dest/status.tsv"
  printf '%s exit=%s\n' "$name" "$rc"
}
# Keep slots filled rather than waiting for the slowest job in each batch.
# Visual and candidate failures are surfaced before the unchanged baseline.
pids=()
queue() {
  while (( $(jobs -pr | wc -l | tr -d ' ') >= parallel )); do sleep 0.2; done
  printf '%s\n' "$1" >> "$output/expected-jobs.txt"
  run_job "$@" & pids+=("$!")
}
for role in seller manager tm; do
  for scheme in light dark; do queue "visual-$role-$scheme" candidate '' "$role" "$scheme"; done
done
for version in candidate baseline; do
  for shard in $(seq 0 15); do queue "regression-$version-$shard" "$version" "$shard" '' ''; done
done
for p in "${pids[@]+${pids[@]}}"; do [[ -z "$p" ]] || wait "$p" || true; done
find "$output" -name status.tsv -type f -exec cat {} \; | LC_ALL=C sort > "$output/jobs.tsv"
count=$(wc -l < "$output/jobs.tsv" | tr -d ' ')
passed=$(awk -F '\t' '$2==0{n++} END{print n+0}' "$output/jobs.tsv")
printf 'Jobs passed: %s/%s (expected 38)\nEvidence: %s\n' "$passed" "$count" "$output"
LC_ALL=C sort "$output/expected-jobs.txt" > "$output/expected-sorted.txt"
cut -f1 "$output/jobs.tsv" > "$output/actual-jobs.txt"
cmp -s "$output/expected-sorted.txt" "$output/actual-jobs.txt" || { echo 'Missing or unexpected job evidence' >&2; exit 1; }
[[ "$count" == 38 && "$passed" == 38 ]]
