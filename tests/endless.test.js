/* node tests/endless.test.js : step 8b, endless mode (about 4 minutes: it plays 1920-2025 twice).
   - the standard game is unchanged: seed 12345 gives the same fingerprint at 2025 as before step 8b, it still ends at 2025, and its save has no
     endless mark;
   - past 2025 (endless mode): chips are never created or lost (each season keeps every chip less the managers' pay; each off-season adds exactly
     the prize money paid); the prize money runs from 1,000 (World Poker Champion) to 10 (last in the bottom tier), each tier's winners earn
     more than the tier below's, every team earns something; nobody leaves, nobody joins;
   - replay is exact in endless mode: a save made past 2025, with your own decisions in 2026-2027 and a save in the middle of your table in
     2028, loads back to the same game and the same decision. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; if (fails < 30) console.log('FAIL', msg); } };
const sum = a => a.reduce((x, y) => x + y, 0), total = G => sum(G.chips);
const STANDARD_HASH_12345 = 1672386936;   // seed 12345, no team of yours, at 2025: re-measured after step 12's strong players (2709400709 after step 10, 898633007 after step 9, 2415974272 before it)

/** play the current season (the person decides at his table, if any); stopAt: save after this many decisions */
function person(seed) {
  const u = PP.rngFor(seed, 'person');
  return need => { const r = u(); return r < 0.3 ? { a: need.canCheck ? 'check' : 'fold' } : r < 0.75 ? { a: need.canCheck ? 'check' : 'call' } : r < 0.95 && need.canRaise ? { a: 'raise', to: need.minTo } : { a: 'call' }; };
}
function play(G, decide, stopAt) {
  const g = PP.seasonSteps(G); let x = g.next(), asks = 0;
  while (!x.done) {
    let back;
    if (x.value.need) { if (stopAt && asks === stopAt) return { save: PP.saveGame(G, true), asks }; back = decide(x.value.need); asks++; }
    x = g.next(back);
  }
  return { asks };
}
/** one endless season with the checks: returns nothing; G is in its next season */
function endlessSeason(G, decide) {
  const S = G.seasons[G.seasons.length - 1], before = total(G), inP = G.inP.filter(Boolean).length;
  const was = S.played; play(G, decide || (() => ({ a: 'call' })));
  if (!was) check(total(G) === before - sum(Object.values(S.pay)), S.year + ': a season keeps every chip, less the managers\' pay');
  const prize = PP.prizeMoney(G, S), end = total(G);
  check(PP.advance(G), S.year + ': endless mode goes on');
  const N = G.seasons[G.seasons.length - 1];
  check(total(G) === end - sum(Object.values(N.upkeep || {})) + sum(Object.values(N.income)), N.year + ': the off-season takes exactly the upkeep and adds exactly the income paid');
  check(Object.keys(N.c0).every(c => (N.upkeep[c] || 0) === Math.floor(0.02 * (N.c0[c] - N.income[c] + (N.upkeep[c] || 0)))), N.year + ': the upkeep is 2% of each bank');
  check(Object.keys(N.income).every(c => N.income[c] === (c in prize ? prize[c] : PP.PRIZE_BOTTOM) + PP.legacyIncome(G, +c, N.year) && N.income[c] >= PP.PRIZE_BOTTOM), N.year + ': income is the prize money (50 to 1,000) plus the legacy');
  { const [h, r] = PP.legacyShare(D, N.year);
    check(Math.abs(h - Math.max(0.1, 1 - 0.01 * (N.year - 2026))) < 1e-9 && r === 1, N.year + ': the history part falls a point a year, reputation stays in full until 2116'); }
  const champ = S.league[0].order[0], B = S.tiers.length, bt = S.tiers[B - 1];
  check(prize[champ] === PP.PRIZE_TOP, S.year + ': the World Poker Champion earns 1,000');
  check(bt.some(tb => prize[tb.finish[tb.finish.length - 1]] === PP.PRIZE_BOTTOM), S.year + ': last in the bottom tier earns 50');
  const tops = S.tiers.map((tables, t) => Math.max(...tables.map(tb => prize[(S.league && S.league[t] ? S.league[t].order : tb.finish)[0]])));
  check(tops.every((v, t) => t === 0 || v < tops[t - 1]), S.year + ': each tier\'s winners earn more than the tier below\'s (' + tops.join(' ') + ')');
  // teams out of the pyramid when 2025 ends come back in 2026 (owner) with the bottom prize; after that nobody leaves or joins
  const back = N.year === D.y1 + 1 ? D.clubs.filter(c => G.ever[c.i]).length - inP : 0;
  check(N.events.left.length === 0 && N.events.joined.length === 0 && N.events.returned.length === back && G.inP.filter(Boolean).length === inP + back, N.year + ': nobody leaves or joins (' + back + ' back in 2026)');
  check(N.events.returned.every(c => N.income[c] === PP.PRIZE_BOTTOM + PP.legacyIncome(G, c, N.year)), N.year + ': teams coming back get the bottom prize');
  check(Object.keys(N.c0).length === inP + back, N.year + ': every team in the pyramid plays');
}

// 1. the standard game, seed 12345, the computer only
let t0 = Date.now();
const G = PP.newGame(D, 12345);
do PP.playSeason(G); while (PP.advance(G));
check(G.year === 2025 && G.seasons[G.seasons.length - 1].played, 'the standard game ends at 2025');
check(PP.gameHash(G) === STANDARD_HASH_12345, 'the standard game is unchanged (fingerprint ' + PP.gameHash(G) + ')');
check(!('endless' in PP.saveGame(G)), 'a standard save has no endless mark');
check(PP.advance(G) === false, 'without endless mode there is no 2026');
console.log('1920-2025 in', (Date.now() - t0) / 1000, 's');
// 2. endless mode to 2045
G.endless = true; t0 = Date.now();
while (G.year < 2045) endlessSeason(G);
console.log('2026-2044 in', (Date.now() - t0) / 1000, 's');
const sv = JSON.parse(JSON.stringify(PP.saveGame(G)));
check(sv.endless === true, 'an endless save is marked');
{ const g = PP.loadSteps(D, sv); let x = g.next(); while (!x.done) x = g.next(); const H = x.value;
  check(H.year === 2045 && PP.gameHash(H) === PP.gameHash(G) && H.endless, 'an endless save loads back to the same game (2045)'); }

// 3. your own team: the computer plays it to 2025, you play 2026 and 2027, then a save in the middle of your table in 2028
t0 = Date.now();
const Y = PP.newGame(D, 4321); Y.my = Y.seasons[0].tiers[7][0].seat[0];
for (;;) { const y = Y.year; Y.auto[y] = ''; PP.playSeason(Y); if (!PP.advance(Y)) break; }
Y.endless = true; check(PP.advance(Y), 'endless mode starts after 2025 is played');
const decide = person(99);
for (let k = 0; k < 2; k++) endlessSeason(Y, decide);
const r = play(Y, decide, 3), mid = JSON.parse(JSON.stringify(r.save || PP.saveGame(Y, true)));
check(!!r.save, '2028: you sit at your table (save made at your 4th decision)');
{ const g = PP.loadSteps(D, mid); let x = g.next(), H = null, need = null;
  while (!x.done) { if (x.value.G) H = x.value.G; if (x.value.need) { need = x.value; break; } x = g.next(); }
  check(!!need && H.year === 2028 && H.endless, 'the mid-table endless save loads back to your table in 2028');
  check(H.seasons.slice(0, -1).every((S, i) => PP.gameHash({ seasons: [S] }) === PP.gameHash({ seasons: [Y.seasons[i]] })), 'every season before it replays exactly'); }
// the shares over the long run: history 10% from 2116, reputation 99% in 2117 and 10% from 2206
{ const sh = y => PP.legacyShare(D, y).map(v => Math.round(v * 100));
  check(sh(2026).join() === '100,100' && sh(2116).join() === '10,100' && sh(2117).join() === '10,99' && sh(2206).join() === '10,10' && sh(2500).join() === '10,10', 'legacy shares: ' + [2026, 2116, 2117, 2206, 2500].map(y => y + ' ' + sh(y).join('/')).join(', ')); }
console.log('your-team game in', (Date.now() - t0) / 1000, 's');

console.log(passes + ' passed, ' + fails + ' failed');
if (fails) process.exit(1);
