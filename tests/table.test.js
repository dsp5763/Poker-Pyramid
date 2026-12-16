/* node tests/table.test.js : step 6, your table. A person plays his team's tables (a scripted player: every kind of decision and every
   shortcut), the game is saved part-way through a session and at season ends, and loading replays it exactly. Chips are never created or
   lost: a season's play keeps the total, and the off-season adds exactly the income paid. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; console.log('FAIL', msg); } };
const sum = a => a.reduce((x, y) => x + y, 0);

/** a scripted person: decisions from a seeded stream, now and then a shortcut */
function person(seed) {
  const u = PP.rngFor(seed, 'person'), styles = PP.holdem.COMMON;
  let n = 0;
  return need => {
    n++; const r = u();
    if (n % 97 === 0) return { auto: 'hand', as: '' };
    if (n % 251 === 0) return { auto: 'hand', as: styles[n % styles.length] };
    if (r < 0.25) return { a: need.canCheck ? 'check' : 'fold' };
    if (r < 0.65) return { a: need.canCheck ? 'check' : 'call' };
    if (r < 0.9 && need.canRaise) return { a: 'raise', to: Math.min(need.maxTo, need.minTo + Math.floor(u() * need.bb * 4)) };
    if (r < 0.95) return { a: 'allin' };
    return { a: 'call' };
  };
}
/** play the current season with the person; stopAt: save after this many of his decisions (returns the save then) */
function playOwn(G, decide, opts = {}) {
  const g = PP.seasonSteps(G); let x = g.next(), asks = 0, kinds = {};
  while (!x.done) {
    let back;
    if (x.value.need) {
      kinds[x.value.label.kind] = 1;
      if (opts.stopAt && asks === opts.stopAt) return { save: PP.saveGame(G, true), asks, kinds };
      back = opts.seasonAt && asks === opts.seasonAt ? { auto: 'season', as: 'Rock' } : opts.sessionAt && asks === opts.sessionAt ? { auto: 'session', as: '' } : decide(x.value.need);
      asks++;
    }
    x = g.next(back);
  }
  return { asks, kinds };
}
function load(sv) {
  const g = PP.loadSteps(D, sv); let x = g.next(), G = null, need = null;
  while (!x.done) { if (x.value.G) G = x.value.G; if (x.value.need) { need = x.value; break; } x = g.next(); }
  return { G: G || x.value, need, g };
}
const total = G => sum(G.chips);

// a team in tier 3 in 1920 (two tables, the heads-up below), and one far down (8-hand tables)
const G0 = PP.newGame(D, 777), S0 = G0.seasons[0];
const myTop = S0.tiers[2][0].seat[3], myLow = S0.tiers[7][0].seat[0];
for (const [my, label] of [[myTop, 'tier 3 team'], [myLow, 'tier 8 team']]) {
  const G = PP.newGame(D, 777); G.my = my;
  const decide = person(my);
  let asks = 0;
  for (let s = 0; s < 4; s++) {
    const before = total(G);
    const r = playOwn(G, decide, s === 1 ? { sessionAt: 5 } : s === 2 ? { seasonAt: 3 } : {});
    asks += r.asks;
    const pay = sum(Object.values(G.seasons[G.seasons.length - 1].pay));   // step 7a: managers are paid at the season's start
    check(total(G) === before - pay, label + ' ' + G.year + ': a season keeps every chip, less the managers\' pay (' + before + ' - ' + pay + ' -> ' + total(G) + ')');
    const y = G.year;
    PP.advance(G);
    const paid = sum(D.clubs.map((c, i) => G.inP[i] ? D.score(i, G.year) : 0));
    check(total(G) === before - pay + paid, label + ' ' + y + '->' + G.year + ': the off-season adds exactly the income paid');
  }
  check(asks > 10, label + ': the person was asked ' + asks + ' decisions over 4 seasons');
  check(G.seasons.some(S => S.mine && S.mine.some(m => m.record && m.record.length)), label + ': his hands were recorded for the replay');
  // save at a season's start, load: the same game
  const sv = JSON.parse(JSON.stringify(PP.saveGame(G)));
  const L = load(sv);
  check(PP.gameHash(L.G) === PP.gameHash(G) && L.G.chips.join() === G.chips.join(), label + ': loading a save replays the game exactly');
  // play on: the loaded game and the original play the same season the same way
  const d1 = person(99), d2 = person(99);
  playOwn(G, d1); playOwn(L.G, d2);
  check(PP.gameHash(L.G) === PP.gameHash(G), label + ': and plays on exactly as the original');
  // save in the middle of a session, load: back at the same decision, then the same season
  PP.advance(G);
  const mid = playOwn(G, person(5), { stopAt: 7 });
  if (mid.save) {
    const L2 = load(JSON.parse(JSON.stringify(mid.save)));
    check(!!L2.need, label + ': a save made at the table loads back at the table');
    // finish both from the same decision with the same player
    const p1 = person(6), p2 = person(6);
    const finish = (g, first, decide) => { let x = first; while (!x.done) { x = g.next(x.value.need ? decide(x.value.need) : undefined); } };
    // a second, separate load of the same save, finished by the same player
    const L3 = load(JSON.parse(JSON.stringify(mid.save)));
    finish(L2.g, { done: false, value: L2.need }, p1); finish(L3.g, { done: false, value: L3.need }, p2);
    check(PP.gameHash(L2.G) === PP.gameHash(L3.G) && L2.G.chips.join() === L3.G.chips.join(), label + ': a mid-session save finishes the same way every time');
  } else check(true, label + ': (no decision in this season to save at)');
}
// a team's whole season handed to the computer gives the same result as the computer-only game
{
  // (step 7a: you are a manager now, so both games have you; one hands the whole season to the computer at your first decision)
  const A = PP.newGame(D, 4242), B = PP.newGame(D, 4242); A.my = myTop; B.my = myTop;
  playOwn(A, () => ({ auto: 'season', as: '' })); PP.playSeason(B);
  check(PP.gameHash(A) === PP.gameHash(B), 'a season the computer plays for you matches the computer-only game');
}
console.log(passes + ' passed, ' + fails + ' failed');
process.exit(fails ? 1 : 0);
