/* Poker Pyramid: the personalities lab (build step 3). Run with plain node: node tests/holdem-lab.js
   Plays a few hundred sessions at one 6-seat table and prints how each style does, and how it plays.
   Each session seats six different styles drawn at random from all eighteen, 1,000 chips each, with the session settings in src/holdem.js.
   Options: --n=300 sessions, --seed=1, --mix (seat styles by their real shares instead, repeats allowed), --hands=150 (the hand limit). */
const H = require('../src/holdem.js');
const { rngFor, shuffle } = require('../src/rng.js');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const N = +arg('n', 300), SEED = +arg('seed', 1), MIX = process.argv.includes('--mix'), HANDS = +arg('hands', H.SETTINGS.maxHands), SEATS = +arg('seats', 6);   // --seats=2..10 (step 4b: tables seat up to 10)

const SKILL = process.argv.includes('--skill');   // step 10: each seat gets a skill 10-90 at random; prints wins by skill band
const BL = arg('blinds', ''), LV = arg('level', '');   // step 9: --blinds=0.02,0.04,... --level=6
// step 9: --st.<Style>.<key>=<value> changes one style's number for this run
for (const a of process.argv) { const m = a.match(/^--st\.([\w-]+)\.(\w+)=(.*)$/); if (m) H.STYLES[m[1]][m[2]] = +m[3]; }
const TUNE = {}; for (const a of process.argv) { const m = a.match(/^--set\.(\w+)=(.*)$/); if (m) TUNE[m[1]] = +m[2]; }
const all = Object.keys(H.STYLES), by = {}, r = rngFor(SEED, 'lab');
for (const s of all) by[s] = { n: 0, first: 0, place: 0, bust: 0, chips: 0, top3: 0 };
const band = [0, 1, 2, 3].map(() => ({ n: 0, first: 0, place: 0, bust: 0 }));
const st = {}; let hands = 0, oneLeft = 0, leftAtEnd = 0;
const t0 = Date.now();
for (let t = 0; t < N; t++) {
  const styles = MIX ? Array.from({ length: SEATS }, () => H.pickStyle(r())) : shuffle(all.slice(), r).slice(0, SEATS);
  const seats = styles.map((style, i) => ({ id: 's' + t + '-' + i, chips: 1000, style, mgr: 'm' + t + '-' + i, skill: SKILL ? 10 + Math.floor(r() * 81) : undefined }));
  const res = H.playSession({ seed: SEED * 100003 + t, key: 'lab' + t, seats, stats: st, settings: Object.assign({ maxHands: HANDS }, BL ? { blinds: BL.split(',').map(Number) } : {}, LV ? { levelHands: +LV } : {}, TUNE) });
  hands += res.hands; const alive = res.order.filter(id => res.chips[id] > 0).length; if (alive === 1) oneLeft++; else leftAtEnd += alive;
  res.order.forEach((id, place) => { const s = seats.find(x => x.id === id), b = by[s.style]; if (SKILL) { const k = Math.min(3, Math.floor((s.skill - 10) / 20)), q = band[k]; q.n++; q.chips = (q.chips || 0) + res.chips[id]; q.place += place + 1; if (place === 0) q.first++; if (res.chips[id] === 0) q.bust++; } b.n++; b.place += place + 1; if (place === 0) b.first++; if (place < 3) b.top3++; if (res.chips[id] === 0) b.bust++; b.chips += res.chips[id]; });
}
const play = {}; for (const id in st) { const z = st[id], p = play[z.style] || (play[z.style] = { hands: 0, vpip: 0, pfr: 0, flops: 0, sd: 0, sdWon: 0, bets: 0, calls: 0 }); p.hands += z.hands; p.vpip += z.vpip; p.pfr += z.pfr; p.flops += z.flops; p.sd += z.showdowns; p.sdWon += z.sdWon; p.bets += z.bets; p.calls += z.calls; }

const pct = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '-';
const pad = (s, w) => String(s).padStart(w), padE = (s, w) => String(s).padEnd(w);
console.log(`\n${N} sessions at one ${SEATS}-seat table (${MIX ? 'styles by their real shares' : SEATS + ' different styles each session'}), 1,000 chips each, hand limit ${HANDS}. ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
console.log(`Sessions last ${(hands / N).toFixed(0)} hands on average. ${pct(oneLeft, N)} end with one team holding every chip; the rest reach the hand limit with ${(leftAtEnd / Math.max(1, N - oneLeft)).toFixed(1)} teams still in.\n`);
console.log('How each style does (fair share of wins at a ' + SEATS + '-seat table is ' + Math.round(100 / SEATS) + '%; average finish ' + ((SEATS + 1) / 2) + '):');
console.log(padE('Style', 14) + pad('Seats', 6) + pad('Wins', 7) + pad('Top 3', 7) + pad('Avg finish', 11) + pad('Bust', 7) + pad('Avg chips', 10) + '   |' + pad('Plays', 7) + pad('Raises', 8) + pad('Sees flop', 10) + pad('Bets:calls', 11) + pad('Wins at showdown', 18));
const rows = all.filter(s => by[s].n).sort((a, b) => by[a].place / by[a].n - by[b].place / by[b].n);
for (const s of rows) {
  const b = by[s], p = play[s] || {};
  console.log(padE(s, 14) + pad(b.n, 6) + pad(pct(b.first, b.n), 7) + pad(pct(b.top3, b.n), 7) + pad((b.place / b.n).toFixed(2), 11) + pad(pct(b.bust, b.n), 7) + pad(Math.round(b.chips / b.n), 10) + '   |' +
    pad(pct(p.vpip, p.hands), 7) + pad(pct(p.pfr, p.hands), 8) + pad(pct(p.flops, p.hands), 10) + pad(p.calls ? (p.bets / p.calls).toFixed(1) : '-', 11) + pad(pct(p.sdWon, p.sd), 18));
}
console.log('\nPlays: share of hands it put chips in before the flop by choice. Raises: share of hands it raised before the flop.');
console.log('Bets:calls: how often it bets or raises for every call (higher = more aggressive). Wins at showdown: low means it shows down weak hands (bluffs, loose calls).');
if (SKILL) { console.log('\nBy skill (fair share of wins ' + Math.round(100 / SEATS) + '%):'); ['10-29', '30-49', '50-69', '70-90'].forEach((nm, i) => { const q = band[i]; console.log('  skill ' + padE(nm, 7) + pad(q.n, 6) + ' seats  wins ' + pad(pct(q.first, q.n), 4) + ' (' + (q.first / q.n * SEATS).toFixed(2) + 'x fair)  avg finish ' + (q.place / q.n).toFixed(2) + '  bust ' + pct(q.bust, q.n) + '  avg chips ' + Math.round(q.chips / q.n)); }); }
