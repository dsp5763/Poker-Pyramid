"""Step 2 (logos): shrink the owner's team logos for the offline page.

Usage: python3 tools/make_logos.py <folder with the original PNGs> <path to Pyramid-Owners data/game-data.json>

Writes assets/logos/<team id>.webp (fits inside 96 x 96, see-through backgrounds kept)
and assets/logos/manifest.json (team id -> file, width, height). Re-running gives identical files.
Stops with an error if any team has no logo or any logo has no team.
"""
import io, json, os, sys
from PIL import Image

def load(path):
    raw = open(path, 'rb').read()
    if raw.lstrip()[:5] in (b'<svg ', b'<?xml'):    # a vector drawing saved with a .png name (bsb-aberdeen-ironbirds)
        import cairosvg                             # pip install cairosvg
        raw = cairosvg.svg2png(bytestring=raw, output_width=512)
    return Image.open(io.BytesIO(raw)).convert('RGBA')


SIZE, QUALITY = 96, 80
src, data = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'logos')
clubs = json.load(open(data, encoding='utf-8'))['clubs']
ids = {c['id'] for c in clubs}
pngs = {f[:-4] for f in os.listdir(src) if f.lower().endswith('.png')}
if ids - pngs or pngs - ids:
    sys.exit(f'Mismatch. Teams without a logo: {sorted(ids - pngs)}. Logos without a team: {sorted(pngs - ids)}')
os.makedirs(out, exist_ok=True)
manifest = {}
for tid in sorted(ids):
    im = load(os.path.join(src, tid + '.png'))
    bbox = im.getchannel('A').getbbox()          # trim fully see-through edges so the art fills the box
    if bbox: im = im.crop(bbox)
    im.thumbnail((SIZE, SIZE), Image.LANCZOS)
    fn = tid + '.webp'
    im.save(os.path.join(out, fn), 'WEBP', quality=QUALITY, method=6)
    manifest[tid] = {'file': fn, 'w': im.width, 'h': im.height}
with open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8') as f:
    json.dump({'size': SIZE, 'format': 'webp', 'count': len(manifest), 'logos': manifest}, f, indent=1, sort_keys=True)
print(len(manifest), 'logos written to', os.path.normpath(out))
