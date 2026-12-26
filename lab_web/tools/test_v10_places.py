# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V10: what is shown of a place before the live model is there is what the same model gives when it is run again (tools/v10/places.py)."""
import json
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
SCENE = HERE.parent / 'public' / 'scene'
sys.path.insert(0, str(HERE / 'v10'))
import places  # noqa: E402


@pytest.mark.parametrize('name', places.PLACES)
def test_the_first_moment_of_a_drive_is_the_models_own(name):
    assert json.loads((SCENE / f'at-{name}.json').read_text()) == json.loads(json.dumps(places.place(name)))
