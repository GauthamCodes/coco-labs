#!/usr/bin/env bash
# V5.5: same-time V4 reference. On a quiet machine, 3 rounds of the 12 matched first goals, alternating
# the v4.0.0 build (PR #78's staging preview, same Pages CDN) and live V5, on the RTX 4050.
# The tools refuse any renderer other than the NVIDIA GPU (lab_web/tools/v5/audit_browser.mjs).
set -euo pipefail
ops=/home/gautham/coco_labs_ws/worktrees/.v4-ops
live=https://gauthamcodes.github.io/coco-labs/
staging=https://gauthamcodes.github.io/coco-labs-staging/pr-78/
expect_staging=${1:?staging source SHA}
out="$ops/v57-v4ref"
tools=/home/gautham/coco_labs_ws/worktrees/v5-home/lab_web
mkdir -p "$out"
build() { curl -fsS "${1}cache-manifest.json" | jq -er .version; }
test "$(curl -fsS "${staging}preview.json" | jq -er .sha)" = "$expect_staging"
build "$live" > "$out/live-build"; build "$staging" > "$out/staging-build"
test "$(cat /sys/class/power_supply/ACAD/online)" = 1
grep -q open /proc/acpi/button/lid/*/state
test "$(df -B1 --output=avail "$ops" | tail -1)" -ge 8000000000
if ps -eo comm= | grep -iqE '^(gz|gazebo|gzserver|gzclient|.*isaac.*|.*fr3.*)$'; then exit 4; fi

# Quiet gate: three samples 20 s apart with GPU < 25 % and no process > 50 % CPU. Others' programs
# are recorded, never stopped. Gives up after 90 minutes rather than measuring a shared machine.
quiet=0
for attempt in $(seq 1 270); do
  gpu=$(nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits | head -1 | tr -d ' ')
  top_line=$(top -bn2 -d1 -o %CPU | awk '/^ *PID/{n++} n==2 && $1 ~ /^[0-9]+$/ {print $9" "$12; exit}')
  cpu=${top_line%% *}
  echo "$(date -Is) gpu=${gpu}% top=${top_line}" >> "$out/quiet-gate.log"
  if [ "$gpu" -lt 25 ] && awk -v c="$cpu" 'BEGIN{exit !(c < 50)}'; then quiet=$((quiet + 1)); else quiet=0; fi
  [ "$quiet" -ge 3 ] && break
  sleep 20
done
[ "$quiet" -ge 3 ] || { echo "machine never quiet for 90 min" >&2; exit 5; }

export G1_GPU=nvidia
before=$(powerprofilesctl get)
trap 'powerprofilesctl set "$before"' EXIT
powerprofilesctl set balanced
{ date -Is; echo "AC $(cat /sys/class/power_supply/ACAD/online)"; echo "Power $(powerprofilesctl get) (was $before)";
  nvidia-smi --query-gpu=name,driver_version --format=csv,noheader
  echo "kernel module $(grep -oE '[0-9]{3}\.[0-9]+\.[0-9]+' /proc/driver/nvidia/version | head -1)"; echo "G1_GPU=$G1_GPU"; } > "$out/machine-before.txt"
cd "$tools"
rc=0
for round in 1 2 3; do
  order="v4 v5"; [ $((round % 2)) = 0 ] && order="v5 v4"
  for which in $order; do
    site=$live; [ "$which" = v4 ] && site=$staging
    node tools/v4/intent_paths.mjs "$site" "$out/$which-$round" v4 '' '' 637199ac68f3e433 || rc=$?
  done
done
test "$(cat /sys/class/power_supply/ACAD/online)" = 1
test "$(build "$live")" = "$(cat "$out/live-build")"
test "$(build "$staging")" = "$(cat "$out/staging-build")"
{ date -Is; echo "AC $(cat /sys/class/power_supply/ACAD/online)"; echo "Power $(powerprofilesctl get)"; } > "$out/machine-after.txt"
echo "measured rc=$rc"
