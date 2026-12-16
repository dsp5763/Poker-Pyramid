/* node tests/pyramid.test.js : runs 1920-2025 and checks the pyramid rules every season, and that a seed replays exactly. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
for (const f of ['rng.js', 'core.js', 'pyramid.js', 'holdem.js']) {
  const src = fs.readFileSync(path.join(root, 'src', f), 'utf8');
  if (/Math\.random\s*\(/.test(src)) throw new Error('Math.random found in ' + f);
}
// required (not eval'd), so each file's own require('./rng.js') resolves against src/, not tests/.
// rng.js and holdem.js export via module.exports in node instead of setting globalThis.PP, so attach them here too.
globalThis.PP = globalThis.PP || {};
globalThis.PP.rng = require(path.join(root, 'src', 'rng.js'));
require(path.join(root, 'src', 'core.js'));
require(path.join(root, 'src', 'pyramid.js'));
globalThis.PP.holdem = require(path.join(root, 'src', 'holdem.js'));
const PP = globalThis.PP;
const D = PP.loadData(JSON.parse(fs.readFileSync(path.join(root, 'data/game-data.json'), 'utf8')), fs.readFileSync(path.join(root, 'data/teams.csv'), 'utf8'));
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; if (fails < 20) console.log('FAIL', msg); } };
check(D.N === 1150, 'teams: ' + D.N);
check(D.clubs.every(c => c.region), 'every team has a region');

function run(seed) {
  const G = PP.newGame(D, seed);
  do PP.playSeason(G); while (PP.advance(G));
  PP.playSeason(G);
  return G;
}
const G = run(12345);
const rows = [];
for (const S of G.seasons) {
  const B = S.tiers.length, seen = new Set();
  S.tiers.forEach((tables, t) => {
    check(tables.length <= (1 << t), S.year + ' tier ' + (t + 1) + ' has ' + tables.length + ' tables');
    tables.forEach(tb => {
      check(tb.seat.length >= 3 && tb.seat.length <= 6, S.year + ' table size ' + tb.seat.length);
      if (t < B - 2) check(tb.seat.length === 6, S.year + ' tier ' + (t + 1) + ' not full');
      tb.seat.forEach(c => { check(!seen.has(c), 'twice ' + c); seen.add(c); });
      const tot0 = tb.c0.reduce((a, b) => a + b, 0), tot1 = tb.c1.reduce((a, b) => a + b, 0);
      check(tot0 === tot1, S.year + ' chips not conserved');
    });
    const names = tables.map(tb => tb.names.mix);
    check(new Set(names).size === names.length, S.year + ' tier ' + (t + 1) + ' repeated name ' + names.join(' / '));
  });
  for (const c of seen) check(D.joinYear(c) <= S.year, S.year + ' team before founding ' + D.clubs[c].name);
  rows.push([S.year, seen.size, B, S.events.joined.length, S.events.returned.length, S.events.left.length, S.events.newTier ? 'NEW TIER' : '']);
}
const G2 = run(12345), G3 = run(999);
check(PP.gameHash(G) === PP.gameHash(G2), 'same seed did not replay the same');
check(PP.gameHash(G) !== PP.gameHash(G3), 'different seeds gave the same game');

if (process.argv.includes('-v')) for (const r of rows) if (r[0] % 10 === 0 || r[6] || r[0] === 2025) console.log(r.join('\t'));
const left = G.seasons.reduce((s, S) => s + S.events.left.length, 0), ret = G.seasons.reduce((s, S) => s + S.events.returned.length, 0);
console.log('seasons ' + G.seasons.length + ', teams 1920 ' + rows[0][1] + ', 2025 ' + rows[rows.length - 1][1] + ', tiers 2025 ' + rows[rows.length - 1][2] + ', left ' + left + ', returned ' + ret);
console.log(fails ? fails + ' FAILED' : 'all checks passed');
process.exit(fails ? 1 : 0);
