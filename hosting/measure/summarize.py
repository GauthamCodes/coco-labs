# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V6.1: the session-cost table in docs/v6/HOSTING.md, generated from the committed evidence.

    python3 hosting/measure/summarize.py docs/v6/data/hosting/session-cost > table.md

Every run directory with a session_cost.json is one row; directories marked INVALID or INCOMPLETE are
listed separately with their reason, never as results.
"""
import json
import os
import sys

LABELS = {
    'q0': 'image as released, software GL',
    'q0-breakdown': 'image as released, software GL (repeat, CPU breakdown)',
    'q0-sw-threads': 'image as released, software GL (repeat, per thread)',
    'q0-gpu-threads': 'image as released, laptop GPU (reference only)',
    'q0-sw-nocam': 'camera removed, 2 ms step, software GL',
    'q0-sw-nocam-step4': 'camera removed, 4 ms step, software GL',
    'hosted-q300': 'hosted profile, CFS quota 3 cores',
}


def label(name):
    if name in LABELS:
        return LABELS[name]
    if name.startswith('hosted-pin'):
        n = name[len('hosted-pin'):]
        a, b = (int(x) for x in n.split('-')) if '-' in n else (int(n), int(n))
        return f'hosted profile, pinned to CPUs {n} ({b - a + 1} CPUs)'
    return name


def main(root):
    rows, void = [], []
    for name in sorted(os.listdir(root)):
        d = os.path.join(root, name)
        if not os.path.isdir(d):
            continue
        marks = [m for m in ('INVALID.txt', 'INCOMPLETE.txt') if os.path.exists(os.path.join(d, m))]
        if marks:
            void.append((name, open(os.path.join(d, marks[0])).read().strip()))
            continue
        f = os.path.join(d, 'session_cost.json')
        if not os.path.exists(f):
            continue
        r = json.load(open(f))
        s = {x['phase']: x for x in r['samples']}
        g = r.get('goals') or []
        lat = [x for x in (r.get('latency_ms') or []) if x is not None]
        rows.append((name, label(name), r['ready_s'], s.get('idle', {}).get('rtf'), s.get('drive', {}).get('rtf'),
                     s.get('drive', {}).get('cpu_cores'), r['memory_peak_mb'],
                     f'{min(lat)}–{max(lat)}' if lat else '–', f"{sum(x == 'succeeded' for x in g)}/{len(g)}"))
    print('| Run (evidence dir) | Configuration | READY s | RTF idle | RTF driving | CPU cores driving | Peak MB | Command→motion ms | Nav2 goals succeeded |')
    print('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    for r in rows:
        print('| `' + r[0] + '` | ' + ' | '.join('–' if v is None else str(v) for v in r[1:]) + ' |')
    if void:
        print('\nNot results (kept as records):\n')
        for n, why in void:
            print(f'- `{n}`: {why}')


if __name__ == '__main__':
    main(sys.argv[1])
