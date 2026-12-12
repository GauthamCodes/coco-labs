# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""The session container's arguments (the isolation) and the CPU-slot allocation, with docker stubbed."""
import asyncio

import pytest

from coco_broker import runtime as rt
from coco_broker.runtime import DockerRuntime, RuntimeConfig, run_args


def test_isolation_flags():
    a = run_args(RuntimeConfig(), 'abc123', '0-3')
    s = ' '.join(a)
    for flag in ('--network coco-sessions', '--read-only', '--cap-drop ALL', 'no-new-privileges:true',
                 '--user 1000:1000', '--cpuset-cpus 0-3', '--memory 3072m', '--memory-swap 3072m',
                 '--pids-limit 1024', '--rm', 'label coco.session=abc123'):
        assert flag in s, flag
    assert '--cpus' not in a                     # never a CFS quota: it throttles Gazebo (HOSTING.md)
    for forbidden in ('-p', '--publish', '-v', '--volume', '--privileged', '--cap-add', '--net=host'):
        assert forbidden not in a
    assert a[-2:] == ['--level', 'depot']
    assert not any(x.startswith('-e') and ('SECRET' in x or 'TOKEN' in x) for x in a)


def test_slots_are_allocated_and_freed(monkeypatch):
    calls = []

    async def fake(cfg, *args, timeout=60):
        calls.append(args)
        return 0, '', ''
    monkeypatch.setattr(rt, '_docker', fake)
    r = DockerRuntime(RuntimeConfig(cpusets=('0-1', '2-3')))
    assert r.capacity == 2
    asyncio.run(r.start('aaaaaa'))
    asyncio.run(r.start('bbbbbb'))
    assert r.slots == {'aaaaaa': '0-1', 'bbbbbb': '2-3'}
    with pytest.raises(RuntimeError):
        asyncio.run(r.start('cccccc'))
    asyncio.run(r.stop('aaaaaa'))
    asyncio.run(r.start('cccccc'))
    assert r.slots['cccccc'] == '0-1'


def test_failed_start_frees_its_slot(monkeypatch):
    async def fail(cfg, *args, timeout=60):
        return 125, '', 'no such image'
    monkeypatch.setattr(rt, '_docker', fail)
    r = DockerRuntime(RuntimeConfig(cpusets=('0-3',)))
    with pytest.raises(RuntimeError, match='no such image'):
        asyncio.run(r.start('aaaaaa'))
    assert r.slots == {}


def test_broker_cap_never_exceeds_the_slots():
    from coco_broker.server import Service
    svc = Service({'limits': {'cap': 5}, 'runtime': {'cpusets': ['0-1', '2-3']}})
    assert svc.broker.limits.cap == 2
