/* Poker Pyramid, step 7a: managers in the engine (design.md, "Managers and your career"; owner's decisions of 16 Dec 2026).
   Every team in the pyramid has a manager: a person with a famous name, a poker style (the team plays in his style; it moves with him),
   a skill number (rough, for step 10; it does not change play yet), an age, a loyalty and a reputation (0-100, shown as a level).

   The year, in order:
   - the off-season before a season (carousel, run when the season starts): every team re-bids for a manager each year (no contracts).
     Managers are taken in order of reputation, best first; each picks the team with the best mix of pay and team reputation (better
     managers care more about reputation); his own team's offer counts extra by his loyalty. A team takes a man only if he is clearly better
     than the manager it has (BAR reputation points), unless its job is open. A team bids at most its spare chips above the spending floor;
     pay is his asking price, or more when another team wants him too (up to the winner's bid). A team that can't pay its manager's ask loses
     him; a team nobody joins hires a brand-new manager for 2% of its income (paid even below the floor: it has no choice). Pay comes out of
     the team's chips after the season's income.
   - the season is played (each seat in its manager's style).
   - the season's end: each manager's season is recorded and judged (reputation; the team's opinion; sacking after a run of misses, never in
     his first two seasons at a club); team reputation is updated from where it finished; managers age and retire (from 64, all by 72).
   - between seasons: your job offers (offersFor) and your answer (answer), kept in G.jobs (part of the save).
   Everything comes from seeded streams, so the same seed and the same choices replay exactly. */
(function (root) {
  const PP = root.PP = root.PP || {};
  const HE = () => PP.holdem;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const gauss = u => { const a = Math.max(1e-9, u()), b = u(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b); };
  const r2 = v => Math.round(v * 100) / 100;

  /** the numbers (owner's decisions marked; the rest are starting guesses for step 9, Balance) */
  const CFG = {
    // manager reputation (owner, 16 Dec 2026): beating expectations 50%, goal met 20%, finish and promotion 15%, chip growth 10%, time at a club 5%
    w: { exp: 0.50, goal: 0.20, fin: 0.15, chips: 0.10, time: 0.05 },
    gain: 20,                 // a season's mark (about -1 to +1) moves reputation by up to this much (less near 0 and 100)
    // levels (owner): Fish, Grinder, Regular, Shark, High Roller, Legend, from 0, 20, 40, 60, 75, 90
    levels: [[0, 'Fish'], [20, 'Grinder'], [40, 'Regular'], [60, 'Shark'], [75, 'High Roller'], [90, 'Legend']],
    // team reputation (owner): top-heavy (each tier up worth double), the last 10 seasons count in full, older ones fade by 0.8 a season
    keep: 10, fade: 0.8,
    // sacking (owner: as Pyramid): the team's opinion is the decayed average of its season marks, newest first; sacked below -fire, never before grace seasons
    fire: 0.3, grace: 2,   boDecay: 0.7, boSpan: 10,
    // the market
    bar: 10,                  // a team replaces a manager it has only with one at least this many reputation points better
    upRep: 1, upMin: 0.5,    // ... at least double and 0.5 points higher than his own team's
    loyW: 0.6,                // loyalty 100 makes his own team's offer count 60% more to him
    repW: [0.5, 3],           // what team reputation is worth to a manager, in chips per point: 0.5 + 3 x his reputation / 100
    ask: [1, 0.004],          // a manager's asking pay: 1 + 0.004 x reputation squared (rep 30: 5, 60: 15, 90: 33); bidding wars push the best far higher
    share: [0.05, 0.35],      // the most a team will bid for him, as a share of its income: 0.05 + 0.35 x (rep / 100) squared
    brandNew: 0.02,           // owner: a brand-new manager costs 2% of the team's income
    rookies: 0.03,            // new managers looking for work each off-season, as a share of the teams (at least 8)
    lowFloor: 1,              // below the poker league: the floor is this share of the tier's average chips (owner: the tier average)
    maxOffers: 3,             // owner, 16 Dec 2026 (step 9): at most this many offers for you at once (was 5)
    learn: 1.0, learnSeasons: 10, fade: 0.6, fadeAge: 60,   // step 10: skill learnt a season in his first seasons in charge, and lost a season past 60 (each times 0.4-1.6)
    retire: 64, retireAll: 72, maxIdle: 4, maxHireAge: 66
  };
  const levelOf = rep => { let n = CFG.levels[0][1]; for (const [a, nm] of CFG.levels) if (rep >= a) n = nm; return n; };
  const ask = m => Math.round(CFG.ask[0] + CFG.ask[1] * m.rep * m.rep);
  const fameBand = s => s >= 75 ? 5 : s >= 60 ? 4 : s >= 45 ? 3 : s >= 30 ? 2 : 1;

  /* ---------------- people ---------------- */
  function state(G) {
    if (!G.mg) G.mg = { list: [], at: new Array(G.D.N).fill(-1), pool: [], you: -1, rep: new Array(G.D.N).fill(0), marks: new Array(G.D.N).fill(null), used: new Set(), taken: new Set(), paid: 0, ban: {} };
    if (!G.jobs) G.jobs = {};
    return G.mg;
  }
  function newManager(G, y, u, o) {
    const M = state(G), id = M.list.length, age = o.age, born = y - age;
    const m = { id, born, skill: Math.round(clamp(o.skill, 1, 99)), style: o.style || HE().pickStyle(u()), loy: 1 + Math.floor(u() * 100), rep: r2(clamp(o.rep, 0, 100)),
      team: -1, since: y, you: !!o.you, earned: 0, pay: 0, bo: [], car: [], jobs: [], idle: 0, out: false, first: y };
    if (o.you) { m.name = o.name || 'You'; m.fame = 0; m.field = ''; m.nb = born; m.mine = true; m.ix = o.ix || 0; }   // step 9b: your managers (the current one and the retired) are all 'mine'
    else { const nm = PP.names.one(G.seed, id, born, fameBand(m.skill), M.used, M.taken); m.name = nm.name; m.fame = nm.fame; m.field = nm.field; m.nb = nm.born; }
    M.list.push(m);
    return m;
  }
  /** the first managers (1920): spread around reputation 30, skill around 50 (reputation loosely follows skill, as if each had a past) */
  function firstManagers(G, y, n) {
    const u = PP.rngFor(G.seed, 'mgr-first', y), M = state(G);
    for (let i = 0; i < n; i++) { const skill = 50 + 15 * gauss(u); M.pool.push(newManager(G, y, u, { skill, rep: 30 + 0.6 * (skill - 50) + 12 * gauss(u), age: 38 + Math.floor(u() * 22) }).id); }
  }
  /** a new manager starting out (rookies in the pool, and the brand-new managers teams hire when nobody else comes) */
  const rookie = (G, y, u) => { const skill = 45 + 15 * gauss(u); return newManager(G, y, u, { skill, rep: 10 + 6 * gauss(u), age: 30 + Math.floor(u() * 16) }); };

  /* ---------------- the season's teams, tiers, floors and budgets ---------------- */
  /** { tier (0-based) of each team in season S, tier average chips } */
  function tiersOf(G, S) {
    const tier = {}, avg = [];
    const mid = [], bmid = [];
    S.tiers.forEach((tables, t) => { let s = 0, n = 0; const v = []; for (const tb of tables) for (const c of tb.seat) { tier[c] = t; s += G.chips[c]; n++; v.push(c); } avg[t] = n ? s / n : 0; mid[t] = PP.capBase(S, v, G.chips); bmid[t] = PP.bankMid(v.map(c => G.chips[c])); });
    return { tier, avg, mid, bmid };
  }
  /** the spending floor (owner, 16 Dec 2026): the poker league keeps next season's buy-in, plus the 200-chip relegation buy-in in tiers 3-5
      (the tiers that have a relegation table or heads-up); below the poker league a bid never takes a team below its tier's average chips. */
  function floorOf(G, y, T, c) {
    const t = T.tier[c];
    if (t < PP.LT) return PP.tierCap(y + 1, T.mid[t], G, t, T.bmid[t]) + (PP.LEAGUE[t].rel === 'out' ? 0 : PP.REL_CAP);
    return T.avg[t] * CFG.lowFloor;
  }
  /** the most team c will bid for manager m this off-season */
  function maxBid(G, y, T, c, m) {
    const spare = Math.max(0, G.chips[c] - floorOf(G, y, T, c)), inc = PP.income(G, c, y), q = m.rep / 100;
    // a team with no spare chips has no choice: it may still pay what a brand-new manager would cost (2% of income), to anyone who takes it
    let b = Math.max(Math.floor(Math.min(spare, (CFG.share[0] + CFG.share[1] * q * q) * inc)), noChoice(G, y, c));
    // owner, 16 Dec 2026: below the poker league a team may always keep its own manager for the price he would stay for (his ask), floor or not
    if (m.team === c && T.tier[c] >= PP.LT) b = Math.max(b, Math.min(G.chips[c], ask(m)));
    return b;
  }
  const noChoice = (G, y, c) => Math.max(0, Math.min(G.chips[c], Math.max(1, Math.round(CFG.brandNew * PP.income(G, c, y)))));
  /** what a team's reputation is worth to manager m, in chips */
  const repWorth = (G, m, c) => G.mg.rep[c] * (CFG.repW[0] + CFG.repW[1] * m.rep / 100);

  /** did he beat expectations last season (his season's mark above zero)? Only then do higher teams come for a manager in a job (design: offers
      come when you beat expectations; the same rule for computer managers) */
  const beat = m => { const r = m.car[m.car.length - 1]; return !!r && r.y === m.lastY && r.mark > 0; };
  /** a job ends: how = 'offer' (left for another team), 'replaced' (the team took a better man), 'unpaid', 'sacked', 'retired', 'team left' */
  function endJob(G, m, y, how, to) {
    const M = G.mg, c = m.team; if (c < 0) return;
    if (M.at[c] === m.id) M.at[c] = -1;
    m.jobs.push({ team: c, from: m.since, to: y - 1, how, next: to === undefined ? -1 : to });
    m.team = -1; m.bo = []; m.pay = 0;
    if (!m.you && !m.out && !M.pool.includes(m.id)) M.pool.push(m.id);
  }
  function startJob(G, m, c, y) {
    const M = G.mg;
    const i = M.pool.indexOf(m.id); if (i >= 0) M.pool.splice(i, 1);
    m.team = c; m.since = y; m.bo = []; m.idle = 0; M.at[c] = m.id;
  }

  /* ---------------- goals: from the team's score against its tier ---------------- */
  /** each team's goal this season: 'up' (win its table or tier: promotion, the poker league, or the World Poker Championship), 'top' (the top
      half), or 'stay' (avoid going down). From where its score would place it in the pyramid compared with the tier it is in. */
  function goals(G, S) {
    const D = G.D, y = S.year, ids = [], tier = {};
    S.tiers.forEach((tables, t) => tables.forEach(tb => tb.seat.forEach(c => { ids.push(c); tier[c] = t; })));
    const sizes = S.tiers.map(tables => tables.reduce((a, tb) => a + tb.seat.length, 0));
    // step 8b (owner, 16 Dec 2026): past 2025 there is no researched score, so the goal comes from the chips the team brings (S.c0)
    const rate = y > D.y1 ? c => S.c0[c] || 0 : c => D.score(c, y);
    const byScore = ids.slice().sort((a, b) => rate(b) - rate(a) || a - b), place = {};
    let k = 0; sizes.forEach((n, t) => { for (let i = 0; i < n; i++) place[byScore[k++]] = t; });
    const g = {}, B = S.tiers.length;
    for (const c of ids) {
      const t = tier[c], p = place[c];
      let goal = p < t ? 'up' : p > t ? 'stay' : 'top';
      if (t === 0) { const top = S.tiers[0][0].seat.slice().sort((a, b) => rate(b) - rate(a) || a - b); goal = top.indexOf(c) < 2 ? 'up' : p > 0 ? 'stay' : 'top'; }
      if (goal === 'stay' && t === B - 1) goal = 'top';   // nobody goes down from the bottom tier
      g[c] = goal;
    }
    return g;
  }
  const GOAL_TEXT = (goal, t, B) => goal === 'up' ? (t === 0 ? 'Win the World Poker Championship' : t === PP.LT ? 'Reach the poker league' : 'Win promotion')
    : goal === 'stay' ? (t < PP.LT ? (t === PP.LT - 1 ? 'Stay in the poker league' : 'Avoid relegation') : 'Avoid relegation') : 'Finish in the top half';

  /* ---------------- the off-season carousel (at the start of season S) ---------------- */
  function carousel(G, S) {
    if (S.mgrDone) return;
    const D = G.D, y = S.year, M = state(G), u = PP.rngFor(G.seed, 'mgr-car', y), ids = [];
    S.tiers.forEach(tables => tables.forEach(tb => tb.seat.forEach(c => ids.push(c))));
    const inS = new Set(ids);
    if (!M.list.length) firstManagers(G, y, Math.ceil(ids.length * 1.15));
    // your manager (created once you have a team)
    if (G.my != null && M.you < 0) { const e = mineList(G)[0], m = newManager(G, y, PP.rngFor(G.seed, 'mgr-you'), { skill: 50, rep: 10, age: e.age, you: true, name: e.name, ix: 0 }); m.team = -1; m.wait = G.my; M.you = m.id; G.my0 = G.my; }
    sync(G, S);   // step 9b: a retirement made before this season (and replayed from a save) happens here, before anything else
    const you = M.you >= 0 ? M.list[M.you] : null;
    // managers whose team is no longer in the pyramid go back to the pool
    if (you && S.offers === undefined) prepOffers(G, S);   // (your own team leaving is handled there)
    for (let c = 0; c < D.N; c++) if (M.at[c] >= 0 && !inS.has(c)) endJob(G, M.list[M.at[c]], y, 'team left');
    // new managers looking for work
    const nr = Math.max(8, Math.round(CFG.rookies * ids.length));
    if (S.year > D.y0) for (let i = 0; i < nr; i++) M.pool.push(rookie(G, y, u).id);
    const T = tiersOf(G, S), taken = new Set(), pay = {}, how = {};
    S.floor = {}; for (const c of ids) S.floor[c] = Math.round(floorOf(G, y, T, c));   // kept for the tests and the screens
    // you: your answer to last off-season's offers (G.jobs), or your team, or the team you wait for
    if (you) {
      const ans = G.jobs[y];
      let to = -1;
      if (ans !== undefined && ans >= 0 && (S.offers || []).some(o => o.team === ans)) to = ans;
      else if (you.team < 0 && you.wait === undefined && S.offers && S.offers.length) to = S.offers[0].team;   // no job: the best offer (declining needs a job)
      if (to >= 0) {
        const o = S.offers.find(x => x.team === to);
        if (you.team >= 0) endJob(G, you, y, 'offer', to);
        const inc = M.at[to]; if (inc >= 0) endJob(G, M.list[inc], y, 'replaced');
        startJob(G, you, to, y); delete you.wait; G.my = to; pay[to] = o.pay; taken.add(to);
      } else if (you.team < 0 && you.wait !== undefined && inS.has(you.wait)) {   // your team joins the pyramid: you take it
        const c = you.wait, inc = M.at[c]; if (inc >= 0) endJob(G, M.list[inc], y, 'replaced');
        startJob(G, you, c, y); delete you.wait; G.my = c; pay[c] = Math.min(ask(you), Math.max(maxBid(G, y, T, c, you), Math.round(CFG.brandNew * PP.income(G, c, y)))); taken.add(c);
      } else if (you.team >= 0 && inS.has(you.team)) {
        const c = you.team; pay[c] = Math.min(ask(you), Math.max(0, G.chips[c])); taken.add(c);   // prepOffers already let you go if your team couldn't pay you
      }
    }
    // the market: every computer manager at a team in the pyramid, and the pool
    const cands = [];
    for (const c of ids) { const id = M.at[c]; if (id >= 0 && !M.list[id].you) cands.push(M.list[id]); }
    for (const id of M.pool) { const m = M.list[id]; if (!m.out && y - m.born <= CFG.maxHireAge) cands.push(m); }
    cands.sort((a, b) => b.rep - a.rep || a.id - b.id);
    const open = new Set(ids.filter(c => !taken.has(c)));
    const incOf = c => { const id = M.at[c]; return id >= 0 ? M.list[id] : null; };
    const moved = new Set();   // incumbents already placed elsewhere (their old job is open)
    for (const m of cands) {
      let best = -1, bu = -Infinity, bb = 0, second = 0;
      const ban = M.ban[m.id];
      for (const c of open) {
        if (ban === c) continue;
        if (m.team >= 0 && c !== m.team && (!beat(m) || M.rep[c] < M.rep[m.team] * (1 + CFG.upRep) + CFG.upMin)) continue;   // a manager in a job only moves up: to a team with a clearly higher reputation
        const inc = incOf(c);
        if (inc && inc !== m && !moved.has(inc.id) && m.rep < inc.rep + CFG.bar) continue;   // the team keeps its man unless this one is clearly better
        const bid = maxBid(G, y, T, c, m); if (bid < ask(m)) continue;
        let U = bid + repWorth(G, m, c); if (c === m.team) U *= 1 + CFG.loyW * m.loy / 100;
        if (U > bu || (U === bu && c < best)) { if (best >= 0) second = Math.max(second, bb); best = c; bu = U; bb = bid; } else second = Math.max(second, bid);
      }
      if (best < 0) { if (m.team >= 0) { const c = m.team; how[c] = how[c] || (maxBid(G, y, T, c, m) < ask(m) ? 'unpaid' : 'replaced'); endJob(G, m, y, how[c]); } continue; }
      if (m.team !== best) {
        if (m.team >= 0) { const c = m.team; moved.add(m.id); endJob(G, m, y, 'offer', best); }
        const inc = incOf(best); if (inc && inc !== m) { moved.add(inc.id); endJob(G, inc, y, 'replaced'); }
        startJob(G, m, best, y);
      }
      pay[best] = Math.max(ask(m), Math.min(bb, second)); open.delete(best);
    }
    // teams nobody joined: a brand-new manager for 2% of income (owner), even below the floor
    for (const c of ids) if (!(c in pay)) {
      const inc = incOf(c); if (inc && !inc.you) endJob(G, inc, y, how[c] || 'unpaid');
      const m = rookie(G, y, u); m.brandNew = true; startJob(G, m, c, y);
      pay[c] = noChoice(G, y, c);
    }
    // pay, out of the team's chips after the season's income (owner)
    S.mgr = {}; S.pay = {}; S.goal = goals(G, S);
    for (const c of ids) {
      const m = M.list[M.at[c]], p = Math.max(0, Math.min(G.chips[c], pay[c] || 0)), pre = G.chips[c];
      if (m.team === c && m.since < y && T.tier[c] >= PP.LT && pre - p < S.floor[c]) (S.keep = S.keep || {})[c] = 1;   // kept below the floor (owner's rule)
      G.chips[c] -= p; M.paid += p; m.earned += p; m.pay = p; S.mgr[c] = m.id; S.pay[c] = p; S.c0[c] = G.chips[c];
    }
    // the pool: idle managers wait; too long idle or too old, they drop out of the game
    for (const id of M.pool.slice()) { const m = M.list[id]; if (++m.idle > CFG.maxIdle || y - m.born > CFG.maxHireAge) { m.out = true; m.gone = y; M.pool.splice(M.pool.indexOf(id), 1); } }
    M.ban = {};
    S.mgrDone = true;
  }

  /* ---------------- the season's end: careers, reputations, sacking, retiring ---------------- */
  /** each team's place in its group this season: the poker league ranks the whole tier, below it each table. [pos, n, group] */
  function places(S) {
    const out = {};
    S.tiers.forEach((tables, t) => {
      if (S.league && S.league[t]) { const o = S.league[t].order; o.forEach((c, i) => { out[c] = [i, o.length, o]; }); }
      else for (const tb of tables) tb.finish.forEach((c, i) => { out[c] = [i, tb.finish.length, tb.finish]; });
    });
    return out;
  }
  function seasonEnd(G, S) {
    if (S.mgrEnd || !S.played || !S.mgr) return;
    const D = G.D, y = S.year, M = state(G), P = places(S), B = S.tiers.length;
    const tierOf = {}; S.tiers.forEach((tables, t) => tables.forEach(tb => tb.seat.forEach(c => { tierOf[c] = t; })));
    const c1 = {}; S.tiers.forEach(tables => tables.forEach(tb => tb.finish.forEach((c, i) => { c1[c] = tb.c1[i]; })));
    const stack = c => tierOf[c] < PP.LT ? Math.min(S.c0[c], S.cap && S.cap[tierOf[c]] || PP.capFor(y)) : S.c0[c];
    const tmark = {};
    for (const c in S.mgr) {
      const cc = +c, m = M.list[S.mgr[c]], [pos, n, grp] = P[cc], t = tierOf[cc];
      const exp = grp.slice().sort((a, b) => stack(b) - stack(a) || PP.income(G, b, y) - PP.income(G, a, y) || a - b).indexOf(cc);
      const E = n > 1 ? (exp - pos) / (n - 1) : 0;
      const goal = S.goal[cc], fate = S.fate[cc], up = fate === 'up' || (t === 0 && pos === 0);
      const met = goal === 'up' ? pos === 0 : goal === 'stay' ? fate !== 'down' : pos < n / 2;
      const F = 0.7 * (n > 1 ? 1 - 2 * pos / (n - 1) : 1) + (up ? 0.3 : fate === 'down' ? -0.3 : 0);
      let gd = 0, g0 = 0; for (const x of grp) { gd += c1[x] - S.c0[x]; g0 += S.c0[x]; }
      const Cg = clamp(((c1[cc] - S.c0[cc]) - gd / grp.length) / Math.max(1, g0 / grp.length), -1, 1);
      const yrs = y - m.since + 1, Tm = Math.min(1, yrs / 10);
      const W = CFG.w, mark = W.exp * E + W.goal * (met ? 1 : -0.6) + W.fin * F + W.chips * Cg + W.time * Tm;
      const rep0 = m.rep;
      m.rep = r2(clamp(m.rep + CFG.gain * mark * (mark > 0 ? 1 - m.rep / 100 : m.rep / 100), 0, 100));
      m.bo.unshift(r2(0.7 * E + 0.3 * (met ? 1 : -0.6))); if (m.bo.length > CFG.boSpan) m.bo.length = CFG.boSpan;
      m.lastY = y;
      m.car.push({ y, team: cc, tier: t + 1, table: (S.tiers[t].find(tb => tb.seat.includes(cc)) || {}).names, fin: pos + 1, n, goal, goalText: GOAL_TEXT(goal, t, B), met,
        c0: S.c0[cc], c1: c1[cc], pay: S.pay[cc], fate: up && t === 0 ? 'champion' : fate, rep0, rep: m.rep, level: levelOf(m.rep), exp: r2(E), mark: r2(mark) });
      // team reputation: top-heavy (each tier up worth double), 100 for the World Poker Champion
      tmark[cc] = 100 * Math.pow(2, -(t + pos / n));
    }
    // team reputation: every team that has ever been in the pyramid gets this season's mark (0 when out of it)
    for (let c = 0; c < D.N; c++) {
      if (!G.ever[c] && !(c in tmark)) continue;
      const L = M.marks[c] || (M.marks[c] = []); L.push(tmark[c] || 0);
      let s = 0, w = 0; for (let k = 0; k < L.length; k++) { const wk = k < CFG.keep ? 1 : Math.pow(CFG.fade, k - CFG.keep + 1); s += wk * L[L.length - 1 - k]; w += wk; }
      M.rep[c] = r2(s / w);
    }
    // sacking (as Pyramid): the team's opinion over his seasons there, never in his first two
    const ur = PP.rngFor(G.seed, 'mgr-end', y);
    for (const c in S.mgr) {
      const m = M.list[S.mgr[c]]; if (m.team !== +c) continue;
      let s = 0, w = 0, k = 1; for (const v of m.bo) { s += k * v; w += k; k *= CFG.boDecay; }
      if (m.bo.length >= CFG.grace && w && s / w < -CFG.fire) { m.car[m.car.length - 1].sacked = true; M.ban[m.id] = m.team; endJob(G, m, y + 1, 'sacked'); }
    }
    // step 10 (owner, 16 Dec 2026): skill grows a little in a manager's first seasons in charge and slips a little after 60; yours too
    { const us = PP.rngFor(G.seed, 'mgr-skill', y);
      for (const m of M.list) {
        if (m.out) continue;
        const r1 = us(), r2 = us(), a = y + 1 - m.born;
        if (m.team >= 0) m.sn = (m.sn || 0) + 1;
        if (m.team >= 0 && m.sn <= CFG.learnSeasons) m.skill = Math.round(10 * clamp(m.skill + CFG.learn * (0.4 + 1.2 * r1), 1, 99)) / 10;
        if (a > CFG.fadeAge) m.skill = Math.round(10 * clamp(m.skill - CFG.fade * (0.4 + 1.2 * r2), 1, 99)) / 10;
      }
    }
    // age and retirement (computer managers only), in the pool too
    for (const m of M.list) {
      if (m.you || m.out) continue;
      const a = y + 1 - m.born;
      if (a >= CFG.retireAll || (a >= CFG.retire && ur() < 0.12 * (a - CFG.retire + 1))) {
        if (m.team >= 0) endJob(G, m, y + 1, 'retired');
        m.out = true; m.gone = y; const i = M.pool.indexOf(m.id); if (i >= 0) M.pool.splice(i, 1);
      }
    }
    S.mgrEnd = true;
  }

  /* ---------------- your offers (between seasons, for season S) ---------------- */
  /** Your offers for season S (before it starts): teams with a higher reputation than yours (any team when you have no job) whose manager is
      clearly worse than you (or whose job is open), that can pay your asking price above their floor: the same rule the market uses for
      computer managers. Best CFG.maxOffers (owner, step 9: 3) by team reputation. With no job you always get at least three. If your team can't pay you, you are let go. */
  function prepOffers(G, S) {
    const M = state(G), you = M.you >= 0 ? M.list[M.you] : null; S.offers = [];
    if (!you || S.mgrDone) return S.offers;
    const y = S.year, T = tiersOf(G, S), ids = Object.keys(T.tier).map(Number), a = ask(you);
    if (you.team >= 0 && T.tier[you.team] === undefined) endJob(G, you, y, 'team left');
    if (you.team >= 0 && maxBid(G, y, T, you.team, you) < a) { endJob(G, you, y, 'unpaid'); S.youUnpaid = true; }   // the same rule as for computer managers
    if (you.team < 0 && you.wait !== undefined) return S.offers;   // waiting for your first team to join
    const mine = you.team >= 0 && T.tier[you.team] !== undefined ? M.rep[you.team] : -1, jobless = you.team < 0;
    // the other men a team could get instead of you (as Pyramid: you are offered a job only where you are among the three it wants most):
    // better-rated managers who are free, or in a job and free to move up to it
    const rivals = M.list.filter(m => !m.you && !m.out && m.rep > you.rep && (m.team < 0 ? y - m.born <= CFG.maxHireAge : beat(m)));
    const among3 = c => { let k = 0; for (const m of rivals) { if (m.team === c || M.ban[m.id] === c) continue; if (m.team >= 0 && M.rep[c] < M.rep[m.team] * (1 + CFG.upRep) + CFG.upMin) continue; if (maxBid(G, y, T, c, m) < ask(m)) continue; if (++k >= 3) return false; } return true; };
    const list = [];
    for (const c of ids) {
      if (c === you.team) continue;
      const inc = M.at[c] >= 0 ? M.list[M.at[c]] : null, bid = maxBid(G, y, T, c, you);
      const ok = (jobless || (beat(you) && M.rep[c] > mine)) && (!inc || you.rep >= inc.rep + CFG.bar) && bid >= a && among3(c);
      list.push({ team: c, bid, ok, rank: (inc ? inc.rep : -1) - you.rep, trep: M.rep[c], tier: T.tier[c] + 1 });
    }
    let out = list.filter(o => o.ok).sort((p, q) => q.trep - p.trep || p.team - q.team).slice(0, CFG.maxOffers);
    if (jobless && out.length < 3) {   // owner: with no job, always at least three (the teams where you rank best, whatever they can pay)
      const more = list.filter(o => !out.includes(o)).sort((p, q) => p.rank - q.rank || q.trep - p.trep || p.team - q.team);
      while (out.length < 3 && more.length) out.push(more.shift());
    }
    const bids = out.map(o => o.bid).sort((p, q) => q - p);
    S.offers = out.map(o => ({ team: o.team, tier: o.tier, trep: o.trep, pay: o.ok ? Math.max(a, Math.min(o.bid, bids.find(b => b !== o.bid && b <= o.bid) || 0)) : Math.max(0, Math.min(o.bid, a)) }));
    return S.offers;
  }
  /** your offers for the season about to start (computed once; part of the replay, so it needs no saving) */
  function offersFor(G) { const S = G.seasons[G.seasons.length - 1]; if (S.mgrDone) return []; sync(G, S); if (S.offers === undefined) prepOffers(G, S); return S.offers; }
  /** your answer: a team from the offers (you move there), or -1 (decline: free, but only while you have a job) */
  function answer(G, team) {
    const S = G.seasons[G.seasons.length - 1], M = state(G), you = M.list[M.you];
    if (S.mgrDone) throw new Error('Offers are answered before the season starts');
    sync(G, S);
    const offs = offersFor(G);
    if (team >= 0 && !offs.some(o => o.team === team)) throw new Error('That team has not made you an offer');
    if (team < 0 && you.team < 0) throw new Error('You have no job: take one of the offers');
    G.jobs[S.year] = team;
  }

  /* ---------------- step 9b: your manager's name, and retiring (owner, 16 Dec 2026) ----------------
     G.mine is the list of your managers, oldest first: { name, age, ret }. 'age' is his age when he started with you (the season he starts),
     'ret' the season before which you retired him (the next entry starts then). It is saved, so a reload replays exactly: the retirement is
     applied at the same moment (before that season's carousel), in the same order as when you did it. The old manager keeps his page, his
     career and his place in every team's history for good; he is out of the game (age fixed at his retirement, never returns). */
  const NAME_MAX = 30, AGE_MIN = 18, AGE_MAX = 70;
  const mineList = G => G.mine || (G.mine = [{ name: 'You', age: 40 }]);
  const cleanName = n => String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  const cleanAge = a => clamp(Math.round(+a || 40), AGE_MIN, AGE_MAX);
  /** name your manager (and choose his age) before the first season starts; the name 'You' and age 40 are the old defaults */
  function setMine(G, name, age) {
    if (G.mg && G.mg.you >= 0) throw new Error('Your manager has already started: rename him instead');
    G.mine = [{ name: cleanName(name) || 'You', age: cleanAge(age) }];
  }
  /** rename your current manager (any time); the new name shows everywhere, in the past too */
  function rename(G, name) {
    const n = cleanName(name); if (!n) throw new Error('Type a name for your manager');
    const M = G.mg, you = M && M.you >= 0 ? M.list[M.you] : null, L = mineList(G);
    const e = you ? L[you.ix] : L[L.length - 1];
    e.name = n; if (you) you.name = n;
    return n;
  }
  /** why you can't retire him now ('' when you can): only between seasons, and only a manager who has managed a season */
  function whyNotRetire(G) {
    const M = G.mg, you = M && M.you >= 0 ? M.list[M.you] : null, S = G.seasons[G.seasons.length - 1];
    if (!you) return 'Your manager starts when the first season starts';
    if (S.mgrDone) return 'You can retire him between seasons: finish this season first';
    if (!you.car.length) return 'He has not managed a season yet';
    return '';
  }
  /** retire your manager before the season about to start, and start a new one (his name, his age 18-70; he always starts at Fish) */
  function retire(G, name, age) {
    const why = whyNotRetire(G); if (why) throw new Error(why);
    const n = cleanName(name); if (!n) throw new Error('Type a name for your new manager');
    const S = G.seasons[G.seasons.length - 1], M = G.mg, you = M.list[M.you], L = mineList(G);
    offersFor(G);   // the old manager's offers are always worked out first, so a replay does the same (it may let him go, unpaid)
    L[you.ix].ret = S.year; L.push({ name: n, age: cleanAge(age) });
    doRetire(G, S, L[you.ix + 1]);
  }
  function doRetire(G, S, e) {
    const M = G.mg, old = M.list[M.you], y = S.year;
    if (old.team >= 0) endJob(G, old, y, 'retired');   // (his team hires through the carousel like any team that lost its manager)
    old.you = false; old.out = true; old.gone = y - 1; delete old.wait;
    const ix = old.ix + 1, m = newManager(G, y, PP.rngFor(G.seed, 'mgr-you', ix), { skill: 50, rep: 10, age: e.age, you: true, name: e.name, ix });
    m.team = -1;   // he has no job: he takes one of the offers (with no job you always get at least three)
    M.you = m.id; delete G.jobs[y]; S.offers = undefined;
  }
  /** apply retirements the save says were made before season S (a fresh replay reaches them here) */
  function sync(G, S) {
    const M = G.mg; S = S || G.seasons[G.seasons.length - 1];
    if (!M || M.you < 0 || S.mgrDone || !G.mine) return;
    for (;;) {
      const you = M.list[M.you], e = G.mine[you.ix];
      if (!e || e.ret !== S.year || !G.mine[you.ix + 1]) return;
      if (S.offers === undefined) prepOffers(G, S);   // as retire() does first
      doRetire(G, S, G.mine[you.ix + 1]);
    }
  }
  /** offers waiting for your answer before the season about to start. With 'decline offers automatically' on (owner, step 9b) a manager with a
      job has none waiting (no answer means he stays); with no job you must always choose. */
  function waiting(G) {
    const S = G.seasons[G.seasons.length - 1], M = G.mg;
    if (G.my == null || S.played || S.mgrDone || !M || M.you < 0 || G.jobs[S.year] !== undefined) return [];
    sync(G, S);
    const you = M.list[M.you], offs = offersFor(G);
    return G.autoDecline && you.team >= 0 ? [] : offs;
  }

  /* ---------------- reading ---------------- */
  const mgrOf = (G, c) => { const M = G.mg; return M && M.at[c] >= 0 ? M.list[M.at[c]] : null; };
  /** the style team c plays in: its manager's (before managers exist, the step 4 stand-in) */
  function styleOf(G, c) { const m = mgrOf(G, c); return m ? m.style : PP.stubManagerStyle(G, c); }
  /** step 10: the skill team c plays with (its manager's; none before managers exist) */
  const skillOf = (G, c) => { const m = mgrOf(G, c); return m ? m.skill : undefined; };
  /** step 10 (owner, 16 Dec 2026): skill is shown only as a rough word, on the manager page */
  const SKILL_WORDS = [[80, 'Elite'], [65, 'Strong'], [50, 'Good'], [35, 'Average'], [0, 'Weak']];
  const skillWord = s => { for (const [v, w] of SKILL_WORDS) if (s >= v) return w; return 'Weak'; };
  const seatMgr = (G, c) => { const m = mgrOf(G, c); return m ? 'm' + m.id : c; };
  const byId = (G, id) => G.mg && id >= 0 ? G.mg.list[id] : null;
  const you = G => G.mg && G.mg.you >= 0 ? G.mg.list[G.mg.you] : null;
  const teamRep = (G, c) => G.mg ? G.mg.rep[c] : 0;
  const namedAfter = m => m && m.fame ? 'Named after ' + m.name + ': ' + m.field + ', born ' + m.nb : '';

  PP.mgr = { setMine, rename, retire, whyNotRetire, waiting, sync, NAME_MAX, AGE_MIN, AGE_MAX, noChoice, CFG, levelOf, ask, carousel, seasonEnd, offersFor, answer, styleOf, skillOf, skillWord, SKILL_WORDS, seatMgr, mgrOf, byId, you, teamRep, namedAfter, goals, GOAL_TEXT, floorOf, tiersOf, maxBid };
})(typeof window !== 'undefined' ? window : globalThis);
