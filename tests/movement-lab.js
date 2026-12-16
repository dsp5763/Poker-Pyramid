/* node tests/movement-lab.js [--seed=12345] [--years=106] [--pp.<name>=<value>]
   Step 9's measuring run for movement: plays from 1920 (the computer plays every team), then prints per decade how much teams rise and fall:
   how many tiers a team moves over the decade, how many different teams sat in tier 1 and in the poker league, the longest stays in tier 1,
   and how many teams ever reached the poker league. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const arg = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : null; };
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
for (const a of process.argv) { const m = a.match(/^--pp\.(\w+)=(.*)$/); if (m) PP.BAL[m[1]] = m[2].includes(',') ? m[2].split(',').map(Number) : isNaN(+m[2]) ? m[2] : +m[2]; }
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
const seed = +(arg('seed') || 12345), years = +(arg('years') || 106);
const G = PP.newGame(D, seed), tierAt = [];
for (let k = 0; k < years; k++) {
  const S = G.seasons[G.seasons.length - 1]; PP.playSeason(G);
  const m = {}; S.tiers.forEach((tables, t) => tables.forEach(tb => tb.seat.forEach(c => { m[c] = t + 1; }))); tierAt.push({ y: S.year, m });
  PP.advance(G); if (G.year === S.year) break;
}
const y0 = tierAt[0].y, ever = new Set(), run = {}, best = {};
console.log('seed ' + seed + '   moves: share of teams going up or down each season; tiers/10y: average tiers between a team\'s highest and lowest place in the decade');
console.log('decade  moves/season  tiers/10y  teams in tier 1  in poker league  longest tier-1 run so far');
for (let d = y0; d <= tierAt[tierAt.length - 1].y; d += 10) {
  const R = tierAt.filter(r => r.y >= d && r.y < d + 10); if (!R.length) continue;
  let mv = 0, n = 0; for (let i = 1; i < R.length; i++) for (const c in R[i].m) if (R[i - 1].m[c]) { n++; if (R[i].m[c] !== R[i - 1].m[c]) mv++; }
  const span = {}; for (const r of R) for (const c in r.m) { const s = span[c] || (span[c] = [99, 0]); s[0] = Math.min(s[0], r.m[c]); s[1] = Math.max(s[1], r.m[c]); }
  const sp = Object.values(span), t1 = new Set(), pl = new Set();
  for (const r of R) for (const c in r.m) { if (r.m[c] === 1) t1.add(c); if (r.m[c] <= 5) { pl.add(c); ever.add(c); }
    if (r.m[c] === 1) { run[c] = (run[c] || 0) + 1; best[c] = Math.max(best[c] || 0, run[c]); } else run[c] = 0; }
  const top = Object.entries(best).sort((a, b) => b[1] - a[1])[0];
  console.log(d + 's  ' + (100 * mv / Math.max(1, n)).toFixed(0).padStart(8) + '%' + (sp.reduce((a, s) => a + s[1] - s[0], 0) / sp.length).toFixed(1).padStart(11) + String(t1.size).padStart(14) + String(pl.size).padStart(17) +
    '   ' + (top ? D.clubs[top[0]].name + ' ' + top[1] + ' seasons' : ''));
}
console.log('teams ever in the poker league: ' + ever.size + ' of ' + Object.keys(tierAt[tierAt.length - 1].m).length);
