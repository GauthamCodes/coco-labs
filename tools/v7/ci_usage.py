# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V7.4: GitHub Actions usage of this repository over the last N days, per workflow (standard library + gh).

    python3 tools/v7/ci_usage.py [DAYS] > docs/v7/data/ci-usage-YYYY-MM-DD.json

Standard GitHub-hosted runners are free and unlimited for public repositories (docs/v7/DEPENDENCIES.md quotes
GitHub). This records how much the free tier is used, so a change that would matter if that ever changed is seen.
Run minutes are the sum of each run's run_duration_ms (wall time of its jobs, the Actions "timing" API).
"""
import datetime
import json
import subprocess
import sys

REPO = 'GauthamCodes/coco-labs'
days = int(sys.argv[1]) if len(sys.argv) > 1 else 30
since = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=days)).date().isoformat()


raw = subprocess.run(['gh', 'api', '--paginate', '--jq', '.workflow_runs[] | [.id, .name, .conclusion, .event] | @tsv',
                      f'repos/{REPO}/actions/runs?per_page=100&created=>={since}'],
                     check=True, capture_output=True, text=True).stdout
per = {}
for row in raw.splitlines():
    rid, name, conclusion, event = (row.split('\t') + ['', '', '', ''])[:4]
    t = subprocess.run(['gh', 'api', f'repos/{REPO}/actions/runs/{rid}/timing', '--jq', '.run_duration_ms // 0'],
                       capture_output=True, text=True).stdout.strip() or '0'
    w = per.setdefault(name, {'runs': 0, 'minutes': 0.0, 'failed': 0})
    w['runs'] += 1
    w['minutes'] += int(t) / 60000
    w['failed'] += conclusion == 'failure'
for w in per.values():
    w['minutes'] = round(w['minutes'], 1)
total = round(sum(w['minutes'] for w in per.values()), 1)
print(json.dumps({'repo': REPO, 'since': since, 'days': days,
                  'utc': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
                  'total_run_minutes': total, 'runs': sum(w['runs'] for w in per.values()),
                  'per_workflow': dict(sorted(per.items(), key=lambda kv: -kv[1]['minutes'])),
                  'billing': 'standard GitHub-hosted runners: free and unlimited for public repositories'},
                 indent=1))
