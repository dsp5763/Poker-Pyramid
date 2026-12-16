/* node tests/chips-lab.js [--seed=12345] [--years=106] [--every=10] [--hands=8] [--cfg.<name>=<value>]
   Step 9's measuring run for chips piling up: plays from 1920 (the computer plays every team) and prints, every --every years,
   per tier: teams, average and richest bank, income, how many chips changed hands at the tables (as a share of the banks),
   manager pay, and how far banks sit above the spending floor. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const arg = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : null; };
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
for (const a of process.argv) { const m = a.match(/^--cfg\.(\w+)=(.*)$/); if (m) PP.mgr.CFG[m[1]] = +m[2]; }
for (const a of process.argv) { const m = a.match(/^--pp\.(\w+)=(.*)$/); if (m) PP.BAL[m[1]] = m[2].includes(',') ? m[2].split(',').map(Number) : isNaN(+m[2]) ? m[2] : +m[2]; }
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
const seed = +(arg('seed') || 12345), years = +(arg('years') || 106), every = +(arg('every') || 10);
const agg = {}, G = PP.newGame(D, seed); if (process.argv.includes('--endless')) G.endless = true; const k0 = Math.round, f = v => v >= 10000 ? k0(v / 1000) + 'k' : String(k0(v));
for (let k = 0; k < years; k++) {
  const S = G.seasons[G.seasons.length - 1];
  const start = Object.assign({}, G.chips);
  PP.playSeason(G);
  { const dec = S.year < 1970 ? 'to 1969' : 'from 1970', A = agg[dec] || (agg[dec] = { n: 0, tl: 0, lead: 0, bust: 0, low: 0, hands: [0, 0, 0, 0, 0], mvLow: 0, bankLow: 0 }); A.n++;
    S.tiers.forEach((tables, t) => { if (t < PP.LT) { A.hands[t] += S.league[t].hands; return; }
      for (const tb of tables) { if (!tb.finish || tb.finish.length < 2) continue; A.tl++; A.low += tb.finish.length;
        const rich = tb.seat.slice().sort((a, b) => start[b] - start[a])[0]; if (tb.finish[0] === rich) A.lead++;
        for (const c of tb.seat) { if (start[c] > 0 && !G.chips[c]) A.bust++; A.mvLow += Math.abs(G.chips[c] - start[c]) / 2; A.bankLow += start[c]; } } }); }
  if (S.year % every === 0 || S.year === 2025 || k === years - 1) {
    const T = PP.mgr.tiersOf(G, S);
    console.log('\n' + S.year + '  all chips ' + f(Object.values(start).reduce((a, b) => a + b, 0)) + ' at the start');
    console.log('tier teams  avgBank  maxBank  income/team  moved%  pay/team  floor  aboveFloor%');
    S.tiers.forEach((tables, t) => {
      const ids = tables.flatMap(tb => tb.seat); if (!ids.length) return;
      const bank = ids.map(c => start[c] || 0), sum = bank.reduce((a, b) => a + b, 0);
      const moved = ids.reduce((a, c) => a + Math.abs((G.chips[c] || 0) - (start[c] || 0)), 0) / 2;
      const inc = ids.reduce((a, c) => a + (S.income[c] || 0), 0);
      const pay = S.pay ? ids.reduce((a, c) => a + (S.pay[c] || 0), 0) : 0;
      const fl = PP.mgr.floorOf(G, S.year, T, ids[0]);
      const above = ids.reduce((a, c) => a + Math.max(0, (start[c] || 0) - fl), 0);
      let lead = 0, same = 0, nt = 0, upRich = 0;
      if (t >= PP.LT) for (const tb of tables) { if (!tb.finish || tb.finish.length < 2) continue; nt++; const byBank = tb.seat.slice().sort((a, b) => start[b] - start[a]);
        if (tb.finish[0] === byBank[0]) lead++; if (tb.finish.join() === byBank.join()) same++; }
      const extra = nt ? '   below: richest at the start won ' + k0(100 * lead / nt) + '%, order unchanged ' + k0(100 * same / nt) + '%' : '';
      console.log(String(t + 1).padStart(3) + String(ids.length).padStart(6) + f(sum / ids.length).padStart(9) + f(Math.max(...bank)).padStart(9) + f(inc / ids.length).padStart(12) +
        (k0(100 * moved / Math.max(1, sum)) + '%').padStart(8) + (pay / ids.length).toFixed(1).padStart(10) + f(fl).padStart(7) + (k0(100 * above / Math.max(1, sum)) + '%').padStart(12) + extra);
    });
  }
  PP.advance(G);
  if (G.year === S.year) break;
}
console.log('\nsummary (seed ' + seed + ')');
for (const k in agg) { const A = agg[k];
  console.log(k + ': below the poker league: richest at the start won ' + k0(100 * A.lead / A.tl) + '% of tables; chips changing hands ' + (100 * A.mvLow / A.bankLow).toFixed(1) + '% of banks; teams busting a season ' + (A.bust / A.n).toFixed(1) + ' (of about ' + k0(A.low / A.n) + ')' +
    ' | poker league main event hands by tier: ' + A.hands.map(h => k0(h / A.n)).join(' / ')); }
