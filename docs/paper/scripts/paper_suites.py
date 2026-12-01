"""
The suites this paper evaluates: COCO-Bench v1 as released in R3 (12 suites).

Gautham, 2026-12-01: the paper stays focused on COCO-Bench v1; what came after (R6: the active localisation suites,
the multi-robot suite, new built-ins) is named only as "since then". Suites added to the repository later are
therefore listed here as not evaluated, and every generated number and table reads only PAPER_SUITES.
"""
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
PAPER_SUITES = ('arena-nav-50', 'depot-nav-100', 'depot-narrow-30', 'depot-long-50', 'depot-clutter-50',
                'ctrl-corridor-30', 'ctrl-corners-30', 'ctrl-dynamic-30', 'loc-track-30', 'loc-global-20',
                'loc-kidnap-20', 'task-fetch-10')
#: added to the repository after the paper's evaluation (R6, 2026-11): "since then", not evaluated here
SINCE_THEN = ('loc-global-active-20', 'loc-kidnap-active-20', 'multi-depot-30')


def suite_paths():
    """Return the paper's v1 suite files, sorted as a glob would; refuse a suite neither listed nor 'since then'."""
    found = sorted((REPO / 'coco_lab' / 'coco_lab' / 'benchmarks').glob('*.v1.json'))
    ids = [p.name[:-len('.v1.json')] for p in found]
    unknown = [i for i in ids if i not in PAPER_SUITES and i not in SINCE_THEN]
    if unknown:
        raise SystemExit(f'suites neither in the paper nor "since then": {unknown} (docs/paper/scripts/paper_suites.py)')
    missing = [i for i in PAPER_SUITES if i not in ids]
    if missing:
        raise SystemExit(f"the paper's suites are missing: {missing}")
    return [p for p, i in zip(found, ids) if i in PAPER_SUITES]
