/* node tests/retire.test.js : step 9b, naming, renaming and retiring your manager (owner's decisions, 16 Dec 2026). Plays from 1920 with you as a
   manager (the computer plays your hands), names him, renames him, retires him in the off-season (twice), and checks:
   - the name and age you pick are used; a blank name stays "You" and the age is kept to 18-70; a rename shows everywhere, in the past too;
   - retiring is only allowed between seasons, and only for a manager who has managed a season;
   - the retired manager stays in the records for good (his career, his place in each team's history, the leaderboard filter "mine", his page),
     his age is fixed at retirement, he is out of the game and never comes back;
   - the new manager starts as a Fish with no job, takes one of at least three offers, and his old team hires through the carousel;
   - saves replay exactly: a save made right after retiring (before any answer), one made after answering, and one made much later, all load back to
     the same game, the same managers, the same names and the same offers;
   - "decline offers automatically": no stop for offers while you have a job, still a stop with no job, the same game as declining by hand, saved. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
require(root + '/src/history.js'); require(root + '/src/mgrscreens.js');
for (const f of ['managers.js', 'mgrscreens.js']) if (/Math\.random\s*\(/.test(fs.readFileSync(root + '/src/' + f, 'utf8'))) throw new Error('Math.random found in ' + f);
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; if (fails < 30) console.log('FAIL', msg); } };
const last = G => G.seasons[G.seasons.length - 1], U = PP.mgrUI;
const throws = f => { try { f(); return false; } catch (e) { return true; } };
const load = sv => { const g = PP.loadSteps(D, JSON.parse(JSON.stringify(sv))); let x = g.next(), H = null; while (!x.done) { if (x.value.G) H = x.value.G; x = g.next(); } return H; };
const summary = G => JSON.stringify(G.mg.list.map(m => [m.id, m.name, m.team, m.rep, m.earned, m.jobs.length, m.out, m.gone || 0, !!m.mine, !!m.you, m.born]));
const same = (H, G, what) => {
  check(PP.gameHash(H) === PP.gameHash(G), what + ': the game replays exactly');
  check(summary(H) === summary(G), what + ': the managers replay exactly');
  check(JSON.stringify(H.mine) === JSON.stringify(G.mine) && H.mg.you === G.mg.you && H.my === G.my && !!H.autoDecline === !!G.autoDecline, what + ': your managers, names, team and switch replay exactly');
  check(H.chips.join() === G.chips.join(), what + ': chips replay exactly');
};
/** one off-season and season for you: answer offers (with no job take the first; with a job take the last offer in years divisible by 7, else decline), then play */
function season(G, o) {
  o = o || {};
  const S = last(G), y = S.year, you = PP.mgr.you(G);
  if (S.mgrDone) throw new Error('season already started');
  const offs = PP.mgr.offersFor(G);
  if (offs.length && G.jobs[y] === undefined) {
    if (you && you.team < 0 && you.wait === undefined) PP.mgr.answer(G, offs[0].team);
    else if (o.decline) PP.mgr.answer(G, -1);
    else if (!G.autoDecline) { if (y % 7 === 0) PP.mgr.answer(G, offs[offs.length - 1].team); else PP.mgr.answer(G, -1); }
  }
  PP.playSeason(G);
  return y;
}
const next = G => PP.advance(G);

/* ---------- names and ages ---------- */
{
  const T = PP.newGame(D, 7); T.my = T.seasons[0].tiers[6][0].seat[0];
  PP.mgr.setMine(T, '', 5); check(T.mine[0].name === 'You' && T.mine[0].age === 18, 'a blank name stays "You" and age 5 becomes 18');
  PP.mgr.setMine(T, 'x'.repeat(80), 200); check(T.mine[0].name.length === PP.mgr.NAME_MAX && T.mine[0].age === 70, 'a long name is cut to ' + PP.mgr.NAME_MAX + ' letters and age 200 becomes 70');
  PP.mgr.setMine(T, 'Old Hand', 70); check(T.mine[0].age === 70, 'age 70 is allowed');
  check(PP.mgr.whyNotRetire(T) !== '' && throws(() => PP.mgr.retire(T, 'Nobody', 30)), 'before the first season there is nothing to retire');
  PP.playSeason(T);
  const y = PP.mgr.you(T);
  check(y.name === 'Old Hand' && last(T).year - y.born === 70 && y.rep === 10 && PP.mgr.levelOf(y.rep) === 'Fish', 'the first manager has the chosen name and age and starts as a Fish');
  check(throws(() => PP.mgr.setMine(T, 'Late', 40)), 'the name at the start can only be set before the first season (rename him later)');
  const T2 = PP.newGame(D, 7); T2.my = T2.seasons[0].tiers[6][0].seat[0]; PP.playSeason(T2);   // nobody called setMine: the old defaults
  check(PP.mgr.you(T2).name === 'You' && last(T2).year - PP.mgr.you(T2).born === 40, 'a game that never names him keeps "You", age 40');
}

/* ---------- the long game ---------- */
const G = PP.newGame(D, 2024); G.my = G.seasons[0].tiers[6][1].seat[0];   // a tier 7 team in 1920
PP.mgr.setMine(G, '  Ace   Tester ', 55);
check(G.mine[0].name === 'Ace Tester', 'spaces in the name are tidied');
let y0 = last(G).year; const years = [];
for (let k = 0; k < 9; k++) { years.push(season(G)); next(G); }   // 1920-1928 played; now the off-season before 1929
const ace = PP.mgr.you(G);
check(ace.name === 'Ace Tester' && ace.mine && ace.you && ace.ix === 0, 'Ace is your manager');
check(last(G).year - ace.born === 55 + (last(G).year - y0), 'he ages a year a season (55 in ' + y0 + ')');
// rename: shows everywhere, in the past too
check(throws(() => PP.mgr.rename(G, '   ')), 'a blank rename is refused');
PP.mgr.rename(G, 'Ace Tester Jr');
{
  const id = last(G).mgr ? null : null;   // (the next season has no managers yet: look at a played season)
  const S0 = G.seasons[0];
  check(G.mg.list[S0.mgr[S0 && Object.keys(S0.mgr).map(Number).find(c => G.mg.list[S0.mgr[c]].you)]].name === 'Ace Tester Jr' && G.mine[0].name === 'Ace Tester Jr', 'a rename shows in every season he managed, and in the save');
}
// retiring mid-season is not allowed
{
  const S = last(G); PP.mgr.offersFor(G); const offs = PP.mgr.offersFor(G); if (offs.length && G.jobs[S.year] === undefined) PP.mgr.answer(G, -1);
  check(PP.mgr.whyNotRetire(G) === '', 'between seasons he can retire');
  PP.playSeason(G);
  check(PP.mgr.whyNotRetire(G) !== '' && throws(() => PP.mgr.retire(G, 'Mid Season', 40)), 'once the season has started he can not retire until it is over');
  years.push(S.year); next(G);
}
// retire him: off-season before 1930
const oldId = PP.mgr.you(G).id, oldTeam = PP.mgr.you(G).team, retYear = last(G).year, oldRep = PP.mgr.you(G).rep, oldSeasons = PP.mgr.you(G).car.length;
const beforeList = G.mg.list.length;
check(throws(() => PP.mgr.retire(G, '', 40)), 'a new manager needs a name');
PP.mgr.retire(G, ' Bea   Newcomer ', 5);
const bea = PP.mgr.you(G), ace1 = G.mg.list[oldId];
check(bea.id === beforeList && bea.name === 'Bea Newcomer' && last(G).year - bea.born === 18, 'the new manager has his name and age (5 became 18)');
check(bea.rep === 10 && PP.mgr.levelOf(bea.rep) === 'Fish' && bea.team < 0 && bea.car.length === 0 && bea.mine && bea.you && bea.ix === 1, 'he starts as a Fish with no job and no career');
check(!ace1.you && ace1.mine && ace1.out && ace1.gone === retYear - 1 && ace1.car.length === oldSeasons && ace1.rep === oldRep && ace1.team < 0, 'the old manager is retired, out of the game and keeps his career');
check(ace1.jobs[ace1.jobs.length - 1].how === 'retired' && G.mg.at[oldTeam] === -1 && !G.mg.pool.includes(oldId), 'his job ended as "retired", and he is not in the pool');
check(JSON.stringify(G.mine.map(e => [e.name, e.ret])) === JSON.stringify([['Ace Tester Jr', retYear], ['Bea Newcomer', undefined]]), 'the save list has both managers and the retirement year');
{
  const offs = PP.mgr.offersFor(G);
  check(offs.length >= 3 && throws(() => PP.mgr.answer(G, -1)), 'the new manager has no job: at least three offers, and he can not decline them all (' + offs.length + ')');
}
const svA = PP.saveGame(G);   // right after retiring, before any answer
same(load(svA), G, 'save right after retiring');
check(JSON.stringify(PP.mgr.offersFor(load(svA))) === JSON.stringify(PP.mgr.offersFor(G)), 'the reloaded game offers the new manager the same jobs');
{ const offs = PP.mgr.offersFor(G); PP.mgr.answer(G, offs[0].team); }
const svB = PP.saveGame(G);   // after answering
same(load(svB), G, 'save after the new manager answered');
years.push(season(G));
{
  const S = G.seasons[G.seasons.length - 1];
  check(G.mg.at[oldTeam] >= 0 && G.mg.at[oldTeam] !== oldId && S.mgr[oldTeam] !== oldId, 'his old team hired a new manager in the carousel');
  check(G.mg.list[S.mgr[G.my]].id === bea.id && bea.team === G.my, 'the new manager sits at the team he chose');
  const wasAce = G.seasons.filter(Q => Q.mgr && Q.mgr[oldTeam] === oldId).length;
  check(wasAce >= 1, 'the team history still names him for the seasons he managed (' + wasAce + ')');
}
next(G);
for (let k = 0; k < 9; k++) { years.push(season(G)); next(G); }
// a second retirement, with the first still in the records
const bea2 = PP.mgr.you(G); PP.mgr.rename(G, 'Bea Newcomer II');
const retYear2 = last(G).year;
{ const offs = PP.mgr.offersFor(G); if (offs.length && G.jobs[retYear2] === undefined) PP.mgr.answer(G, -1); }
PP.mgr.retire(G, 'Cy Third', 70);
const cy = PP.mgr.you(G);
check(cy.ix === 2 && cy.name === 'Cy Third' && last(G).year - cy.born === 70 && G.mg.list[bea2.id].out && G.mg.list[bea2.id].name === 'Bea Newcomer II' && G.mg.list.filter(m => m.mine).length === 3, 'a second retirement: three of your managers in the records');
{ const offs = PP.mgr.offersFor(G); PP.mgr.answer(G, offs[0].team); }
G.autoDecline = true;   // from now on offers don't stop a manager with a job
for (let k = 0; k < 8; k++) { const S = last(G), w = PP.mgr.waiting(G), you = PP.mgr.you(G); if (G.jobs[S.year] === undefined) { if (you.team >= 0) check(w.length === 0, S.year + ': with the switch on, a manager with a job has no offer waiting'); else check(w.length >= 3, S.year + ': with no job offers always wait'); } const offs = PP.mgr.offersFor(G); if (you.team < 0) PP.mgr.answer(G, offs[0].team); years.push(season(G, { decline: false })); next(G); }
const svEnd = PP.saveGame(G);
check(svEnd.autoDecline === true && svEnd.mine.length === 3 && svEnd.mine[0].ret === retYear && svEnd.mine[1].ret === retYear2, 'the save holds the names, ages, retirement years and the switch');
same(load(svEnd), G, 'save made much later');

/* ---------- the records and the screens ---------- */
{
  const S = last(G), Lm = G.mg.list;
  const board = (o) => U.board(G, o, 'mix'), cnt = h => (h.match(/data-mgr="/g) || []).length;
  const hm = board({ mine: true });
  check(['Ace Tester Jr', 'Bea Newcomer II', 'Cy Third'].every(n => hm.includes(n)) && hm.includes('★'), 'the leaderboard\'s "mine" filter lists all three, current and retired, marked ★');
  check(cnt(hm) === 3, 'the "mine" filter lists only yours (' + cnt(hm) + ')');
  check(board({ active: false, limit: 1e6 }).includes('Ace Tester Jr') && board({ active: true, limit: 1e6 }).includes('Cy Third') && !board({ active: true, limit: 1e6 }).includes('Ace Tester Jr'), 'retired managers show when "active only" is off, current ones always do');
  const pg = U.page(G, oldId, 'mix');
  check(pg.includes('YOURS · RETIRED') && pg.includes('Retired by you') && pg.includes('You retired him') && pg.includes('Season by season'), 'the retired manager\'s page shows his career and how it ended');
  check(pg.includes('age ' + (retYear - Lm[oldId].born) + ' when he retired'), 'his age is fixed at retirement (' + (retYear - Lm[oldId].born) + ')');
  check(U.teamManagers(G, oldTeam).includes('Ace Tester Jr') && PP.history.team(G, oldTeam, 'mix').includes('Ace Tester Jr'), 'the team history names him for the seasons he managed');
  const car = U.career(G, 'mix');
  check(car.includes('Your managers') && car.includes('Cy Third') && car.includes('autodecl') && car.includes('data-act="rename"'), 'your career page lists your managers, the switch and Rename');
  check(U.page(G, cy.id, 'mix').includes('data-act="retire"'), 'the page of your current manager has Retire');
  check(!Lm.some(m => m.out && m.you), 'no retired manager is still "you"');
  // he never comes back: nobody retired by you is hired by any later season
  for (const m of Lm.filter(m => m.mine && m.out)) check(!G.seasons.some(Q => Q.year >= m.gone + 1 && Q.mgr && Object.values(Q.mgr).includes(m.id)), m.name + ' never comes back');
}

/* ---------- decline offers automatically: the same game as declining by hand ---------- */
{
  const mk = auto => { const T = PP.newGame(D, 31337); T.my = T.seasons[0].tiers[7][2].seat[0]; PP.mgr.setMine(T, 'Auto', 45); T.autoDecline = auto; return T; };
  const A = mk(true), B = mk(false); let stopped = 0, jobl = 0;
  for (let k = 0; k < 28; k++) {
    if (k === 10) { PP.mgr.retire(A, 'Zed', 40); PP.mgr.retire(B, 'Zed', 40); }   // a new manager has no job: even with the switch on he must choose
    const you = PP.mgr.you(A), w = PP.mgr.waiting(A);
    if (you && you.team < 0 && you.wait === undefined) { jobl++; check(w.length >= 3, 'switch on, no job: offers wait'); }
    else if (you && w.length) stopped++;
    // by hand in B: the same: take the first offer with no job, decline when he has one
    const yb = PP.mgr.you(B), ob = PP.mgr.offersFor(B);
    if (ob.length && B.jobs[last(B).year] === undefined) PP.mgr.answer(B, yb.team < 0 && yb.wait === undefined ? ob[0].team : -1);
    const oa = PP.mgr.offersFor(A);
    if (you && you.team < 0 && you.wait === undefined && oa.length) PP.mgr.answer(A, oa[0].team);
    PP.playSeason(A); PP.playSeason(B); PP.advance(A); PP.advance(B);
  }
  check(stopped === 0 && jobl >= 1, 'switch on: no stop while he has a job (' + stopped + '), a stop when he has none (' + jobl + ')');
  check(PP.gameHash(A) === PP.gameHash(B) && A.my === B.my && summary(A) === summary(B).replace(/"/g, '"'), 'declining automatically plays the same game as declining by hand');
  const sv = PP.saveGame(A); check(sv.autoDecline === true && load(sv).autoDecline === true, 'the switch is saved and loads back');
  check(!('autoDecline' in PP.saveGame(B)), 'with the switch off it is not in the save');
  console.log('automatic decline: ' + jobl + ' seasons with no job still stopped for a choice');
}

console.log('years played ' + years.length + ', managers ' + G.mg.list.length + ', yours ' + G.mg.list.filter(m => m.mine).map(m => m.name + ' ' + m.first + '-' + (m.out ? m.gone : 'now')).join(', '));
console.log(passes + ' passed, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
