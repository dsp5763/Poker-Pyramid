/* node tests/flavour.test.js : step 11, team flavour. Rivalries (each team at most 6, the 2 strongest major, same-town teams among them) and
   the fun facts at your table: about 1 hand in 10, at most one a hand, only about a team you are playing against at that hand, never the
   same fact twice, none on hands the computer plays for you; the facts change nothing (the game plays exactly as with them switched off);
   and a reloaded save, made at a season's start or in the middle of a session, shows the same facts on the same hands. About 30 s. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; console.log('FAIL', msg); } };
const FL = PP.flavour;

function person(seed) {
  const u = PP.rngFor(seed, 'person'); let n = 0;
  return need => {
    n++; const r = u();
    if (n % 140 === 0) return { auto: 'session', as: '' };
    if (r < 0.3) return { a: need.canCheck ? 'check' : 'fold' };
    if (r < 0.8) return { a: need.canCheck ? 'check' : 'call' };
    if (r < 0.95 && need.canRaise) return { a: 'raise', to: need.minTo };
    return { a: 'call' };
  };
}
/** the hand in progress, as the table screen hands it to the facts */
const partial = v => ({ hn: v.need.hn, table: v.need.table, ft: !!(v.live && v.live.final), cpu: false, seats: v.need.seats });
function playOwn(G, decide, opts = {}) {
  const g = PP.seasonSteps(G); let x = g.next(), asks = 0;
  while (!x.done) {
    let back;
    if (x.value.need) {
      if (opts.ui) FL.factFor(G, G.seasons[G.seasons.length - 1], x.value.ses, partial(x.value));   // as the table screen does, live
      if (opts.stopAt && asks === opts.stopAt) return { save: PP.saveGame(G, true), g, x };
      back = decide(x.value.need); asks++;
    }
    x = g.next(back);
  }
  return { asks };
}
function load(sv) {
  const g = PP.loadSteps(D, sv); let x = g.next(), G = null, need = null;
  while (!x.done) { if (x.value.G) G = x.value.G; if (x.value.need) { need = x.value; break; } x = g.next(); }
  return { G: G || x.value, need, g };
}
/** every fact of the game: 'year|session|hand: text' */
const factsOf = G => G.seasons.flatMap(S => (S.mine || []).flatMap(s => Object.entries(s.fx ? s.fx.by : {}).filter(e => e[1]).map(([hn, f]) => S.year + '|' + s.key + '|' + hn + ': ' + f.key + ' ' + f.text)));

const SEED = 777, G0 = PP.newGame(D, SEED), my = G0.seasons[0].tiers[2][0].seat[3];
function game(flavour) {
  const keep = PP.flavour; if (!flavour) PP.flavour = undefined;
  const G = PP.newGame(D, SEED); G.my = my;
  while (G.year < 1950) { PP.playSeason(G); PP.advance(G); }
  const p = person(11);
  for (let s = 0; s < 4; s++) { playOwn(G, p, { ui: flavour }); PP.advance(G); }
  PP.flavour = keep;
  return G;
}
const A = game(true), B = game(false);

// 1. nothing changes how the game plays
check(PP.gameHash(A) === PP.gameHash(B) && A.chips.join() === B.chips.join(), 'the game plays exactly the same with and without the fun facts and rivalries');

// 2. the facts at your table
{
  let hands = 0, own = 0, told = 0; const keys = new Set(); let dup = 0, wrongTeam = 0, onCpu = 0, perHand = 0; const kinds = {};
  for (const S of A.seasons) for (const s of S.mine || []) for (const r of s.record || []) {
    hands++; if (!r.cpu) own++;
    const f = s.fx && s.fx.by[r.hn];
    if (!f) continue;
    told++; if (r.cpu) onCpu++;
    if (keys.has(f.key)) dup++; keys.add(f.key);
    if (f.team === A.my || !r.seats.some(q => q.id === f.team)) wrongTeam++;
    kinds[f.key.split(':')[0]] = (kinds[f.key.split(':')[0]] || 0) + 1;
    if (Object.values(s.fx.by).filter(x => x && x.hn === r.hn).length > 1) perHand++;
  }
  console.log('  ' + hands + ' hands at your table (' + own + ' played yourself), ' + told + ' facts (1 in ' + (own / Math.max(1, told)).toFixed(1) + '); kinds: ' + JSON.stringify(kinds));
  check(hands > 100, 'hands were recorded at your table (' + hands + ')');
  check(told >= own / 18 && told <= own / 6, 'about 1 hand in 10 gets a fact (' + told + ' in ' + own + ')');
  check(dup === 0, 'never the same fact twice');
  check(wrongTeam === 0, 'every fact is about a team you are playing against at that hand');
  check(onCpu === 0, 'no facts on hands the computer plays for you');
  check(perHand === 0, 'at most one fact a hand');
  let close = 0; for (const S of A.seasons) { let last = -1e9, k = 0; for (const s of S.mine || []) for (const r of s.record || []) { if (s.fx.by[r.hn]) { if (k - last < FL.CFG.gap) close++; last = k; } k++; } }
  check(close === 0, 'never a stream: at least ' + FL.CFG.gap + ' of your hands between two facts');
  // the line under the table keeps the latest fact until the next one
  const S = A.seasons.find(S => (S.mine || []).some(s => s.fx && Object.values(s.fx.by).some(Boolean)));
  const s = S.mine.find(s => s.fx && Object.values(s.fx.by).some(Boolean)), f = Object.values(s.fx.by).find(Boolean);
  const after = s.record.find(r => r.hn > f.hn && !s.fx.by[r.hn]);
  if (after) check(FL.lineFor(A, S, s, after) === f || FL.lineFor(A, S, s, after).hn > f.hn, 'the line keeps the latest fact until the next one');
}

// 3. a reload shows the same facts on the same hands (a save at a season's start)
{
  const L = load(JSON.parse(JSON.stringify(PP.saveGame(A))));
  if (process.env.DBG) console.log(factsOf(A).join('\n') + '\n---\n' + factsOf(L.G).join('\n'), A.seasons.map(S => (S.mine || []).length).join(''), L.G.seasons.map(S => (S.mine || []).length).join(''));
  check(factsOf(L.G).join('\n') === factsOf(A).join('\n') && factsOf(A).length > 0, 'loading a save shows the same facts on the same hands (' + factsOf(A).length + ')');
}
// ... and a save in the middle of a session: the live facts (worked out hand by hand, as the screen does) match the reloaded game's
{
  const G = PP.newGame(D, SEED); G.my = my;
  while (G.year < 1952) { PP.playSeason(G); PP.advance(G); }
  const r = playOwn(G, person(3), { ui: true, stopAt: 12 });
  check(!!r.save, 'saved in the middle of a session');
  if (r.save) {
    const p1 = person(4), p2 = person(4);
    let x = r.x; while (!x.done) { if (x.value.need) FL.factFor(G, G.seasons[G.seasons.length - 1], x.value.ses, partial(x.value)); x = r.g.next(x.value.need ? p1(x.value.need) : undefined); }
    const L = load(JSON.parse(JSON.stringify(r.save)));
    let y = { done: false, value: L.need }; while (!y.done) y = L.g.next(y.value.need ? p2(y.value.need) : undefined);
    check(PP.gameHash(L.G) === PP.gameHash(G), 'the reloaded season plays the same');
    check(factsOf(L.G).join('\n') === factsOf(G).join('\n'), 'and shows the same facts on the same hands (' + factsOf(G).length + ')');
  }
}

// 4. rivalries
{
  const N = D.N, cnt = new Array(N).fill(0), maj = new Array(N).fill(0); let town = 0;
  for (const [k, v] of A.rv.riv) { const a = Math.floor(k / N), b = k % N; cnt[a]++; cnt[b]++; if (v === 2) { maj[a]++; maj[b]++; } if (FL.km(D, a, b) < FL.CFG.rv.cityKm) town++; }
  console.log('  ' + A.rv.riv.size + ' rivalries in ' + A.year + ', ' + [...A.rv.riv.values()].filter(v => v === 2).length + ' major, ' + town + ' in the same town');
  check(A.rv.riv.size > 300, 'rivalries have grown (' + A.rv.riv.size + ')');
  check(Math.max(...cnt) <= FL.CFG.rv.cap, 'no team has more than ' + FL.CFG.rv.cap + ' rivals');
  check(town > 0, 'teams from the same town are among the rivals');
  const c = cnt.indexOf(Math.max(...cnt)), list = FL.rivalsOf(A, c);
  check(list.length === cnt[c] && list.every(r => FL.rivalsOf(A, r.c).some(q => q.c === c)), 'a rivalry shows on both teams\' pages');
  check(list.every(r => r.met >= 0) && list.some(r => r.met > 0), 'the seasons at the same table are counted');
  const html = PP.history.team(A, c, 'mix');
  check(/<h3>Rivals<\/h3>/.test(html) && html.includes(D.clubs[list[0].c].name), 'the team history page lists its rivals');
}
console.log(passes + ' passed, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
