/* node tests/managers-lab.js [--seed=12345] [--my=<team name part>] [--years=106] [--policy=take|decline]
   Step 7a's measuring run: plays 1920 on (the computer plays your team; your offers taken or declined by --policy) and prints, per decade:
   who can afford managers, pay in the poker league, where the best managers are, how often managers move, sackings, and your offers. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const arg = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : null; };
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
for (const a of process.argv) { const m = a.match(/^--cfg\.(\w+)=(.*)$/); if (m) PP.mgr.CFG[m[1]] = +m[2]; }
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
const seed = +(arg('seed') || 12345), years = +(arg('years') || 106), policy = arg('policy') || 'take', myName = arg('my');
const G = PP.newGame(D, seed);
if (myName) G.my = D.clubs.findIndex(c => (c.name + ' ' + c.town).toLowerCase().includes(myName.toLowerCase()));
const M = () => G.mg, pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '-';
const rows = []; let tSeason = 0, nSeason = 0, prevAt = null;
for (let k = 0; k < years; k++) {
  const S = G.seasons[G.seasons.length - 1];
  if (G.my != null) { const offs = PP.mgr.offersFor(G); if (offs.length) { const you = PP.mgr.you(G); const pick = policy === 'take' || you.team < 0 ? offs[0].team : -1; PP.mgr.answer(G, pick); S.yourOffers = offs.length; } }
  const t0 = Date.now(); PP.playSeason(G); tSeason += Date.now() - t0; nSeason++;
  const at = S.mgr, LT = PP.LT, ids = Object.keys(at).map(Number), tier = {};
  S.tiers.forEach((tables, t) => tables.forEach(tb => tb.seat.forEach(c => { tier[c] = t; })));
  const L = M().list;
  const r = { y: S.year, teams: ids.length, brandNew: ids.filter(c => L[at[c]].brandNew && L[at[c]].since === S.year).length, moved: 0, pl: ids.filter(c => tier[c] < LT) };
  if (prevAt) r.moved = ids.filter(c => prevAt[c] !== undefined && prevAt[c] !== at[c]).length;
  r.plPay = r.pl.reduce((a, c) => a + S.pay[c], 0); r.plInc = r.pl.reduce((a, c) => a + D.score(c, S.year), 0);
  r.plBrand = r.pl.filter(c => L[at[c]].brandNew && L[at[c]].since === S.year).length;
  r.payAll = ids.reduce((a, c) => a + S.pay[c], 0); r.incAll = ids.reduce((a, c) => a + D.score(c, S.year), 0);
  // where the top 20 managers by reputation are
  const emp = ids.map(c => L[at[c]]).sort((a, b) => b.rep - a.rep);
  r.top20pl = emp.slice(0, 20).filter(m => tier[m.team] < LT).length;
  r.top20avgTier = emp.slice(0, 20).reduce((a, m) => a + tier[m.team] + 1, 0) / 20;
  r.skillPL = r.pl.reduce((a, c) => a + L[at[c]].skill, 0) / r.pl.length;
  r.skillLow = ids.filter(c => tier[c] >= LT).reduce((a, c) => a + L[at[c]].skill, 0) / ids.filter(c => tier[c] >= LT).length;
  r.repPL = r.pl.reduce((a, c) => a + L[at[c]].rep, 0) / r.pl.length;
  r.strongPL = r.pl.filter(c => ['Optimal', 'Prodigy'].includes(L[at[c]].style)).length;
  r.strongAll = ids.filter(c => ['Optimal', 'Prodigy'].includes(L[at[c]].style)).length;
  r.under = ids.filter(c => { const f = S.c0[c]; return false; }).length;
  prevAt = Object.assign({}, at);
  const ended = L.flatMap(m => m.jobs.filter(j => j.to === S.year - 1));   // the jobs that ended going into this season (sacked and retired at last season's end, the rest in the carousel)
  PP.advance(G);
  r.sacked = ended.filter(j => j.how === 'sacked').length; r.unpaid = ended.filter(j => j.how === 'unpaid').length; r.retired = ended.filter(j => j.how === 'retired').length;
  r.offer = ended.filter(j => j.how === 'offer').length; r.left = ended.filter(j => j.how === 'team left').length; r.replaced = ended.filter(j => j.how === 'replaced').length;
  const you = PP.mgr.you(G); if (you) { const c = you.car[you.car.length - 1]; r.you = c ? c.tier + '.' + c.fin + ' ' + c.level + ' ' + c.rep + (S.yourOffers ? ' offers ' + S.yourOffers : '') : ''; }
  rows.push(r);
  if (G.year === S.year) break;
}
console.log('seed', seed, 'seasons', nSeason, 'ms/season (managers included)', Math.round(tSeason / nSeason));
console.log('decade  teams brandNew/yr moved/yr sacked unpaid retired offer replaced | PL pay/income PLbrandNew | top20 in PL avgTier | skill PL/low repPL | Optimal+Prodigy PL/all');
for (let d = 1920; d <= 2020; d += 10) {
  const R = rows.filter(r => r.y >= d && r.y < d + 10); if (!R.length) continue;
  const av = f => R.reduce((a, r) => a + f(r), 0) / R.length, f1 = v => v.toFixed(1);
  console.log(d + 's  ' + Math.round(av(r => r.teams)) + '  ' + f1(av(r => r.brandNew)) + '  ' + f1(av(r => r.moved)) + '  ' + f1(av(r => r.sacked)) + '  ' + f1(av(r => r.unpaid)) + '  ' + f1(av(r => r.retired)) + ' ' + f1(av(r => r.offer)) + ' ' + f1(av(r => r.replaced)) +
    ' | ' + pct(av(r => r.plPay), av(r => r.plInc)) + ' ' + f1(av(r => r.plBrand)) + ' | ' + f1(av(r => r.top20pl)) + ' ' + f1(av(r => r.top20avgTier)) + ' | ' + f1(av(r => r.skillPL)) + '/' + f1(av(r => r.skillLow)) + ' ' + f1(av(r => r.repPL)) +
    ' | ' + f1(av(r => r.strongPL)) + '/' + f1(av(r => r.strongAll)) + '  all pay/income ' + pct(av(r => r.payAll), av(r => r.incAll)));
}
if (G.my != null) for (const r of rows) if (r.you) console.log('you', r.y, r.you);
const L = M().list, emp = L.filter(m => m.team >= 0);
console.log('managers ever', L.length, 'famous', L.filter(m => m.fame).length, 'made-up', L.filter(m => !m.fame && !m.you).length, 'paid in all', M().paid);
const lv = {}; for (const m of emp) { const k = PP.mgr.levelOf(m.rep); lv[k] = (lv[k] || 0) + 1; } console.log('levels now', JSON.stringify(lv));
const tenure = emp.map(m => G.year - m.since + 1).sort((a, b) => a - b); console.log('tenure now: median', tenure[tenure.length >> 1], 'max', tenure[tenure.length - 1]);
const careers = L.filter(m => m.out && m.car.length).map(m => m.car.length).sort((a, b) => a - b); console.log('finished careers: median seasons', careers[careers.length >> 1], 'max', careers[careers.length - 1]);
// step 9: reputation spread now, and each finished-or-current career's best
{ const q = (v, p) => v[Math.min(v.length - 1, Math.floor(p * v.length))].toFixed(0);
  const now = emp.map(m => m.rep).sort((a, b) => a - b), best = L.filter(m => m.car.length).map(m => Math.max(...m.car.map(c => c.rep))).sort((a, b) => a - b);
  console.log('reputation now: median ' + q(now, 0.5) + ', top 10% from ' + q(now, 0.9) + ', top 1% from ' + q(now, 0.99) + ', highest ' + now[now.length - 1].toFixed(0));
  console.log('career best: median ' + q(best, 0.5) + ', top 10% from ' + q(best, 0.9) + ', top 1% from ' + q(best, 0.99) + ', highest ' + best[best.length - 1].toFixed(0) +
    '; careers reaching 60/75/90: ' + [60, 75, 90].map(x => best.filter(b => b >= x).length).join('/') + ' of ' + best.length); }
