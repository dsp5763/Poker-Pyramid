"""Rebuild the page from src/: python3 build.py
Writes index.html, one file that opens directly in a browser and works offline (the data is inside it)."""
import json, os, re
here = os.path.dirname(os.path.abspath(__file__))
read = lambda *p: open(os.path.join(here, *p), encoding='utf-8').read()
page = read('src', 'template.html')
page = re.sub(r'<script>/\*@include ([\w.-]+)\*/</script>', lambda m: '<script>' + read('src', m.group(1)) + '</script>', page)
# the two data files, exactly as they are, so the page needs nothing from outside
data = 'window.PP_RAW=' + read('data', 'game-data.json').strip() + ';window.PP_TEAMS_CSV=' + json.dumps(read('data', 'teams.csv')) + ';'
# step 5: the world outline (copied unchanged from Pyramid-Owners) and the 1,150 logos, so the map and logos work offline
import base64
man = json.loads(read('assets', 'logos', 'manifest.json'))['logos']
logos = {k: base64.b64encode(open(os.path.join(here, 'assets', 'logos', v['file']), 'rb').read()).decode('ascii') for k, v in sorted(man.items())}
data += 'window.PP_WORLD=' + read('data', 'world-outline.json').strip() + ';window.PP_LOGOS=' + json.dumps(logos, separators=(',', ':')) + ';'
page = page.replace('<script>/*@data*/</script>', '<script>' + data.replace('</', '<\\/') + '</script>')
if re.search(r'(src|href)=["\']?(https?:)?//', page):
    raise ValueError('page links to something outside; it must work offline')
head = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>\n'
open(os.path.join(here, 'index.html'), 'w', encoding='utf-8').write(head + page + '</body></html>\n')
print('built index.html (%d KB)' % (len(page) // 1024))
