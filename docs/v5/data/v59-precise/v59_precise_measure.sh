#!/usr/bin/env bash
# V5.5: frame-precise first goals (play, learn, develop), 8 alternating rounds: V4 (pr-78) vs live V5.8, one CDN.
set -euo pipefail
ops=/home/gautham/coco_labs_ws/worktrees/.v4-ops
out="$ops/v59-precise"; mkdir -p "$out"
tools=/home/gautham/coco_labs_ws/worktrees/v5-home/lab_web
declare -A site=( [v4]=https://gauthamcodes.github.io/coco-labs-staging/pr-78/ [v5]=https://gauthamcodes.github.io/coco-labs/ )
H78=${1:?pr-78 head}
for i in $(seq 1 40); do s=$(curl -fsS "${site[v4]}preview.json" 2>/dev/null | jq -r .sha 2>/dev/null || true); [ "$s" = "$H78" ] && break; sleep 30; done
test "$s" = "$H78"
for k in v4 v5; do curl -fsS "${site[$k]}cache-manifest.json" | jq -er .version > "$out/$k-build"; done
test "$(cat /sys/class/power_supply/ACAD/online)" = 1
quiet=0
for attempt in $(seq 1 270); do
  gpu=$(nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits | head -1 | tr -d ' ')
  top_line=$(top -bn2 -d1 -o %CPU | awk '/^ *PID/{n++} n==2 && $1 ~ /^[0-9]+$/ {print $9" "$12; exit}')
  cpu=${top_line%% *}; echo "$(date -Is) gpu=${gpu}% top=${top_line}" >> "$out/quiet-gate.log"
  if [ "$gpu" -lt 25 ] && awk -v c="$cpu" 'BEGIN{exit !(c < 50)}'; then quiet=$((quiet + 1)); else quiet=0; fi
  [ "$quiet" -ge 3 ] && break; sleep 20
done
[ "$quiet" -ge 3 ] || exit 5
export G1_GPU=nvidia
before=$(powerprofilesctl get); trap 'powerprofilesctl set "$before"' EXIT; powerprofilesctl set balanced
{ date -Is; echo "Power $(powerprofilesctl get) (was $before)"; nvidia-smi --query-gpu=name,driver_version --format=csv,noheader; } > "$out/machine-before.txt"
cd "$tools"
orders=("v4 v5" "v5 v4" "v4 v5" "v5 v4" "v4 v5" "v5 v4" "v4 v5" "v5 v4")
rc=0
for round in 1 2 3 4 5 6 7 8; do
  for k in ${orders[$((round - 1))]}; do
    node tools/v5/first_goals_precise.mjs "${site[$k]}" "$out/$k-$round" || rc=$?
  done
done
for k in v4 v5; do test "$(curl -fsS "${site[$k]}cache-manifest.json" | jq -er .version)" = "$(cat "$out/$k-build")"; done
echo "measured rc=$rc"
