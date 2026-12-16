/* node tests/managers.test.js [--years=40] : step 7a, managers. Plays from 1920 with you as a manager (the computer plays your hands; your
   job offers are taken now and then and declined otherwise), and checks every season:
   - chips are never created or lost, pay included: each season's chips = last season's end + income - pay, and the pay adds up;
   - the spending floor is never broken, except when a team has no choice (it pays at most what a brand-new manager costs), or a team below
     the poker league keeps its own manager at his asking price (owner, 16 Dec 2026);
   - every team in the pyramid has exactly one manager, nobody manages two teams, your manager sits at your team, each seat plays its manager's style;
   - nobody is sacked in his first two seasons at a club, nobody manages past 72, reputations stay 0-100;
   - offers: declining is free and changes nothing; accepting moves you; with no job you can't decline and always get at least three;
   - the same seed and choices replay exactly: a save loads back to the same game (managers, pay and reputations included). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
for (const f of ['managers.js', 'names.js']) if (/Math\.random\s*\(/.test(fs.readFileSync(root + '/src/' + f, 'utf8'))) throw new Error('Math.random found in ' + f);
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
const arg = k => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : null; };
const YEARS = +(arg('years') || 40);
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; if (fails < 30) console.log('FAIL', msg); } };
const sum = a => a.reduce((x, y) => x + y, 0);
const endChips = S => { const o = {}; S.tiers.forEach(tables => tables.forEach(tb => tb.finish.forEach((c, i) => { o[c] = tb.c1[i]; }))); return o; };

const G = PP.newGame(D, 2024);
G.my = G.seasons[0].tiers[6][1].seat[0];   // a tier 7 team in 1920
let declined = 0, took = 0, jobless = 0, save = null;
for (let k = 0; k < YEARS; k++) {
  const S = G.seasons[G.seasons.length - 1], y = S.year, myBefore = G.my;
  // your offers: take one in seasons divisible by 7, otherwise decline (declining must be free)
  const offs = PP.mgr.offersFor(G), you = PP.mgr.you(G);
  if (you && you.team < 0 && you.wait === undefined) {
    jobless++;
    check(offs.length >= 3, y + ': with no job you get at least three offers (' + offs.length + ')');
    let threw = false; try { PP.mgr.answer(G, -1); } catch (e) { threw = true; }
    check(threw, y + ': with no job you cannot decline');
  }
  if (offs.length) {
    if (y % 7 === 0 || (you && you.team < 0)) { PP.mgr.answer(G, offs[offs.length - 1].team); took++; }
    else { const chips = G.chips.join(); PP.mgr.answer(G, -1); declined++; check(G.chips.join() === chips && G.my === myBefore, y + ': declining changes nothing'); }
  }
  if (k === Math.floor(YEARS / 2)) save = JSON.parse(JSON.stringify(PP.saveGame(G)));
  const pre = G.chips.slice();
  PP.playSeason(G);
  const M = G.mg, L = M.list, ids = Object.keys(S.mgr).map(Number);
  // pay: taken from the chips after income, never more than the team had; the season's start chips are after pay
  for (const c of ids) {
    check(S.pay[c] >= 0 && S.pay[c] <= pre[c], y + ': pay within the team\'s chips');
    check(S.c0[c] === pre[c] - S.pay[c], y + ': the season starts with the chips after pay');
    // the floor: after pay the team keeps at least its floor, unless it had no choice (then it paid no more than a brand-new manager costs)
    const nc = Math.max(0, Math.min(pre[c], Math.max(1, Math.round(PP.mgr.CFG.brandNew * D.score(c, y)))));
    check(pre[c] - S.pay[c] >= S.floor[c] - 1e-9 || S.pay[c] <= nc || (S.keep && S.keep[c] && S.pay[c] <= PP.mgr.ask(L[S.mgr[c]])), y + ': the spending floor holds (team ' + c + ', chips ' + pre[c] + ', pay ' + S.pay[c] + ', floor ' + S.floor[c] + ')');
  }
  // one manager per team, nobody at two teams; yours at your team
  const seen = new Set(); for (const c of ids) { check(!seen.has(S.mgr[c]), y + ': a manager at two teams'); seen.add(S.mgr[c]); }
  check(ids.length === sum(S.tiers.map(tb => sum(tb.map(x => x.seat.length)))), y + ': every team has a manager');
  if (G.inP[G.my] && ids.includes(G.my)) check(L[S.mgr[G.my]].you, y + ': your manager sits at your team');
  if (took && myBefore !== G.my) check(L[S.mgr[G.my]].you, y + ': accepting an offer moved you');
  // styles: the engine plays each seat in its manager's style
  check(ids.every(c => PP.mgr.styleOf(G, c) === L[S.mgr[c]].style), y + ': each team plays its manager\'s style');
  for (const m of L) check(m.rep >= 0 && m.rep <= 100, y + ': reputation within 0-100');
  PP.advance(G);
  // between seasons: next season's chips before pay = this season's end + income (pay is checked above, at the season's start)
  const N = G.seasons[G.seasons.length - 1];
  if (N !== S) { const e = endChips(S); check(sum(Object.keys(N.c0).map(c => G.chips[c])) === sum(Object.keys(N.c0).map(c => e[c] || 0)) + sum(Object.values(N.income)), N.year + ': the off-season adds exactly the income'); }
}
// pay adds up: the managers' earnings, the seasons' pay and the running total
const L = G.mg.list, paidSeasons = sum(G.seasons.map(S => S.pay ? sum(Object.values(S.pay)) : 0));
check(G.mg.paid === paidSeasons && sum(L.map(m => m.earned)) === paidSeasons, 'pay adds up: ' + G.mg.paid + ' / ' + paidSeasons + ' / ' + sum(L.map(m => m.earned)));
// careers: no sacking in a manager's first two seasons at a club; nobody manages past 72
for (const m of L) for (const j of m.jobs) if (j.how === 'sacked') check(j.to - j.from + 1 >= 2, m.name + ' sacked after ' + (j.to - j.from + 1) + ' season(s)');
for (const m of L) for (const r of m.car) check(r.y - m.born <= 72 || m.you, m.name + ' managing at ' + (r.y - m.born));
check(L.every(m => m.you || m.name !== 'You'), 'only you are called You');
check(new Set(L.map(m => m.name)).size === L.length, 'no two managers share a name');
check(L.filter(m => !m.you).every(m => m.fame > 0 || m.field === ''), 'every computer manager has a famous or a made-up name');
// the best-known names go to the best managers: average skill by recognition rises
const bySk = [1, 2, 3, 4, 5].map(f => { const a = L.filter(m => m.fame === f); return a.length ? sum(a.map(m => m.skill)) / a.length : null; }).filter(x => x !== null);
check(bySk.every((v, i) => i === 0 || v >= bySk[i - 1]), 'better-known names for better managers: ' + bySk.map(v => v.toFixed(0)).join(' < '));
check(declined > 0 && took > 0, 'offers were both declined (' + declined + ') and taken (' + took + ')');
// the same seed and choices replay exactly
{
  const g = PP.loadSteps(D, save); let x = g.next(), H = null;
  while (!x.done) { if (x.value.G) H = x.value.G; x = g.next(); }
  for (let y = H.year; y < G.year; y++) { const T = H.seasons[H.seasons.length - 1]; if (G.jobs[T.year] !== undefined) PP.mgr.answer(H, G.jobs[T.year]); PP.playSeason(H); PP.advance(H); }
  check(PP.gameHash(H) === PP.gameHash(G), 'a save replays exactly (game)');
  check(JSON.stringify(H.mg.list.map(m => [m.name, m.team, m.rep, m.earned, m.jobs.length])) === JSON.stringify(L.map(m => [m.name, m.team, m.rep, m.earned, m.jobs.length])), 'a save replays exactly (managers)');
  check(H.my === G.my && H.chips.join() === G.chips.join(), 'a save replays exactly (your team and the chips)');
}
// an old (step 6) save is refused with a plain message
{ let msg = ''; try { PP.loadSteps(D, { game: 'poker-pyramid', v: 1 }).next(); } catch (e) { msg = e.message; } check(/before managers/.test(msg), 'an old save is refused: ' + msg); }
console.log('seasons ' + YEARS + ', offers taken ' + took + ', declined ' + declined + ', seasons with no job ' + jobless + ', managers ' + L.length);
console.log(passes + ' passed, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
