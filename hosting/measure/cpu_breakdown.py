# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.1: which processes and threads of one session use the CPU.

    python3 hosting/measure/cpu_breakdown.py CGROUP_DIR SECONDS > breakdown.json

Reads utime+stime of every thread of every process in the cgroup, twice, SECONDS apart, and reports
cores used per process (by command) and per thread-name family (digits stripped: llvmpipe-0..N is one
family). Standard library only; reads /proc.
"""
import json
import os
import re
import sys
import time

HZ = os.sysconf('SC_CLK_TCK')


def snapshot(cg):
    out = {}
    for pid in open(os.path.join(cg, 'cgroup.procs')).read().split():
        try:
            cmd = open(f'/proc/{pid}/cmdline', 'rb').read().replace(b'\0', b' ').decode(errors='replace').strip()
            for tid in os.listdir(f'/proc/{pid}/task'):
                st = open(f'/proc/{pid}/task/{tid}/stat').read()
                comm = st[st.index('(') + 1:st.rindex(')')]
                f = st[st.rindex(')') + 2:].split()
                out[(pid, tid)] = (cmd, comm, int(f[11]) + int(f[12]))
        except (FileNotFoundError, ProcessLookupError, ValueError):
            continue
    return out


def short(cmd):
    parts = cmd.split()
    for p in parts:
        b = os.path.basename(p)
        if b and not b.startswith('-') and b not in ('python3', 'bash', 'ros2', 'run', 'launch', 'sh', 'env'):
            return b[:60]
    return os.path.basename(parts[0]) if parts else '?'


def main():
    cg, secs = sys.argv[1], float(sys.argv[2])
    a = snapshot(cg)
    t0 = time.time()
    time.sleep(secs)
    b = snapshot(cg)
    dt = time.time() - t0
    procs, threads, single = {}, {}, {}
    for k, (cmd, comm, ticks) in b.items():
        d = (ticks - a.get(k, (cmd, comm, ticks))[2]) / HZ / dt
        if k not in a:
            continue
        p = short(cmd)
        procs[p] = procs.get(p, 0) + d
        fam = p + ' / ' + re.sub(r'[-_:]?\d+$', '', comm)
        threads[fam] = threads.get(fam, 0) + d
        single[f'{p} / {comm} [{k[1]}]'] = d
    top = lambda d, n: [{'name': k, 'cores': round(v, 2)} for k, v in sorted(d.items(), key=lambda x: -x[1])[:n]]
    print(json.dumps({'seconds': round(dt, 1), 'total_cores': round(sum(procs.values()), 2),
                      'processes': top(procs, 15), 'thread_families': top(threads, 20), 'threads': top(single, 15)}, indent=1))


if __name__ == '__main__':
    main()
