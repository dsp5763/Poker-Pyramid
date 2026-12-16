/* node tests/balance.test.js : step 9's numbers (about 10 s; plays 1920-1985 (the income buy-in from 1980), seed 12345, the computer only).
   - the poker league's buy-in is the larger of the year's cap (500 to 1979, then 1,000) and 5 years of the tier's average income, rounded to 100
   - every table below the poker league plays 2 hands per team (the button goes round twice)
   - the blind settings (below: 2-4-8% of the middle stack every 4 hands; poker league: 2-4-8-15-25% every 6) and the personalities' table settings
   - at most 3 offers for you at once; endless mode's numbers are checked in endless.test.js */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
let pass = 0, fail = 0; const check = (ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL ' + msg); } };
const B = PP.BAL, H = PP.holdem.SETTINGS;
check(B.capBy === 'income' && B.capShare === 5 && B.capFrom === 1980 && B.lowHands === 'twice' && B.upkeep === 0.02 && PP.PRIZE_BOTTOM === 50, 'the owner\'s step 9 numbers are set');
check(B.lowBlinds.join() === '0.02,0.04,0.08' && B.lowLevel === 4 && B.topBlinds.join() === '0.02,0.04,0.08,0.15,0.25' && B.topLevel === 6, 'the blind settings');
check(H.readK === 0.2 && H.preN === 3 && H.lateLevel === 0, 'the personalities\' table settings');
check(PP.mgr.CFG.maxOffers === 3, 'at most 3 offers at once');
const G = PP.newGame(D, 12345);
for (;;) {
  const S = G.seasons[G.seasons.length - 1]; PP.playSeason(G);
  for (let t = 0; t < PP.LT; t++) {
    const ids = S.tiers[t].flatMap(tb => tb.seat), inc = ids.reduce((a, c) => a + S.income[c], 0) / ids.length;
    check(S.cap[t] === (S.year < 1980 ? 500 : Math.max(1000, Math.round(5 * inc / 100) * 100)), S.year + ' tier ' + (t + 1) + ' buy-in ' + S.cap[t]);
    check(S.tiers[t].every(tb => tb.finish.every((c, i) => tb.c0[i] - Math.min(tb.c0[i], S.cap[t]) <= tb.c1[i] + (S.league[t].rel && S.league[t].rel.stake[c] || 0))), S.year + ' tier ' + (t + 1) + ': chips above the buy-in sit out safely');
  }
  for (let t = PP.LT; t < S.tiers.length; t++) for (const tb of S.tiers[t]) if (tb.finish.length > 1) check(tb.hands <= 2 * tb.seat.length && (tb.hands === 2 * tb.seat.length || tb.c1.filter(x => x > 0).length === 1), S.year + ' tier ' + (t + 1) + ': ' + tb.hands + ' hands at a table of ' + tb.seat.length);
  PP.advance(G); if (S.year >= 1985) break;
}
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
