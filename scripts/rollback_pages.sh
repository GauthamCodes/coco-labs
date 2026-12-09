#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
set -euo pipefail
if [[ $# -ne 1 || ! $1 =~ ^[0-9a-f]{40}$ ]]; then
  printf 'Usage: %s <full merge SHA to revert>\n' "$0" >&2
  exit 2
fi
repo=$(git rev-parse --show-toplevel)
cd "$repo"
git fetch origin main
main=$(git rev-parse origin/main)
target=$1
if [[ $target != "$main" || "$(git show -s --format=%p "$target" | wc -w)" != 2 ]]; then
  printf 'The target must be the current main merge commit.\n' >&2
  exit 2
fi
latest=$(gh run list --workflow lab.yml --event workflow_dispatch --status success --limit 1 --json headSha --jq '.[0].headSha')
if [[ $latest != "$target" ]]; then
  printf 'The target is different from the last successful Pages workflow.\n' >&2
  exit 2
fi
branch="rollback/pages-${target:0:12}"
out=$(mktemp -d "${TMPDIR:-/tmp}/coco-pages-rollback.XXXXXX")
gate="$out/deployed"
site='https://gauthamcodes.github.io/coco-labs/'
node "$repo/lab_web/tools/r3/live_smoke.mjs" "$site" "$out/smoke" --wait-signal "$gate" > "$out/smoke.log" 2>&1 &
smoke_pid=$!
trap 'kill "$smoke_pid" 2>/dev/null || true; printf "Rollback output: %s\n" "$out"' EXIT
for attempt in $(seq 1 160); do
  if rg -q 'open tab ready' "$out/smoke.log"; then break; fi
  kill -0 "$smoke_pid"
  sleep 2
done
rg -q 'open tab ready' "$out/smoke.log"
git worktree add -b "$branch" "$out/revert" "$main"
cd "$out/revert"
git revert -m 1 --no-edit "$target"
git push origin "$branch"
pr=$(gh pr create --base main --head "$branch" --title "Restore Pages after a failed smoke test"   --body "Reverts $target and restores the previous site.")
gh pr merge "$pr" --merge --match-head-commit "$(git rev-parse HEAD)"
restored=$(gh pr view "$pr" --json mergeCommit --jq .mergeCommit.oid)
gh workflow run lab.yml --ref main -f confirmation=DEPLOY
run=''
for attempt in $(seq 1 120); do
  run=$(gh run list --workflow lab.yml --event workflow_dispatch --limit 15 --json databaseId,headSha     --jq ".[] | select(.headSha == \"$restored\") | .databaseId" | head -1)
  if [[ -n $run ]]; then break; fi
  sleep 5
done
test -n "$run"
gh run watch "$run" --exit-status
touch "$gate"
wait "$smoke_pid"
jq -e '.pass and (.steps | length == 9)' "$out/smoke/smoke.json" >/dev/null
