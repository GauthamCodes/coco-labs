# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""Session containers: one coco-ros2 container per session, isolated, through the docker CLI.

`run_args()` is the single place the isolation is decided; tests/test_isolation.py runs these exact
arguments against a real Docker daemon (egress, escape and exhaustion attempts). The broker reaches a
container by its address on the session network; nothing is published on the host.

Isolation, flag by flag:
  --network coco-sessions     an `internal` bridge with inter-container traffic off (infra/network.sh):
                              no route out, no reaching another session; the host's INPUT chain drops
                              new connections from the bridge (infra/firewall.sh)
  --read-only + --tmpfs       the image is never written; /tmp (logs, ROS home) is RAM, gone at exit
  --cap-drop ALL, no-new-privileges, --user 1000:1000 (and userns-remap in the daemon): no root inside
  --cpuset-cpus / --memory (no swap) / --pids-limit / --ulimit: one session cannot starve the host.
                              CPU is limited by PINNING, not by --cpus: a CFS quota throttles Gazebo's
                              bursty threads and halved the real-time factor (HOSTING.md §Measurement)
  --rm, no volumes, no env secrets: nothing persisted, nothing to steal
"""
from __future__ import annotations

import asyncio
import dataclasses
import json
import shlex
from typing import Optional, Sequence


@dataclasses.dataclass(frozen=True)
class RuntimeConfig:
    image: str = 'ghcr.io/gauthamcodes/coco-ros2:5.0.0'
    network: str = 'coco-sessions'
    cpusets: Sequence[str] = ('0-2',)   # one entry per concurrent slot; a session needs 3 CPUs (HOSTING.md)
    memory_mb: int = 3072
    pids: int = 1024
    tmpfs_mb: int = 512
    level: str = 'depot'
    origins: str = 'https://gauthamcodes.github.io'
    user: str = '1000:1000'
    docker: str = 'docker'
    name_prefix: str = 'coco-s-'
    command: Optional[Sequence[str]] = None   # load tests only: a stand-in payload instead of the stack


def run_args(cfg: RuntimeConfig, session_id: str, cpuset: str) -> list[str]:
    return [
        'run', '-d', '--rm', '--name', cfg.name_prefix + session_id,
        '--label', f'coco.session={session_id}',
        '--network', cfg.network,
        '--read-only',
        '--tmpfs', f'/tmp:rw,nosuid,nodev,size={cfg.tmpfs_mb}m,mode=1777',
        '--tmpfs', '/run:rw,nosuid,nodev,noexec,size=16m',
        '--cap-drop', 'ALL',
        '--security-opt', 'no-new-privileges:true',
        '--user', cfg.user,
        '--cpuset-cpus', cpuset,
        '--memory', f'{cfg.memory_mb}m', '--memory-swap', f'{cfg.memory_mb}m',
        '--pids-limit', str(cfg.pids),
        '--ulimit', 'core=0', '--ulimit', 'nofile=4096:4096',
        '-e', 'HOME=/tmp/home', '-e', 'ROS_HOME=/tmp/home/.ros',
        '-e', f'COCO_GATEWAY_ORIGINS={cfg.origins}',
        cfg.image, *(cfg.command if cfg.command else ('--level', cfg.level)),
    ]


async def _docker(cfg: RuntimeConfig, *args: str, timeout: float = 60) -> tuple[int, str, str]:
    p = await asyncio.create_subprocess_exec(cfg.docker, *args, stdout=asyncio.subprocess.PIPE,
                                             stderr=asyncio.subprocess.PIPE)
    try:
        out, err = await asyncio.wait_for(p.communicate(), timeout)
    except asyncio.TimeoutError:
        p.kill()
        return 124, '', f'docker {shlex.join(args[:2])} timed out'
    return p.returncode, out.decode(errors='replace'), err.decode(errors='replace')


class DockerRuntime:
    def __init__(self, cfg: RuntimeConfig):
        self.cfg = cfg
        self.slots: dict[str, str] = {}      # session id -> its cpuset

    @property
    def capacity(self) -> int:
        return len(self.cfg.cpusets)

    async def start(self, session_id: str) -> None:
        free = [c for c in self.cfg.cpusets if c not in self.slots.values()]
        if not free:
            raise RuntimeError('no free CPU slot')
        self.slots[session_id] = free[0]
        rc, _, err = await _docker(self.cfg, *run_args(self.cfg, session_id, free[0]), timeout=120)
        if rc:
            self.slots.pop(session_id, None)
            raise RuntimeError(err.strip()[-300:] or f'docker run exited {rc}')

    async def probe(self, session_id: str) -> Optional[dict]:
        """None until the stack is READY; then {bridge, gateway, control_code} (internal addresses)."""
        name = self.cfg.name_prefix + session_id
        rc, out, _ = await _docker(self.cfg, 'exec', name, 'sh', '-c',
                                   'test -f /tmp/coco/ready.json && test -s /tmp/coco/control_code '
                                   '&& cat /tmp/coco/ready.json /tmp/coco/control_code', timeout=15)
        if rc:
            return None
        lines = out.strip().splitlines()
        ready, code = json.loads(lines[0]), lines[-1].strip()
        rc, ip, _ = await _docker(self.cfg, 'inspect', '-f',
                                  '{{(index .NetworkSettings.Networks "%s").IPAddress}}' % self.cfg.network, name)
        ip = ip.strip()
        if rc or not ip:
            return None
        return {'bridge': f'ws://{ip}:{ready.get("bridge_port", 8765)}',
                'gateway': f'ws://{ip}:{ready.get("gateway_port", 8766)}/ws', 'control_code': code}

    async def running(self, session_id: str) -> bool:
        rc, out, _ = await _docker(self.cfg, 'inspect', '-f', '{{.State.Running}}',
                                   self.cfg.name_prefix + session_id, timeout=15)
        return rc == 0 and out.strip() == 'true'

    async def stop(self, session_id: str) -> None:
        await _docker(self.cfg, 'rm', '-f', self.cfg.name_prefix + session_id, timeout=60)
        self.slots.pop(session_id, None)

    async def sweep(self) -> list[str]:
        """Remove every session container (a broker restart forgets its sessions; none may outlive it)."""
        rc, out, _ = await _docker(self.cfg, 'ps', '-aq', '--filter', 'label=coco.session')
        ids = out.split()
        if ids:
            await _docker(self.cfg, 'rm', '-f', *ids, timeout=120)
        return ids
