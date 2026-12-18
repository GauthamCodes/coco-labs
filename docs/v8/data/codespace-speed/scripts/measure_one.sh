#!/usr/bin/env bash
# V8 close item 5: measure one configuration of a running v8/speed-real Codespace from outside.
#   measure_one.sh NAME OUT_DIR
# The control code is read over gh codespace ssh into a variable and passed to drive_load by environment only.
set -uo pipefail
NAME="$1"; OUT="$2"; mkdir -p "$OUT"
W=/home/gautham/coco_labs_ws/worktrees/v6/docker/coco-ros2
export PATH=/home/gautham/coco_v2_ws/node/node-v24.21.0-linux-x64/bin:$PATH
sshc() { gh codespace ssh -c "$NAME" -- "$@" 2>/dev/null; }
# READY (fresh: control_code exists and the stack log says READY after the latest start)
for i in $(seq 1 60); do sshc 'test -f /tmp/coco/control_code && test -f /tmp/coco/ready.json' && break; sleep 10; done
sshc 'test -f /tmp/coco/control_code' || { echo "not READY" >&2; exit 2; }
sshc 'cat /tmp/coco/variant.json 2>/dev/null || echo "{\"variants\": []}"' > "$OUT/variant.json"
sshc 'cat /tmp/coco/stage.json 2>/dev/null' > "$OUT/stage.json"
sshc 'nproc; grep -m1 "model name" /proc/cpuinfo' > "$OUT/cpu.txt"
gh codespace ports visibility 8765:public 8766:public -c "$NAME" >/dev/null 2>&1
sleep 5
COCO_CODE="$(sshc 'cat /tmp/coco/control_code' | tr -d '[:space:]')"; export COCO_CODE
B="wss://${NAME}-8765.app.github.dev"; G="wss://${NAME}-8766.app.github.dev/ws"
date -u +%FT%TZ > "$OUT/start_utc"
# idle 60 s
timeout 120 node "$W/rtf_remote.mjs" "$B" "$OUT/rtf_idle.json" --seconds 30 --window 15 > /dev/null 2>&1
# teleop 75 s, RTF during it, top during it
timeout 120 node "$W/rtf_remote.mjs" "$B" "$OUT/rtf_teleop.json" --seconds 45 --window 15 > /dev/null 2>&1 &
R=$!
( sleep 15; sshc 'top -b -n 2 -d 10 -w 512 -c' | awk '/^top -/{n++} n==2' > "$OUT/top_teleop.txt" ) &
T=$!
timeout 150 node "$W/drive_load.mjs" "$G" "$OUT/drive_teleop.json" --code-env COCO_CODE --teleop 55 > "$OUT/drive_teleop.log" 2>&1
wait $R $T
# Nav2 round, RTF during it
timeout 120 node "$W/rtf_remote.mjs" "$B" "$OUT/rtf_nav.json" --seconds 60 --window 15 > /dev/null 2>&1 &
R=$!
timeout 420 node "$W/drive_load.mjs" "$G" "$OUT/drive_nav.json" --code-env COCO_CODE --round 1 > "$OUT/drive_nav.log" 2>&1
wait $R
unset COCO_CODE
python3 - "$OUT" <<'PY'
import json,sys,os
o=sys.argv[1]
def r(f):
    try: return [w['rtf'] for w in json.load(open(os.path.join(o,f)))['windows']]
    except Exception as e: return repr(e)
nav=json.load(open(os.path.join(o,'drive_nav.json'))) if os.path.exists(os.path.join(o,'drive_nav.json')) else {}
s={'variant':json.load(open(os.path.join(o,'variant.json'))).get('variants'),'rtf_idle':r('rtf_idle.json'),'rtf_teleop':r('rtf_teleop.json'),'rtf_nav':r('rtf_nav.json'),
   'nav_pass':nav.get('pass'),'nav_legs':[(l['status'],l['seconds']) for l in nav.get('legs',[])]}
json.dump(s,open(os.path.join(o,'summary.json'),'w'),indent=1); print(json.dumps(s))
PY
