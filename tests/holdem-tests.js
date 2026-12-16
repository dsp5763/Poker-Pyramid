/* Poker Pyramid: tests for the Hold'em engine (build step 3). Run with plain node: node tests/holdem-tests.js
   1. hand ranking: every hand type and the tie-breaks, and 20,000 random deals checked against a slow, separate ranking
   2. side pots with several all-ins, and a split pot's odd chip
   3. chips are never created or lost
   4. exact replay: the same seed and the same choices give the same hands */
const H = require('../src/holdem.js');
const { rngFor } = require('../src/rng.js');

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) pass++; else { fail++; console.log('  FAILED: ' + name); } };
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')');
const section = s => console.log('\n' + s);

// cards: 'As' = ace of spades, 'Td' = ten of diamonds
const RANKS = '23456789TJQKA', SUITS = 'cdhs';
const card = s => SUITS.indexOf(s[1]) * 13 + RANKS.indexOf(s[0]);
const cards = str => str.trim().split(/\s+/).map(card);
const val = str => H.bestAny(cards(str));
const cat = str => H.catOf(val(str));

/* ---------------- 1. hand ranking ---------------- */
section('1. Hand ranking');
const types = [
  ['High card', 'As Kd 9h 7c 4s 3d 2h'],
  ['Pair', 'As Ad 9h 7c 4s 3d Jh'],
  ['Two pair', 'As Ad 9h 9c 4s 3d Jh'],
  ['Three of a kind', 'As Ad Ah 9c 4s 3d Jh'],
  ['Straight', '9s 8d 7h 6c 5s 2d 2h'],
  ['Straight', 'As 2d 3h 4c 5s Kd Kh'],              // the wheel: ace plays low
  ['Flush', 'As Js 9s 7s 2s Kd Kh'],
  ['Full house', 'As Ad Ah 9c 9s 3d Jh'],
  ['Four of a kind', 'As Ad Ah Ac 9s 3d Jh'],
  ['Straight flush', '9s 8s 7s 6s 5s Ad Ah'],
  ['Straight flush', 'As 2s 3s 4s 5s Kd Kh'],        // the steel wheel
  ['Royal flush', 'As Ks Qs Js Ts 2d 3h']
];
for (const [name, hand] of types) eq(H.HAND_NAMES[cat(hand)], name, name + ': ' + hand);

const beats = (a, b, why) => ok(val(a) > val(b), why + ': [' + a + '] beats [' + b + ']');
const ties = (a, b, why) => ok(val(a) === val(b), why + ': [' + a + '] ties [' + b + ']');
// every type beats the one below it
for (let i = 1; i < types.length; i++) if (types[i][0] !== types[i - 1][0]) beats(types[i][1], types[i - 1][1], types[i][0] + ' over ' + types[i - 1][0]);
// tie-breaks
beats('As Kd 9h 7c 5s 3d 2h', 'As Kd 9h 7c 4s 3d 2h', 'high card: the fifth card decides');
beats('Ks Kd Ah 7c 4s 3d 2h', 'Qs Qd Ah 7c 4s 3d 2h', 'pair: higher pair');
beats('Ks Kd Ah 7c 4s 3d 2h', 'Kc Kh Qh 7c 4s 3d 2h', 'pair: the first kicker');
beats('Ks Kd Ah Qc 9s 3d 2h', 'Kc Kh Ah Qc 8s 3d 2h', 'pair: the third kicker');
ties('Ks Kd Ah Qc 9s 3d 2h', 'Kc Kh Ad Qs 9h 4d 2c', 'pair: only the best five count');
beats('As Ad 3h 3c Ks 8d 7h', 'Ks Kd Qh Qc As 8d 7h', 'two pair: the top pair');
beats('As Ad Qh Qc 4s 8d 7h', 'Ah Ac Jh Jc Ks 8d 7h', 'two pair: the second pair');
beats('As Ad Qh Qc Ks 8d 7h', 'Ah Ac Qd Qs Js 8d 7h', 'two pair: the kicker');
ties('As Ad Kh Kc 7s 7d 2h', 'As Ad Kh Kc 7s 6d 2h', 'three pairs: the best two pairs and the best kicker (7 either way)');
beats('As Ad Kh Kc 7s 7d Qh', 'As Ad Kh Kc 7s 7d Jh', 'three pairs: a queen kicker beats a jack');
beats('7s 7d 7h Ac 4s 3d 2h', '6s 6d 6h Ac Ks 3d 2h', 'trips: higher trips');
beats('7s 7d 7h Ac Ks 3d 2h', '7c 7d 7h Ac Qs 3d 2h', 'trips: the second kicker');
beats('Ts 9d 8h 7c 6s 2d 2h', '9s 8d 7h 6c 5s 2d 2h', 'straight: the higher top card');
beats('6s 5d 4h 3c 2s Kd Kh', 'As 2d 3h 4c 5s Kd Kh', 'straight: the wheel is the lowest');
ties('Ts 9d 8h 7c 6s 2d 2h', 'Th 9c 8d 7s 6h 3d 3h', 'straight: same straight splits');
beats('As Js 9s 7s 3s Kd Kh', 'As Js 9s 7s 2s Kd Kh', 'flush: the fifth card decides');
beats('Ks Js 9s 7s 3s 6s 2s', 'Ks Js 9s 7s 2s 5s 4s', 'flush: the best five of seven suited cards');
beats('Ks Kd Kh 2c 2s 3d 4h', 'Qs Qd Qh Ac As 3d 4h', 'full house: the trips first');
beats('Ks Kd Kh 3c 3s 2d 4h', 'Ks Kd Kc 2c 2s 7d 4h', 'full house: then the pair');
eq(H.HAND_NAMES[cat('Ks Kd Kh 3c 3s 3d 4h')], 'Full house', 'two sets of trips make a full house');
beats('Ks Kd Kh 3c 3s 3d 4h', 'Ks Kd Kh 2c 2s 2d 4h', 'two sets of trips: the lower set is the pair');
beats('9s 9d 9h 9c As 2d 3h', '9s 9d 9h 9c Ks 2d 3h', 'four of a kind: the kicker');
beats('Ts 9s 8s 7s 6s 2d 2h', '9s 8s 7s 6s 5s 2d 2h', 'straight flush: the higher one');
beats('6s 5s 4s 3s 2s Kd Kh', 'As 2s 3s 4s 5s Kd Kh', 'straight flush: the steel wheel is the lowest');
ties('As Ks Qs Js Ts 2d 3h', 'Ah Kh Qh Jh Th 2d 3h', 'royal flushes split');
beats('2s 2d 2h 2c 3s 3d 3h', 'As Ks Qs Jd Th 9d 8h', 'four of a kind over a straight');

// a slow, separate ranking: every five of seven, ranked by category then the ranks that matter, compared with the engine on random deals
function slow5(cs) {
  const r = cs.map(c => c % 13 + 2).sort((a, b) => b - a), s = cs.map(c => (c / 13) | 0);
  const flush = s.every(x => x === s[0]);
  const u = [...new Set(r)]; let straight = 0;
  if (u.length === 5 && r[0] - r[4] === 4) straight = r[0];
  if (u.length === 5 && r[0] === 14 && r[1] === 5) straight = 5;
  const cnt = {}; for (const x of r) cnt[x] = (cnt[x] || 0) + 1;
  const groups = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || b - a), shape = groups.map(g => cnt[g]).join('');
  let c;
  if (straight && flush) c = straight === 14 ? 9 : 8; else if (shape === '41') c = 7; else if (shape === '32') c = 6; else if (flush) c = 5; else if (straight) c = 4;
  else if (shape === '311') c = 3; else if (shape === '221') c = 2; else if (shape === '2111') c = 1; else c = 0;
  return [c].concat(straight ? [straight] : groups);
}
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
function slow7(cs) { let best = null; for (let a = 0; a < 7; a++) for (let b = a + 1; b < 7; b++) { const f = cs.filter((_, i) => i !== a && i !== b), v = slow5(f); if (!best || cmp(v, best) > 0) best = v; } return best; }
{
  const r = rngFor(1, 'rank-test'); let bad = 0, seen = new Set();
  for (let t = 0; t < 20000; t++) {
    const d = []; for (let i = 0; i < 52; i++) d.push(i); for (let i = 0; i < 9; i++) { const j = i + Math.floor(r() * (52 - i)); [d[i], d[j]] = [d[j], d[i]]; }
    const board = d.slice(4, 9), A = d.slice(0, 2).concat(board), B = d.slice(2, 4).concat(board);
    const fast = Math.sign(H.bestAny(A) - H.bestAny(B)), sl = Math.sign(cmp(slow7(A), slow7(B)));
    if (fast !== sl) bad++;
    if (H.catOf(H.bestAny(A)) !== slow7(A)[0]) bad++;
    seen.add(slow7(A)[0]);
  }
  ok(bad === 0, '20,000 random deals: the engine agrees with the slow ranking on every winner, tie and hand type (' + bad + ' differences)');
}

/* ---------------- 2. side pots ---------------- */
section('2. Side pots');
const T = Object.assign({}, H.SETTINGS);
const script = list => { const q = list.slice(); return () => q.length ? q.shift() : ['check', 0]; };
function hand(seatDefs, btn, bb, holeStr, boardStr) {
  const seats = seatDefs.map(([id, chips, acts]) => { const next = script(acts); return { id, chips, k: H.internals.styleLine('Shark'), human: () => next() }; });
  const cs = cards(holeStr).concat(cards(boardStr));
  const Hd = H.playHand({ T, bb, du: () => 0.5, er: null }, seats, btn, cs);
  const out = {}; for (const p of seats) out[p.id] = p.chips; return { out, Hd, seats };
}
{
  // four all in for different amounts: A 100, B 300, C 600, D 1000. A has the best hand, then B, then C; D the worst.
  // main pot 4 x 100 = 400 to A; first side pot 3 x 200 = 600 to B; second side pot 2 x 300 = 600 to C; D's last 400 nobody can match comes back.
  const { out } = hand([['A', 100, [['allin', 0]]], ['B', 300, [['allin', 0]]], ['C', 600, [['allin', 0]]], ['D', 1000, [['allin', 0]]]], 0, 10,
    'Ah Ad  Kh Kd  Qh Qd  2c 7d', 'As Ks Qs 9c 4h');
  eq(out, { A: 400, B: 600, C: 600, D: 400 }, 'four all-ins: main pot and two side pots each go to the right team, the unmatched chips come back');
}
{
  // the short stack wins the main pot only; the side pot goes to the best of the rest
  const { out } = hand([['A', 50, [['allin', 0]]], ['B', 500, [['allin', 0]]], ['C', 500, [['allin', 0]]]], 0, 10,
    'Ah Ad  7c 7d  Kh Kd', 'As 8s 3s 9c 4h');
  eq(out, { A: 150, B: 0, C: 900 }, 'three all-ins: A wins the 150 main pot, C beats B for the 900 side pot');
}
{
  // a tie in the side pot: B and C split it, A wins the main pot
  const { out } = hand([['A', 50, [['allin', 0]]], ['B', 500, [['allin', 0]]], ['C', 500, [['allin', 0]]]], 0, 10,
    'Ah Ad  Kh 7d  Kd 7c', 'As Ks 2s 9c 4h');
  eq(out, { A: 150, B: 450, C: 450 }, 'a split side pot: B and C share the 900 equally');
}
{
  // a folded team's chips stay in the pot; the odd chip of a split goes to the first winner left of the button
  // button A; B small blind 3 (bb 5); A calls 5, B folds, C checks; both A and C play the royal flush on the board: 13 chips, split 7 to C and 6 to A
  const { out } = hand([['A', 100, [['call', 0]]], ['B', 100, [['fold', 0]]], ['C', 100, []]], 0, 5,
    '2h 3d  4h 5d  2c 3c', 'As Ks Qs Js Ts');
  eq(out, { A: 101, B: 97, C: 102 }, 'a split pot with an odd chip: the odd chip goes to the first winner left of the button');
}
{
  // raises, a fold after putting chips in, then an all-in that two others cover
  const { out, Hd } = hand([['A', 1000, [['raise', 40], ['call', 0]]], ['B', 1000, [['raise', 120], ['call', 0]]], ['C', 1000, [['fold', 0]]], ['D', 200, [['allin', 0]]]], 0, 10,
    '9h 9d  Kh Qh  2c 7d  Jc Td', 'As 8s 3s 9c 4h');
  // D (first after the big blind C) goes all in for 200; A's "raise to 40" is below 200, so it counts as a call; B's too; C folds his 10
  const total = Object.values(out).reduce((a, b) => a + b, 0);
  eq(total, 3200, 'a mixed hand keeps all 3,200 chips');
  ok(out.D === 0 && out.A === 1410, 'a mixed hand: a raise too small counts as a call, and A\'s three nines win the 610 pot (D ' + out.D + ', A ' + out.A + ')');
  ok(Hd.hist.some(a => a[0] === 'C' && a[1] === 'fold'), 'a mixed hand: the big blind folded and his chips stayed in the pot');
}

/* ---------------- 3. chips are never created or lost ---------------- */
section('3. Chips never created or lost');
{
  const r = rngFor(7, 'chips-test'); let bad = 0, sessions = 0, hands = 0, champs = 0;
  for (let t = 0; t < 120; t++) {
    const n = 2 + Math.floor(r() * 5), seats = [];
    for (let i = 0; i < n; i++) seats.push({ id: 'T' + i, chips: 1 + Math.floor(r() * (r() < 0.2 ? 30 : 5000)), style: H.pickStyle(r()) });
    const start = seats.reduce((a, s) => a + s.chips, 0);
    const res = H.playSession({ seed: 1000 + t, key: 'c' + t, seats });   // (the engine also checks the total after every hand and stops if it changes)
    const end = Object.values(res.chips).reduce((a, b) => a + b, 0);
    if (end !== start || Object.values(res.chips).some(c => c < 0 || c !== Math.round(c))) bad++;
    if (res.order.length !== n || new Set(res.order).size !== n) bad++;
    if (res.chips[res.order[0]] === start) champs++;
    sessions++; hands += res.hands;
  }
  ok(bad === 0, sessions + ' sessions (' + hands + ' hands, 2 to 6 seats, stacks from 1 to 5,000 chips, every style): no chip created or lost, every team in the finishing order once');
  ok(champs > 0, champs + ' of them ended with one team holding every chip');
}
{
  const seats = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({ id, chips: 1000, style: H.COMMON[i] }));
  const res = H.playSession({ seed: 3, key: 'cap', seats, settings: { maxHands: 12 } });
  ok(res.hands === 12, 'a hand limit of 12 stops the session after 12 hands');
  const alive = res.order.filter(id => res.chips[id] > 0);
  ok(alive.every((id, i) => i === 0 || res.chips[alive[i - 1]] >= res.chips[id]), 'at the hand limit the teams still in finish by chips');
  ok(res.order.slice(alive.length).every(id => res.chips[id] === 0), 'busted teams finish below every team still in');
  const res2 = H.playSession({ seed: 3, key: 'full', seats, settings: { maxHands: 100000 } });
  const lastOut = res2.busts.map(b => b.id).reverse();
  eq(res2.order.slice(1), lastOut, 'a session played to the end: the finishing order is the reverse of the bust order');
}

/* ---------------- 4. exact replay ---------------- */
section('4. Exact replay');
{
  const seats = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({ id, chips: 1000 + 100 * i, style: ['Rock', 'Gambler', 'Optimal', 'Prodigy', 'Wildcard', 'Tilter'][i] }));
  const r1 = H.playSession({ seed: 42, key: '1950|t1', seats, record: true }), r2 = H.playSession({ seed: 42, key: '1950|t1', seats, record: true });
  eq(r2.hash, r1.hash, 'the same seed plays the same session (hash of every card and action)');
  ok(JSON.stringify(r1.record) === JSON.stringify(r2.record), 'the same seed gives the same hand record, hand by hand (' + r1.hands + ' hands)');
  const r3 = H.playSession({ seed: 43, key: '1950|t1', seats });
  ok(r3.hash !== r1.hash, 'a different seed gives different hands');
  const r4 = H.playSession({ seed: 42, key: '1950|t2', seats });
  ok(r4.hash !== r1.hash, 'another table in the same season gets its own cards');

  // a person plays team 'c': he is asked each decision in turn (the session is played again from the start each time)
  const policy = need => {   // a simple, fixed way to answer: raise good pairs, call cheap, else fold
    const pair = need.hole[0] % 13 === need.hole[1] % 13;
    if (pair && need.canRaise) return { a: 'raise', to: need.minTo };
    if (need.canCheck) return { a: 'check' };
    return need.toCall <= 2 * need.bb ? { a: 'call' } : { a: 'fold' };
  };
  const base = { seed: 42, key: '1950|t1', seats, mine: ['c'], record: true };
  let dec = [], res, asks = 0;
  for (;;) { res = H.playSession(Object.assign({}, base, { dec })); if (res.done) break; dec.push(policy(res.need)); asks++; if (asks > 3000) break; }
  ok(res.done && asks > 5, 'a person playing one seat was asked ' + asks + ' decisions and the session finished');
  const again = H.playSession(Object.assign({}, base, { dec: dec.slice() }));
  eq(again.hash, res.hash, 'his saved decisions replay the session exactly');
  ok(JSON.stringify(again.record) === JSON.stringify(res.record), 'and give the same hand record for the replay screen');
  const changed = dec.slice(); const at = changed.findIndex(d => d.a === 'fold'); if (at >= 0) changed[at] = { a: 'call' };
  const diff = H.playSession(Object.assign({}, base, { dec: changed, auto: true }));
  ok(diff.hash !== res.hash, 'a different choice gives a different session');
  // the shortcut: after his first 10 decisions the computer plays the rest, twice, the same both times
  const s1 = H.playSession(Object.assign({}, base, { dec: dec.slice(0, 10), auto: true, as: 'Rock' })), s2 = H.playSession(Object.assign({}, base, { dec: dec.slice(0, 10), auto: true, as: 'Rock' }));
  ok(s1.done && s1.hash === s2.hash, 'the shortcut (the computer plays the rest as a Rock) finishes and replays the same');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
