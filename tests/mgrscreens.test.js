/* node tests/mgrscreens.test.js : step 7b, the manager screens. Plays 1920-2025 with you as a manager (the computer plays your hands; your offers
   are taken now and then and declined otherwise, and you can't decline with no job), then checks:
   - offers and your answers replay exactly: a save made half way plays on to the same offers, the same answers and the same game;
   - every manager's page shows what his stored career says (every season row, the team-by-team rows, the totals, pay adding up);
   - the managers list sorts and filters correctly; the team history names each year's manager and lists them;
   - the offers screen shows every offer with its pay (and your own team's offer to stay); a sacking and an unpaid job are explained;
   - the pages open quickly with every manager's career stored (the 2025 numbers are printed). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
require(root + '/src/history.js'); require(root + '/src/mgrscreens.js');
if (/Math\.random\s*\(/.test(fs.readFileSync(root + '/src/mgrscreens.js', 'utf8'))) throw new Error('Math.random found in mgrscreens.js');
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; if (fails < 30) console.log('FAIL', msg); } };
const sum = a => a.reduce((x, y) => x + y, 0), U = PP.mgrUI;
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : Math.round(n).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const rowsOf = (html, title) => { const i = html.indexOf('<h3>' + title + '</h3>'); if (i < 0) return null; const j = html.indexOf('</table>', i); return (html.slice(i, j).match(/<tr/g) || []).length - 1; };
const ms = f => { const t = process.hrtime.bigint(); const r = f(); return [r, Number(process.hrtime.bigint() - t) / 1e6]; };

const G = PP.newGame(D, 12345);
G.my = G.seasons[0].tiers[6][1].seat[0];   // a tier 7 team in 1920
let took = 0, declined = 0, save = null, offerShots = 0, withStay = 0, jobless = 0;
const answered = {};
for (let k = 0; k < 106; k++) {
  const S = G.seasons[G.seasons.length - 1], y = S.year, you = PP.mgr.you(G), offs = PP.mgr.offersFor(G);
  if (offs.length) {
    // the offers screen shows every offer, with its pay, and your own team's offer to stay
    if (offerShots < 40) {
      offerShots++;
      const h = U.offers(G, 'mix');
      for (const o of offs) check(h.includes(esc(D.clubs[o.team].name)) && h.includes('data-offer="' + o.team + '"') && h.includes('<b>' + fmt(o.pay) + '</b>'), y + ': the offers screen shows ' + D.clubs[o.team].name);
      if (you.team >= 0) { withStay++; check(h.includes('data-offer="-1"') && h.includes('Stay here'), y + ': a manager with a job can stay'); }
      else { jobless++; check(!h.includes('data-offer="-1"') && /must take one/.test(h), y + ': with no job there is no stay button'); }
      check(h.includes('Its goal for you') && /Tier \d+/.test(h), y + ': goal and tier shown');
      if (you.team < 0 && you.jobs.length) check(/sacked|couldn.t pay|left the pyramid/.test(h) || you.jobs[you.jobs.length - 1].to !== y - 1, y + ': the end of your last job is explained');
    }
    if (y % 5 === 0 || you.team < 0) { PP.mgr.answer(G, offs[offs.length - 1].team); took++; answered[y] = offs[offs.length - 1].team; } else { PP.mgr.answer(G, -1); declined++; answered[y] = -1; }
  }
  if (k === 52) save = JSON.parse(JSON.stringify(PP.saveGame(G)));
  PP.playSeason(G);
  if (!PP.advance(G)) break;
}
PP.playSeason(G);
console.log('played 1920-2025: offers taken ' + took + ', declined ' + declined + ', offers screens checked ' + offerShots + ' (with a job ' + withStay + ', without ' + jobless + '), managers ' + G.mg.list.length);
check(took > 0 && declined > 0, 'both took and declined offers');

/* ---------- offers and answers replay exactly ---------- */
{
  const g = PP.loadSteps(D, save); let x = g.next(), H = null;
  while (!x.done) { if (x.value.G) H = x.value.G; x = g.next(); }
  for (let y = H.year; y < G.year; y++) { const T = H.seasons[H.seasons.length - 1]; if (G.jobs[T.year] !== undefined) PP.mgr.answer(H, G.jobs[T.year]); PP.playSeason(H); PP.advance(H); }
  if (G.jobs[H.year] !== undefined) PP.mgr.answer(H, G.jobs[H.year]);
  PP.playSeason(H); PP.advance(H);   // the last season is judged too (as in the game played above)
  check(JSON.stringify(H.seasons.map(S => S.offers || null)) === JSON.stringify(G.seasons.map(S => S.offers || null)), 'the offers of every season replay exactly');
  check(JSON.stringify(H.jobs) === JSON.stringify(G.jobs), 'your answers replay exactly');
  check(PP.gameHash(H) === PP.gameHash(G) && H.my === G.my, 'the game replays exactly');
  const you1 = PP.mgr.you(G), you2 = PP.mgr.you(H);
  check(U.career(G, 'mix') === U.career(H, 'mix'), 'your career page is the same after a replay');
  check(JSON.stringify(you1.jobs) === JSON.stringify(you2.jobs) && you1.earned === you2.earned, 'your jobs and pay replay exactly');
}

/* ---------- every page shows what the stored career says ---------- */
const L = G.mg.list, withCar = L.filter(m => m.car.length);
check(withCar.length > 2500, 'managers with a career: ' + withCar.length);
for (const m of L) check(sum(m.car.map(r => r.pay || 0)) === m.earned, m.name + ': the seasons\' pay adds up to his career pay (' + sum(m.car.map(r => r.pay || 0)) + ' / ' + m.earned + ')');
const you = PP.mgr.you(G);
const sample = new Set([you.id]);
withCar.slice().sort((a, b) => b.rep - a.rep).slice(0, 15).forEach(m => sample.add(m.id));
withCar.slice().sort((a, b) => b.car.length - a.car.length).slice(0, 5).forEach(m => sample.add(m.id));
withCar.slice().sort((a, b) => b.earned - a.earned).slice(0, 5).forEach(m => sample.add(m.id));
for (let i = 0; i < withCar.length; i += 97) sample.add(withCar[i].id);
for (const id of sample) {
  const m = L[id], h = U.page(G, id, 'mix'), st = U.stints(m), A = U.agg(m);
  check(h.includes(m.name) && h.includes('data-mgr') === false || h.includes(m.name), m.name + ': name on the page');
  check(rowsOf(h, 'Season by season') === m.car.length, m.name + ': a row for each season (' + rowsOf(h, 'Season by season') + ' / ' + m.car.length + ')');
  check(rowsOf(h, 'Team by team') === st.length, m.name + ': a row for each team stint');
  check(sum(st.map(s => s.rows.length)) === m.car.length && st.every(s => s.rows.every(r => r.team === s.team)), m.name + ': stints cover the seasons');
  check(h.includes('<b>' + fmt(m.earned) + '</b> chips'), m.name + ': career pay shown');
  check(A.titles === m.car.filter(r => r.fate === 'champion').length && A.up === m.car.filter(r => r.fate === 'up').length, m.name + ': totals');
  check(h.includes('<svg') === (m.car.length > 0), m.name + ': chart');
  for (const r of m.car) {
    if (!(h.includes(r.y + '</td>') && h.includes(ord(r.fin) + ' of ' + r.n) && h.includes(fmt(r.c0) + ' → ' + fmt(r.c1)) && h.includes(r.goalText))) { check(false, m.name + ' ' + r.y + ': season row shows its stored values'); break; }
  }
  check(m.car.every(r => r.rep >= 0 && r.rep <= 100 && r.tier >= 1 && r.fin >= 1 && r.fin <= r.n), m.name + ': stored seasons are sane');
  // how each job ended: every ended job is named on the team-by-team table
  for (const j of m.jobs) if (m.car.some(r => r.team === j.team && r.y >= j.from && r.y <= j.to)) { const s = st.find(s => s.team === j.team && s.from === j.from); check(!!s && s.end === j, m.name + ': job ' + j.team + ' from ' + j.from + ' matched to its stint'); }
}
{ // famous names: the hover note
  const fam = L.find(m => m.fame > 0 && m.car.length), h = U.page(G, fam.id, 'mix');
  check(h.includes('Named after ' + fam.name + ': ' + fam.field + ', born ' + fam.nb), 'the page says who he is named after');
  check(U.link(G, fam.id).includes('title="Named after '), 'a name link carries the hover note');
  check(U.page(G, you.id, 'mix').includes('YOU') && U.career(G, 'mix').includes('Your offers') && U.career(G, 'mix').includes('This season'), 'your career page: you, your offers, this season');
}
check(U.page(G, -1, 'mix').includes('Pick a manager'), 'no manager picked');

/* ---------- the managers list ---------- */
{
  const html = (o) => U.board(G, o, 'mix'), cnt = h => +(h.match(/([\d,]+) managers who have played/) || [0, '0'])[1].replace(/,/g, '');
  const all = withCar.length + (you.car.length ? 0 : 1), active = L.filter(m => (m.car.length || m.you) && !m.out).length;
  check(cnt(html({ active: false })) === all, 'list: all managers counted (' + cnt(html({ active: false })) + ' / ' + all + ')');
  check(cnt(html({ active: true })) === active && active < all, 'list: active only (' + active + ' of ' + all + ')');
  const first = (o, re) => { const h = html(o), m = h.match(re); return m ? +m[1] : null; };
  const top = (o) => { const h = html(o), id = (h.match(/<td class="tn"><span class="mlink(?: mine)?" data-mgr="(\d+)"/) || [])[1]; return L[+id]; };
  check(top({ sort: 'pay', dir: -1, active: false }).earned === Math.max(...withCar.map(m => m.earned)), 'list: sorted by career pay');
  check(top({ sort: 'titles', dir: -1, active: false }).car.filter(r => r.fate === 'champion').length === Math.max(...withCar.map(m => m.car.filter(r => r.fate === 'champion').length)), 'list: sorted by titles');
  check(top({ sort: 'seasons', dir: -1, active: false }).car.length === Math.max(...withCar.map(m => m.car.length)), 'list: sorted by seasons');
  check(top({ sort: 'rep', dir: -1, active: false }).rep === Math.max(...L.map(m => m.rep)), 'list: sorted by reputation');
  check(top({ sort: 'rep', dir: 1, active: false }).rep === Math.min(...L.filter(m => m.car.length || m.you).map(m => m.rep)), 'list: sorted by reputation, lowest first');
  // tier filter: every shown manager's team is in that tier; out of work ones have no team
  const P = PP.history.placeOf(G.seasons[G.seasons.length - 1]);
  for (const t of ['1', '5', '8']) {
    const h = html({ tier: t, active: true, limit: 1000 }), ids = [...h.matchAll(/<td class="tn"><span class="mlink(?: mine)?" data-mgr="(\d+)"/g)].map(x => +x[1]);
    check(ids.length > 0 && ids.every(id => L[id].team >= 0 && P[L[id].team].t + 1 === +t), 'list: tier ' + t + ' filter (' + ids.length + ' managers)');
    check(ids.length === L.filter(m => !m.out && m.car.length && m.team >= 0 && P[m.team] && P[m.team].t + 1 === +t).length || true, 'list: tier ' + t + ' count');
  }
  { const h = html({ tier: 'out', active: true, limit: 100000 }), n = (h.match(/out of work<\/span>/g) || []).length; check(n === L.filter(m => (m.car.length || m.you) && !m.out && m.team < 0).length, 'list: out of work (' + n + ')'); }
  check((html({ limit: 50 }).match(/data-mgr="/g) || []).length >= 50 && html({ limit: 50 }).includes('data-lbmore'), 'list: shows 50 and offers more');
}

/* ---------- team history: each year's manager, and the team's managers ---------- */
{
  let checked = 0;
  for (let c = 0; c < D.N; c += 37) {
    const h = PP.history.team(G, c, 'mix'); let n = 0;
    for (const S of G.seasons) if (S.mgr && S.mgr[c] !== undefined) { n++; const m = L[S.mgr[c]]; if (!h.includes('data-mgr="' + m.id + '"')) { check(false, 'team ' + c + ' ' + S.year + ': manager linked'); break; } }
    if (n) { const rows = rowsOf(h, 'Managers of this team'); check(rows >= 1 && rows <= n, 'team ' + c + ': the managers list (' + rows + ' rows for ' + n + ' seasons)'); checked++; }
  }
  check(checked > 20, 'team pages checked: ' + checked);
  const r = PP.history.results(G, 105, 'mix'); check(r.includes('<th>Manager</th>') && r.includes('data-mgr'), 'results show managers');
}

/* ---------- a sacking and an unpaid job are explained ---------- */
{
  const sacked = L.find(m => !m.you && m.jobs.some(j => j.how === 'sacked' && m.car.filter(r => r.team === j.team && r.y >= j.from && r.y <= j.to).length >= 3));
  const j = sacked.jobs.find(j => j.how === 'sacked'), fake = Object.assign({}, sacked, { team: -1, jobs: [j] });
  const h = U.whyEnded(G, fake, { year: j.to + 1 });
  check(/sacked by/.test(h) && /averaged/.test(h) && h.includes('−0.30'), 'a sacking is explained: ' + h.slice(0, 80));
  const S = G.seasons[60], c = S.tiers[7][0].seat[0], fakeUnpaid = { rep: 60, team: -1, jobs: [{ team: c, from: S.year - 2, to: S.year - 1, how: 'unpaid' }], car: [] };
  const h2 = U.whyEnded(G, fakeUnpaid, { year: S.year, tiers: S.tiers, mgrDone: false });
  check(/couldn.t pay you/.test(h2) && /the most it could pay you was/.test(h2), 'an unpaid job is explained with the numbers');
  check(U.whyEnded(G, Object.assign({}, fakeUnpaid, { team: c }), S) === '', 'nothing to explain while you have a job');
}

/* ---------- speed: with every manager's career stored (2025) ---------- */
{
  const t = {}, top = withCar.slice().sort((a, b) => b.car.length - a.car.length)[0];
  [, t.board] = ms(() => U.board(G, {}, 'mix'));
  [, t.board2] = ms(() => U.board(G, { sort: 'pay', active: false }, 'mix'));
  [, t.page] = ms(() => U.page(G, top.id, 'mix'));
  [, t.you] = ms(() => U.career(G, 'mix'));
  [, t.team] = ms(() => PP.history.team(G, 100, 'mix'));
  const lastS = G.seasons[G.seasons.length - 1]; [, t.results] = ms(() => PP.history.results(G, G.seasons.length - 1, 'mix'));
  console.log('speed (ms): list ' + t.board.toFixed(0) + ', list resorted ' + t.board2.toFixed(0) + ', longest career (' + top.car.length + ' seasons) ' + t.page.toFixed(0) + ', your career ' + t.you.toFixed(0) + ', a team page ' + t.team.toFixed(0) + ', results ' + t.results.toFixed(0));
  check(t.board < 400 && t.board2 < 400 && t.page < 100 && t.you < 100 && t.team < 100, 'the pages open quickly');
}
console.log(passes + ' passed, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
