/* node tests/pyramid.test.js : runs 1920-2025 and checks the pyramid rules every season, and that a seed replays exactly. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
for (const f of ['rng.js', 'core.js', 'pyramid.js', 'holdem.js', 'table.js', 'app.js', 'history.js', 'map.js']) {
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

function run(seed, upTo) {
  const G = PP.newGame(D, seed);
  do PP.playSeason(G); while ((!upTo || G.year < upTo) && PP.advance(G));
  PP.playSeason(G);
  return G;
}
const t0 = Date.now();
const G = run(12345);
const runSecs = (Date.now() - t0) / 1000;
const rows = [], relStat = [], LT = PP.LT, sum = a => a.reduce((x, y) => x + y, 0);
for (const S of G.seasons) {
  const B = S.tiers.length, seen = new Set();
  S.tiers.forEach((tables, t) => {
    const n = tables.reduce((a, tb) => a + tb.seat.length, 0);
    if (t < LT) {   // the poker league: every tier exactly its size, at its fixed number of starting tables, never more than 10 a table
      check(n === PP.LEAGUE[t].n, S.year + ' tier ' + (t + 1) + ' has ' + n + ' teams, not ' + PP.LEAGUE[t].n);
      check(tables.length === PP.LEAGUE[t].tables, S.year + ' tier ' + (t + 1) + ' starts at ' + tables.length + ' tables');
      tables.forEach(tb => check(tb.seat.length === PP.LEAGUE[t].n / PP.LEAGUE[t].tables && tb.seat.length <= 10, S.year + ' tier ' + (t + 1) + ' table of ' + tb.seat.length));
    } else {
      check(t === B - 1 || tables.length === (2 << (t - LT)), S.year + ' tier ' + (t + 1) + ' has ' + tables.length + ' tables');
      tables.forEach(tb => {
        check(tb.seat.length >= 4 && tb.seat.length <= (t === B - 1 ? 7 : 6), S.year + ' table size ' + tb.seat.length);   // owner, 16 Dec 2026: at least 4; the bottom tier may hold 7 (extra teams waiting for a new tier)
        if (t < B - 1) check(tb.seat.length === 6, S.year + ' tier ' + (t + 1) + ' not full');
      });
    }
    tables.forEach(tb => tb.seat.forEach(c => { check(!seen.has(c), 'twice ' + c); seen.add(c); }));
    const names = tables.map(tb => tb.names.mix);
    check(new Set(names).size === names.length, S.year + ' tier ' + (t + 1) + ' repeated name ' + names.join(' / '));
  });
  for (const c of seen) check(D.joinYear(c) <= S.year, S.year + ' team before founding ' + D.clubs[c].name);
  // chips are never created or lost across the whole season, relegation tables' second buy-ins included
  const totC0 = sum(Object.values(S.c0)), totTb0 = sum(S.tiers.map(tables => sum(tables.map(tb => sum(tb.c0))))), totTb1 = sum(S.tiers.map(tables => sum(tables.map(tb => sum(tb.c1)))));
  check(totC0 === totTb1 && totTb0 === totC0, S.year + ' season chips not conserved: ' + totC0 + ' -> ' + totTb1);
  // the relegation rules (tiers 3-5): teams that couldn't buy in had nothing left; they go down first; the second buy-in is at most 200 and at most what the team had
  for (let t = 2; t < LT; t++) {
    const r = S.league[t].rel, places = PP.LEAGUE[t].down;
    check(r.teams.length === PP.LEAGUE[t].tables && r.down.length === places, S.year + ' tier ' + (t + 1) + ' relegation group ' + r.teams.length + ', down ' + r.down.length);
    r.nonBuy.forEach(c => check(r.reserve[c] === 0, S.year + ' a team with reserves was called unable to buy in'));
    if (r.nonBuy.length >= places) check(r.down.every(c => r.nonBuy.includes(c)) && !r.played, S.year + ' tier ' + (t + 1) + ' non-buyers not sent down first');
    else check(r.nonBuy.every(c => r.down.includes(c)) && r.played, S.year + ' tier ' + (t + 1) + ' non-buyers not sent down, or the table not played');
    for (const c in r.stake) check(r.stake[c] > 0 && r.stake[c] <= 200 && r.stake[c] <= r.reserve[c], S.year + ' second buy-in ' + r.stake[c]);
  }
  for (let t = 2; t < LT; t++) { const r = S.league[t].rel; relStat.push([S.year, r.played ? 1 : 0]); }
  rows.push([S.year, seen.size, B, S.events.joined.length, S.events.returned.length, S.events.left.length, S.events.newTier ? 'NEW TIER' : '']);
}
// between seasons: next season's chips = this season's end chips + next year's income (a team that leaves has none)
for (let s = 0; s < G.seasons.length - 1; s++) {
  const S = G.seasons[s], N = G.seasons[s + 1];
  // step 7a: managers are paid at the start of the season, out of the chips after income (N.c0 is after pay)
  check(sum(Object.values(N.c0)) === sum(S.tiers.map(tables => sum(tables.map(tb => sum(tb.c1))))) + sum(Object.values(N.income)) - sum(Object.values(N.pay)), N.year + ' chips appeared or vanished in the off-season');
}
// movement: the poker league's winners go up (tier 1's stays: World Poker Champion), its relegated go down; below it, each table's top
// goes up and its bottom two down. Unless the team left the pyramid instead (busted with no income that year).
for (let s = 0; s < G.seasons.length - 1; s++) {
  const S = G.seasons[s], Snext = G.seasons[s + 1], B = S.tiers.length, leftSet = new Set(Snext.events.left);
  // a place left empty is filled from below by promoting others first (owner, 16 Dec 2026); a relegated team may only come straight back
  // up once nobody who stayed in the tier below is left there
  const tierOf = {}; S.tiers.forEach((tables, t) => tables.forEach(tb => tb.seat.forEach(c => { tierOf[c] = t; })));
  // (step 9) a team relegated from the tier below that was pulled straight back into it (that tier was refilled too, e.g. 1942) doesn't count as a stayer
  const downFrom = t => new Set(t < LT ? (S.league[t] ? S.league[t].down : []) : (S.tiers[t] || []).flatMap(tb => tb.finish.length > 2 && t < B - 1 ? tb.finish.slice(-2) : []));
  const vac = t => { const dn = downFrom(t + 1); return !(Snext.tiers[t + 1] || []).some(tb => tb.seat.some(c => tierOf[c] === t + 1 && !dn.has(c))); };
  let T = 0;
  const arr = (c, want, msg) => check(Snext.arrival[c] === want || leftSet.has(c) || (want === 'relegated' && Snext.arrival[c] === 'stayed' && vac(T)), S.year + ' ' + D.clubs[c].name + ' ' + msg + ' (' + Snext.arrival[c] + ')');
  S.tiers.forEach((tables, t) => { T = t;
    if (t < LT) {
      const lg = S.league[t];
      arr(lg.champion, t === 0 ? 'stayed' : 'promoted', t === 0 ? 'World Poker Champion did not stay in tier 1' : 'winner of tier ' + (t + 1) + ' not promoted');
      lg.down.forEach(c => arr(c, 'relegated', 'relegated from tier ' + (t + 1) + ' but not moved down'));
      check(lg.order.length === PP.LEAGUE[t].n, S.year + ' tier ' + (t + 1) + ' finishing order length');
      return;
    }
    tables.forEach(tb => {
      const n = tb.finish.length;
      tb.finish.forEach((c, pos) => {
        if (pos === 0) arr(c, 'promoted', 'table champion (tier ' + (t + 1) + ') not promoted');
        else if (pos >= n - 2 && t < B - 1) arr(c, 'relegated', 'bottom-two (tier ' + (t + 1) + ') not relegated');
      });
    });
  });
}
const G2 = run(12345), G3 = run(999, 1925);
check(PP.gameHash(G) === PP.gameHash(G2), 'same seed did not replay the same');
check(PP.gameHash(G) !== PP.gameHash(G3), 'different seeds gave the same game');

if (process.argv.includes('-v')) { const dec = {}; for (const [y, p] of relStat) { const d = Math.floor(y / 10) * 10; dec[d] = dec[d] || [0, 0]; dec[d][0] += p; dec[d][1]++; } console.log('relegation tables played by decade: ' + Object.keys(dec).map(d => d + 's ' + dec[d][0] + '/' + dec[d][1]).join(', ')); }
if (process.argv.includes('-v')) for (const r of rows) if (r[0] % 10 === 0 || r[6] || r[0] === 2025) console.log(r.join('\t'));
const left = G.seasons.reduce((s, S) => s + S.events.left.length, 0), ret = G.seasons.reduce((s, S) => s + S.events.returned.length, 0);
console.log('1920-2025 in ' + runSecs.toFixed(1) + ' s; seasons ' + G.seasons.length + ', teams 1920 ' + rows[0][1] + ', 2025 ' + rows[rows.length - 1][1] + ', tiers 2025 ' + rows[rows.length - 1][2] + ', left ' + left + ', returned ' + ret);
console.log(fails ? fails + ' FAILED' : 'all checks passed');
process.exit(fails ? 1 : 0);
