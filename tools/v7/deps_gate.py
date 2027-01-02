#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""May the automatic merge take an update? Only if nothing on its exact commit failed, is still running, or never ran.

    python3 tools/v7/deps_gate.py OWNER/REPO FULL_SHA      # asks GitHub through `gh`; needs GH_TOKEN or a login

Ends with 0 and "every check passed", or with 1 and the reasons why not. .github/workflows/dependabot-automerge.yml merges on 0
only (Gautham, 2026-12-25: no update may be merged while a check fails). Until then it asked for four finished checks and
no failed one. That lets an update through when a whole workflow did not start, and in the moment before a job that waits
for another one exists. lab_web/tools/test_deps_gate.py holds NEEDED to the workflows.
"""
import json
import subprocess
import sys

#: every check that a pull request into main always runs (ci.yml, lab.yml, paper.yml)
NEEDED = (
    'build-and-test',
    'coco_lab in a plain venv, course',
    'coco_lab in a plain venv, equivalence',
    'coco_lab in a plain venv, rest',
    'coco_lab in a plain venv, rounds',
    'coco_lab in a plain venv, rush',
    'coco_lab in a plain venv (no ROS)',
    'lab_web (tools, decoder, site build)',
    'lab_web in Chromium, Firefox and WebKit (determinism, screenshots)',
    'lab_web pages in Chromium, part 1 (one design, first visit, HUD, Learn)',
    'lab_web pages in Chromium, part 2 (rounds, v1 links, replays, Home)',
    'lab_web native vs Pyodide, part 1',
    'lab_web native vs Pyodide, part 2',
    'lab_web tools and hosted sessions (Python)',
    'Live wizard (COCO container)',
    'Paper (numbers from data, PDF builds)',
)
#: how something that is not in NEEDED may end: jobs that only a deploy or another path starts are skipped
FINE = ('success', 'skipped', 'neutral')


def why_not(checks, runs, statuses, needed=NEEDED):
    """The reasons not to merge, in words; none means that it may be merged."""
    out = []
    for name in needed:
        ends = [c['conclusion'] if c['status'] == 'completed' else c['status'] for c in checks if c['name'] == name]
        if not ends:
            out.append(f'"{name}" never ran')
        out += [f'"{name}" is {e}' for e in ends if e != 'success']
    for c in checks:
        if c['name'] not in needed and not (c['status'] == 'completed' and c['conclusion'] in FINE):
            out.append(f'"{c["name"]}" is {c["conclusion"] or c["status"]}')
    if not runs:
        out.append('no workflow ran')
    for r in runs:   # a workflow that could not start has no checks, only a run that failed
        if not (r['status'] == 'completed' and r['conclusion'] in FINE):
            out.append(f'the workflow "{r["name"]}" is {r["conclusion"] or r["status"]}')
    out += [f'the status "{s["name"]}" is {s["state"]}' for s in statuses if s['state'] != 'success']
    return out


def ask(repo, sha):
    def lines(path, jq):
        done = subprocess.run(['gh', 'api', '--paginate', path, '--jq', jq], capture_output=True, text=True, check=True)
        return [json.loads(x) for x in done.stdout.splitlines() if x.strip()]
    return (lines(f'repos/{repo}/commits/{sha}/check-runs?per_page=100', '.check_runs[]|{name,status,conclusion}'),
            lines(f'repos/{repo}/actions/runs?head_sha={sha}&event=pull_request&per_page=100', '.workflow_runs[]|{name,status,conclusion}'),
            lines(f'repos/{repo}/commits/{sha}/status?per_page=100', '.statuses[]|{name:.context,state}'))


def main(argv):
    if len(argv) != 2 or len(argv[1]) != 40:
        print(__doc__, file=sys.stderr)
        return 2
    try:
        reasons = why_not(*ask(*argv))
    except (subprocess.CalledProcessError, ValueError, KeyError) as e:   # GitHub did not answer: not merged
        reasons = [f'GitHub did not say: {getattr(e, "stderr", "") or e}'.strip()]
    print('; '.join(reasons) if reasons else 'every check passed')
    return 1 if reasons else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
