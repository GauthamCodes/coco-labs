# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""Re-run the public R3 control failures that reported no progress."""
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
import json
from coco_lab import experiments
from coco_lab.diagnosis import explain_failure

def explain(item):
    path, spec, r = item
    p = experiments.plan(spec)
    answer = explain_failure(p['runs'][r['index']], r['chain'])
    answer.pop('steps')
    return {'source': path, 'scenario':r['scenario'], 'index': r['index'], 'diagnosis':answer}

if __name__ == '__main__':
    with ProcessPoolExecutor(max_workers=4) as pool:
        futures = []
        for path in sorted(Path('docs/v2/r3/bench').glob('*/control/public')):
            spec = json.loads((path/'spec.json').read_text())
            for line in (path/'runs.jsonl').read_text().splitlines():
                r = json.loads(line)
                if r['status'] == 'failed_to_make_progress':
                    futures.append(pool.submit(explain, (str(path), spec, r)))
        for job in as_completed(futures):
            print(json.dumps(job.result()), flush=True)
