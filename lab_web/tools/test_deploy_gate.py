# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""Publication requires an owner-confirmed manual main run and every test job."""
from pathlib import Path
import re

import yaml


def test_pages_gate():
    workflow = (Path(__file__).resolve().parents[2] / '.github/workflows/lab.yml').read_text()
    deploy = workflow.split('\n  deploy:\n')[1]
    expression = re.search(r'^    if: (.+)$', deploy, re.M).group(1)
    for event, ref, confirmation, expected in [
        ('push', 'refs/heads/main', 'DEPLOY', False),
        ('pull_request', 'refs/heads/main', 'DEPLOY', False),
        ('workflow_dispatch', 'refs/heads/v2/m5-focus', 'DEPLOY', False),
        ('workflow_dispatch', 'refs/heads/main', '', False),
        ('workflow_dispatch', 'refs/heads/main', 'DEPLOY', True),
    ]:
        actual = expression.replace('github.event_name', repr(event)).replace(
            'github.ref', repr(ref)).replace('inputs.confirmation', repr(confirmation))
        assert eval(actual.replace('&&', ' and '), {'__builtins__': {}}) is expected
    assert 'name: Deploy site' in deploy
    assert 'needs: [ coco-lab-venv, lab-web-tools, lab-web, lab-web-parity, lab-web-browsers, lab-web-pages-1, lab-web-pages-2 ]' in deploy
    # every job that a deploy run starts is one that the deploy waits for (coco-lab-parts through coco-lab-venv): a test
    # job split off another one must be added here and to deploy's needs, or the site could go out without its checks
    jobs = yaml.safe_load(workflow)['jobs']
    started = {k for k, j in jobs.items() if k != 'deploy' and j.get('if') != "github.event_name == 'pull_request'"}
    waited = set(jobs['deploy']['needs'])
    for k in jobs['deploy']['needs']:
        waited |= set(jobs[k].get('needs', []))
    assert started == waited
    assert 'required: true' in workflow.split('  workflow_dispatch:')[1].split('\npermissions:')[0]
    assert 'branches: [ lab1, main ]' in workflow


def test_a_newer_deploy_takes_the_place_of_an_older_one_and_nothing_else_does():
    """Side by side, an older deploy could finish last and put its build on the public site (v8.0.1)."""
    doc = yaml.safe_load((Path(__file__).resolve().parents[2] / '.github/workflows/lab.yml').read_text())['concurrency']

    def group(event, ref, run_id):
        """The group of a run, as GitHub works the expressions out."""
        def value(m):
            text = m[1].replace('github.event_name', repr(event)).replace('github.run_id', repr(run_id)).replace('github.ref', repr(ref))
            return str(eval(text.replace('&&', ' and ').replace('||', ' or '), {'__builtins__': {}}))
        return re.sub(r'\$\{\{ (.+?) \}\}', value, doc['group'])

    main = 'refs/heads/main'
    assert doc['cancel-in-progress'] is True
    assert group('workflow_dispatch', main, 1) == group('workflow_dispatch', main, 2)
    assert group('workflow_dispatch', main, 1) != group('push', main, 1)
    assert group('pull_request', 'refs/pull/7/merge', 3) == group('pull_request', 'refs/pull/7/merge', 4) != group('push', main, 5)
