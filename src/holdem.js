/* Poker Pyramid: the Hold'em engine (build step 3).
   Ported from dsp5763/Pyramid game/src/poker.js (steps 16b, 16c, 16f, 17: PG.tableDay, tHand, tDecide, tOpt, eqPre, match.tbl.styles),
   without anything football (no drive bonus, flop rule, boost table, coordinators' extra cards, score or clock, cups or play-offs).

   One table session (docs/design.md, "A season"): 2 to 10 teams (step 4b; was 6), no-limit Texas Hold'em. Blinds rise by level and are set again at
   each level from the stacks still at the table. The session ends when one team has all the chips, or after a set number of hands.
   Finishing order: teams still in by chips (most first), then busted teams in reverse bust order.

   Styles belong to managers (owner): the caller gives each seat its manager's style by name, and the manager's id for his personal
   "jitter" (small seeded differences, so no two managers of one style play exactly alike).

   Everything is deterministic: cards, decisions and Optimal's dealt-out boards each come from their own seeded stream (rng.js),
   so the same seed and the same choices give the same hands.

   Works in a plain browser page (as globalThis.PP.holdem, after rng.js) and in node (require('./holdem.js')). */
(function (root) {
  const R = typeof module !== 'undefined' && module.exports ? require('./rng.js') : root.PP.rng;
  const { rngFor, hash32, hashStep } = R;

  /* ---------------- settings (placeholders until Balance; owner 15 Dec 2026: "the old game's shape") ---------------- */
  const SETTINGS = {
    blinds: [0.01, 0.02, 0.04, 0.08, 0.12],   // the big blind at each level, as a share of the middle stack of the teams still in when the level starts (the last level repeats)
    levelHands: 10,                          // hands per level
    maxHands: 150,                           // the session ends after this many hands (finish by chips); in a multi-table event, rounds (one hand at every table)
    seatsMax: 10,                            // the most seats at one table (step 4b, owner 16 Dec 2026: the poker league's tables seat up to 10)
    sb: 0.5,                                 // the small blind as a share of the big one
    minBB: 2,                                // the smallest big blind
    fear: 0.8,                               // how much a call that risks a big share of the stack is feared (by the style's care)
    bustW: 3.0,                              // a call for the whole stack: what busting costs, in stacks, by care
    bustLeft: 0.5,                           // how much is left to lose by busting, 0..1 (the old game: the season left; here a fixed middle level)
    eqPow: 0.75,                             // multi-way strength: the heads-up strength to the power (opponents ^ eqPow)
    looseK: 0.35,                            // a loose style overrates its hand before the flop by this much per point of looseness above 0.4
 readK: 0.2,                                // step 9: how strongly every style reads a bet as strength (its read x this)
    preN: 3,                                // step 9: before the flop, a hand is judged against at most this many of the teams still in (most of the rest will fold)
    lateLevel: 0,                            // step 9: 1 = 'late' also holds at the last blind level; 0 = only with 3 or fewer teams left
    // step 10: skill (see tDecide). skNoise: how far a weak player misjudges his hand; skCall: the share of the pot he calls for anyway;
    // skDraw: what a draw is worth to him; skSims: from this 'good' up, a good player counts his share of the pot after the flop by dealing out boards (as Optimal);
    // skAgg: how much more a good player bets his good hands and steals; skPush: how far a weak player's all-in line wanders
    openRel: 1.05, openBase: 0.05, openAgg: 0.8,   // step 10: the opening raise before the flop (no raise yet): from this share of a fair pot, chance base + agg² x this
    skNoise: 1.2, skCall: 0.25, skDraw: 0.12, skSims: 0.5, skAgg: 0.5, skPush: 0.35, skBold: 0.6, skTell: 3, skLine: 1, skLineTo: 0.65, skOpen: 0, skCallLine: 0, skRead: 1,   // skTell: how well a good player reads a weak bettor's size
      // skBold: how much less a good player fears busting (he plays for chips)
    // step 12 (owner, 16 Dec 2026): the strong player's all-in plan (tStrong). sgOn: on; sgBB: used at or under this many big blinds (and whenever a call
    // would put in this share of his stack, sgCommit); sgU: 1 reads each team at three rolls (slower); sgSurv: how much a good player who is better than his
    // table weighs busting (survival sense); sgCheck: what checking in the big blind is worth (a share of his fair pot)
    sgOn: 1, sgBB: 15, sgCommit: 0.4, sgU: 0, sgSurv: 1.5, sgCheck: 0.5, sgPick: 1, sgPost: 1, sgPostN: 120,   // sgPost: the big call after the flop (sgPostN hands imagined for the bettor); sgPick: how much more a good player plays against weak teams (less against strong ones)
   
    jitter: 0.12                             // each manager's numbers are moved by up to this share
  };

  /* ---------------- the personalities (Pyramid step 16c; football 'fb' removed) ----------------
     loose (hands it plays), agg (raises with good hands), bluff, care (guards the stack), read (a bet read as strength), size (bets in pots),
     pos (use of the seat), push (stack in big blinds where it goes all in or folds), callB (Caller), draw (Dreamer), trap (Trapper),
     when: [{ on, set }] numbers used while a situation holds. Situations (owner, 15 Dec 2026: chips instead of the football score):
       'ahead' / 'behind': chips above / below the middle stack at the table; 'lead': chips at least lead x the middle stack;
       'late': 3 or fewer teams left, or the last blind level; 'tilt': after losing a big pot (tilt: { big: in big blinds, hands }).
     wild (Wildcard): a new common style at every blind level (owner, 15 Dec 2026). opt: Optimal's rules; prod: the Prodigy. */
  // step 9 (owner, 16 Dec 2026, option B): Rock, Nervous, Grinder a little looser; Gambler, Dreamer, Caller, Front-runner a little tighter; Optimal/Prodigy value and steal lines lower
  const STYLES = {
    Rock:           { loose: 0.40, agg: 0.55, bluff: 0.02, care: 1.0, read: 1.4, size: 0.6, pos: 0.15, push: 9 },
    Gambler:        { loose: 0.60, agg: 0.70, bluff: 0.15, care: 0.6, read: 0.4, size: 0.9, pos: 0.10, push: 15 },
    Shark:          { loose: 0.40, agg: 0.70, bluff: 0.10, care: 0.6, read: 1.0, size: 0.7, pos: 0.60, push: 10 },
    Caller:         { loose: 0.50, agg: 0.12, bluff: 0.02, care: 0.85, read: 0.8, size: 0.5, pos: 0.10, push: 8, callB: 0.02 },
    Nervous:        { loose: 0.42, agg: 0.30, bluff: 0.02, care: 1.1, read: 1.2, size: 0.45, pos: 0.10, push: 6 },
    Grinder:        { loose: 0.45, agg: 0.50, bluff: 0.04, care: 1.1, read: 1.3, size: 0.4, pos: 0.30, push: 8 },
    Bully:          { loose: 0.40, agg: 0.55, bluff: 0.06, care: 0.6, read: 1.1, size: 0.75, pos: 0.30, push: 10,
      when: [{ on: 'lead', lead: 1.5, set: { loose: 0.80, agg: 0.90, bluff: 0.30, size: 1.1, care: 0.3 } }] },
    Bluffer:        { loose: 0.50, agg: 0.50, bluff: 0.32, care: 0.5, read: 1.0, size: 0.75, pos: 0.30, push: 10 },
    'Clock-killer': { loose: 0.40, agg: 0.50, bluff: 0.06, care: 0.7, read: 1.2, size: 0.6, pos: 0.25, push: 9,
      when: [{ on: 'ahead', set: { loose: 0.15, care: 1.1 } }] },
    Closer:         { loose: 0.25, agg: 0.45, bluff: 0.04, care: 0.9, read: 1.5, size: 0.55, pos: 0.20, push: 8,
      when: [{ on: 'late', set: { loose: 0.95, agg: 0.90, bluff: 0.25, care: 0.1, read: 0.5, size: 1.0 } }] },
    'Front-runner': { loose: 0.45, agg: 0.50, bluff: 0.08, care: 0.6, read: 1.2, size: 0.65, pos: 0.25, push: 9,
      when: [{ on: 'ahead', set: { loose: 0.85, agg: 0.85, bluff: 0.25, care: 0.25, size: 0.9 } }, { on: 'behind', set: { loose: 0.12, agg: 0.30, bluff: 0.02, care: 1.2, size: 0.45, read: 1.8 } }] },
    Desperado:      { loose: 0.40, agg: 0.50, bluff: 0.08, care: 0.6, read: 1.2, size: 0.65, pos: 0.25, push: 9,
      when: [{ on: 'behind', set: { loose: 0.85, agg: 0.85, bluff: 0.25, care: 0.25, size: 0.9 } }, { on: 'ahead', set: { loose: 0.12, agg: 0.30, bluff: 0.02, care: 1.2, size: 0.45, read: 1.8 } }] },
    Trapper:        { loose: 0.40, agg: 0.80, trap: 0.7, bluff: 0.05, care: 0.6, read: 1.1, size: 0.8, pos: 0.30, push: 9 },
    Dreamer:        { loose: 0.50, agg: 0.50, bluff: 0.08, care: 0.5, read: 0.9, size: 0.65, pos: 0.20, push: 11, draw: 0.12 },
    Tilter:         { loose: 0.40, agg: 0.65, bluff: 0.10, care: 0.6, read: 1.0, size: 0.7, pos: 0.50, push: 10, tilt: { big: 20, hands: 5 },
      when: [{ on: 'tilt', set: { loose: 1.10, agg: 0.95, bluff: 0.40, care: 0.0, size: 1.1, read: 0.3 } }] },
    // step 10 (owner, 16 Dec 2026): thirteen more common styles
    Maniac:         { mania: 0.6, loose: 0.85, agg: 0.90, bluff: 0.30, care: 0.25, read: 0.6, size: 1.0, pos: 0.20, push: 14 },
    Nit:            { loose: 0.22, agg: 0.65, bluff: 0.01, care: 1.2, read: 1.5, size: 0.6, pos: 0.10, push: 10 },
    Limper:         { loose: 0.55, agg: 0.45, bluff: 0.04, care: 0.8, read: 1.0, size: 0.55, pos: 0.10, push: 8, limp: 0.85 },
    'Check-raiser': { loose: 0.42, agg: 0.70, bluff: 0.08, care: 0.7, read: 1.1, size: 0.8, pos: 0.30, push: 9, cr: 0.6 },
    Squeezer:       { loose: 0.42, agg: 0.65, bluff: 0.08, care: 0.7, read: 1.0, size: 0.8, pos: 0.40, push: 10, squeeze: 0.5 },
    'Short-stacker':{ loose: 0.30, agg: 0.60, bluff: 0.03, care: 0.9, read: 1.2, size: 0.6, pos: 0.20, push: 25 },
    Overbettor:     { loose: 0.42, agg: 0.60, bluff: 0.10, care: 0.6, read: 1.0, size: 1.8, pos: 0.25, push: 10 },
    'Small-ball':   { loose: 0.60, agg: 0.60, bluff: 0.10, care: 0.9, read: 1.1, size: 0.3, pos: 0.50, push: 8 },
    'Slow-player':  { loose: 0.42, agg: 0.55, bluff: 0.03, care: 0.7, read: 1.0, size: 0.55, pos: 0.20, push: 9, slow: 0.85 },
    'Hit-and-run':  { loose: 0.50, agg: 0.60, bluff: 0.08, care: 0.6, read: 1.0, size: 0.7, pos: 0.30, push: 10, hitrun: { big: 15, hands: 6 },
      when: [{ on: 'won', set: { loose: 0.12, agg: 0.35, bluff: 0.0, care: 1.4 } }] },
    Copycat:        { copy: 1, loose: 0.40, agg: 0.60, bluff: 0.08, care: 0.7, read: 1.0, size: 0.65, pos: 0.30, push: 9 },
    'Bubble-boy':   { loose: 0.45, agg: 0.60, bluff: 0.08, care: 0.6, read: 1.0, size: 0.7, pos: 0.30, push: 10,
      when: [{ on: 'bubble', set: { loose: 0.10, agg: 0.35, bluff: 0.0, care: 1.6 } }] },
    'Hero-caller':  { loose: 0.45, agg: 0.45, bluff: 0.05, care: 0.7, read: 0.25, size: 0.6, pos: 0.20, push: 9, callB: 0.03 },
    Wildcard:       { wild: 1, loose: 0.40, agg: 0.70, bluff: 0.10, care: 0.6, read: 1.0, size: 0.7, pos: 0.60, push: 10 },
    Optimal:        { opt: 1, loose: 0.40, agg: 0.75, bluff: 0.0, care: 0.8, read: 1.4, size: 0.65, pos: 0.7, push: 12, sims: 24, steal: 0.7, cbet: 0.45, vbet: 0.62, rth: 1.3, late: 0.4 },
    Prodigy:        { opt: 1, prod: 1, loose: 0.40, agg: 0.75, bluff: 0.0, care: 0.8, read: 1.4, size: 0.65, pos: 0.7, push: 12, sims: 24, steal: 0.65, cbet: 0.45, vbet: 0.62, rth: 1.2, late: 0.5 }
  };
  /** the common styles (fifteen until step 10, now 28) (the Wildcard picks from these; the person's shortcut styles) */
  const COMMON = Object.keys(STYLES).filter(k => !STYLES[k].opt && !STYLES[k].wild);   // step 10: 28 (was 15)
  /** how often each style is dealt to a computer manager (Pyramid step 11: Wildcard 1 in 10, Optimal 1 in 25, Prodigy 1 in 75, the rest equal) */
  const SHARES = (() => {
    const fixed = { Wildcard: 0.10, Optimal: 0.04, Prodigy: 1 / 75 }, rest = 1 - fixed.Wildcard - fixed.Optimal - fixed.Prodigy, s = {};
    for (const k of COMMON) s[k] = rest / COMMON.length;
    return Object.assign(s, fixed);
  })();
  /** a style by the shares, from one roll u (0..1) */
  function pickStyle(u) { let a = 0; for (const k in SHARES) { a += SHARES[k]; if (u < a) return k; } return 'Shark'; }

  const lbl = k => k.wildAs ? 'Wildcard (' + k.wildAs + ')' : k.copyAs ? 'Copycat (' + k.copyAs + ')' : k.name;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  /** a manager's line of numbers: the style's line, each number moved a little by a seeded jitter (j: field name -> -1..1) */
  function styleLine(name, j, jit) {
    const L = STYLES[name] || STYLES.Shark, k = { name: STYLES[name] ? name : 'Shark' };
    for (const f in L) { const v = L[f]; k[f] = typeof v === 'number' && j && f !== 'opt' && f !== 'prod' && f !== 'wild' && f !== 'copy' && f !== 'mania' && f !== 'sims' && f !== 'push' && f !== 'sk' ? Math.max(0, v * (1 + jit * j(f))) : v; }
    return k;
  }
  /** the numbers a manager plays this hand: any situation (when) that holds. x: { lead, late, tilt } */
  function tNow(k, x) {
    if (!k.when || !x) return k;
    let e = null;
    for (const w of k.when) {
      const on = w.on === 'late' ? !!x.late : w.on === 'ahead' ? x.lead > 1 : w.on === 'behind' ? x.lead < 1 : w.on === 'lead' ? x.lead >= (w.lead || 1.5) : w.on === 'tilt' ? x.tilt > 0 : w.on === 'won' ? x.won > 0 : w.on === 'bubble' ? !!x.bub : false;
      if (on) e = Object.assign(e || Object.assign({}, k), w.set);
    }
    return e || k;
  }

  /* ---------------- cards and hand ranking ----------------
     A card is 0..51: rank = card % 13 + 2 (2..14, ace 14), suit = card / 13. A hand's value is category x 1,000,000 + tie-break, so a bigger value
     always wins and equal values split. Categories: 0 high card, 1 pair, 2 two pair, 3 three of a kind, 4 straight, 5 flush, 6 full house,
     7 four of a kind, 8 straight flush, 9 royal flush. */
  const HAND_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush', 'Royal flush'];
  const rk = x => x % 13 + 2, su = x => (x / 13) | 0;
  const catOf = v => (v / 1e6) | 0;
  let prim = 0;   // the main rank of the last hand ranked (the pair's rank, the straight's top card ...)
  const eC = new Int8Array(15), eS = new Int8Array(4), eF = new Int8Array(15);
  /** the best five of five to seven cards */
  function bestAny(cs) {
    const n = cs.length; eC.fill(0); eS.fill(0);
    for (let i = 0; i < n; i++) { eC[cs[i] % 13 + 2]++; eS[(cs[i] / 13) | 0]++; }
    let fs = -1; for (let q = 0; q < 4; q++) if (eS[q] >= 5) fs = q;
    const run = c => { for (let t = 14; t >= 5; t--) { let ok = true; for (let r = t; r > t - 5 && ok; r--) if (!c[r === 1 ? 14 : r]) ok = false; if (t === 5 ? ok && c[14] && c[2] && c[3] && c[4] && c[5] : ok) return t; } return 0; };
    const stb = t => t === 5 ? 5 : (((t * 15 + t - 1) * 15 + t - 2) * 15 + t - 3) * 15 + t - 4;
    const set = (cat, tb, p) => { prim = p; return cat * 1e6 + tb; };
    if (fs >= 0) { eF.fill(0); for (let i = 0; i < n; i++) if (((cs[i] / 13) | 0) === fs) eF[cs[i] % 13 + 2] = 1; const t = run(eF); if (t) return set(t === 14 ? 9 : 8, stb(t), t); }
    let q4 = 0, t3 = 0, t3b = 0, p1 = 0, p2 = 0;
    for (let r = 14; r >= 2; r--) { const c = eC[r]; if (c === 4 && !q4) q4 = r; else if (c >= 3) { if (!t3) t3 = r; else if (!t3b) t3b = r; } else if (c === 2) { if (!p1) p1 = r; else if (!p2) p2 = r; } }
    const kick = (k, ...not) => { let tb = 0, m = 0; for (let r = 14; r >= 2 && m < k; r--) if (eC[r] && not.indexOf(r) < 0) { tb = tb * 15 + r; m++; } return tb; };
    if (q4) return set(7, q4 * 15 + kick(1, q4), q4);
    if (t3 && (t3b || p1)) { const pr = Math.max(t3b, p1); return set(6, t3 * 15 + pr, t3); }
    if (fs >= 0) { let tb = 0, m = 0, top = 0; for (let r = 14; r >= 2 && m < 5; r--) if (eF[r]) { if (!m) top = r; tb = tb * 15 + r; m++; } return set(5, tb, top); }
    const st = run(eC); if (st) return set(4, stb(st), st);
    if (t3) return set(3, t3 * 225 + kick(2, t3), t3);
    if (p1 && p2) return set(2, (p1 * 15 + p2) * 15 + kick(1, p1, p2), p1);
    if (p1) return set(1, p1 * 3375 + kick(3, p1), p1);
    let top = 0; for (let r = 14; r >= 2; r--) if (eC[r]) { top = r; break; } return set(0, kick(5), top);
  }
  /** a hand's heads-up strength against a random hand, roughly (0 to 1): before the flop from the two cards, after it from the made hand over the board */
  function tStrength(hole, board) {
    if (!board.length) {
      const a = rk(hole[0]), b = rk(hole[1]), hi = Math.max(a, b), lo = Math.min(a, b);
      const s = a === b ? 0.50 + 0.35 * (a - 2) / 12 : 0.30 + 0.25 * (hi - 2) / 12 + 0.10 * (lo - 2) / 12 + (su(hole[0]) === su(hole[1]) ? 0.03 : 0) + (hi - lo <= 2 ? 0.02 : 0);
      return Math.min(0.95, s);
    }
    const cs = hole.concat(board), v = bestAny(cs), c = catOf(v), p = prim;
    const cnt = {}; let bc = 0, pairs = 0; for (const x of board) { const r = rk(x); cnt[r] = (cnt[r] || 0) + 1; } for (const r in cnt) { if (cnt[r] === 2) pairs++; bc = Math.max(bc, cnt[r] === 4 ? 7 : cnt[r] === 3 ? 3 : 0); } if (!bc) bc = pairs >= 2 ? 2 : pairs;
    let s;
    if (c <= bc) s = 0.22 + 0.06 * Math.max(...hole.map(rk)) / 14;   // playing the board
    else s = [0.30, 0.45, 0.80, 0.88, 0.92, 0.94, 0.97, 0.99, 0.995, 1][c] + (c === 1 ? 0.30 * (p - 2) / 12 : 0);
    if (board.length < 5 && c < 5) { const sc = [0, 0, 0, 0]; for (const x of cs) sc[su(x)]++; if (Math.max(...sc) === 4) s = Math.max(s, 0.5) + 0.10; }   // four to a flush
    return Math.min(1, s);
  }
  /* the share of the pot a starting hand wins against k random hands (k = 1..6), dealt out once per process from a fixed seeded stream and kept */
  const eqTab = new Map(), eqDeck = new Int8Array(52);
  function preClass(a, b) { const ra = a % 13, rb = b % 13, hi = Math.max(ra, rb), lo = Math.min(ra, rb), sut = su(a) === su(b); return ra === rb ? ra * 13 + ra : sut ? hi * 13 + lo : lo * 13 + hi; }
  function eqPreK(cls, k) {
    const key = cls * 8 + k; let v = eqTab.get(key); if (v !== undefined) return v;
    const r = rngFor(16, 'eqpre', cls, k), i = (cls / 13) | 0, j = cls % 13, a = i, b = i === j ? j + 13 : i > j ? j : j + 13;   // suited if the first index is higher, else offsuit
    const hole = [a, b], N = 300; let win = 0;
    for (let t = 0; t < N; t++) {
      let m = 0; for (let c = 0; c < 52; c++) if (c !== a && c !== b) eqDeck[m++] = c;
      const need = 5 + 2 * k; for (let q = 0; q < need; q++) { const z = q + Math.floor(r() * (m - q)), s = eqDeck[q]; eqDeck[q] = eqDeck[z]; eqDeck[z] = s; }
      const board = [eqDeck[0], eqDeck[1], eqDeck[2], eqDeck[3], eqDeck[4]], me = bestAny(hole.concat(board)); let best = 0, ties = 0;
      for (let o = 0; o < k; o++) { const x = bestAny([eqDeck[5 + 2 * o], eqDeck[6 + 2 * o]].concat(board)); if (x > best) { best = x; ties = 0; } else if (x === best) ties++; }
      if (me > best) win += 1; else if (me === best) win += 1 / (ties + 2);
    }
    v = win / N; eqTab.set(key, v); return v;
  }
  /** before the flop: the share of the pot against n opponents */
  function eqPre(hole, n) {
    const k = Math.min(6, n); let best = eqPreK(preClass(hole[0], hole[1]), k);
    if (n > 6) best = Math.pow(best, n / 6);
    return Math.min(0.97, best);
  }
  /** Optimal after the flop: the share of the pot from a few dealt-out boards against up to three random hands (more opponents: by the power) */
  function eqPost(hole, board, n, r, sims) {
    const k = Math.min(3, n), used = new Set(hole.concat(board)); let m = 0; for (let c = 0; c < 52; c++) if (!used.has(c)) eqDeck[m++] = c;
    const left = 5 - board.length, need = left + 2 * k; let win = 0;
    for (let t = 0; t < sims; t++) {
      for (let q = 0; q < need; q++) { const z = q + Math.floor(r() * (m - q)), s = eqDeck[q]; eqDeck[q] = eqDeck[z]; eqDeck[z] = s; }
      const bd = board.slice(); for (let q = 0; q < left; q++) bd.push(eqDeck[q]);
      const me = bestAny(hole.concat(bd)); let best = 0, ties = 0;
      for (let o = 0; o < k; o++) { const x = bestAny([eqDeck[left + 2 * o], eqDeck[left + 2 * o + 1]].concat(bd)); if (x > best) { best = x; ties = 0; } else if (x === best) ties++; }
      if (me > best) win += 1; else if (me === best) win += 1 / (ties + 2);
    }
    const e = (win + 0.5) / (sims + 1);
    return n > k ? Math.pow(e, n / k) : e;
  }
  /** a flush or straight draw after the flop (Dreamer) */
  function hasDraw(hole, board) {
    const cs = hole.concat(board), sc = [0, 0, 0, 0], rs = new Set(); for (const x of cs) { sc[su(x)]++; rs.add(rk(x)); } if (rs.has(14)) rs.add(1);
    if (Math.max(...sc) === 4) return true;
    for (let lo = 1; lo <= 10; lo++) { let c = 0; for (let r = lo; r < lo + 5; r++) if (rs.has(r)) c++; if (c === 4) return true; }
    return false;
  }

  /* ---------------- the computer's decision (Pyramid step 16c: tDecide, tOpt) ----------------
     v: { street, toCall, pot, stack, bb, nOpp, s (strength), minTo, maxTo, cur, mine, pos (0 first to act .. 1 last), raises (this street), agg (the last raiser's seat) }
     p: the seat (hole, x its situation: sL what busting costs 0..1), H the hand, u a roll, r the stream for Optimal's dealt-out boards. Returns [action, to]. */
  /* step 10 (owner, 16 Dec 2026): skill. k.sk is the manager's skill (0..1; absent: no skill effects, as before step 10).
     mis (skill 55 down to 10: 0..1): misjudges his hand, reads bets badly and calls too much, chases draws, bluffs into several teams,
     and bets bigger with better hands (a tell); now and then he shows a cue at the table (honest 80% of the time).
     good (skill 45 up to 90: 0..1): reads each bettor's style (as the Prodigy does), bluffs only teams that fold, bets value more, sizes the same whatever he holds. */
  let lastRel = 1, lastMis = 0;
  function tDecide(T, k, v, u, p, H, r) {
    const d = tDecide0(T, k, v, u, p, H, r);
    if (lastMis > 0 && (d[0] === 'raise' || d[0] === 'allin' || d[0] === 'call') && (u * 104729.7) % 1 < 0.4 * lastMis) {
      const honest = (u * 1299709.3) % 1 < 0.8, strongH = lastRel >= 1.5, weakH = lastRel < 1;
      if (strongH || weakH) { const fast = (strongH && honest) || (weakH && !honest); return [d[0], d[1], fast ? (d[0] === 'call' ? 'calls at once' : 'bets fast') : 'hesitates']; }
    }
    return d;
  }
  function tDecide0(T, k, v, u, p, H, r) {
    const sk = k.sk, hasSk = sk !== undefined && sk !== null, mis = hasSk ? clamp01((0.55 - sk) / 0.45) : 0, good = hasSk ? clamp01((sk - 0.45) / 0.45) : 0;
    lastMis = mis;
    const n = Math.max(1, v.street === 0 ? Math.min(v.nOpp, T.preN) : v.nOpp), call = Math.min(v.toCall, v.stack), pot = v.pot, bb = Math.max(1, v.bb), x = (p && p.x) || {};
    const pre = v.street === 0, canRaise = v.maxTo > v.cur && v.stack > call, sL = x.sL !== undefined ? x.sL : T.bustLeft;
    const hole = p && p.hole, board = H ? H.shown : [];
    let eq = hole && hole.length >= 2 ? (pre ? eqPre(hole, n) : (k.opt || good >= T.skSims) && r ? eqPost(hole, board, n, r, k.sims || 24) : Math.pow(v.s, Math.pow(n, T.eqPow))) : Math.pow(v.s || 0.5, Math.pow(n, T.eqPow));
    if (pre) eq *= 1 + T.looseK * (k.loose - 0.4) * (k.opt ? 0 : 1);
    if (good && T.sgPick && H) {   // step 12: a good player picks on weak teams and stays out of the way of strong ones
      const o = H.seats.filter(q => q !== p && !q.fold); if (o.length) { const avg = o.reduce((a, q) => { const z = q.kn || q.k || {}; return a + (z.sk !== undefined && z.sk !== null ? z.sk : 0.5); }, 0) / o.length; eq *= 1 + T.sgPick * good * (0.5 - avg); }
    }
    const pos = v.pos !== undefined ? v.pos : 0.5; eq *= 1 + 0.15 * k.pos * (pos - 0.5);
    if (k.draw && !pre && v.street < 3 && hole && hasDraw(hole, board)) eq += k.draw;
    if (mis) { eq *= 1 + T.skNoise * mis * ((u * 7919.31) % 1 - 0.5); if (!pre && v.street < 3 && hole && hasDraw(hole, board)) eq += T.skDraw * mis; }   // misjudges, chases draws
    if (call > 0) {   // a bet is read as strength (the Prodigy reads the bettor's own style; a bluffer's bet says less)
      let rd = k.read * T.readK;
      if (k.prod && v.agg >= 0 && H && H.seats[v.agg]) { const o = H.seats[v.agg].kr || H.seats[v.agg].k || {}; rd = k.read * clamp01(1.25 - 2.2 * (o.bluff || 0) - 0.45 * ((o.loose || 0.4) - 0.4) + 0.3 * ((o.care || 0.6) - 0.6)) * 1.3; }
      if (good && !k.prod && v.agg >= 0 && H && H.seats[v.agg]) { const o = H.seats[v.agg].kr || H.seats[v.agg].kn || H.seats[v.agg].k || {}; rd *= 1 - T.skRead * good + T.skRead * good * 1.3 * clamp01(1.25 - 2.2 * (o.bluff || 0) - 0.45 * ((o.loose || 0.4) - 0.4) + 0.3 * ((o.care || 0.6) - 0.6)); }
      if (mis) rd *= 1 - 0.5 * mis;   // a weak player reads a bet as less than it is
      if (good && v.agg >= 0 && H && H.seats[v.agg]) {   // a good player reads a weak bettor's size: big means strong, small means weak
        const o = H.seats[v.agg].kn || H.seats[v.agg].k || {}, om = o.sk !== undefined && o.sk !== null ? clamp01((0.55 - o.sk) / 0.45) : 0;
        if (om) { const ratio = (call / Math.max(bb, pot - call)) / Math.max(0.2, o.size || 0.7); rd *= Math.max(0.2, Math.min(3, 1 + T.skTell * good * om * (ratio - 1))); }
      }
      if (k.opt) rd *= (1 + (k.late || 0.4) * v.street) * (1 + 0.25 * Math.max(0, (v.raises || 0) - 1));
      eq = Math.pow(clamp01(eq), 1 + rd * Math.min(2, call / Math.max(bb, pot - call)) * (1 + 0.25 * Math.max(0, (v.raises || 0) - 1)));
    }
    if (good && !pre && T.sgPost && !inLook && r && hole && call > 0 && call >= T.sgCommit * v.stack && v.nOpp === 1 && v.agg >= 0 && H && H.seats[v.agg] && (u * 6113.41) % 1 < good) {   // step 12: the big call after the flop
      const d = tBigCall(T, k, v, p, H, r, sL, hole, board); if (d) return d;
    }
    eq = clamp01(eq);
    const fair = 1 / (n + 1), rel = eq / fair, stackAll = v.stack + v.mine;
    lastRel = rel;
    let foldyAll = 0.5; if (good && H) { const o = H.seats.filter(q => q !== p && !q.fold); if (o.length) foldyAll = o.reduce((a, q) => { const z = q.kr || q.kn || q.k || {}; return a + clamp01(0.3 + 0.5 * (z.care || 0.6) - 0.4 * (z.loose || 0.4) - (z.callB || 0) * 2 - 0.3 * (z.sk !== undefined && z.sk !== null ? clamp01((0.55 - z.sk) / 0.45) : 0)); }, 0) / o.length; }
    const raiseTo = mult => { if (good && rel >= 1.5) mult *= 1 + T.skAgg * good * (1 - foldyAll);   // a good player bets his good hands bigger into teams that call
      if (mis) mult *= 1 - mis + mis * (0.35 + 0.45 * Math.min(2.5, rel));   // a weak player's bet size gives his hand away
      const want = v.cur + Math.max(pre ? 2 * bb : bb, (pot + call) * mult); const to = Math.max(v.minTo, Math.round(want)); return to >= v.maxTo * 0.8 ? ['allin', v.maxTo] : ['raise', Math.min(v.maxTo, to)]; };
    const bustCost = (risk, e) => risk >= v.stack ? (1 - T.skBold * good) * T.bustW * (0.15 + k.care) * (0.3 + 0.7 * sL) * v.stack * (1 - e) : 0;
    const Mbb = stackAll / bb;   // a short stack: all in or fold (by its push line, in big blinds)
    if (good && pre && T.sgOn && !inLook && r && hole && (Mbb <= T.sgBB || call >= T.sgCommit * v.stack) && (u * 3571.77) % 1 < good) {   // step 12: the strong player's all-in plan
      const d = tStrong(T, k, v, p, H, r, sL, hole); if (d) return d;
    }
    if (pre && Mbb <= k.push && n >= 1) {
      let thr = (k.opt ? 1.25 : 1.35 - 0.35 * k.loose) * (0.75 + 0.025 * Mbb) * (1 + 0.15 * (k.care - 0.6));
      if (mis) thr *= 1 + T.skPush * mis * ((u * 15485.863) % 1 - 0.5) * 2;   // a weak player's all-in line wanders
      if (good) thr += good * (T.skLineTo - thr) * T.skLine;   // a good one moves toward the sound line
      if (rel >= thr * (call > 0 ? 1 + T.skCallLine * good : 1) || (call <= 0 && rel >= thr * (0.85 - T.skOpen * good))) return ['allin', v.maxTo];
      return call <= 0 ? ['check', 0] : ['fold', 0];
    }
    if (k.opt) return tOpt(T, k, v, u, p, H, eq, rel, sL, raiseTo, bustCost, call, canRaise, n);
    const strong = rel >= 1.9 - 0.5 * k.agg - T.skAgg * good, trap = k.trap && v.street <= 1 && rel >= 2.2 && u < k.trap;
    const crc = k.cr && !pre && rel >= 1.6 && u < k.cr;   // the Check-raiser checks a good hand to raise a bet
    const quiet = pre ? (k.limp || 0) : (k.slow || 0);    // the Limper before the flop, the Slow-player after it: calls instead of raising
    const foldy = foldyAll;
    const bluff = !pre && n <= 2 + Math.round(3 * mis) && rel < 1 && u < (k.bluff + 0.08 * mis) * (1 - good + good * 2 * foldy) * (v.street === 3 ? 1 : 0.6) * (call > 0 ? 0.4 : 1);
    const safe = to => (to - v.mine) / Math.max(1, v.stack) < 0.2 + 0.6 * (1 - Math.min(1, k.care)) + 0.3 * Math.max(0, rel - 2);
    if (call <= 0) {
      if (canRaise && !trap && !crc && ((strong && u < (0.35 + 0.6 * k.agg) * (1 - quiet)) || bluff || (pre && pos > 0.7 - 0.2 * good && rel > 1.2 - 0.3 * good && u < k.agg * k.pos + T.skAgg * good))) { const d = raiseTo(k.size); if (safe(d[1]) || rel > 3) return d; }
      return ['check', 0];
    }
    const risk = call / Math.max(1, v.stack);
    const ev = eq * (pot + call) - call * (1 + T.fear * k.care * risk * (1 - 0.5 * mis) * (1 - T.skBold * good)) - bustCost(call, eq) * (1 - 0.4 * mis) + ((k.callB || 0) + T.skCall * mis) * pot;
    if (pre && canRaise && !k.opt && (v.raises || 0) === 0 && rel >= T.openRel - 0.5 * (k.mania || 0) && u < (T.openBase + T.openAgg * k.agg * k.agg + (k.mania || 0)) * (1 - quiet)) { const d = raiseTo(k.size); if (safe(d[1])) return d; }   // step 10: an opening raise, by the style's aggression (the Maniac: nearly always)
    if (k.squeeze && pre && canRaise && v.raises >= 1 && v.nOpp >= 3 && rel >= 0.9 && u < k.squeeze) { const d = raiseTo(1.2); if (safe(d[1])) return d; }   // the Squeezer
    if (canRaise && !trap && ((strong && rel > 2.2 - 0.6 * k.agg) || (k.cr && !pre && rel >= 1.4)) && u < (0.2 + 0.6 * k.agg + (k.cr || 0) * 0.5) * (1 - quiet)) { const d = raiseTo(k.size); if (safe(d[1]) || rel > 3) return d; }
    if (canRaise && bluff && u < k.bluff * 0.3) { const d = raiseTo(k.size); if (safe(d[1])) return d; }
    if (ev >= 0) return call >= v.stack ? ['allin', v.maxTo] : ['call', 0];
    return ['fold', 0];
  }
  /* ---------------- step 12 (owner, 16 Dec 2026): the strong player's all-in plan ----------------
     The old Pyramid's Prodigy looked ahead: he imagined the hands an opponent might hold, played each of his own moves out against them and took the best.
     Here, for an all-in decision before the flop: for each team still to answer, the hands it would call with are found from its own rules and style
     (never its cards: as the Prodigy reads a style), and the hands a team that already raised or went all in would have done that with; boards are
     dealt out against those hands; and a good player who is better than his table weighs busting (he passes a close gamble for a better spot later). */
  let inLook = false, combos = null, clsOrder = null, clsCum = null;
  function rangeTables() {   // the 169 starting hands from best to worst (against one random hand), with the share of all hands at or above each
    if (clsOrder) return;
    const w = c => { const i = (c / 13) | 0, j = c % 13; return i === j ? 6 : i > j ? 4 : 12; };
    clsOrder = []; for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) clsOrder.push(i * 13 + j);
    clsOrder.sort((a, b) => eqPreK(b, 1) - eqPreK(a, 1) || a - b);
    clsCum = []; let t = 0; for (const c of clsOrder) { t += w(c); clsCum.push(t / 1326); }
    combos = []; for (const c of clsOrder) { const i = (c / 13) | 0, j = c % 13, list = [];
      for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { const a = i + 13 * x, b = j + 13 * y; if (i === j ? x < y : i > j ? x === y : x !== y) list.push([a, b]); }
      combos.push(list); }
  }
  const repHole = c => { const i = (c / 13) | 0, j = c % 13; return [i, i === j ? j + 13 : i > j ? j : j + 13]; };
  const U_MID = (() => { let best = 0.5, sc = 9; for (let q = 1; q < 2000; q++) { const u = q / 2000, a = Math.abs((u * 7919.31) % 1 - 0.5) + Math.abs((u * 15485.863) % 1 - 0.5); if (a < sc) { sc = a; best = u; } } return best; })();
  /** the share of all hands (from the top) for which a team's own rules say yes in situation v (fn: the answer counts as yes) */
  const rangeMemo = new WeakMap(), rangeGlobal = new Map(), yesCall = d => d[0] === 'call' || d[0] === 'allin', yesOpen = d => d[0] === 'raise' || d[0] === 'allin';
  function rangeOf(T, q, v, H, yes, us) {
    rangeTables(); const k = q.kr || q.kn || q.k || {}; let tot = 0;
    // remembered per style and skill (to a tenth) for spots of a similar shape (what the call costs against his stack and the pot, his stack in big blinds);
    // a person's read is never shared
    const sk0 = k.sk !== undefined && k.sk !== null ? Math.round(k.sk * 10) : 'n', memo = q.human ? (rangeMemo.get(q) || new Map()) : rangeGlobal;
    if (q.human) rangeMemo.set(q, memo);
    const b = (x, n) => Math.min(n, Math.round(x * n)), key = (yes === yesCall ? 'c' : 'o') + b(Math.min(1, v.toCall / Math.max(1, v.stack + v.mine)), 8) + ':' + b(v.toCall / Math.max(1, v.pot + v.toCall), 8) + ':' + Math.min(9, Math.round(Math.log2(1 + (v.stack + v.mine) / Math.max(1, v.bb)))) + ':' + (k.name || '?') + sk0 + (k.wildAs ? 'w' : '') + (v.street ? 's' + v.street : '');
    if (memo.has(key)) return memo.get(key);
    const G = T.sgGrid || 4, top = Math.ceil(clsOrder.length / G);
    for (const u of us) {
      let lo = 0, hi = top;   // the first hand it says no to (its rules say yes to better hands), on a coarse grid of the 169
      while (lo < hi) { const m = (lo + hi) >> 1, c = Math.min(clsOrder.length - 1, m * G), fake = { hole: repHole(clsOrder[c]), x: q.x || {} }; const v2 = Object.assign({}, v, { s: tStrength(fake.hole, []) });
        if (yes(tDecide0(T, k, v2, u, fake, H, null))) lo = m + 1; else hi = m; }
      tot += lo ? clsCum[Math.min(clsOrder.length, lo * G) - 1] : 0;
    }
    memo.set(key, tot / us.length); return tot / us.length;
  }
  function dealFrom(f, dead, r) {   // a hand from the top share f of all hands, avoiding dead cards
    for (let t = 0; t < 30; t++) {
      const x = r() * Math.max(f, 1 / 1326); let i = 0; while (i < clsCum.length - 1 && clsCum[i] < x) i++;
      const list = combos[i], h = list[Math.floor(r() * list.length)]; if (!dead.has(h[0]) && !dead.has(h[1])) return h;
    }
    return null;
  }
  function eqVs(hole, fs, r, sims) {   // my share of the pot against hands from these top shares, over dealt-out boards
    let win = 0, done = 0;
    for (let t = 0; t < sims; t++) {
      const dead = new Set(hole), hs = [];
      for (const f of fs) { const h = dealFrom(f, dead, r); if (!h) continue; dead.add(h[0]); dead.add(h[1]); hs.push(h); }
      let m = 0; for (let c = 0; c < 52; c++) if (!dead.has(c)) eqDeck[m++] = c;
      for (let q = 0; q < 5; q++) { const z = q + Math.floor(r() * (m - q)), s = eqDeck[q]; eqDeck[q] = eqDeck[z]; eqDeck[z] = s; }
      const bd = [eqDeck[0], eqDeck[1], eqDeck[2], eqDeck[3], eqDeck[4]], me = bestAny(hole.concat(bd)); let best = 0, ties = 0;
      for (const h of hs) { const x = bestAny(h.concat(bd)); if (x > best) { best = x; ties = 0; } else if (x === best) ties++; }
      win += me > best ? 1 : me === best ? 1 / (ties + 2) : 0; done++;
    }
    return done ? win / done : 0.5;
  }
  /* my share of the pot against one hand from the top share f of all hands: a table per starting hand, dealt out once per process from a fixed seeded stream */
  const RF = [0.02, 0.04, 0.07, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.65, 0.8, 1], rTab = new Map();
  function eqRangeAt(cls, fi) {
    const key = cls * 16 + fi; let v = rTab.get(key); if (v !== undefined) return v;
    rangeTables(); const r = rngFor(16, 'eqrange', cls, fi), hole = repHole(cls); v = eqVs(hole, [RF[fi]], r, 120); rTab.set(key, v); return v;
  }
  function eqRange(hole, fs) {   // against several hands at once: the chance of beating each, multiplied (rare: a team all in plus one caller)
    const cls = preClass(hole[0], hole[1]); let e = 1;
    for (const f0 of fs) { const f = Math.min(1, Math.max(RF[0], f0)); let i = 0; while (i < RF.length - 2 && RF[i + 1] < f) i++; const a = eqRangeAt(cls, i), b = eqRangeAt(cls, i + 1), t = (f - RF[i]) / (RF[i + 1] - RF[i]); e *= a + (b - a) * Math.min(1, Math.max(0, t)); }
    return e;
  }
  function tStrong(T, k, v, p, H, r, sL, hole) {
    const seats = H.seats, me = seats.indexOf(p); if (me < 0) return null;
    const n = seats.length, bb = Math.max(1, v.bb), myTot = v.mine + v.stack, P = v.pot, us = T.sgU ? [0.2, U_MID, 0.8] : [U_MID];
    const skOf = q => { const z = q.kn || q.k || {}; return z.sk !== undefined && z.sk !== null ? z.sk : 0.5; };
    const others = seats.filter(q => q !== p && !q.fold), avgSk = others.reduce((a, q) => a + skOf(q), 0) / Math.max(1, others.length);
    const edge = clamp01((k.sk - avgSk) / 0.3);
    inLook = true; const sv = [lastRel, lastMis];
    try {
      const fixed = [], resp = [];   // fixed: teams already all in (their hands from what they would have gone all in with); resp: teams still to answer, in turn
      const openV = q => ({ street: 0, toCall: bb, pot: 1.5 * bb, stack: q.chips + q.street, bb, nOpp: Math.max(1, others.length), minTo: 2 * bb, maxTo: q.chips + q.street, cur: bb, mine: 0, pos: 0.5, raises: 0, agg: -1 });
      const raised = q => H.lastAgg >= 0 && seats[H.lastAgg] === q;
      for (let s = 1; s < n; s++) {
        const q = seats[(me + s) % n]; if (q.fold) continue;
        const theirTot = q.chips + q.street, f0 = raised(q) || q.all ? rangeOf(T, q, openV(q), H, yesOpen, us) : 1;
        if (q.all) { fixed.push({ q, f: Math.max(0.03, f0), theirTot }); continue; }
        const vq = { street: 0, toCall: Math.min(myTot, theirTot) - q.street, pot: P + v.stack, stack: q.chips, bb, nOpp: 1, minTo: myTot, maxTo: myTot, cur: myTot, mine: q.street, pos: ((s - 1) / Math.max(1, n - 1)), raises: (v.raises || 0) + 1, agg: me };
        const c = rangeOf(T, q, vq, H, yesCall, us);
        const f = Math.max(0.03, f0), cr = Math.min(c, f);
        resp.push({ q, p: f0 < 1 ? cr / f : c, f: Math.max(0.005, cr), theirTot });
      }
      const outcome = (opp) => {   // my gain against folding now, and the chance of busting, when these teams show down
        const fs = opp.map(o => o.f), e = opp.length ? eqRange(hole, fs) : 1;
        let F = P + v.stack; for (const o of opp) { const put = Math.min(o.theirTot, myTot) - o.q.street; F += o.q.all ? -(Math.max(0, o.theirTot - myTot)) : put; }
        const covered = opp.some(o => o.theirTot >= myTot);
        return { g: e * F - v.stack, bust: covered ? 1 - e : 0 };
      };
      let ev = 0, pb = 0, none = 1;
      for (const o of resp) { const w = none * o.p; if (w > 0.02) { const z = outcome(fixed.concat([o])); ev += w * z.g; pb += w * z.bust; } none *= 1 - o.p; }
      const z0 = outcome(fixed); ev += none * z0.g; pb += none * z0.bust;
      const surv = T.sgSurv * edge * (0.3 + 0.7 * sL) * pb * myTot;
      const call = Math.min(v.toCall, v.stack);
      const alt = call <= 0 ? T.sgCheck * eqPre(hole, Math.max(1, others.length)) * P : 0;
      if (ev - surv > alt) return resp.length ? ['allin', v.maxTo] : (call >= v.stack ? ['allin', v.maxTo] : ['call', 0]);
      return call <= 0 ? ['check', 0] : ['fold', 0];
    } finally { inLook = false; lastRel = sv[0]; lastMis = sv[1]; }
  }

  function tBigCall(T, k, v, p, H, r, sL, hole, board) {   // the hands the bettor would have bet like this (by his own rules, never his cards), and the board dealt out against them
    const q = H.seats[v.agg], kq = q.kr || q.kn || q.k || {}, bb = Math.max(1, v.bb), call = Math.min(v.toCall, v.stack), us = [0.2, U_MID, 0.8];
    const pot0 = Math.max(bb, v.pot - call), dead = new Set(hole.concat(board)); let m0 = 0; const deck = []; for (let c = 0; c < 52; c++) if (!dead.has(c)) deck.push(c);
    const skOf = z => (z.kn || z.k || {}).sk, oSk = skOf(q) !== undefined && skOf(q) !== null ? skOf(q) : 0.5, edge = clamp01((k.sk - oSk) / 0.3);
    inLook = true; const sv = [lastRel, lastMis]; let win = 0, kept = 0;
    try {
      for (let t = 0; t < T.sgPostN; t++) {
        const i = Math.floor(r() * deck.length); let j = Math.floor(r() * (deck.length - 1)); if (j >= i) j++;
        const h = [deck[i], deck[j]], fake = { hole: h, x: q.x || {} };
        const vq = { street: v.street, toCall: 0, pot: pot0, stack: q.chips + (q.street || 0), bb, nOpp: 1, minTo: bb, maxTo: q.chips + (q.street || 0), cur: 0, mine: 0, pos: 0.5, raises: 0, agg: -1, s: tStrength(h, board) };
        const d = tDecide0(T, kq, vq, us[t % 3], fake, H, null); if (d[0] !== 'raise' && d[0] !== 'allin') continue;
        kept++;
        const rest = deck.filter(c => c !== h[0] && c !== h[1]), bd = board.slice(); while (bd.length < 5) { const z = Math.floor(r() * rest.length); bd.push(rest[z]); rest.splice(z, 1); }
        const a = bestAny(hole.concat(bd)), b = bestAny(h.concat(bd)); win += a > b ? 1 : a === b ? 0.5 : 0;
      }
    } finally { inLook = false; lastRel = sv[0]; lastMis = sv[1]; }
    if (kept < 8) return null;   // too few hands fit what he did: the ordinary rules decide
    const e = win / kept, covered = q.chips + (q.street || 0) >= v.stack + v.mine && call >= v.stack;
    const ev = e * (v.pot + call) - call - (covered ? T.sgSurv * edge * (0.3 + 0.7 * sL) * (1 - e) * (v.stack + v.mine) : 0);
    if (ev > 0) return call >= v.stack ? ['allin', v.maxTo] : ['call', 0];
    return ['fold', 0];
  }

  /** Optimal and the Prodigy */
  function tOpt(T, k, v, u, p, H, eq, rel, sL, raiseTo, bustCost, call, canRaise, n) {
    const pre = v.street === 0, pot = v.pot, pos = v.pos !== undefined ? v.pos : 0.5;
    let foldy = 0.5, cally = 0.5;   // the Prodigy: how readily the teams still in fold, and call
    if (k.prod && H) { const o = H.seats.filter(q => q !== p && !q.fold); if (o.length) { foldy = o.reduce((a, q) => { const z = q.kr || q.k || {}; return a + clamp01(0.3 + 0.5 * (z.care || 0.6) - 0.4 * (z.loose || 0.4) - (z.callB || 0) * 2); }, 0) / o.length; cally = 1 - foldy; } }
    const value = rel >= k.rth + 0.2 * Math.max(0, n - 1) * (pre ? 0 : 1) || (!pre && eq >= k.vbet);
    const sz = k.size * (k.prod ? 0.8 + 0.6 * cally : 1);
    if (call <= 0) {
      if (!canRaise) return ['check', 0];
      if (value) { const d = raiseTo(sz); if (d[0] !== 'allin' || eq * (pot + 2 * v.stack) - v.stack - bustCost(v.stack, eq) > 0) return d; }
      if (pre && pos >= 0.6 && rel >= k.steal * (1.2 - 0.3 * pos) && v.raises === 0) return raiseTo(0.8);   // a steal from a late seat
      if (!pre && v.street === 1 && n === 1 && H && H.lastAggPre === p && u < k.cbet * (k.prod ? 0.6 + 0.8 * foldy : 1)) return raiseTo(0.5);   // a continuation bet heads-up
      if (!pre && n === 1 && v.street === 3 && eq < 0.15 && u < 0.12 * (k.prod ? 2 * foldy : 1)) return raiseTo(0.6);   // a rare river bluff
      return ['check', 0];
    }
    const risk = call / Math.max(1, v.stack);
    const ev = eq * (pot + call) - call * (1 + 0.6 * T.fear * k.care * risk * (0.3 + 0.7 * sL)) - bustCost(call, eq);
    const commit = to => { const put = to - v.mine; if (put < 0.35 * v.stack) return true; const e2 = Math.pow(eq, 1.15); return e2 * (pot + call + 2 * v.stack) - v.stack - bustCost(v.stack, e2) > 0; };
    if (canRaise && rel >= k.rth + 0.6 + 0.3 * (v.raises || 0)) { const d = raiseTo(sz); if (commit(d[1])) return d; }
    if (ev >= 0) return call >= v.stack ? ['allin', v.maxTo] : ['call', 0];
    return ['fold', 0];
  }

  /* ---------------- one hand ----------------
     seats: [{ id, chips, k (style line), kn (this hand's numbers), x (situation), kr (the Prodigy's read of a person), human (p, v, H) -> [action, to] or null }]
     btn: the button's index in seats. cards: 2 per seat in seat order, then the five board cards. o: { T settings, bb, du (rolls), er (Optimal's boards), seen }.
     Changes each seat's chips; returns the hand H (hist: [id, action, chips in this street, street], board, pot). */
  /** step 6: one hand as a generator, so it can pause at a person's decision (his seat's human hook may be a generator that yields { need }).
      playHand runs it straight through (a person's hook must then answer at once, as the tests' scripted seats do). */
  function playHand(o, seats, btn, cards) {
    const g = playHandG(o, seats, btn, cards), x = g.next();
    if (!x.done) throw new Error('holdem: playHand cannot wait for a decision; use playSession or session');
    return x.value;
  }
  function* playHandG(o, seats, btn, cards) {
    const n = seats.length, T = o.T, bb = o.bb, sb = Math.max(1, Math.round(bb * T.sb));
    let c = 0; for (const p of seats) { p.hole = [cards[c++], cards[c++]]; p.c0 = p.chips; p.in = 0; p.street = 0; p.fold = false; p.all = false; p.seen = false; p.won = 0; p.acted = false; }
    const board = cards.slice(c, c + 5);
    const H = { board, shown: [], pot: 0, street: 0, hist: [], bb, sb, btn, seats, lastAgg: -1, lastAggPre: null };
    const put = (p, x) => { x = Math.min(x, p.chips); p.chips -= x; p.in += x; p.street += x; if (p.chips <= 0) p.all = true; return x; };
    const live = () => seats.filter(p => !p.fold), able = () => seats.filter(p => !p.fold && !p.all);
    if (n === 1) seats[0].seen = true;
    else {
      const sI = n === 2 ? btn : (btn + 1) % n, bI = (sI + 1) % n;   // heads-up: the button posts the small blind
      put(seats[sI], sb); put(seats[bI], bb); H.hist.push([seats[sI].id, 'sb', seats[sI].street, 0], [seats[bI].id, 'bb', seats[bI].street, 0]);
      for (let st = 0; st < 4 && live().length > 1; st++) {
        H.street = st; H.shown = st === 0 ? [] : board.slice(0, st + 2);
        if (st > 0) for (const p of seats) p.street = 0;
        let cur = st === 0 ? Math.max(...seats.map(p => p.street)) : 0, minR = bb, raises = 0; H.lastAgg = -1;
        for (const p of seats) p.acted = false;
        let i = st === 0 ? (n === 2 ? sI : (bI + 1) % n) : (n === 2 ? bI : (btn + 1) % n), guard = 0;
        if (able().length >= 2 || able().some(p => p.street < cur)) for (;;) {
          if (++guard > 400) break;
          const p = seats[i];
          if (!p.fold && !p.all && (!p.acted || p.street < cur)) {
            if (live().length <= 1) break;
            const toCall = cur - p.street, pot = seats.reduce((a, q) => a + q.in, 0), others = live().length - 1;
            const minTo = Math.min(p.street + p.chips, cur + minR), maxTo = p.street + p.chips;
            const v = { street: st, toCall, pot, stack: p.chips, bb, nOpp: others, minTo, maxTo, cur, mine: p.street, pos: n > 1 ? ((i - btn - 1 + n) % n) / (n - 1) : 1, raises, agg: H.lastAgg };
            let d = null;
            if (p.human) { const r = p.human(p, v, H); d = r && typeof r.next === 'function' ? yield* r : r; }
            if (d && o.seen) o.seen(p, st, d[0]);
            if (!d) { v.s = tStrength(p.hole, H.shown); d = tDecide(T, p.kn || p.k, v, o.du(), p, H, o.er); }
            let [a, amt] = d; const cue = d[2];
            if (a === 'fold' && toCall <= 0) a = 'check';
            if (a === 'bet') a = 'raise';
            if (a === 'raise' && !(amt > cur)) a = toCall > 0 ? 'call' : 'check';
            if (a === 'check' && toCall > 0) a = 'fold';
            if (a === 'fold') p.fold = true;
            else if (a === 'check') { /* nothing */ }
            else if (a === 'call') { put(p, toCall); if (p.chips <= 0) a = 'allin'; }
            else {   // raise or all-in: to a total this street
              const to = a === 'allin' ? maxTo : Math.max(minTo, Math.min(maxTo, Math.round(amt)));
              if (to <= cur) put(p, toCall);
              else { const inc = to - cur; put(p, to - p.street); if (inc >= minR) minR = inc; cur = Math.max(cur, p.street); raises++; H.lastAgg = i; if (st === 0) H.lastAggPre = p; for (const q of seats) if (q !== p) q.acted = false; }
              if (p.chips <= 0) a = 'allin'; else if (a === 'allin') a = 'call';
            }
            p.acted = true; H.hist.push(cue ? [p.id, a, p.street, st, cue] : [p.id, a, p.street, st]);
          }
          if (!seats.some(q => !q.fold && !q.all && (!q.acted || q.street < cur))) break;
          i = (i + 1) % n;
        }
        if (st === 0) for (const p of seats) p.seen = !p.fold;
      }
    }
    // the pots: side pots by what each put in; the best hand among those still in wins each, split evenly (odd chips from the button's left)
    const vals = seats.map(p => { const v = bestAny(p.hole.concat(board)); p.val = v; p.cat = catOf(v); return p.fold ? -1 : v; });
    const lv = [...new Set(seats.filter(p => !p.fold).map(p => p.in))].sort((x, y) => x - y); let prev = 0;
    for (let li = 0; li < lv.length; li++) {
      const L = lv[li], top = li === lv.length - 1;
      let pot = 0; for (const p of seats) pot += Math.max(0, Math.min(p.in, top ? Infinity : L) - Math.min(p.in, prev));   // (the last pot also takes the folded seats' chips above it)
      const el = seats.map((p, j) => j).filter(j => !seats[j].fold && seats[j].in >= L); let best = -1; for (const j of el) best = Math.max(best, vals[j]);
      const win = el.filter(j => vals[j] === best).sort((x, y) => ((x - btn - 1 + n) % n) - ((y - btn - 1 + n) % n)), share = Math.floor(pot / win.length);
      win.forEach((j, q) => { const w = share + (q < pot - share * win.length ? 1 : 0); seats[j].chips += w; seats[j].won += w; });
      prev = L;
    }
    H.pot = seats.reduce((a, p) => a + p.in, 0);
    return H;
  }

  /* ---------------- a table session ----------------
     o = {
       seed, key (the table's name, e.g. '1950|t2-1': each table gets its own streams),
       seats: [{ id, chips, style (a STYLES name), mgr (the manager's id, for his jitter; default the team id) }] in seat order (2 to 10 with chips),
       tables: instead of seats, several starting tables [[seats], ...] for a multi-table tournament (step 4b): one hand at every table per round,
         blinds from the whole event, then tables broken and balanced between rounds (moves, broke, finalTable in the result),
       tie: {id: number}, higher stays up when two teams bust in the same round from equal stacks, or end level on chips,
       btn: the team on the button before the first hand (it moves on one seat before hand 1), or omitted for a seeded draw,
       settings: changes to SETTINGS,
       mine: [team ids the person plays], dec: his decisions so far [{ a: 'fold'|'check'|'call'|'raise'|'allin', to }],
       auto: true lets the computer play his seats once his decisions run out (the shortcut), as: the style it plays them in (default his manager's),
       record: true keeps every hand (for the replay screen), stats: {} counts each team's play (for the lab)
     }
     Returns { done: true, order: [ids, champion first], chips: {id: chips}, hands, btn, busts: [{ id, hand }], hash, record } or,
     when the person must decide, { done: false, need: { id, hn, street, hole, board, pot, toCall, stack, minTo, maxTo, canCheck, canRaise, bb, nOpp, chips } }:
     add his decision to dec and call again (the whole session is played again from the start, so nothing is saved until it is over). */
  function playSession(o) {
    const g = runSession(o); let x = g.next();
    while (!x.done) { if (x.value.need) return { done: false, need: x.value.need }; x = g.next(); }
    return x.value;
  }
  /** step 6: the same session as a generator. It yields { need } when the person must decide (send his decision back with next(d), where
      d is { a, to } or a shortcut { auto: 'hand' | 'session', as }), and { tick } after each round when o.ticks is set. No replaying from the start.
      o.live (an object) is kept up to date: moves, broke, open tables, teams left, the hand number. o.recordFor: record only hands that team sits in. */
  const session = o => runSession(o);
  function* runSession(o) {
    const T = Object.assign({}, SETTINGS, o.settings || {}), seed = o.seed >>> 0, key = String(o.key || 'table'), MAXS = T.seatsMax;
    // step 4b: o.tables (several starting tables, a multi-table tournament) or o.seats (one table, as before)
    const groups = o.tables || [o.seats], multi = groups.length > 1, S = [], byId = {};
    groups.forEach(g => { for (const s of g) if (s.chips > 0) { const c = Object.assign({}, s, { chips: Math.round(s.chips) }); S.push(c); byId[c.id] = c; } });
    groups.forEach((g, j) => { const n = g.filter(s => s.chips > 0).length; if (n > MAXS) throw new Error('holdem: at most ' + MAXS + ' seats at a table (' + n + ' given' + (multi ? ' at table ' + (j + 1) : '') + ')'); });
    const ids = S.map(s => s.id); if (new Set(ids).size !== ids.length) throw new Error('holdem: a team is seated twice');
    const tieOf = id => (o.tie && o.tie[id] !== undefined ? o.tie[id] : 0);
    const tables = groups.map((g, j) => {
      const k = multi ? key + '#' + (j + 1) : key;
      return { j, ids: g.filter(s => s.chips > 0).map(s => s.id), btnId: multi ? undefined : o.btn, broken: false,
        cd: rngFor(seed, 'hold', k, 'cards'), du: rngFor(seed, 'hold', k, 'dice'), er: rngFor(seed, 'hold', k, 'eq'), bd: rngFor(seed, 'hold', k, 'btn') };
    });
    const mine = new Set(o.mine || []), dec = o.dec || []; let di = 0;
    const jit = (mgr, salt) => f => hash32(seed, 'tj:' + mgr + salt + ':' + f) / 2147483648 - 1;
    const base = {}, wild = {}, tilt = {}, rd = {}, won = {}, copyOf = {}, copyL = {};
    for (const s of S) { const m = s.mgr !== undefined ? s.mgr : s.id; base[s.id] = styleLine(s.style, jit(m, ''), T.jitter); if (s.skill !== undefined && s.skill !== null) base[s.id].sk = clamp01(s.skill / 100); s.mgr = m; tilt[s.id] = 0; won[s.id] = 0; rd[s.id] = [0, 0]; }
    let asLine = o.as && STYLES[o.as] ? styleLine(o.as, null, 0) : null, autoAll = false, autoHand = -1;
    const lineFor = (s, level) => {   // the Wildcard: a new common style at every level (owner, 15 Dec 2026)
      const b = base[s.id];
      if (b.copy) {   // step 10: the Copycat plays like whoever last beat him
        const nm = copyOf[s.id]; if (!nm) return b;
        return copyL[s.id] && copyL[s.id].copyAs === nm ? copyL[s.id] : (copyL[s.id] = Object.assign(styleLine(nm, jit(s.mgr, ''), T.jitter), { copyAs: nm, sk: b.sk }));
      }
      if (!b.wild) return b;
      const w = wild[s.id] || (wild[s.id] = {}); if (w[level]) return w[level];
      const nm = COMMON[hash32(seed, 'wild:' + key + ':' + s.mgr + ':' + level) % COMMON.length];
      return (w[level] = Object.assign(styleLine(nm, jit(s.mgr, ''), T.jitter), { wildAs: nm, sk: b.sk }));
    };
    const readOf = id => { const r = rd[id]; if (!r || r[0] < 10) return null; const vp = r[1] / r[0]; return { loose: clamp01((vp - 0.15) / 0.5), care: 1 - 0.6 * clamp01((vp - 0.15) / 0.5), bluff: 0.1 }; };
    const seen = (p, st, a) => { if (st === 0 && rd[p.id]) { rd[p.id][0]++; if (a !== 'fold' && a !== 'check') rd[p.id][1]++; } };   // what a person's play shows: hands, and hands he put chips in before the flop
    let hn = 0, curTable = 0;
    const humanFor = id => {
      if (!mine.has(id)) return null;
      return function* (p, v, H) {
        for (;;) {
          if (autoAll || autoHand === hn) { if (asLine) p.kn = tNow(Object.assign({}, asLine, { sk: base[id].sk }), p.x); return null; }
          let d;
          if (di < dec.length) d = dec[di++];
          else if (o.auto) { autoAll = true; continue; }
          else {
            const chips = {}; for (const s of S) chips[s.id] = s.chips;
            for (const q of H.seats) chips[q.id] = q.chips;
            d = yield { need: { id, hn, table: curTable, street: v.street, hole: p.hole.slice(), board: H.shown.slice(), pot: v.pot, toCall: Math.min(v.toCall, v.stack), stack: v.stack, minTo: v.minTo, maxTo: v.maxTo, canCheck: v.toCall <= 0, canRaise: v.maxTo > v.cur && v.stack > v.toCall, bb: H.bb, sb: H.sb, nOpp: v.nOpp, chips, used: di,
              level, btn: H.seats[H.btn].id, hist: H.hist.map(a => a.slice()), seats: H.seats.map(q => ({ id: q.id, c0: q.c0, chips: q.chips, in: q.in, fold: q.fold, all: q.all, style: lbl(q.k) })) } };
            if (!d) throw new Error('holdem: no decision given');
          }
          if (d.auto) { if (d.auto === 'hand') autoHand = hn; else autoAll = true; if (d.as !== undefined) asLine = d.as && STYLES[d.as] ? styleLine(d.as, null, 0) : null; continue; }
          return [d.a, d.to || 0];
        }
      };
    };
    const aliveAt = tb => tb.ids.filter(id => byId[id].chips > 0);
    const moves = [], broke = [];
    let finalTable = multi ? null : ids.slice();
    const live = o.live || {}; live.moves = moves; live.broke = broke; live.tableOf = id => { const tb = tables.find(tb => !tb.broken && tb.ids.indexOf(id) >= 0); return tb ? tb.j : -1; };
    /** the team that would post the big blind in this table's next hand: the one moved when tables are balanced (real tournament practice) */
    const nextBB = tb => {
      const al = aliveAt(tb); if (al.length < 3) return al[al.length - 1];
      let from = tb.btnId !== undefined && tb.ids.indexOf(tb.btnId) >= 0 ? tb.ids.indexOf(tb.btnId) : tb.ids.length - 1, b = -1;
      for (let k = 1; k <= tb.ids.length && b < 0; k++) { const id = tb.ids[(from + k) % tb.ids.length]; if (byId[id].chips > 0) b = al.indexOf(id); }
      return al[(b + 2) % al.length];
    };
    const moveTo = (id, from, to, why) => { from.ids.splice(from.ids.indexOf(id), 1); to.ids.push(id); moves.push({ hand: hn, id, from: from.j, to: to.j, why }); };
    /** between rounds: break tables while the teams left fit at one fewer table (at most MAXS a table), then even the tables out (no table more than one bigger than another) */
    function balance() {
      let open = tables.filter(tb => !tb.broken);
      const cnt = tb => aliveAt(tb).length, A = open.reduce((a, tb) => a + cnt(tb), 0), want = Math.max(1, Math.ceil(A / MAXS));
      while (open.length > want) {
        const gone = open.slice().sort((x, y) => cnt(x) - cnt(y) || y.j - x.j)[0];
        gone.broken = true; open = open.filter(tb => tb !== gone); broke.push({ hand: hn, table: gone.j });
        for (const id of aliveAt(gone)) moveTo(id, gone, open.slice().sort((x, y) => cnt(x) - cnt(y) || x.j - y.j)[0], 'break');
      }
      for (let guard = 0; guard < 100; guard++) {
        const by = open.slice().sort((x, y) => cnt(x) - cnt(y) || x.j - y.j), small = by[0], big = by.slice().sort((x, y) => cnt(y) - cnt(x) || x.j - y.j)[0];
        if (cnt(big) - cnt(small) < 2) break;
        moveTo(nextBB(big), big, small, 'balance');
      }
      if (!finalTable && open.length === 1) { finalTable = aliveAt(open[0]); live.finalAt = hn; }
    }
    let level = -1, step = -1, bb = 0, h = 2166136261;
    const busts = [], record = o.record ? [] : null, total = S.reduce((a, s) => a + s.chips, 0);
    live.record = record;
    for (;;) {
      const aliveAll = S.filter(s => s.chips > 0);
      live.left = aliveAll.length; live.open = tables.filter(tb => !tb.broken).length; live.final = !!finalTable; live.hn = hn;
      if (aliveAll.length <= 1 || hn >= T.maxHands) break;
      hn++;
      const stNow = Math.floor((hn - 1) / T.levelHands), lvNow = Math.min(T.blinds.length - 1, stNow);
      const scAll = aliveAll.map(s => s.chips).sort((x, y) => x - y), medAll = Math.max(1, scAll[scAll.length >> 1]);
      if (stNow !== step) { step = stNow; level = lvNow; bb = Math.max(T.minBB, Math.round(medAll * T.blinds[level])); }   // blinds set again at each level from the stacks still in (the whole event); step 9: the last level repeats, set again each time from the stacks (before, it froze, and long events dragged on for thousands of hands)
      const late = aliveAll.length <= 3 || (T.lateLevel && level >= T.blinds.length - 1), lost = [];
      for (const tb of tables) {
        if (tb.broken) continue;
        const alive = aliveAt(tb).map(id => byId[id]);
        if (alive.length < 2) continue;
        curTable = tb.j;
        const sc = alive.map(s => s.chips).sort((x, y) => x - y), med = Math.max(1, sc[sc.length >> 1]);
        let bi;   // the button moves to the next team still in after the last one
        if (tb.btnId === undefined || tb.btnId === null || tb.ids.indexOf(tb.btnId) < 0) bi = Math.floor(tb.bd() * alive.length);
        else { const from = tb.ids.indexOf(tb.btnId); bi = -1; for (let k = 1; k <= tb.ids.length && bi < 0; k++) { const id = tb.ids[(from + k) % tb.ids.length]; const j = alive.findIndex(s => s.id === id); if (j >= 0) bi = j; } }
        tb.btnId = alive[bi].id;
        const bub = alive.some(q => q.chips < 5 * bb);   // step 10: someone at the table is close to busting (the Bubble-boy)
        const seats = alive.map(s => {
          const k = lineFor(s, level), x = { lead: s.chips / med, tilt: tilt[s.id], won: won[s.id], bub: bub, late, sL: T.bustLeft }, hu = humanFor(s.id);
          return { id: s.id, chips: s.chips, k, kn: tNow(k, x), x, kr: hu ? readOf(s.id) : null, human: hu };
        });
        const need = 2 * seats.length + 5, deck = []; for (let i = 0; i < 52; i++) deck.push(i);
        for (let i = 0; i < need; i++) { const j = i + Math.floor(tb.cd() * (52 - i)), t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
        const cpu0 = autoAll;   // step 11: the computer plays this whole hand for you (a session or season shortcut); kept in the record for the fun facts
        const H = yield* playHandG({ T, bb, du: tb.du, er: tb.er, seen }, seats, bi, deck.slice(0, need));
        for (const p of seats) {
          byId[p.id].chips = p.chips;
          const t = p.k.tilt; if (tilt[p.id] > 0) tilt[p.id]--; if (t && p.in - p.won >= t.big * bb) tilt[p.id] = t.hands;
          const hr = p.k.hitrun; if (won[p.id] > 0) won[p.id]--; if (hr && p.won - p.in >= hr.big * bb) won[p.id] = hr.hands;   // step 10: Hit-and-run
          if (p.chips <= 0) lost.push({ p, table: tb.j });
        }
        { const w = seats.reduce((a, q) => q.won - q.in > (a ? a.won - a.in : 0) ? q : a, null);   // step 10: the Copycat copies the team that took his chips
          if (w) for (const p of seats) if (p !== w && base[p.id].copy && p.in > p.won) { const wk = w.k; const nm = wk.wildAs || wk.copyAs || wk.name; if (!STYLES[nm].copy) copyOf[p.id] = nm; }
        }
        if (o.stats) for (const p of seats) {
          const z = o.stats[p.id] || (o.stats[p.id] = { style: base[p.id].name, hands: 0, vpip: 0, pfr: 0, flops: 0, showdowns: 0, sdWon: 0, bets: 0, calls: 0 });
          z.hands++; if (p.seen) z.flops++;
          let vp = false, pr = false; for (const a of H.hist) if (a[0] === p.id) { if (a[3] === 0 && (a[1] === 'call' || a[1] === 'raise' || a[1] === 'allin')) vp = true; if (a[3] === 0 && (a[1] === 'raise' || (a[1] === 'allin' && a[2] > H.bb))) pr = true; if (a[1] === 'raise' || a[1] === 'allin') z.bets++; else if (a[1] === 'call') z.calls++; }
          if (vp) z.vpip++; if (pr) z.pfr++;
          if (!p.fold && seats.filter(q => !q.fold).length > 1) { z.showdowns++; if (p.won > 0) z.sdWon++; }
        }
        h = hashStep(h, (multi ? tb.j + '/' : '') + hn + '|' + tb.btnId + '|' + bb + '|' + H.board.join(',') + '|' + seats.map(p => p.id + ':' + p.hole.join(',') + ':' + p.chips).join(';') + '|' + H.hist.map(a => a.join(':')).join(';'));
        if (record && (o.recordFor === undefined || seats.some(p => p.id === o.recordFor))) record.push({ hn, table: tb.j, level, ft: !!finalTable, cpu: cpu0, bb: H.bb, sb: H.sb, btn: tb.btnId, board: H.board.slice(), hist: H.hist.map(a => a.slice()),
          seats: seats.map(p => ({ id: p.id, c0: p.c0, hole: p.hole.slice(), cat: p.cat, hand: HAND_NAMES[p.cat], seen: p.seen, in: p.in, won: p.won, fold: p.fold, chips: p.chips, style: lbl(p.k) })) });
      }
      // two or more out in one round (at one table or several): the smaller stack at the start of the hand finishes lower; then the tie-break (o.tie, higher stays up)
      lost.sort((x, y) => x.p.c0 - y.p.c0 || tieOf(x.p.id) - tieOf(y.p.id) || ids.indexOf(y.p.id) - ids.indexOf(x.p.id));
      for (const l of lost) busts.push({ id: l.p.id, hand: hn, table: l.table });
      const now = S.reduce((a, s) => a + s.chips, 0); if (now !== total) throw new Error('holdem: chips changed in hand ' + hn + ' (' + total + ' -> ' + now + ')');
      if (multi) balance();
      if (o.ticks) yield { tick: hn };
    }
    const still = S.filter(s => s.chips > 0).sort((x, y) => y.chips - x.chips || tieOf(y.id) - tieOf(x.id) || ids.indexOf(x.id) - ids.indexOf(y.id));
    const order = still.map(s => s.id).concat(busts.slice().reverse().map(b => b.id));
    const chips = {}; for (const g of groups) for (const s of g) chips[s.id] = 0; for (const s of S) chips[s.id] = s.chips;
    return { done: true, order, chips, hands: hn, btn: tables[0].btnId, busts, hash: h >>> 0, record, used: di, moves, broke, finalTable };
  }

  const api = { SETTINGS, STYLES, SHARES, COMMON, HAND_NAMES, pickStyle, playSession, session, playHand, bestAny, catOf, rankName: v => HAND_NAMES[catOf(v)],
    internals: { tDecide, tStrength, tNow, styleLine, eqPre, eqPost, eqRange, tStrong, tBigCall } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.PP = root.PP || {}; root.PP.holdem = api; }
})(typeof window !== 'undefined' ? window : globalThis);
