/* Poker Pyramid, step 1 (reshaped in step 4b for the poker league, tiers 1-5): the pyramid of tables, seasons with RANDOM finishes (a stand-in until the Hold'em table arrives in step 3).
   Rules from docs/design.md: 6-max tables; tier 1 one national table, each tier below has twice the tables, each covering a smaller region;
   champion up, bottom two down; teams join at founding (or 1920); a hiatus (score 0) brings no income; a busted team with no income leaves
   and comes back when it has income again; a new tier opens when the bottom one overflows. */
(function (root) {
  const PP = root.PP = root.PP || {};
  // step 7a: managers (src/managers.js) and their famous names (src/names.js); the page includes them, node loads them here
  if (typeof module !== 'undefined' && module.exports && typeof require === 'function') { if (!PP.names) PP.names = require('./names.js'); if (!PP.mgr) require('./managers.js'); if (!PP.history) require('./history.js'); if (!PP.flavour) require('./flavour.js'); }
  const SEATS = 6, MIN_SEATS = 4;   // owner, 16 Dec 2026: a division never has fewer than 4 teams
  /** step 4b, the poker league (design.md, "The pyramid", owner 16 Dec 2026): tiers 1-5, 130 teams, a fixed number of starting tables each.
      down: how many go down; rel: 'out' (the first team out goes down), 'hu' (heads-up of the first out at each table), 'table' (a relegation table of them) */
  const LEAGUE = [{ n: 8, tables: 1, down: 1, rel: 'out' }, { n: 10, tables: 1, down: 1, rel: 'out' }, { n: 16, tables: 2, down: 1, rel: 'hu' },
    { n: 32, tables: 4, down: 1, rel: 'table' }, { n: 64, tables: 8, down: 2, rel: 'table' }];
  const LT = LEAGUE.length, LEAGUE_SIZE = LEAGUE.reduce((a, l) => a + l.n, 0);

  /** How many teams each tier holds when M teams are in the pyramid: the poker league's five tiers (8, 10, 16, 32, 64), then tier 6 with
      2 tables of 6 and every tier below twice the tables, full except the bottom one, which holds the rest. If that leaves the bottom with
      fewer than 4 teams (owner, 16 Dec 2026: the minimum for a division), that tier doesn't open yet: its teams stay in the tier above as
      extra seats (some tables there have 7) until there are enough; then the usual overflow relegates the extras. */
  function tierSizes(M) {
    const s = []; let left = M;
    for (let t = 0; t < LT && left > 0; t++) { const n = Math.min(LEAGUE[t].n, left); s.push(n); left -= n; }
    for (let t = LT; left > 0; t++) { const n = Math.min(SEATS * (2 << (t - LT)), left); s.push(n); left -= n; }
    const B = s.length;
    if (B > LT + 1 && s[B - 1] < MIN_SEATS) s[B - 2] += s.pop();
    return s;
  }
  /** Tables in a tier: the poker league's starting tables (1, 1, 2, 4, 8); tier 6 has 2, each tier below twice as many; the bottom tier
      (below the poker league) uses as few tables as keep every table at 6 or fewer. */
  const tableCount = (sizes, t) => t < LT ? LEAGUE[t].tables : t < sizes.length - 1 || sizes[t] >= SEATS * (2 << (t - LT)) ? (2 << (t - LT))   // a full tier, or one holding extra teams (7 at some tables)
    : Math.max(1, Math.min(Math.ceil(sizes[t] / SEATS), Math.floor(sizes[t] / MIN_SEATS)));   // the bottom tier: tables of 4 to 7

  /* ---------------- a new game: the 1920 placement ---------------- */
  function newGame(D, seed) {
    const y = D.y0, N = D.N;
    const G = { D, seed: seed >>> 0, my: null, log: {}, auto: {}, autoRest: {}, year: y, played: false, chips: new Array(N).fill(0), inP: new Array(N).fill(false),
      ever: new Array(N).fill(false), timesLeft: new Array(N).fill(0), seasons: [] };
    const active = [];
    for (let i = 0; i < N; i++) if (D.joinYear(i) <= y && D.score(i, y) > 0) active.push(i);
    const byScore = (a, b) => D.score(b, y) - D.score(a, y) || a - b;
    const sizes = tierSizes(active.length);
    let rest = active.slice(), tiers = [];
    for (let t = 0; t < sizes.length; t++) {
      const k = tableCount(sizes, t);
      if (t < LT) {   // the poker league: the best scores in the country fill it in order, tiers 3-5's tables by region
        const pick = rest.slice().sort(byScore).slice(0, sizes[t]), take = new Set(pick);
        tiers.push(PP.partition(D, pick, k)); rest = rest.filter(c => !take.has(c)); continue;
      }
      if (t === sizes.length - 1) { tiers.push(PP.partition(D, rest, k)); break; }
      // below the poker league: split the remaining teams into k regions, and take the best from each.
      const groups = PP.partition(D, rest, k), take = new Set(), tier = [];
      let quota = sizes[t];
      groups.forEach((g, j) => {
        const want = Math.floor(quota / (k - j)); quota -= want;
        const pick = g.slice().sort(byScore).slice(0, want);
        pick.forEach(c => take.add(c)); tier.push(pick);
      });
      tiers.push(tier); rest = rest.filter(c => !take.has(c));
    }
    for (const c of active) { G.inP[c] = true; G.ever[c] = true; G.chips[c] = D.score(c, y); }
    const arr = {}; for (const c of active) arr[c] = 'placed';
    G.seasons.push(makeSeason(G, y, tiers, arr, { joined: [], returned: [], left: [], newTier: false }));
    return G;
  }

  /* ---------------- step 8b, endless mode (owner, 16 Dec 2026): past the last researched season (2025) there are no scores, so each
     season's income is prize money for the season just played: 1,000 for the World Poker Champion, sliding smoothly down to 50 (step 9; was 10) for last place
     in the bottom tier. Each tier covers an equal step on that sliding scale (×0.01^(1/tiers)); a team's place is its place in its tier (the
     poker league) or at its table (below it), so every table's winner gets its tier's top prize. No team leaves and none joins after 2025. */
  const PRIZE_TOP = 1000, PRIZE_BOTTOM = 50;   // step 9 (owner, 16 Dec 2026): the bottom prize 50 (was 10), so the bottom tiers aren't starved in endless mode
  /* the second income, legacy (owner, 16 Dec 2026): fixed when 2025 ends, for every team: 5 × its team reputation then (0-100), plus half its
     average yearly income from its first season to 2025 (hiatus years count as 0). The history part goes first: in full in 2026, then 99%,
     98% … down to 10% in 2116, while the reputation part stays in full; then the reputation part falls the same way, 99% in 2117 down to 10%
     in 2206. Both stay at 10% for good after that. */
  const LEGACY_REP = 5, LEGACY_AVG = 0.5, LEGACY_STEP = 0.01, LEGACY_FLOOR = 0.10;
  function legacyBase(G) {
    const D = G.D, rep = [], avg = [];
    for (let c = 0; c < D.N; c++) {
      let s = 0, n = 0; for (let y = D.joinYear(c); y <= D.y1; y++) { s += D.score(c, y); n++; }
      rep.push(LEGACY_REP * PP.mgr.teamRep(G, c)); avg.push(n ? LEGACY_AVG * s / n : 0);
    }
    return { rep, avg };
  }
  /** the shares of the legacy paid in season y: [history part, reputation part]. History: 1 in 2026 … 0.10 from 2116; reputation: 1 until
      2116, then 0.99 in 2117 … 0.10 from 2206 */
  const legacyShare = (D, y) => {
    const n = y - D.y1 - 1, steps = Math.round((1 - LEGACY_FLOOR) / LEGACY_STEP);   // 90 steps of 1 point
    return [Math.max(LEGACY_FLOOR, 1 - LEGACY_STEP * n), Math.max(LEGACY_FLOOR, Math.min(1, 1 - LEGACY_STEP * (n - steps)))];
  };
  /** team c's legacy income in season y (endless mode only), in whole chips */
  const legacyIncome = (G, c, y) => !G.legacy || y <= G.D.y1 ? 0 : Math.round(G.legacy.avg[c] * legacyShare(G.D, y)[0] + G.legacy.rep[c] * legacyShare(G.D, y)[1]);
  function prizeMoney(G, S) {
    const B = S.tiers.length, out = {}, r = PRIZE_BOTTOM / PRIZE_TOP;
    const amt = (t, p, n) => Math.round(PRIZE_TOP * Math.pow(r, (t + (n > 1 ? p / (n - 1) : 0)) / B));
    S.tiers.forEach((tables, t) => {
      const lg = S.league && S.league[t];
      tables.forEach(tb => { const order = lg ? lg.order : tb.finish; tb.finish.forEach(c => { out[c] = amt(t, order.indexOf(c), order.length); }); });
    });
    return out;
  }
  /** the game's last season: 2025 in the standard game, none in endless mode */
  const lastYear = G => G.endless ? Infinity : G.D.y1;
  /** a team's income in season y: its researched score up to 2025, then the prize money it was paid for the season before (endless mode) */
  function income(G, c, y) {
    if (y <= G.D.y1) return G.D.score(c, y);
    const S = G.seasons[y - G.D.y0]; return (S && S.year === y && S.income[c]) || 0;
  }

  function makeSeason(G, y, tiers, arrival, ev, prize) {
    const D = G.D;
    const season = { year: y, played: false, events: ev, arrival, tiers: tiers.map((tables, t) => tables.map(ids => ({ seat: ids.slice(), finish: null, c0: null, c1: null }))) };
    season.tiers.forEach((tables, t) => {
      const names = PP.nameTier(D, t, tables.map(tb => tb.seat));
      tables.forEach((tb, j) => { tb.names = names[j]; });
    });
    season.c0 = {}; for (const tables of tiers) for (const ids of tables) for (const c of ids) season.c0[c] = G.chips[c];
    season.income = {}; for (const c in season.c0) season.income[c] = prize ? prize[c] || 0 : D.score(+c, y);
    return season;
  }

  /* ---------------- a season, played at the Hold'em table (step 4) ---------------- */
  /** Step 4's stand-in style for a team (from the seed and the team's id). Since step 7a every team plays in its manager's style
      (PP.mgr.styleOf); this is only used before a game has managers (a preview of a new game). */
  function stubManagerStyle(G, c) {
    return PP.holdem.pickStyle(PP.rngFor(G.seed, 'stub-manager-style', c)());
  }
  /** design.md, "A season" (owner, 15-16 Dec 2026): the poker league (tiers 1-5) plays tournaments to one winner with a capped buy-in;
      every tier below plays enough hands for the button to go round twice (BAL.lowHands) with the full stack. */
  const TOP_TIER_CAP = 1000;        // the poker league's buy-in maximum; chips above it sit out, unaffected, and return to the team after the session
  const EARLY_CAP = 500, EARLY_CAP_UNTIL = 1980;   // owner, 16 Dec 2026: a smaller cap in the early years, so teams keep a reserve for the relegation buy-in (switch year: see design.md)
  const capFor = y => y < EARLY_CAP_UNTIL ? EARLY_CAP : TOP_TIER_CAP;
  /** step 9 (owner, 16 Dec 2026): the poker league's buy-in grows with the tier's wealth: the larger of the year's cap (500/1,000)
      and BAL.capShare of the tier's average bank at the start of the season, rounded to 100 */
  const BAL = {
    capBy: 'income', capShare: 5,   // owner, 16 Dec 2026: the buy-in is 5 years of the tier's average income (other bases, for the labs: 'median' or 'avg' bank, capShare then a share)
    capFrom: 1980,                  // owner, 16 Dec 2026 (found in the play-through): the income-based buy-in applies from 1980; before it the flat 500, so early teams keep a reserve
    upkeep: 0.02,                   // owner, 16 Dec 2026: endless mode only, the share of every bank lost each off-season
    endlessBank: 0,                 // endless mode, for the labs: the buy-in is also at least this share of the tier's middle bank
    lowHands: 'twice',              // owner, 16 Dec 2026: hands a table below the poker league: enough for the button to go round twice (2 x the teams at the table); a number for the labs
    lowBlinds: [0.02, 0.04, 0.08], lowLevel: 4, // step 9 (option B): below the poker league: blind levels (big blind as a share of the middle stack) and hands per level (null: holdem.js's defaults)
    topBlinds: [0.02, 0.04, 0.08, 0.15, 0.25], topLevel: 6  // owner, 16 Dec 2026 (option Y): the same for the poker league's main events and relegation tables
  };
  const lowHandsFor = n => BAL.lowHands === 'twice' ? 2 * n : BAL.lowHands;
  const setLow = n => Object.assign({ maxHands: lowHandsFor(n) }, BAL.lowBlinds ? { blinds: BAL.lowBlinds } : {}, BAL.lowLevel ? { levelHands: BAL.lowLevel } : {});
  const setTop = () => Object.assign({ maxHands: TOP_TIER_MAX_HANDS }, BAL.topBlinds ? { blinds: BAL.topBlinds } : {}, BAL.topLevel ? { levelHands: BAL.topLevel } : {});
  const bankMid = v => { if (!v.length) return 0; if (BAL.capBy === 'avg') return v.reduce((a, b) => a + b, 0) / v.length; const w = v.slice().sort((a, b) => a - b), h = w.length >> 1; return w.length % 2 ? w[h] : (w[h - 1] + w[h]) / 2; };
  /** what the cap is a share of: the tier's middle (or average) bank, or (capBy 'income') its average income this season */
  const capBase = (S, ids, chips) => BAL.capBy === 'income' ? ids.reduce((a, c) => a + ((S.income && S.income[c]) || 0), 0) / Math.max(1, ids.length) : bankMid(ids.map(c => chips[c]));
  // endless mode (owner, step 9): a tier's buy-in never falls below its 2025 size, so poker-league events keep real chips at stake
  const tierCap = (y, avg, G, t, bmid) => { const S25 = G && y > G.D.y1 ? G.seasons[G.D.y1 - G.D.y0] : null;
    return Math.max(capFor(y), y < BAL.capFrom ? 0 : Math.round(BAL.capShare * (avg || 0) / 100) * 100, S25 && S25.cap && S25.cap[t] || 0, S25 ? Math.round(BAL.endlessBank * (bmid || 0) / 100) * 100 : 0); };
  const REL_CAP = 200;              // the second buy-in for a relegation table or heads-up, from the team's bank (less if that's all it has)
  const TOP_TIER_MAX_HANDS = 20000; // effectively unlimited: the session plays until only the champion has chips (a finite cap so a bug can't hang it)
  // hands below the poker league: BAL.lowHands (step 9)

  /** The tie-break (design.md, owner 16 Dec 2026), as one number per team (higher stays up): the team's rating for the year (its researched
      score, a whole number), then its team reputation (step 7a; 0-100, to 0.01), then a seeded coin flip. */
  function tieBreak(G, y) {
    const D = G.D, tie = {};
    for (let c = 0; c < D.N; c++) tie[c] = income(G, c, y) + Math.round(PP.mgr.teamRep(G, c) * 100) / 10001 * 0.99 + PP.hash32(G.seed, 'tie:' + y + ':' + c) / 4294967296 * 1e-6;
    return tie;
  }

  /** One poker-league tier: a tournament across its starting tables down to one winner, then the relegation (design.md, "The pyramid"). */
  /** step 6: a session that may hold the person's team (G.my). Without it, plays straight through. With it, yields the engine's events
      ({ need } with key, label and live added; { tick }) and keeps the person's decisions in G.log[key] (the save). In a season the
      computer plays for him (G.auto has the year: its value is the shortcut's style, '' = his manager's), it plays his seat too; after a
      'season' shortcut (G.autoRest has the year) it plays his later sessions that season. His hands
      are recorded (S.mine) only in seasons he plays himself. */
  function* session(G, S, o, label, tk) {
    const has = G.my != null && (o.tables || [o.seats]).some(g => g.some(s => s.id === G.my && s.chips > 0));
    if (!has) { if (!tk) return PP.holdem.playSession(o); o.ticks = true; return yield* PP.holdem.session(o); }   // tk: the page wants a tick every round, to stay responsive
    const key = o.key, own = !(S.year in G.auto), log = G.log[key] || (G.log[key] = []), live = {};
    const rest = S.year in G.autoRest;
    Object.assign(o, { mine: [G.my], dec: log.slice(), auto: !own || rest, as: own ? (rest ? G.autoRest[S.year] || undefined : undefined) : G.auto[S.year] || undefined, ticks: true, live });
    if (own) Object.assign(o, { record: true, recordFor: G.my });
    const ses = { key, label, live, record: null, res: null };
    if (own) (S.mine = S.mine || []).push(ses);
    const g = PP.holdem.session(o); let x = g.next(), back;
    while (!x.done) {
      back = undefined;
      if (x.value.need) {
        Object.assign(x.value, { key, label, live, ses });
        back = yield x.value;
        if (back && back.auto === 'season') { G.autoRest[S.year] = back.as || ''; back = { auto: 'session', as: back.as || '' }; }
        if (back) log.push(back);
      } else yield x.value;
      x = g.next(back);
    }
    ses.res = x.value; ses.record = x.value.record;
    if (!log.length) delete G.log[key];
    return x.value;
  }
  function* playLeagueTier(G, S, t, tie, tk) {
    const D = G.D, tables = S.tiers[t], L = LEAGUE[t], start = {}, sitOut = {}, home = {};
    const ids = tables.flatMap(tb => tb.seat), cap = tierCap(S.year, capBase(S, ids, G.chips), G, t, bankMid(ids.map(c => G.chips[c])));
    (S.cap || (S.cap = []))[t] = cap;
    const groups = tables.map((tb, j) => tb.seat.map(c => {
      start[c] = G.chips[c]; home[c] = j;
      const stake = Math.min(G.chips[c], cap); sitOut[c] = G.chips[c] - stake;
      return { id: c, chips: stake, style: PP.mgr.styleOf(G, c), mgr: PP.mgr.seatMgr(G, c), skill: PP.mgr.skillOf(G, c) };
    }));
    const key = S.year + '|t' + (t + 1);
    const res = yield* session(G, S, Object.assign({ seed: G.seed, key, tie, settings: setTop() }, groups.length > 1 ? { tables: groups } : { seats: groups[0] }), { kind: 'main', t, name: tables[0].names.tier, tables: groups.length }, tk);
    // a team with no chips at all can't buy in: it counts as out before the first hand (worst tie-break first)
    const none = tables.flatMap(tb => tb.seat).filter(c => !(start[c] > 0)).sort((a, b) => tie[a] - tie[b]);
    const main = res.order.filter(c => start[c] > 0).concat(none.slice().reverse());
    const bustOrder = none.concat(res.busts.map(b => b.id));   // first out first
    for (const c of main) G.chips[c] = (res.chips[c] || 0) + sitOut[c];
    // who faces relegation: tiers 1-2 the first team out; tiers 3-5 the first team out at each starting table
    const group = L.rel === 'out' ? [bustOrder[0]] : tables.map((tb, j) => bustOrder.find(c => home[c] === j));
    let rel = null, down;
    if (L.rel === 'out') down = group.slice();
    else {
      // the second buy-in (owner): up to REL_CAP from the bank; a team that can't buy in at all goes down first (tie-break among them)
      const reserve = {}; for (const c of group) reserve[c] = G.chips[c];
      const nonBuy = group.filter(c => reserve[c] <= 0).sort((a, b) => tie[a] - tie[b]);
      const buyers = group.filter(c => reserve[c] > 0);
      rel = { kind: L.rel, teams: group.slice(), reserve, nonBuy, stake: {}, played: false, order: null, hands: 0 };
      if (nonBuy.length >= L.down) down = nonBuy.slice(0, L.down);
      else {
        const seats = buyers.map(c => { const st = Math.min(REL_CAP, reserve[c]); rel.stake[c] = st; return { id: c, chips: st, style: PP.mgr.styleOf(G, c), mgr: PP.mgr.seatMgr(G, c), skill: PP.mgr.skillOf(G, c) }; });
        const r2 = yield* session(G, S, { seed: G.seed, key: key + '|rel', seats, tie, settings: setTop() }, { kind: L.rel, t, name: tables[0].names.tier, down: L.down - nonBuy.length }, tk);
        for (const c of buyers) G.chips[c] = reserve[c] - rel.stake[c] + r2.chips[c];
        rel.played = true; rel.order = r2.order; rel.hands = r2.hands;
        down = nonBuy.concat(r2.order.slice().reverse().slice(0, L.down - nonBuy.length));
      }
      rel.down = down.slice(); rel.end = {}; for (const c of group) rel.end[c] = G.chips[c];
    }
    // the tier's finishing order: the main event's, with the teams going down moved to the bottom (the first down last)
    const ds = new Set(down), order = main.filter(c => !ds.has(c)).concat(down.slice().reverse());
    S.league[t] = { order, champion: main[0], main, down, rel, hands: res.hands, moves: res.moves.length, broke: res.broke.length, finalTable: res.finalTable || main.slice(0, 10), home };
    tables.forEach(tb => {
      const mine = new Set(tb.seat);
      tb.finish = order.filter(c => mine.has(c)); tb.c0 = tb.finish.map(c => start[c]); tb.c1 = tb.finish.map(c => G.chips[c]); tb.hands = res.hands;
    });
    order.forEach((c, pos) => { S.fate[c] = ds.has(c) ? 'down' : pos === 0 && t > 0 ? 'up' : 'stay'; });
  }

  /** Each tier plays (design.md, "A season"). The poker league (t < 5): playLeagueTier. Below it: every team plays its full stack for a
      2 x its teams hands (BAL.lowHands) at its table; finishing order: teams still in by chips (most first, ties by the tie-break), then busted teams
      in the order they busted (last out first). Top goes up, bottom two go down. Chips are conserved (the engine checks every hand; capped
      chips sitting out are untouched). Results only are kept here; step 6 records the hands at the owner's own table. */
  /** Play the current season straight through (the computer plays the person's team too: the year goes into G.auto). */
  function playSeason(G) {
    const S = G.seasons[G.seasons.length - 1];
    if (S.played) return;
    if (G.my != null && !(S.year in G.auto)) G.auto[S.year] = '';
    const g = seasonSteps(G); let x = g.next();
    while (!x.done) { if (x.value.need) throw new Error('playSeason: a decision is needed'); x = g.next(); }
  }
  /** step 6: the season as a generator: yields { need } at the person's decisions (send them back with next(d)), and { tick } often, so the
      page can stay responsive and show progress ({ tick, tier } after each tier). */
  function* seasonSteps(G, tk) {
    const S = G.seasons[G.seasons.length - 1];
    if (S.played) return;
    PP.mgr.carousel(G, S);   // step 7a: the off-season's managers and pay, before the first hand
    const tie = tieBreak(G, S.year), B = S.tiers.length;
    S.league = []; S.fate = {};
    for (let t = 0; t < B; t++) { const tables = S.tiers[t];
      if (t < LT) { yield* playLeagueTier(G, S, t, tie, tk); yield { tick: 0, tier: t }; continue; }
      for (let j = 0; j < tables.length; j++) { const tb = tables[j];
        const ids = tb.seat, start = {};
        for (const c of ids) start[c] = G.chips[c];
        const seats = ids.map(c => ({ id: c, chips: G.chips[c], style: PP.mgr.styleOf(G, c), mgr: PP.mgr.seatMgr(G, c), skill: PP.mgr.skillOf(G, c) }));
        const res = yield* session(G, S, { seed: G.seed, key: S.year + '|t' + (t + 1) + '-' + (j + 1), seats, tie, settings: setLow(ids.length) }, { kind: 'div', t, name: tb.names.mix, hands: lowHandsFor(ids.length) }, tk);
        const none = ids.filter(c => !(start[c] > 0)).sort((a, b) => tie[b] - tie[a]);
        for (const c of ids) G.chips[c] = res.chips[c] || 0;
        tb.finish = res.order.filter(c => start[c] > 0).concat(none);
        tb.c0 = tb.finish.map(c => start[c]);
        tb.c1 = tb.finish.map(c => G.chips[c]);
        tb.hands = res.hands;
        const n = tb.finish.length;
        tb.finish.forEach((c, pos) => { S.fate[c] = pos === 0 ? 'up' : pos >= n - 2 && t < B - 1 ? 'down' : 'stay'; });
      }
      yield { tick: 0, tier: t };
    }
    S.played = true; G.played = true;
    if (PP.flavour) PP.flavour.seasonDone(G, S);   // step 11: the season's fun facts, then rivalries (display only; nothing here changes play)
  }

  /* ---------------- the off-season: movement, leaving, joining, new tiers, income ---------------- */
  function advance(G) {
    const D = G.D, S = G.seasons[G.seasons.length - 1], y = S.year, ny = y + 1;
    if (!S.played) playSeason(G);
    PP.mgr.seasonEnd(G, S);   // step 7a: careers, reputations, sacking, retiring
    if (ny > lastYear(G)) return false;
    const endless = ny > D.y1, prize = endless ? prizeMoney(G, S) : null;   // step 8b: past 2025, prize money instead of scores
    const B = S.tiers.length, L = [], ev = { joined: [], returned: [], left: [], newTier: false }, move = {};
    // 1. movement as playSeason decided it (S.fate): the poker league's winners up and its relegated down; below it, each table's top up and
    // bottom two down (nobody down from the bottom tier). cls orders a tier: stayers, came down, came up, newcomers. fin: place in the tier
    // (poker league) or at the table.
    S.tiers.forEach((tables, t) => tables.forEach(tb => {
      const lg = S.league && S.league[t];
      tb.finish.forEach((c, p0) => {
        let nt = t, cls = 0; const pos = lg ? lg.order.indexOf(c) : p0, f = S.fate[c];
        if (f === 'up') { nt = t - 1; cls = 2; }
        else if (f === 'down') { nt = t + 1; cls = 1; }
        // 2. a busted team with no income next season leaves the pyramid
        if (!endless && G.chips[c] === 0 && D.score(c, ny) === 0) { G.inP[c] = false; G.timesLeft[c]++; ev.left.push(c); move[c] = 'left'; return; }
        (L[nt] = L[nt] || []).push({ c, cls, fin: pos, from: t });
      });
    }));
    // 3. new and returning teams join the bottom tier (ordered by their score)
    const joiners = [];
    for (let i = 0; i < D.N; i++) if (!G.inP[i] && D.joinYear(i) <= ny && D.score(i, ny) > 0) joiners.push(i);
    // step 8b (owner, 16 Dec 2026): a team out of the pyramid when 2025 ends comes back in 2026, in the bottom tier, with the bottom prize
    if (ny === D.y1 + 1) for (let i = 0; i < D.N; i++) if (!G.inP[i] && G.ever[i]) { joiners.push(i); prize[i] = PRIZE_BOTTOM; }
    if (ny === D.y1 + 1) G.legacy = legacyBase(G);   // the legacy is fixed now, from 2025's reputations (seasonEnd has just updated them)
    if (endless) for (const c in prize) prize[c] += legacyIncome(G, +c, ny);   // this season's income: prize money plus the legacy
    joiners.sort((a, b) => D.score(b, ny) - D.score(a, ny) || a - b);
    joiners.forEach((c, k) => {
      (G.ever[c] ? ev.returned : ev.joined).push(c);
      (L[B - 1] = L[B - 1] || []).push({ c, cls: 3, fin: k, from: -1, ret: G.ever[c] });
      G.inP[c] = true; G.ever[c] = true;
    });
    // 4. fit the tiers to their sizes, top down: a tier with too many sends its lowest down, and one with too few is filled from below
    // (upKey). Every tier but the bottom one is always full (owner, 16 Dec 2026; this replaces the 15 Dec exception that let the tier above
    // a new bottom tier stay part-empty). The bottom tier takes whatever lands there.
    let M = 0; for (const l of L) if (l) M += l.length;
    const sizes = tierSizes(M);
    const key = (a, b) => a.cls - b.cls || a.fin - b.fin || G.chips[b.c] - G.chips[a.c] || a.c - b.c;
    // owner, 16 Dec 2026: higher tiers are always full first. An empty place is filled from the tier below by promoting another team ("double
    // promotion"): the best finishers who stayed there first, then teams that had just come up, then newcomers; a team that was just relegated
    // only comes back up if nobody else is left.
    const UP = [0, 3, 1, 2], upKey = (a, b) => UP[a.cls] - UP[b.cls] || a.fin - b.fin || G.chips[b.c] - G.chips[a.c] || a.c - b.c;
    for (let t = 0; t < sizes.length - 1; t++) {
      const cur = L[t] = (L[t] || []).sort(key);
      while (cur.length > sizes[t]) { const e = cur.pop(); e.cls = 1; (L[t + 1] = L[t + 1] || []).push(e); }
      while (cur.length < sizes[t]) {
        let u = t + 1; while (u < L.length && !(L[u] && L[u].length)) u++;
        if (u >= L.length) break;
        L[u].sort(upKey); const e = L[u].shift(); e.cls = 2; cur.push(e);
      }
    }
    const bt = sizes.length - 1, bottom = L[bt] = (L[bt] || []).sort(key);
    while (sizes.length > 1 && bottom.length < MIN_SEATS && bottom.length < M) {   // only matters for a very small pyramid
      let u = bt - 1; while (u >= 0 && !(L[u] && L[u].length)) u--;
      if (u < 0) break;
      L[u].sort(key); const e = L[u].pop(); e.cls = 1; bottom.push(e);
    }
    if (sizes.length > B) ev.newTier = true;
    for (let t = sizes.length; t < L.length; t++) if (L[t] && L[t].length) throw new Error('tier fit left teams over');
    // 5. tables: each tier's teams split into its regions. The bottom tier's own table count comes from how many teams
    // actually landed there (realSizes).
    const realSizes = sizes.slice(); realSizes[bt] = L[bt].length;
    const arrival = {}, tiers = [];
    for (let t = 0; t < sizes.length; t++) {
      for (const e of L[t]) {
        arrival[e.c] = e.from < 0 ? (e.ret ? 'returned' : 'new') : e.from === t ? 'stayed' : e.from > t ? 'promoted' : 'relegated';
        move[e.c] = e.from < 0 ? null : e.from === t ? 'stay' : e.from > t ? 'up' : 'down';
      }
      tiers.push(PP.partition(D, L[t].map(e => e.c), tableCount(realSizes, t)));
    }
    S.move = move;
    // 6. next season: income paid on top of the chips carried over
    G.year = ny; G.played = false;
    const upkeep = {};   // endless mode (owner, 16 Dec 2026, step 9): every team loses BAL.upkeep of its bank each off-season (rounded down), before the income
    if (endless && BAL.upkeep) for (let i = 0; i < D.N; i++) if (G.inP[i]) { const u = Math.floor(BAL.upkeep * G.chips[i]); if (u) { upkeep[i] = u; G.chips[i] -= u; } }
    for (let i = 0; i < D.N; i++) if (G.inP[i]) G.chips[i] += endless ? prize[i] || 0 : D.score(i, ny);
    G.seasons.push(makeSeason(G, ny, tiers, arrival, ev, prize));
    if (endless) G.seasons[G.seasons.length - 1].upkeep = upkeep;
    return true;
  }

  /* ---------------- step 6: saving and loading. A save is the seed, your team and your choices; loading plays the game again from them ---------------- */
  const ENC = { fold: 'f', check: 'x', call: 'c', allin: 'a' }, DECN = { f: 'fold', x: 'check', c: 'call', a: 'allin' };
  const encD = d => d.auto ? (d.auto === 'hand' ? 'H' : 'S') + ':' + (d.as || '') : d.a === 'raise' ? 'r' + d.to : ENC[d.a];
  const decD = e => e[0] === 'H' || e[0] === 'S' ? { auto: e[0] === 'H' ? 'hand' : 'session', as: e.slice(2) } : e[0] === 'r' ? { a: 'raise', to: +e.slice(1) } : { a: DECN[e] };
  /** mid: true when saved during a season that is being played (it is played again on loading, up to the same decision) */
  function saveGame(G, mid) {
    const S = G.seasons[G.seasons.length - 1], log = {};
    for (const k in G.log) log[k] = G.log[k].map(encD).join(' ');
    return { game: 'poker-pyramid', v: 5, seed: G.seed, my: G.my0 != null ? G.my0 : G.my, jobs: Object.assign({}, G.jobs), year: S.year, played: !!S.played, mid: !!mid && !S.played, auto: Object.assign({}, G.auto), autoRest: Object.assign({}, G.autoRest), log, hash: gameHash(G), ...(G.endless ? { endless: true } : {}), ...(G.mine ? { mine: G.mine.map(e => Object.assign({}, e)) } : {}), ...(G.autoDecline ? { autoDecline: true } : {}) };
  }
  /** Loading, as a generator (so the page can show progress): yields { G } first, then ticks; it ends where the save was made, or yields
      the { need } the save stopped at (a save made in the middle of your table). */
  function* loadSteps(D, sv) {
    if (sv && sv.game === 'poker-pyramid' && sv.v === 1) throw new Error('This save was made before managers were added (step 7a) and no longer loads. Please start a new game.');
    if (sv && sv.game === 'poker-pyramid' && sv.v === 2) throw new Error('This save was made before the game was rebalanced (step 9) and no longer loads. Please start a new game.');
    if (sv && sv.game === 'poker-pyramid' && sv.v === 3) throw new Error('This save was made before managers\' skill changed how they play (step 10) and no longer loads. Please start a new game.');
    if (sv && sv.game === 'poker-pyramid' && sv.v === 4) throw new Error('This save was made before the strongest managers learned their new all-in play (step 12) and no longer loads. Please start a new game.');
    if (!sv || sv.game !== 'poker-pyramid' || sv.v !== 5) throw new Error('This is not a Poker Pyramid save.');
    const G = newGame(D, sv.seed); G.my = sv.my; G.jobs = Object.assign({}, sv.jobs || {}); G.auto = Object.assign({}, sv.auto); G.autoRest = Object.assign({}, sv.autoRest); G.endless = !!sv.endless;
    if (sv.mine) G.mine = sv.mine.map(e => ({ name: String(e.name), age: +e.age, ...(e.ret !== undefined ? { ret: +e.ret } : {}) }));   // step 9b: your managers' names, ages and retirements
    if (sv.autoDecline) G.autoDecline = true;
    for (const k in sv.log) G.log[k] = sv.log[k] ? sv.log[k].split(' ').map(decD) : [];
    yield { G };
    while (G.year < sv.year) {
      const g = seasonSteps(G, true); let x = g.next();
      while (!x.done) { if (x.value.need) throw new Error('The save does not replay (a decision is missing in ' + G.year + ').'); yield x.value; x = g.next(); }
      advance(G); yield { tick: 0, year: G.year };
    }
    if (sv.played || sv.mid) yield* seasonSteps(G, true);
    else if (PP.mgr) PP.mgr.sync(G);   // a save made between seasons: the retirement made before this season has happened
    return G;
  }

  /** a short fingerprint of the whole game so far (to prove a replay matches) */
  function gameHash(G) {
    let h = 0;
    for (const S of G.seasons) for (const tables of S.tiers) for (const tb of tables) h = PP.hashStep(h, S.year + ':' + (tb.finish || tb.seat).join(',') + ':' + (tb.c1 || []).join(',') + ':' + (S.mgr ? tb.seat.map(c => S.mgr[c] + '/' + S.pay[c]).join(',') : ''));
    return h;
  }

  /* ---------------- division names ---------------- */
  const STATE = ('AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC Washington DC|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|AB Alberta|BC British Columbia|MB Manitoba|NB New Brunswick|NS Nova Scotia|ON Ontario|PE Prince Edward Island|QC Quebec|SK Saskatchewan|MX Mexico')
    .split('|').reduce((m, s) => { m[s.slice(0, 2)] = s.slice(3); return m; }, {});
  const WORDS = {
    'Great Lakes': ['Great Lakes', 'Lakeshore', 'Inland Seas', 'Heartland', 'Northwoods', 'Iron Range', 'Corn Belt', 'Riverbend'],
    'Mid-Atlantic': ['Keystone', 'Chesapeake', 'Allegheny', 'Tidewater', 'Potomac', 'Susquehanna', 'Old Dominion', 'Blue Ridge'],
    'Northeastern': ['New England', 'Yankee', 'Hudson Valley', 'Empire', 'Adirondack', 'Maritime', 'Granite', 'Mohawk'],
    'Southeastern': ['Piedmont', 'Carolina', 'Appalachian', 'Smoky Mountain', 'Peach State', 'Cumberland', 'Palmetto', 'Tennessee Valley'],
    'Gulf': ['Gulf Coast', 'Bayou', 'Magnolia', 'Sunshine', 'Delta', 'Crescent', 'Everglades', 'Cotton States'],
    'Southwestern': ['Lone Star', 'Sun Belt', 'Mesa', 'Red River', 'Ozark', 'Rio Grande', 'Panhandle', 'Sooner'],
    'Plains & Rockies': ['Prairie', 'High Plains', 'Frontier', 'Big Sky', 'Missouri Valley', 'Rocky Mountain', 'Sunflower', 'Northern Plains'],
    'Pacific & Mountain': ['Pacific Coast', 'Cascade', 'Sierra', 'Golden State', 'Desert', 'Columbia River', 'Redwood', 'Great Basin']
  };
  const SUFFIX = ['', '', '', '', '', 'Association', 'Conference', 'League', 'Circuit', 'League', 'Association', 'Circuit', 'League'];
  const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI'];
  /** The tiers whose tables take each kind of name in the "mix" style (tier numbers from 1), shifted down by 4 for the poker league
      (owner, corrected 16 Dec 2026): tier 6 the Western/Eastern Table, tiers 7-8 regions, 9-10 invented leagues, 11 and below states. */
  const MIX = t => t <= 8 ? 'regions' : t <= 10 ? 'leagues' : 'places';
  /** The poker league's own tier names (design.md: to decide; the owner picks one set). LEAGUE_NAME_SET is the one in use. */
  const LEAGUE_NAME_SETS = {
    tour: ['World Poker Championship', 'Championship Table', 'Grand Tour', 'Pro Circuit', 'Open Circuit'],
    rooms: ['Diamond Room', 'Platinum Room', 'Gold Room', 'Silver Room', 'Bronze Room'],
    hands: ['Royal Flush League', 'Straight Flush League', 'Four of a Kind League', 'Full House League', 'Flush League'],
    classic: ['Main Event', 'High Rollers', 'Premier League', 'Major League', 'Challenger League']
  };
  let LEAGUE_NAME_SET = 'tour';

  function nameTier(D, t, tables) {
    const C = D.clubs, n = tables.length;
    const info = tables.map(ids => {
      const cen = PP.centroid(D, ids), cnt = {}, st = {};
      for (const c of ids) { cnt[C[c].region] = (cnt[C[c].region] || 0) + 1; st[C[c].state] = (st[C[c].state] || 0) + 1; }
      const region = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || (a < b ? -1 : 1))[0] || 'National';
      const states = Object.keys(st).sort((a, b) => st[b] - st[a] || (a < b ? -1 : 1));
      let best = ids[0], bd = Infinity;
      for (const c of ids) { if (C[c].state !== states[0]) continue; const d = (C[c].lat - cen[0]) ** 2 + (C[c].lon - cen[1]) ** 2; if (d < bd) { bd = d; best = c; } }
      return { cen, region, states, st, size: ids.length, town: C[best].town };
    });
    const out = info.map(() => ({}));
    const twoWE = () => { const w = info[0].cen[1] <= info[1].cen[1] ? 0 : 1; return [w, 1 - w]; };
    // regions: the main region of the table's teams; where a tier has several tables in one region, add North/South (or East/West), or a town
    const byRegion = {};
    info.forEach((f, j) => (byRegion[f.region] = byRegion[f.region] || []).push(j));
    if ((t === LT || t === 2) && n === 2) {
      const [w, e] = twoWE();
      out[w].regions = t === 2 ? 'West' : 'Western Table'; out[e].regions = t === 2 ? 'East' : 'Eastern Table';
    } else for (const r in byRegion) {
      const js = byRegion[r];
      if (js.length === 1) { out[js[0]].regions = r; continue; }
      if (js.length === 2) {
        const [a, b] = js.map(j => info[j].cen), ns = Math.abs(a[0] - b[0]) >= Math.abs(a[1] - b[1]);
        const first = ns ? (a[0] >= b[0] ? 0 : 1) : (a[1] <= b[1] ? 0 : 1);
        out[js[first]].regions = r + (ns ? ' North' : ' West'); out[js[1 - first]].regions = r + (ns ? ' South' : ' East');
        continue;
      }
      js.forEach(j => { out[j].regions = r + ' – ' + info[j].town; });
    }
    // leagues: an invented league name from the region's word list, a different word for each table in the region
    for (const r in byRegion) {
      const js = byRegion[r].slice().sort((a, b) => info[b].cen[0] - info[a].cen[0] || a - b), words = WORDS[r] || ['Open'];
      js.forEach((j, k) => { out[j].leagues = words[k % words.length] + ' ' + (SUFFIX[t] || 'League') + (k < words.length ? '' : ROMAN[Math.floor(k / words.length)] || ' ' + (k + 1)); });
    }
    // places: the state(s) at the table; if two tables in the tier would share a name, add the most central team's town
    info.forEach((f, j) => {
      const [s1, s2] = f.states;
      out[j].places = (!s2 || f.st[s1] * 3 >= f.size * 2) ? STATE[s1] || s1 : (STATE[s1] || s1) + '–' + (STATE[s2] || s2);
    });
    const seen = {}; out.forEach(o => { seen[o.places] = (seen[o.places] || 0) + 1; });
    out.forEach((o, j) => { if (seen[o.places] > 1) o.places += ' (' + info[j].town + ')'; });
    for (const k of ['regions', 'places']) {        // any name still shared in the tier gets a number
      const cnt = {}, num = {}; out.forEach(o => { cnt[o[k]] = (cnt[o[k]] || 0) + 1; });
      out.forEach(o => { if (cnt[o[k]] > 1) { num[o[k]] = (num[o[k]] || 0) + 1; o[k] += ' ' + num[o[k]]; } });
    }
    if (t < LT) {   // the poker league: the tier's own name, and the table's region where the tier starts at several tables
      const nm = LEAGUE_NAME_SETS[LEAGUE_NAME_SET][t];
      return out.map(o => { const v = n > 1 ? nm + ' · ' + o.regions : nm; return { regions: v, leagues: v, places: v, mix: v, tier: nm }; });
    }
    out.forEach(o => { o.mix = o[MIX(t + 1)]; });
    return out;
  }

  Object.assign(PP, { SEATS, LEAGUE, LT, LEAGUE_SIZE, TOP_TIER_CAP, EARLY_CAP, EARLY_CAP_UNTIL, capFor, tierCap, capBase, bankMid, BAL, lowHandsFor, REL_CAP, tierSizes, tableCount, newGame, playSeason, seasonSteps, saveGame, loadSteps, encD, decD, advance, gameHash, nameTier, MIX, stubManagerStyle, tieBreak, prizeMoney, legacyIncome, legacyShare, lastYear, income, PRIZE_TOP, PRIZE_BOTTOM,
    LEAGUE_NAME_SETS, leagueNames: () => LEAGUE_NAME_SETS[LEAGUE_NAME_SET].slice(), setLeagueNames: k => { if (LEAGUE_NAME_SETS[k]) LEAGUE_NAME_SET = k; } });
})(typeof window !== 'undefined' ? window : globalThis);
