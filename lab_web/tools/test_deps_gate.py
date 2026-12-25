"""tools/v7/deps_gate.py: no update is merged by itself while a check of its exact commit fails, runs, or never ran."""
import importlib.util
import itertools
import pathlib
import re

import pytest
import yaml

REPO = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('deps_gate', REPO / 'tools/v7/deps_gate.py')
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)


def green():
    checks = [{'name': n, 'status': 'completed', 'conclusion': 'success'} for n in gate.NEEDED]
    return checks + [{'name': 'Deploy site', 'status': 'completed', 'conclusion': 'skipped'}], [
        {'name': n, 'status': 'completed', 'conclusion': 'success'} for n in ('CI', 'Lab', 'Paper')], []


def test_the_needed_checks_are_the_ones_every_pull_request_into_main_runs():
    names = []
    for f in ('ci', 'lab', 'paper'):
        for key, job in yaml.safe_load((REPO / f'.github/workflows/{f}.yml').read_text())['jobs'].items():
            if job.get('if') not in (None, "github.event_name == 'pull_request'"):
                continue   # only a deploy starts it
            matrix = job.get('strategy', {}).get('matrix', {})
            for values in itertools.product(*matrix.values()):
                name = job.get('name', key)
                for k, v in zip(matrix, values):
                    name = re.sub(r'\$\{\{ *matrix\.' + k + r' *\}\}', str(v), name)
                names.append(name)
    assert sorted(names) == sorted(gate.NEEDED)


def test_an_update_with_every_check_passed_may_be_merged():
    assert gate.why_not(*green()) == []


@pytest.mark.parametrize('name', gate.NEEDED)
@pytest.mark.parametrize('how', [('completed', 'failure'), ('completed', 'cancelled'), ('completed', 'timed_out'), ('completed', 'skipped'),
                                 ('completed', 'action_required'), ('in_progress', None), ('queued', None), None])
def test_one_needed_check_that_did_not_pass_is_enough_to_refuse(name, how):
    checks, runs, statuses = green()
    if how is None:   # it never ran, or does not exist yet: "Live wizard" starts only after the site is built
        checks = [c for c in checks if c['name'] != name]
    else:
        next(c for c in checks if c['name'] == name).update(status=how[0], conclusion=how[1])
    reasons = gate.why_not(checks, runs, statuses)
    assert len(reasons) == 1 and name in reasons[0]


def test_anything_else_that_failed_refuses_too():
    for extra in ({'name': 'codespace', 'status': 'completed', 'conclusion': 'failure'}, {'name': 'round gate 7', 'status': 'in_progress', 'conclusion': None}):
        checks, runs, statuses = green()
        assert gate.why_not(checks + [extra], runs, statuses) == [f'"{extra["name"]}" is {extra["conclusion"] or extra["status"]}']
    checks, runs, statuses = green()
    # a workflow that could not start leaves no check, only a run that failed
    assert gate.why_not(checks, runs + [{'name': 'codespace-check', 'status': 'completed', 'conclusion': 'startup_failure'}], statuses) == ['the workflow "codespace-check" is startup_failure']
    assert gate.why_not(checks, runs, [{'name': 'other', 'state': 'pending'}]) == ['the status "other" is pending']
    assert gate.why_not(checks, [], statuses) == ['no workflow ran']


def test_todays_update_of_17_packages_is_refused():
    """#137 on 2026-12-25, as GitHub reported it (head e3fe4513)."""
    failed = ('lab_web (tools, decoder, site build)', 'lab_web in Chromium, Firefox and WebKit (determinism, screenshots)')
    checks, runs, _ = green()
    for c in checks:
        c['conclusion'] = 'failure' if c['name'] in failed else 'skipped' if c['name'].startswith('Live wizard') else c['conclusion']
    next(r for r in runs if r['name'] == 'Lab')['conclusion'] = 'failure'
    reasons = gate.why_not(checks, runs, [])
    assert len(reasons) == 4 and all(any(f in r for r in reasons) for f in failed)


def test_when_github_does_not_answer_nothing_is_merged(monkeypatch, capsys):
    def silent(*_):
        raise gate.subprocess.CalledProcessError(1, 'gh', stderr='HTTP 502')
    monkeypatch.setattr(gate, 'ask', silent)
    assert gate.main(['o/r', 'a' * 40]) == 1
    assert 'HTTP 502' in capsys.readouterr().out


def test_the_workflow_merges_behind_the_gate_only_and_only_that_commit():
    text = (REPO / '.github/workflows/dependabot-automerge.yml').read_text()
    assert text.count('gh pr merge') == 1
    assert re.search(r'if said=\$\(python3 tools/v7/deps_gate\.py [^\n]*"\$sha"[^\n]*\); then\n[^\n]*echo[^\n]*\n\s*gh pr merge [^\n]*--merge --match-head-commit "\$sha"', text)
    may = yaml.safe_load(text)['permissions']
    assert may == {'contents': 'write', 'pull-requests': 'write', 'checks': 'read', 'actions': 'read', 'statuses': 'read'}
    for other in (REPO / '.github/workflows').glob('*.yml'):   # nothing else merges a pull request by itself
        if other.name != 'dependabot-automerge.yml':
            assert 'gh pr merge' not in other.read_text(), other.name
