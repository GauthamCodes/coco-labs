#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
# V6.1: the broker at its cap, locally, with REAL containers (alpine, the broker's isolation flags) that
# write ready.json + control_code like the stack does after STARTUP_S seconds. Measures the broker's
# queue, cap and admission under N simultaneous visitors; the stack's own cost at the cap is measured
# on the VM (deploy.sh verify + this tool against the real image), never two simulators on the laptop.
#
#   sg docker -c "hosting/measure/run_load_local.sh OUTDIR [N=40] [STARTUP_S=4]"
set -euo pipefail
OUT=${1:?outdir}; N=${2:-40}; STARTUP=${3:-4}
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../.." && pwd)
PY=${PYTHON:-/home/gautham/coco_labs_ws/test_venv/bin/python}
NET=coco-sessions-load PORT=8781
mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
docker image inspect alpine:3.20 >/dev/null 2>&1 || docker pull -q alpine:3.20
docker network rm $NET >/dev/null 2>&1 || true
docker network create --driver bridge --internal -o com.docker.network.bridge.enable_icc=false $NET >/dev/null
PAYLOAD="mkdir -p /tmp/coco; sleep $STARTUP; echo '{\"level\": \"depot\", \"id\": \"load\", \"bridge_port\": 8765, \"gateway_port\": 8766}' > /tmp/coco/ready.json; echo 123456 > /tmp/coco/control_code; exec sleep 3600"
"$PY" - "$OUT/broker.json" "$NET" "$PAYLOAD" <<'PYEOF'
import json, sys
out, net, payload = sys.argv[1:]
json.dump({'public_base': 'wss://load.test', 'origins': ['https://gauthamcodes.github.io'], 'pow_bits': 12,
           'limits': {'cap': 2, 'session_s': 600, 'startup_s': 5, 'queue_max': 30, 'poll_timeout_s': 30, 'idle_s': 600},
           'runtime': {'image': 'alpine:3.20', 'network': net, 'cpusets': ['0', '1'], 'memory_mb': 64,
                       'pids': 64, 'tmpfs_mb': 16, 'name_prefix': 'coco-load-', 'command': ['sh', '-c', payload]}},
          open(out, 'w'), indent=1)
PYEOF
cd "$REPO/hosting/broker"
PYTHONPATH=. "$PY" -m coco_broker.server --config "$OUT/broker.json" --port $PORT > "$OUT/broker.log" 2>&1 &
BP=$!
cleanup() { kill $BP 2>/dev/null; sleep 1; docker ps -aq --filter label=coco.session | xargs -r docker rm -f >/dev/null; docker network rm $NET >/dev/null 2>&1 || true; }
trap cleanup EXIT
for _ in $(seq 50); do curl -fsS "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1 && break; sleep 0.2; done
PYTHONDONTWRITEBYTECODE=1 "$PY" "$HERE/load_at_cap.py" "http://127.0.0.1:$PORT" "$N" "$OUT/load_at_cap.json" --hold-s 75 --leave-after-s 6
docker ps -aq --filter label=coco.session | wc -l | xargs echo "containers left before cleanup:"
