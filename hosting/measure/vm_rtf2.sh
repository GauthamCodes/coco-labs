#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
# V6.5, run ON the session host as root: Gazebo real-time factor of the running session, from /stats sim and real
# time read 30 s apart (three windows), plus its CPU and memory.
C=$(docker ps --filter label=coco.session --format '{{.Names}}' | head -1)
snap() { docker exec "$C" bash -c 'for f in /opt/ros/jazzy/setup.bash /opt/coco_ws/install/setup.bash; do [ -f $f ] && . $f; done >/dev/null 2>&1; export GZ_IP=127.0.0.1; timeout 10 gz topic -e -t /stats -n 1 2>&1' | python3 -c "
import re,sys; t=sys.stdin.read()
def g(n):
    b=re.search(n+r' \{([^}]*)\}', t).group(1); s=re.search(r'sec: (\d+)', b); ns=re.search(r'nsec: (\d+)', b)
    return (int(s.group(1)) if s else 0)+(int(ns.group(1))/1e9 if ns else 0)
print(g('sim_time'), g('real_time'))"; }
for k in 1 2 3; do read s0 r0 < <(snap); sleep 30; read s1 r1 < <(snap); python3 -c "print('window $k: sim %.2f s / real %.2f s = RTF %.3f' % ($s1-$s0, $r1-$r0, ($s1-$s0)/($r1-$r0)))"; done
docker stats --no-stream --format 'cpu={{.CPUPerc}} mem={{.MemUsage}}' "$C"; docker inspect -f 'cpuset={{.HostConfig.CpusetCpus}}' "$C"
