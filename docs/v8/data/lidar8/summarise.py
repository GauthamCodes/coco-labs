# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""Summarise codespace-check round-gate records: python3 summarise.py ARM=DIR [ARM=DIR ...] > summary.json

DIR is what `gh run download RUN` wrote (round-gate-*/round.json, cm_stops.txt, image_config.txt; codespace-check/rtf.txt).
"""
import json, re, statistics, sys
from pathlib import Path


def arm(d: Path) -> dict:
    gates = sorted(d.glob('round-gate-*'), key=lambda p: int(p.name.rsplit('-', 1)[1]))
    legs, stops, configs = [], [], {}
    for g in gates:
        rec = json.loads((g / 'round.json').read_text())
        legs += [{'gate': int(g.name.rsplit('-', 1)[1]), **leg} for leg in rec['legs']]
        stops.append(int(re.search(r'(\d+)\s*$', (g / 'cm_stops.txt').read_text().strip()).group(1)))
        text = (g / 'image_config.txt').read_text().split('{')[0].split()
        configs.setdefault(' '.join(text), []).append(g.name)
    by = {k: [x for x in legs if x['leg'] == k] for k in (1, 2, 3, 4)}
    t3 = [x['seconds'] for x in by[3]]
    out = {
        'containers': len(gates), 'settings_in_each_container': {k: len(v) for k, v in configs.items()},
        'rounds': len({(x['gate'], x['round']) for x in legs}),
        'legs': {str(k): {'n': len(v), 'aborted': sum(x['status'] == 'aborted' for x in v)} for k, v in by.items()},
        'not_succeeded': [x for x in legs if x['status'] != 'succeeded'],
        'collision_monitor_stops_per_container': stops, 'stops_mean': round(statistics.mean(stops), 1),
        'leg3_s': {'median': round(statistics.median(t3), 1), 'max': max(t3)},
    }
    rtf = d / 'codespace-check' / 'rtf.txt'
    if rtf.exists():
        out['rtf_txt'] = [line for line in rtf.read_text().splitlines() if line.strip()]
    return out


print(json.dumps({name: arm(Path(path)) for name, path in (a.split('=', 1) for a in sys.argv[1:])}, indent=1))
