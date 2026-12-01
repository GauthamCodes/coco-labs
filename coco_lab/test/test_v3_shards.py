# Copyright 2026 Gautham Anil
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
"""V3: experiments verify --shard k/K (the weekly full leaderboard re-verify, in shards)."""
import json
import os
from pathlib import Path

os.environ.setdefault('COCO_WORLDS', str(Path(__file__).resolve().parents[2] / 'worlds'))

from coco_lab import experiments as ex  # noqa: E402

SPEC = {'schema': ex.SCHEMA, 'world': 'coco_arena_v1', 'family': 'planning', 'seed': 1,
        'algorithms': [{'name': 'astar'}, {'name': 'dijkstra'}],
        'scenarios': {'kind': 'sampled', 'n': 3, 'seed': 2, 'min_separation_m': 3}}


def test_shards_partition_the_runs_and_each_verifies(tmp_path, capsys):
    """Re-run every K-th run of the algorithm from the k-th: the K shards cover every run once."""
    (tmp_path / 'spec.json').write_text(json.dumps(SPEC))
    out = tmp_path / 'exp'
    assert ex.main(['run', str(tmp_path / 'spec.json'), '--out', str(out), '--workers', '1']) == 0
    capsys.readouterr()
    seen = 0
    for k in range(2):
        assert ex.main(['verify', str(out), '--algorithm', 'astar', '--shard', f'{k}/2',
                        '--workers', '1']) == 0
        out_ = capsys.readouterr().out
        line = out_[out_.index('verified'):].splitlines()[0]
        n = int(line.split()[1])
        assert line.endswith('0 differ')
        seen += n
    assert seen == 3                                          # astar's three runs, each once


def test_a_bad_shard_is_refused(tmp_path, capsys):
    (tmp_path / 'spec.json').write_text(json.dumps(SPEC))
    out = tmp_path / 'exp'
    ex.main(['run', str(tmp_path / 'spec.json'), '--out', str(out), '--workers', '1'])
    assert ex.main(['verify', str(out), '--shard', '2/2']) == 2
    assert ex.main(['verify', str(out), '--shard', '0/2', '--sample', '0.5']) == 2
