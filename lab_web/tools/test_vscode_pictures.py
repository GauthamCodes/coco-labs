"""V9: tools/v9/vscode_pictures.py paints over what must not be read, keeps nothing else of the file, and stops without a cover."""
import importlib.util
import json
import pathlib

import pytest

Image = pytest.importorskip('PIL.Image', reason='Pillow is only on the computer where pictures are prepared')
REPO = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('vscode_pictures', REPO / 'lab_web/tools/v9/vscode_pictures.py')
tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tool)


def a_picture(path, size=(1600, 900)):
    """White, with a bright stripe where the code would stand, and with a comment in its metadata."""
    im = Image.new('RGB', size, 'white')
    im.paste((255, 0, 0), (900, 400, 1100, 430))
    exif = Image.Exif()
    exif[0x9286] = 'ABCD1234'
    exif[0x010E] = 'ABCD1234'
    im.save(path, exif=exif)
    return path


def a_repo(tmp_path):
    for f in (tool.SIZES, tool.MEDIA):
        (tmp_path / f).parent.mkdir(parents=True, exist_ok=True)
    (tmp_path / tool.OUT).mkdir(parents=True)
    (tmp_path / tool.SIZES).write_text('{}\n')
    (tmp_path / tool.MEDIA).write_text(json.dumps({'about': '', 'files': [{'path': f'{tool.OUT}/create.webp'}, {'path': 'lab_web/public/research/x.webp'}]}))
    return tmp_path


def test_what_is_covered_is_gone_from_the_pixels_and_the_file_says_nothing_else(tmp_path):
    repo = a_repo(tmp_path)
    f, size = tool.put('open', a_picture(tmp_path / 'sent.jpg'), (800, 300, 1400, 500), [(890, 390, 1110, 440)], '2026-12-29', repo)
    im = Image.open(f).convert('RGB')
    assert im.size == size == (600, 200)
    x0, y0 = 890 - 800, 390 - 300
    for x in range(x0 + 2, x0 + 218, 9):
        for y in range(y0 + 2, y0 + 48, 5):
            assert max(abs(a - b) for a, b in zip(im.getpixel((x, y)), tool.INK)) < 14, (x, y)
    assert not any(r > 150 and g < 90 for r, g, _ in im.getdata()), 'the stripe can still be seen'
    raw = f.read_bytes()
    assert b'ABCD1234' not in raw and b'EXIF' not in raw and not im.getexif()


def test_page_list_and_media_list_learn_of_it_once(tmp_path):
    repo = a_repo(tmp_path)
    for _ in range(2):   # sending a better one replaces the first
        tool.put('open', a_picture(tmp_path / 'b.png'), None, [(890, 390, 1110, 440)], '2026-12-29', repo)
    tool.put('trust', a_picture(tmp_path / 'a.png', (1920, 1080)), None, [], '2026-12-29', repo)
    sizes = json.loads((repo / tool.SIZES).read_text())
    assert list(sizes) == ['trust', 'open'] and sizes['trust'] == {'width': 1302, 'height': 732}   # twice 651, for sharp screens
    media = [x['path'].rsplit('/', 1)[1] for x in json.loads((repo / tool.MEDIA).read_text())['files']]
    assert sorted(media) == ['create.webp', 'open.webp', 'trust.webp', 'x.webp'] and media[-1] == 'x.webp'


def test_the_question_with_the_address_is_refused_without_a_cover(tmp_path, capsys):
    with pytest.raises(SystemExit):
        tool.main(['open', str(a_picture(tmp_path / 'c.png')), '--date', '2026-12-29'])
    assert 'access code' in capsys.readouterr().err
