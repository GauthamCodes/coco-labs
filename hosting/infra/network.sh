#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
# The session network: a bridge with no route out (--internal) and no traffic between containers
# (enable_icc=false). The broker on the host reaches each container by its address; nothing else does.
# hosting/tests/test_isolation.py creates the same network and attacks it.
set -euo pipefail
NET=${1:-coco-sessions}
docker network inspect "$NET" >/dev/null 2>&1 && exit 0
docker network create --driver bridge --internal \
  -o com.docker.network.bridge.name=br-coco \
  -o com.docker.network.bridge.enable_icc=false \
  --subnet 172.30.0.0/24 "$NET"
