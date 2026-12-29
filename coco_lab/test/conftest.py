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

"""
Say in the report header which coco_lab, and which oracle, was tested.

A pip-installed run and a colcon run must not be confused with a run of the
source tree, and the pins in requirements-test.txt are only evidence if
the run shows the versions it actually used.
"""
import os
from pathlib import Path

# Tests that read a World Spec from worlds/ (test_diagnosis.py, for one) found it only
# because another module of the same run set COCO_WORLDS when it was imported (test_course,
# test_r6_multirobot, test_v3_shards). Run alone, or in a CI part without those modules, 11
# tests of test_diagnosis.py failed: "world 'coco_arena_v1' not found" (2026-12-29). Every
# test now gets the same worlds/ directory, whatever runs with it; a test may still change it.
os.environ.setdefault('COCO_WORLDS', str(Path(__file__).resolve().parents[2] / 'worlds'))


def pytest_report_header(config):
    import coco_lab
    import hypothesis
    import networkx
    return [f'coco_lab {coco_lab.__version__} from {coco_lab.__file__}',
            f'hypothesis {hypothesis.__version__}, '
            f'networkx {networkx.__version__}']


def pytest_configure(config):
    # G1.11: tests that need the gz CLI (Gazebo); the plain-venv CI job runs -m "not gz"
    # (no gz there), the laptop runs them (docs/v2/g1/G1_STATUS.md, laptop items)
    config.addinivalue_line('markers', 'gz: needs the gz CLI (Gazebo); run on the laptop')
