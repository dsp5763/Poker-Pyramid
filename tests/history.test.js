/* node tests/history.test.js : the history screens (step 8). Plays 1920-2025, then checks that every team's story matches the stored seasons,
   that the screens produce text, and that a team's page opens quickly even with 105+ seasons stored. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
for (const f of ['rng.js', 'core.js', 'pyramid.js', 'holdem.js', 'history.js']) {
  const src = fs.readFileSync(path.join(root, 'src', f), 'utf8');
  if (/Math\.random\s*\(/.test(src)) throw new Error('Math.random found in ' + f);
}
globalThis.PP = globalThis.PP || {};
globalThis.PP.rng = require(path.join(root, 'src', 'rng.js'));
require(path.join(root, 'src', 'core.js'));
require(path.join(root, 'src', 'pyramid.js'));
globalThis.PP.holdem = require(path.join(root, 'src', 'holdem.js'));
require(path.join(root, 'src', 'history.js'));
const PP = globalThis.PP;
const D = PP.loadData(JSON.parse(fs.readFileSync(path.join(root, 'data/game-data.json'), 'utf8')), fs.readFileSync(path.join(root, 'data/teams.csv'), 'utf8'));
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; if (fails < 20) console.log('FAIL', msg); } };
const G = PP.newGame(D, 12345);
do PP.playSeason(G); while (PP.advance(G));
PP.playSeason(G);
const H = PP.history;
check(G.seasons.length === 106, 'seasons stored: ' + G.seasons.length);

// every season row in every team's history matches the stored table
let rows = 0;
for (let c = 0; c < D.N; c++) {
  const hist = H.teamHistory(G, c);
  let lastYear = null;
  for (const x of hist) {
    check(lastYear === null || x.year === lastYear + 1, 'gap in years for team ' + c);
    lastYear = x.year;
    if (!x.in) { check(D.score(c, x.year) === 0 || x.waiting, 'out but has income ' + c + ' ' + x.year); continue; }
    rows++;
    const tb = x.S.tiers[x.p.t][x.p.j];
    check(tb.finish[x.p.k] === c, 'finish slot ' + c + ' ' + x.year);
    check(x.end === tb.c1[x.p.k], 'end chips ' + c + ' ' + x.year);
    check(x.carried + x.income === x.start, 'carried + income = start ' + c + ' ' + x.year);
    check(x.start === tb.c0[x.p.k], 'start chips match table ' + c + ' ' + x.year);
  }
}
check(rows > 50000, 'team-seasons seen: ' + rows);

// a hiatus-and-return team, a climber, a faller
let hia = -1, climb = -1, fall = -1, bestUp = 0, bestDown = 0;
for (let c = 0; c < D.N; c++) {
  const hist = H.teamHistory(G, c).filter(x => x.in);
  if (hia < 0 && H.teamHistory(G, c).some(x => !x.in && !x.waiting) && hist.some(x => x.arrived === 'returned')) hia = c;
  if (hist.length > 80) { const d = hist[0].tier - hist[hist.length - 1].tier; if (d > bestUp) { bestUp = d; climb = c; } if (-d > bestDown) { bestDown = -d; fall = c; } }
}
console.log('sample teams: hiatus ' + (hia >= 0 && D.clubs[hia].name) + ', climber ' + (climb >= 0 && D.clubs[climb].name) + ', faller ' + (fall >= 0 && D.clubs[fall].name));
check(hia >= 0, 'found a team with a hiatus and a return');

// the screens give text, with the right pieces
for (const c of [hia, climb, fall].filter(c => c >= 0)) {
  const h = H.team(G, c, 'mix');
  check(h.includes(D.clubs[c].name.replace(/&/g, '&amp;')) && h.includes('logo-spot') && h.includes('Manager') && h.includes('<svg'), 'team page pieces ' + c);
}
for (const v of [0, 50, 105]) { const h = H.results(G, v, 'mix'); check(h.includes('Tier 1') && h.includes('data-team'), 'results page ' + v); }

// speed: the first team page after a full game (builds the lookup for 106 seasons), then another team
for (const S of G.seasons) delete S._hp;
let t0 = process.hrtime.bigint(); H.team(G, 7, 'mix'); const first = Number(process.hrtime.bigint() - t0) / 1e6;
t0 = process.hrtime.bigint(); H.team(G, 400, 'mix'); const next = Number(process.hrtime.bigint() - t0) / 1e6;
t0 = process.hrtime.bigint(); H.results(G, 105, 'mix'); const res = Number(process.hrtime.bigint() - t0) / 1e6;
console.log('speed (ms): first team page ' + first.toFixed(1) + ', next team page ' + next.toFixed(1) + ', a results page ' + res.toFixed(1));
check(first < 250 && next < 100 && res < 100, 'pages too slow');

console.log(fails ? fails + ' FAILED' : 'all history checks passed');
process.exit(fails ? 1 : 0);
