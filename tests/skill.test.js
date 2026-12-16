/* node tests/skill.test.js : step 10, AI variety and skill (about 30 s).
   - 30 styles: the 13 new common ones each play their own way (how often they play, raise, bet); their shares are equal to the old common ones'
   - skill reaches the table: the same table with other skills plays differently; with no skill given it plays as before step 10
   - weak players (skill under 55) sometimes show a cue ('hesitates', 'bets fast', 'calls at once'); good players never do
   - over a long session chips flow from weak to good players (the lab's measure)
   - in the game: every seat carries its manager's skill; skill grows in a manager's first seasons and slips after 60; the skill word
   - saves replay exactly is checked by table.test.js and retire.test.js (save version 4) */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
const H = PP.holdem, { rngFor } = PP.rng;
let pass = 0, fail = 0; const check = (ok, msg) => { if (ok) pass++; else { fail++; console.log('FAIL ' + msg); } };

const NEW = ['Maniac', 'Nit', 'Limper', 'Check-raiser', 'Squeezer', 'Short-stacker', 'Overbettor', 'Small-ball', 'Slow-player', 'Hit-and-run', 'Copycat', 'Bubble-boy', 'Hero-caller'];
check(Object.keys(H.STYLES).length === 31 && H.COMMON.length === 28 && NEW.every(s => H.COMMON.includes(s)), '31 styles, 28 of them common (13 new)');
check(Math.abs(H.SHARES.Maniac - H.SHARES.Rock) < 1e-12 && Math.abs(Object.values(H.SHARES).reduce((a, b) => a + b, 0) - 1) < 1e-9, 'new styles as common as the old ones; shares add up to 1');

// each style's play at 6 seats, slow blinds
const stats = {}, r = rngFor(7, 'skill-test');
for (let t = 0; t < 240; t++) {
  const styles = Array.from({ length: 6 }, (_, i) => H.COMMON[(t * 6 + i) % H.COMMON.length]);
  H.playSession({ seed: 900 + t, key: 'st' + t, seats: styles.map((style, i) => ({ id: 'a' + t + i, chips: 1000, style, mgr: 'm' + t + i })), stats, settings: { maxHands: 60, blinds: [0.01], levelHands: 1000 } });
}
const by = {}; for (const id in stats) { const z = stats[id], b = by[z.style] || (by[z.style] = { h: 0, vp: 0, pr: 0, bets: 0, calls: 0 }); b.h += z.hands; b.vp += z.vpip; b.pr += z.pfr; b.bets += z.bets; b.calls += z.calls; }
const vp = s => by[s].vp / by[s].h, pr = s => by[s].pr / by[s].h, ag = s => by[s].bets / Math.max(1, by[s].calls);
check(vp('Maniac') > vp('Rock') + 0.1 && pr('Maniac') > 2 * pr('Rock'), 'the Maniac plays and raises far more than the Rock (' + vp('Maniac').toFixed(2) + '/' + pr('Maniac').toFixed(2) + ')');
check(vp('Nit') < vp('Rock'), 'the Nit plays fewer hands than the Rock (' + vp('Nit').toFixed(2) + ' vs ' + vp('Rock').toFixed(2) + ')');
check(pr('Limper') < 0.5 * pr('Shark'), 'the Limper rarely raises before the flop (' + pr('Limper').toFixed(3) + ' vs Shark ' + pr('Shark').toFixed(3) + ')');
check(ag('Slow-player') < ag('Shark'), 'the Slow-player bets less for each call than the Shark');
check(ag('Hero-caller') < ag('Gambler'), 'the Hero-caller calls rather than bets');
const sig = s => [vp(s), pr(s), ag(s)].map(x => x.toFixed(2)).join('/'), sigs = H.COMMON.map(sig); if (process.env.SHOW) H.COMMON.forEach(s => console.log(s.padEnd(14), sig(s)));
check(new Set(sigs).size === sigs.length, 'every common style plays its own way (' + new Set(sigs).size + ' different of ' + sigs.length + ')');

// skill reaches the table
const seats = sk => ['Rock', 'Gambler', 'Shark', 'Caller', 'Maniac', 'Nit'].map((style, i) => ({ id: 'q' + i, chips: 1000, style, mgr: 'mq' + i, skill: sk === undefined ? undefined : sk[i] }));
const play = sk => H.playSession({ seed: 42, key: 'sk', seats: seats(sk), record: true, settings: { maxHands: 80 } });
const none = play(), lo = play([15, 15, 15, 15, 15, 15]), hi = play([85, 85, 85, 85, 85, 85]);
check(none.hash !== lo.hash && lo.hash !== hi.hash, 'skill changes how a table plays');
check(play().hash === none.hash && play([15, 15, 15, 15, 15, 15]).hash === lo.hash, 'the same table and skills replay exactly');
const cues = rec => rec.flatMap(h => h.hist.filter(a => a[4]));
check(cues(lo.record).length > 0 && cues(lo.record).every(a => ['hesitates', 'bets fast', 'calls at once'].includes(a[4])), 'weak players show cues (' + cues(lo.record).length + ')');
check(cues(hi.record).length === 0 && cues(none.record).length === 0, 'good players (and tables without skill) show none');

// chips flow from weak to good over long sessions (lab measure, small)
const band = [0, 0], nb = [0, 0];
for (let t = 0; t < 120; t++) {
  const st = Array.from({ length: 10 }, (_, i) => H.pickStyle(r())), sk = st.map((_, i) => i % 2 ? 80 : 20);
  const res = H.playSession({ seed: 5000 + t, key: 'flow' + t, seats: st.map((style, i) => ({ id: 'f' + i, chips: 1000, style, mgr: 'mf' + t + i, skill: sk[i] })), settings: { maxHands: 150, blinds: [0.01], levelHands: 1000 } });
  for (let i = 0; i < 10; i++) { band[i % 2] += res.chips['f' + i]; nb[i % 2]++; }
}
check(band[1] / nb[1] > 1.3 * band[0] / nb[0], 'over long sessions skill-80 players end with more chips than skill-20 (' + Math.round(band[1] / nb[1]) + ' vs ' + Math.round(band[0] / nb[0]) + ')');

// in the game
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
const G = PP.newGame(D, 4242), start = {};
for (let y = 0; y < 14; y++) {
  const S = G.seasons[G.seasons.length - 1]; PP.playSeason(G);
  if (y === 0) for (const m of G.mg.list) start[m.id] = { skill: m.skill, born: m.born };
  if (y === 0) { const c = S.tiers[0][0].seat[0]; check(PP.mgr.skillOf(G, c) === PP.mgr.mgrOf(G, c).skill, 'a seat carries its manager\'s skill'); }
  PP.advance(G);
}
const L = G.mg.list.filter(m => start[m.id]), grew = L.filter(m => m.sn >= 5 && m.sn <= 12 && G.seasons[G.seasons.length - 1].year - m.born < 58);
const old = L.filter(m => !m.out && G.seasons[G.seasons.length - 1].year - m.born > 65 && !m.sn);
check(grew.length > 20 && grew.filter(m => m.skill > start[m.id].skill).length > 0.9 * grew.length, 'managers in their first seasons in charge get better (' + grew.length + ')');
check(old.every(m => m.skill <= start[m.id].skill), 'older managers out of work only slip');
check(G.mg.list.every(m => m.skill >= 1 && m.skill <= 99), 'skill stays 1-99');
check(PP.mgr.skillWord(90) === 'Elite' && PP.mgr.skillWord(70) === 'Strong' && PP.mgr.skillWord(55) === 'Good' && PP.mgr.skillWord(40) === 'Average' && PP.mgr.skillWord(10) === 'Weak', 'the skill words');
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
