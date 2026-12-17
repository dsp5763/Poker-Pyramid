/* node tests/strong.test.js : step 12, stronger top players (about 40 s).
   - the strong player's all-in plan and his big call after the flop read styles, never cards: changing the other teams' cards changes nothing
   - weak players' rules are unchanged: a table where every manager is under skill 45 plays exactly as with step 12 switched off
   - the plan is used, and a session replays exactly
   - the best managers (skill 70-90) go out later on average than with step 10's rules, and win more than the weakest
   - a save made before step 12 (version 4) is refused with a plain message
   - saves of step 12 games replaying exactly is checked by table.test.js and retire.test.js (save version 5) */
const path = require('path'), fs = require('fs'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
const H = PP.holdem, { rngFor } = PP.rng, I = H.internals, T = H.SETTINGS;
let pass = 0, fail = 0; const check = (ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL ' + msg); } };
const kOf = (style, sk) => Object.assign({}, H.STYLES[style], { name: style, sk });

// 1. no cards read: the same spot with different cards for everyone else gives the same answer
const spot = (holes, board) => {
  const seats = holes.map((h, i) => ({ id: 's' + i, chips: i === 0 ? 900 : 700, street: i === 1 ? 300 : 0, hole: h, k: kOf(['Shark', 'Maniac', 'Rock', 'Caller'][i], [0.9, 0.2, 0.5, 0.15][i]), x: { sL: 0.5 }, fold: false, all: false }));
  seats.forEach(q => { q.kn = q.k; });
  return { board: board || [], shown: board || [], seats, lastAgg: 1, lastAggPre: seats[1], btn: 3 };
};
const deal = (seed) => { const r = rngFor(seed, 'deal'), d = []; for (let i = 0; i < 52; i++) d.push(i); for (let i = 51; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = d[i]; d[i] = d[j]; d[j] = t; } return d; };
let same = 0, tried = 0, actions = new Set();
for (let t = 0; t < 40; t++) {
  const d = deal(t), mine = [d[0], d[1]], A = spot([mine, [d[2], d[3]], [d[4], d[5]], [d[6], d[7]]]), B = spot([mine, [d[8], d[9]], [d[10], d[11]], [d[12], d[13]]]);
  const v = { street: 0, toCall: 300, pot: 450, stack: 900, bb: 100, nOpp: 3, minTo: 600, maxTo: 900, cur: 300, mine: 0, pos: 0.3, raises: 1, agg: 1 };
  const a = I.tStrong(T, A.seats[0].k, v, A.seats[0], A, rngFor(5, 'x', t), 0.5, mine), b = I.tStrong(T, B.seats[0].k, v, B.seats[0], B, rngFor(5, 'x', t), 0.5, mine);
  tried++; if (JSON.stringify(a) === JSON.stringify(b)) same++; if (a) actions.add(a[0]);
}
check(same === tried, 'the all-in plan never depends on the other teams\' cards (' + same + ' of ' + tried + ')');
check(actions.has('allin') && actions.has('fold'), 'the all-in plan both goes all in and folds (' + [...actions].join(', ') + ')');
same = 0; tried = 0;
for (let t = 0; t < 30; t++) {
  const d = deal(100 + t), mine = [d[0], d[1]], board = [d[20], d[21], d[22]];
  const A = spot([mine, [d[2], d[3]]], board), B = spot([mine, [d[8], d[9]]], board);
  const v = { street: 1, toCall: 500, pot: 1100, stack: 900, bb: 100, nOpp: 1, minTo: 1000, maxTo: 900, cur: 500, mine: 0, pos: 1, raises: 1, agg: 1 };
  const a = I.tBigCall(T, A.seats[0].k, v, A.seats[0], A, rngFor(6, 'y', t), 0.5, mine, board), b = I.tBigCall(T, B.seats[0].k, v, B.seats[0], B, rngFor(6, 'y', t), 0.5, mine, board);
  tried++; if (JSON.stringify(a) === JSON.stringify(b)) same++;
}
check(same === tried, 'the big call after the flop never depends on the bettor\'s cards (' + same + ' of ' + tried + ')');

// 2. sessions: weak tables unchanged, replay exactly, the best go out later
const styles = Object.keys(H.STYLES);
const session = (t, skillOf, set) => { const r = rngFor(9, 'sess', t), seats = Array.from({ length: 10 }, (_, i) => ({ id: 's' + t + '-' + i, chips: 1000, style: styles[Math.floor(r() * styles.length)], mgr: 'm' + t + '-' + i, skill: skillOf(r, i) }));
  return { seats, res: H.playSession({ seed: 4000 + t, key: 'st' + t, seats, settings: Object.assign({ maxHands: 5000, blinds: [0.02, 0.04, 0.08, 0.15, 0.25], levelHands: 6 }, set || {}) }) }; };
let weakSame = 0; for (let t = 0; t < 40; t++) { const w = (r) => 10 + Math.floor(r() * 35); const a = session(t, w).res, b = session(t, w, { sgOn: 0, sgPost: 0, sgPick: 0 }).res; if (JSON.stringify(a.order) === JSON.stringify(b.order) && JSON.stringify(a.chips) === JSON.stringify(b.chips)) weakSame++; }
check(weakSame === 40, 'tables of managers under skill 45 play exactly as before step 12 (' + weakSame + ' of 40)');
const mix = (r) => 10 + Math.floor(r() * 81);
const r1 = session(3, mix).res, r2 = session(3, mix).res; check(JSON.stringify(r1) === JSON.stringify(r2), 'a session with step 12 replays exactly');
const measure = (set) => { const b = { top: [0, 0, 0], low: [0, 0, 0] }; for (let t = 0; t < 700; t++) { const { seats, res } = session(1000 + t, mix, set); res.order.forEach((id, p) => { const s = seats.find(x => x.id === id), g = s.skill >= 70 ? b.top : s.skill < 30 ? b.low : null; if (g) { g[0]++; g[1] += p + 1; if (p === 0) g[2]++; } }); } return b; };
const now = measure(), old = measure({ sgOn: 0, sgPost: 0, sgPick: 0 });
const fin = g => g[1] / g[0], win = g => g[2] / g[0] * 10;
console.log('  skill 70-90: finish ' + fin(now.top).toFixed(2) + ' (step 10 rules ' + fin(old.top).toFixed(2) + '), wins ' + win(now.top).toFixed(2) + 'x fair (' + win(old.top).toFixed(2) + 'x); skill 10-29: ' + win(now.low).toFixed(2) + 'x');
check(fin(now.top) < fin(old.top) - 0.15, 'the best managers go out later than with step 10\'s rules');
check(win(now.top) > 1.15 && win(now.top) > 1.4 * win(now.low), 'the best managers win clearly more than the weakest');

// 3. old saves
let msg = ''; try { const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8')); PP.loadSteps(D, { game: 'poker-pyramid', v: 4 }).next(); } catch (e) { msg = e.message; }
check(/step 12/.test(msg) && /no longer loads/.test(msg), 'a step 11 save (version 4) is refused with a plain message (' + msg.slice(0, 60) + ')');
console.log(pass + ' passed, ' + fail + ' failed'); if (fail) process.exit(1);
