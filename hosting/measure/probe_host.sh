#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
# V6.5, run ON the session host as root: can a container on a network reach a service on the host gateway?
# Probes the real session network (coco-sessions, bridge br-coco, guarded by infra/firewall.sh) and a control network
# built like the old isolation test's (no firewall).
# Does a container on a given network reach a service on the host's gateway address?
set -u
IMG=alpine:3.20
python3 - <<'PY' &
from http.server import HTTPServer, BaseHTTPRequestHandler
class H(BaseHTTPRequestHandler):
    def do_GET(s): s.send_response(200); s.end_headers(); s.wfile.write(b"host")
    def log_message(s, *a): pass
HTTPServer(("0.0.0.0", 18555), H).serve_forever()
PY
SRV=$!
sleep 1
echo "host server: $(curl -s -m3 http://127.0.0.1:18555/)"
probe() {
  local gw; gw=$(docker network inspect -f '{{range .IPAM.Config}}{{.Gateway}}{{end}}' "$1")
  local out; out=$(docker run --rm --network "$1" --user 1000 --cap-drop ALL --security-opt no-new-privileges --read-only "$IMG" \
    sh -c "wget -q -T 3 -O- http://$gw:18555/ 2>/dev/null || echo BLOCKED")
  echo "$1 (bridge $(docker network inspect -f '{{index .Options "com.docker.network.bridge.name"}}' "$1"), gw $gw): $out"
}
probe coco-sessions
docker network create --driver bridge --internal -o com.docker.network.bridge.enable_icc=false probe-unfirewalled >/dev/null
probe probe-unfirewalled
docker network rm probe-unfirewalled >/dev/null
kill $SRV
