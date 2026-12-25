"""R3.7: the site's "Cite" text (lab_web/src/shell/citation.ts) agrees with CITATION.cff."""
from pathlib import Path
import re

import yaml

REPO = Path(__file__).resolve().parents[2]


def test_cite_text_matches_citation_cff():
    cff = yaml.safe_load((REPO / 'CITATION.cff').read_text())
    ts = (REPO / 'lab_web' / 'src' / 'shell' / 'citation.ts').read_text()
    title = re.search(r"CITATION_TITLE =\s*'([^']+)'", ts).group(1)
    author = re.search(r"CITATION_AUTHOR = '([^']+)'", ts).group(1)
    cfg = (REPO / 'lab_web' / 'site.config.ts').read_text()
    url = re.search(r"REPO_BLOB_URL = '([^']+)'", cfg).group(1).removesuffix('/blob/main/')
    assert 'CITATION_URL = REPO_BLOB_URL' in ts
    assert title == cff['title']
    # the full name, given and family name apart where the format has both (Gautham, 2026-12-25)
    for who in cff['authors'] + cff['preferred-citation']['authors']:
        assert (who['given-names'], who['family-names']) == ('Gautham', 'Anil')
    assert author == 'Gautham Anil'
    assert 'author = {${CITATION_AUTHOR}}' in ts
    assert r'\IEEEauthorblockN{Gautham Anil}' in (REPO / 'docs/paper/main.tex').read_text()
    assert url == cff['repository-code']
    assert cff['license'] == 'Apache-2.0'


def test_reproduce_link_matches_the_generated_one():
    import json
    ts = (REPO / 'lab_web' / 'src' / 'shell' / 'citation.ts').read_text()
    query = re.search(r"REPRODUCE_QUERY =\s*'([^']+)'", ts).group(1)
    url = json.loads((REPO / 'docs/paper/generated/reproduce.json').read_text())['url']
    assert query.startswith('?view=workbench') and url.endswith(query)
