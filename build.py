"""Rebuild the page from src/: python3 build.py
Writes index.html, one file that opens directly in a browser and works offline (the data is inside it)."""
import json, os, re
here = os.path.dirname(os.path.abspath(__file__))
read = lambda *p: open(os.path.join(here, *p), encoding='utf-8').read()
page = read('src', 'template.html')
page = re.sub(r'<script>/\*@include ([\w.-]+)\*/</script>', lambda m: '<script>' + read('src', m.group(1)) + '</script>', page)
# the two data files, exactly as they are, so the page needs nothing from outside
data = 'window.PP_RAW=' + read('data', 'game-data.json').strip() + ';window.PP_TEAMS_CSV=' + json.dumps(read('data', 'teams.csv')) + ';'
page = page.replace('<script>/*@data*/</script>', '<script>' + data.replace('</', '<\\/') + '</script>')
if re.search(r'(src|href)=["\']?(https?:)?//', page):
    raise ValueError('page links to something outside; it must work offline')
head = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>\n'
open(os.path.join(here, 'index.html'), 'w', encoding='utf-8').write(head + page + '</body></html>\n')
print('built index.html (%d KB)' % (len(page) // 1024))
