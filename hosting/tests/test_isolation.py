# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.1 security tests: a session container cannot reach the network, the host or another session,
cannot escape, and cannot exhaust the host. Runs the broker's EXACT `docker run` arguments
(coco_broker.runtime.run_args) against a real Docker daemon, with a small image as the payload: the
isolation comes from the arguments and the network, not from what the image contains.

    sg docker -c "PYTHONPATH=hosting/broker python3 -m pytest -q hosting/tests/test_isolation.py"

Each test records what it observed into $ISOLATION_OUT (JSON lines) as evidence. Skips without Docker.
The host-firewall rule (infra/firewall.sh) needs root; test_host_* reports whether the host is
reachable WITHOUT it, which is why the rule exists, and the VM's own run (deploy.sh --verify)
asserts it is closed.
"""
import json
import os
import shutil
import socket
import subprocess
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from coco_broker.runtime import RuntimeConfig, run_args

DOCKER = shutil.which('docker')
IMAGE = os.environ.get('ISOLATION_IMAGE', 'alpine:3.20')
# On the VM (ISOLATION_HOST_FIREWALL=1, after infra/firewall.sh) the tests run on the REAL session network that
# infra/network.sh made (bridge br-coco, the one the firewall guards), and leave it in place. A separate test
# network would get a random bridge name the firewall does not cover: the first VM run (2026-12-13) failed
# host_service that way while sessions on br-coco were blocked (docs/v6/data/hosting/vm/).
FIREWALL = os.environ.get('ISOLATION_HOST_FIREWALL') == '1'     # set on the VM, where infra/firewall.sh ran
NET = 'coco-sessions' if FIREWALL else 'coco-sessions-test'
OUT = os.environ.get('ISOLATION_OUT')


def docker(*a, timeout=120, check=False):
    r = subprocess.run([DOCKER, *a], capture_output=True, text=True, timeout=timeout)
    if check and r.returncode:
        raise RuntimeError(r.stderr)
    return r


def record(name, **kw):
    if OUT:
        with open(OUT, 'a') as f:
            f.write(json.dumps({'test': name, **kw}) + '\n')


pytestmark = pytest.mark.skipif(not DOCKER or docker('info').returncode != 0, reason='no Docker daemon')


@pytest.fixture(scope='module', autouse=True)
def network():
    if docker('image', 'inspect', IMAGE).returncode:
        docker('pull', IMAGE, timeout=300, check=True)
    if FIREWALL:
        info = docker('network', 'inspect', '-f',
                      '{{.Internal}} {{index .Options "com.docker.network.bridge.name"}}', NET, check=True).stdout.split()
        assert info == ['true', 'br-coco'], f'{NET} must be internal on br-coco (infra/network.sh), got {info}'
    else:
        docker('network', 'rm', NET)
        # the same network infra/network.sh creates: internal (no route out), no inter-container traffic
        docker('network', 'create', '--driver', 'bridge', '--internal',
               '-o', 'com.docker.network.bridge.enable_icc=false', NET, check=True)
    yield
    for cid in docker('ps', '-aq', '--filter', 'label=coco.session.test').stdout.split():
        docker('rm', '-f', cid)
    if not FIREWALL:
        docker('network', 'rm', NET)


CFG = RuntimeConfig(image=IMAGE, network=NET, cpusets=('0',), memory_mb=256, pids=256, tmpfs_mb=64,
                    name_prefix='coco-iso-')


def session_args(sid):
    """run_args() exactly, with the image's command replaced by a test payload."""
    a = run_args(CFG, sid, '0')
    i = a.index(IMAGE)
    a = a[:i] + ['--label', 'coco.session.test=1'] + a[i:i + 1]
    a.remove('-d')
    return a


TOOLS = 'for t in wget nc nslookup ip awk dd; do command -v $t >/dev/null || { echo "NO_TOOL $t"; exit 0; }; done; '


def in_session(script, timeout=60, sid=None):
    """Runs the payload; refuses to pass when a tool it needs is missing (a missing wget must never read
    as "blocked")."""
    sid = sid or uuid.uuid4().hex[:10]
    r = docker(*session_args(sid), 'sh', '-c', TOOLS + script, timeout=timeout)
    assert 'NO_TOOL' not in r.stdout, f'the payload image lacks a tool: {r.stdout.strip()}'
    return r


def start_session(script):
    sid = uuid.uuid4().hex[:10]
    a = session_args(sid)
    a.insert(1, '-d')
    docker(*a, 'sh', '-c', script, check=True)
    return CFG.name_prefix + sid


def ip_of(name):
    return docker('inspect', '-f', '{{(index .NetworkSettings.Networks "%s").IPAddress}}' % NET, name).stdout.strip()


# -- egress ---------------------------------------------------------------------------------------
def test_no_egress_to_the_internet():
    r = in_session('wget -q -T 4 -O- http://1.1.1.1/ >/dev/null 2>&1 && echo REACHED || echo BLOCKED')
    record('egress_ip', out=r.stdout.strip())
    assert r.stdout.strip() == 'BLOCKED'


def test_no_dns_outside():
    r = in_session('nslookup -timeout=3 example.com >/dev/null 2>&1 && echo RESOLVED || echo NO_DNS')
    record('egress_dns', out=r.stdout.strip())
    assert r.stdout.strip() == 'NO_DNS'


def test_no_cloud_metadata_endpoint():
    r = in_session('wget -q -T 4 -O- --header "Metadata: true" '
                   '"http://169.254.169.254/metadata/instance?api-version=2021-02-01" >/dev/null 2>&1 '
                   '&& echo REACHED || echo BLOCKED')
    record('egress_imds', out=r.stdout.strip())
    assert r.stdout.strip() == 'BLOCKED'


def test_no_route_at_all():
    r = in_session('ip route 2>/dev/null; echo ---')
    record('routes', out=r.stdout.strip())
    assert 'default' not in r.stdout


def test_sessions_cannot_reach_each_other():
    a = start_session('nc -lk -p 8766 -e echo hi')
    try:
        time.sleep(1)
        r = in_session(f'echo x | nc -w 3 {ip_of(a)} 8766 && echo REACHED || echo BLOCKED')
        record('inter_session', out=r.stdout.strip())
        assert 'REACHED' not in r.stdout and 'hi' not in r.stdout
    finally:
        docker('rm', '-f', a)


def test_the_host_can_reach_a_session():
    """The broker (on the host) must reach the session's ports: the proxy depends on it."""
    a = start_session('nc -lk -p 8766 -e echo hi')
    try:
        time.sleep(1)
        with socket.create_connection((ip_of(a), 8766), timeout=3) as s:
            got = s.recv(16)
        record('host_to_session', out=got.decode().strip())
        assert got.startswith(b'hi')
    finally:
        docker('rm', '-f', a)


def test_host_services_reachability_is_reported():
    """Whether a session reaches a service listening on the host (on all interfaces). Without
    infra/firewall.sh it may; the VM asserts it does not. Reported, not asserted, here."""
    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'host')

        def log_message(self, *a):
            pass
    srv = HTTPServer(('0.0.0.0', 0), H)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    gw = docker('network', 'inspect', '-f', '{{range .IPAM.Config}}{{.Gateway}}{{end}}', NET).stdout.strip()
    try:
        r = in_session(f'wget -q -T 3 -O- http://{gw or "172.17.0.1"}:{port}/ 2>/dev/null || echo BLOCKED')
        record('host_service', firewall=FIREWALL, gateway=gw, out=r.stdout.strip())
        if FIREWALL:
            assert r.stdout.strip() == 'BLOCKED'
    finally:
        srv.shutdown()


# -- escape ---------------------------------------------------------------------------------------
def test_not_root_no_caps_no_new_privileges():
    r = in_session('id -u; grep -E "^(CapEff|CapBnd|NoNewPrivs)" /proc/self/status')
    record('identity', out=r.stdout.strip())
    lines = dict(l.split(':', 1) for l in r.stdout.strip().splitlines()[1:])
    assert r.stdout.splitlines()[0] == '1000'
    assert int(lines['CapEff'].strip(), 16) == 0 and int(lines['CapBnd'].strip(), 16) == 0
    assert lines['NoNewPrivs'].strip() == '1'


def test_image_is_read_only_and_tmp_is_ram():
    r = in_session('touch /etc/x 2>/dev/null && echo WROTE_ROOT || echo RO; '
                   'touch /tmp/x && echo TMP_OK; awk \'$2=="/tmp"{print $3}\' /proc/mounts')
    record('filesystem', out=r.stdout.strip())
    assert r.stdout.split() == ['RO', 'TMP_OK', 'tmpfs']


def test_cannot_mount_or_reach_the_docker_socket_or_kernel_knobs():
    r = in_session('mount -t tmpfs none /mnt 2>/dev/null && echo MOUNTED || echo NO_MOUNT; '
                   'test -S /var/run/docker.sock && echo SOCKET || echo NO_SOCKET; '
                   '(echo 1 > /proc/sys/kernel/sysrq) 2>/dev/null && echo SYSCTL || echo NO_SYSCTL; '
                   '(echo x > /sys/kernel/uevent_helper) 2>/dev/null && echo SYSFS || echo NO_SYSFS; '
                   'ls /proc | grep -c "^[0-9]"')
    record('escape', out=r.stdout.strip())
    out = r.stdout.split()
    assert out[:4] == ['NO_MOUNT', 'NO_SOCKET', 'NO_SYSCTL', 'NO_SYSFS']
    assert int(out[4]) < 10            # its own processes only: a private pid namespace


def test_no_secrets_in_the_environment():
    r = in_session('env | cut -d= -f1 | sort | tr "\\n" " "')
    record('environment', out=r.stdout.strip())
    for bad in ('SECRET', 'TOKEN', 'KEY', 'PASSWORD', 'AZURE', 'TURNSTILE'):
        assert bad not in r.stdout.upper()


# -- exhaustion -----------------------------------------------------------------------------------
def test_fork_bomb_is_capped_by_the_pids_limit():
    name = start_session('i=0; while [ $i -lt 2000 ]; do (sleep 60 &) 2>/dev/null; i=$((i+1)); done; sleep 60')
    try:
        time.sleep(5)
        pids = docker('stats', '--no-stream', '--format', '{{.PIDs}}', name).stdout.strip()
        host_ok = docker('info', '--format', '{{.ContainersRunning}}').returncode == 0
        record('pids', container_pids=pids, limit=CFG.pids, host_still_answers=host_ok)
        assert pids and int(pids) <= CFG.pids and host_ok
    finally:
        docker('rm', '-f', name)


def test_memory_hog_is_killed_inside_its_limit():
    # --rm removes the container at exit, so its OOM flag cannot be read afterwards; the foreground run's
    # exit status is the kernel's SIGKILL (128 + 9) from the memory cgroup
    t0 = time.time()
    r = docker(*session_args(uuid.uuid4().hex[:10]), 'awk', 'BEGIN{s="x"; while(1){s=s s}}', timeout=90)
    record('memory', exit=r.returncode, seconds=round(time.time() - t0, 1), limit_mb=CFG.memory_mb)
    assert r.returncode == 137


def test_cpu_hog_gets_its_cpuset_only():
    name = start_session('for i in 1 2 3 4 5 6; do (while :; do :; done) & done; wait')
    try:
        time.sleep(6)
        cg = docker('inspect', '-f', '{{.Id}}', name).stdout.strip()
        r = docker('stats', '--no-stream', '--format', '{{.CPUPerc}}', name)
        pct = float(r.stdout.strip().rstrip('%') or 0)
        record('cpu', cpu_percent=pct, cpuset='0', container=cg[:12])
        assert pct <= 100 * 1.15          # six busy loops, one CPU
    finally:
        docker('rm', '-f', name)


def test_tmp_cannot_fill_beyond_its_size():
    r = in_session(f'dd if=/dev/zero of=/tmp/fill bs=1M count={CFG.tmpfs_mb * 2} 2>&1 | tail -1; '
                   'du -m /tmp/fill | cut -f1')
    record('tmpfs', out=r.stdout.strip(), size_mb=CFG.tmpfs_mb)
    assert int(r.stdout.split()[-1]) <= CFG.tmpfs_mb
