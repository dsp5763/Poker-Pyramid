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
  // chips are never created or lost across the whole season, not just at one table (design.md, "A season" and "Chips and income")
  const totC0 = Object.values(S.c0).reduce((a, b) => a + b, 0), totTb1 = S.tiers.reduce((a, tables) => a + tables.reduce((b, tb) => b + tb.c1.reduce((x, y) => x + y, 0), 0), 0);
  check(totC0 === totTb1, S.year + ' season chips not conserved: ' + totC0 + ' -> ' + totTb1);
  rows.push([S.year, seen.size, B, S.events.joined.length, S.events.returned.length, S.events.left.length, S.events.newTier ? 'NEW TIER' : '']);
}
// the pyramid balances: every table's champion is promoted next season (design.md, "The pyramid", "champion up, bottom two down"),
// and every table's bottom two are relegated, unless they left the pyramid instead (busted with no income that year).
for (let s = 0; s < G.seasons.length - 1; s++) {
  const S = G.seasons[s], Snext = G.seasons[s + 1], B = S.tiers.length, leftSet = new Set(Snext.events.left);
  S.tiers.forEach((tables, t) => tables.forEach(tb => {
    const n = tb.finish.length;
    tb.finish.forEach((c, pos) => {
      if (pos === 0 && t > 0) check(Snext.arrival[c] === 'promoted' || leftSet.has(c), S.year + ' champion ' + D.clubs[c].name + ' (tier ' + (t + 1) + ') not promoted next season');
      else if (pos >= n - 2 && t < B - 1) check(Snext.arrival[c] === 'relegated' || leftSet.has(c), S.year + ' bottom-two ' + D.clubs[c].name + ' (tier ' + (t + 1) + ') not relegated next season');
    });
  }));
}
const G2 = run(12345), G3 = run(999);
check(PP.gameHash(G) === PP.gameHash(G2), 'same seed did not replay the same');
check(PP.gameHash(G) !== PP.gameHash(G3), 'different seeds gave the same game');

if (process.argv.includes('-v')) for (const r of rows) if (r[0] % 10 === 0 || r[6] || r[0] === 2025) console.log(r.join('\t'));
const left = G.seasons.reduce((s, S) => s + S.events.left.length, 0), ret = G.seasons.reduce((s, S) => s + S.events.returned.length, 0);
console.log('seasons ' + G.seasons.length + ', teams 1920 ' + rows[0][1] + ', 2025 ' + rows[rows.length - 1][1] + ', tiers 2025 ' + rows[rows.length - 1][2] + ', left ' + left + ', returned ' + ret);
console.log(fails ? fails + ' FAILED' : 'all checks passed');
process.exit(fails ? 1 : 0);
