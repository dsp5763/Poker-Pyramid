/* node tests/map.test.js : the map home screen (step 5). The outline decodes, every team in the pyramid gets a dot and
   a logo, the layout is the same every time, and no two dots touch. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
for (const f of ['rng.js', 'core.js', 'pyramid.js', 'holdem.js', 'map.js']) {
  const src = fs.readFileSync(path.join(root, 'src', f), 'utf8');
  if (/Math\.random\s*\(/.test(src)) throw new Error('Math.random found in ' + f);
}
globalThis.PP = globalThis.PP || {};
globalThis.PP.rng = require(path.join(root, 'src', 'rng.js'));
require(path.join(root, 'src', 'core.js'));
require(path.join(root, 'src', 'pyramid.js'));
globalThis.PP.holdem = require(path.join(root, 'src', 'holdem.js'));
require(path.join(root, 'src', 'map.js'));
const PP = globalThis.PP, M = PP.mapParts;
const D = PP.loadData(JSON.parse(fs.readFileSync(path.join(root, 'data/game-data.json'), 'utf8')), fs.readFileSync(path.join(root, 'data/teams.csv'), 'utf8'));
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; if (fails < 20) console.log('FAIL', msg); } };

const world = JSON.parse(fs.readFileSync(path.join(root, 'data/world-outline.json'), 'utf8'));
const O = M.decode(world);
check(O.land.length > 100 && O.lines.length > 10, 'outline decodes');
check(O.land.every(a => a.every(Number.isFinite)), 'outline points are numbers');

const man = JSON.parse(fs.readFileSync(path.join(root, 'assets/logos/manifest.json'), 'utf8')).logos;
check(D.clubs.every(c => man[c.id] && fs.existsSync(path.join(root, 'assets/logos', man[c.id].file))), 'every team has a logo file');
check(D.clubs.every(c => Number.isFinite(c.lat) && Number.isFinite(c.lon)), 'every team has a map position');

const G = PP.newGame(D, 4242);
let n = 0;
for (;;) {
  const S = G.seasons[G.seasons.length - 1];
  for (const played of [false, true]) {
    if (played) PP.playSeason(G);
    if (S.year % 15 !== 0 && S.year !== 1920 && S.year !== 2025) continue;
    const info = M.seasonTeams(S), seats = S.tiers.reduce((a, tables) => a + tables.reduce((b, tb) => b + tb.seat.length, 0), 0);
    check(info.teams.length === seats, S.year + ' every seated team is on the map');
    check(info.teams.every(o => Number.isFinite(o.chips) && o.chips >= 0), S.year + ' chips are numbers');
    for (const [k, zf] of [[8, 1], [40, 2.6], [2.2, 0.4]]) {   // a 2560 screen, zoomed in close, a phone
      const a = M.layout(D, info.teams, k, zf), b = M.layout(D, info.teams, k, zf);
      check(JSON.stringify(a) === JSON.stringify(b), S.year + ' same layout every time');
      let touch = 0;
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (Math.hypot(a[i].x - a[j].x, a[i].y - a[j].y) < a[i].r + a[j].r - 0.05) touch++;
      check(touch === 0, S.year + ' zoom ' + k + ': ' + touch + ' dots touch');
      n++;
    }
  }
  if (!PP.advance(G)) break;
}
check(n >= 30, 'layouts checked: ' + n);
console.log('map layouts checked:', n);
if (fails) { console.log(fails + ' failures'); process.exit(1); } else console.log('all map checks passed');
