/* Poker Pyramid, step 1: the pyramid of tables, seasons with RANDOM finishes (a stand-in until the Hold'em table arrives in step 3).
   Rules from docs/design.md: 6-max tables; tier 1 one national table, each tier below has twice the tables, each covering a smaller region;
   champion up, bottom two down; teams join at founding (or 1920); a hiatus (score 0) brings no income; a busted team with no income leaves
   and comes back when it has income again; a new tier opens when the bottom one overflows. */
(function (root) {
  const PP = root.PP = root.PP || {};
  const SEATS = 6, MIN_SEATS = 3;

  /** How many teams each tier holds when M teams are in the pyramid: every tier full (6 per table) except the bottom one,
      which holds the rest. If that leaves the bottom with fewer than 3 teams (too few for a table), the tier above gives up a team or two. */
  function tierSizes(M) {
    const s = []; let left = M;
    for (let t = 0; left > 0; t++) { const n = Math.min(SEATS << t, left); s.push(n); left -= n; }
    const B = s.length;
    if (B > 1 && s[B - 1] < MIN_SEATS) { const need = MIN_SEATS - s[B - 1]; s[B - 2] -= need; s[B - 1] += need; }
    return s;
  }
  /** Tables in a tier: full tiers have 1, 2, 4, 8 ... tables; the bottom tier uses as few tables as keep every table at 6 or fewer. */
  const tableCount = (sizes, t) => t < sizes.length - 1 ? (1 << t) : Math.max(1, Math.ceil(sizes[t] / SEATS));

  /* ---------------- a new game: the 1920 placement ---------------- */
  function newGame(D, seed) {
    const y = D.y0, N = D.N;
    const G = { D, seed: seed >>> 0, year: y, played: false, chips: new Array(N).fill(0), inP: new Array(N).fill(false),
      ever: new Array(N).fill(false), timesLeft: new Array(N).fill(0), seasons: [] };
    const active = [];
    for (let i = 0; i < N; i++) if (D.joinYear(i) <= y && D.score(i, y) > 0) active.push(i);
    const byScore = (a, b) => D.score(b, y) - D.score(a, y) || a - b;
    const sizes = tierSizes(active.length);
    let rest = active.slice(), tiers = [];
    for (let t = 0; t < sizes.length; t++) {
      const k = tableCount(sizes, t);
      if (t === sizes.length - 1) { tiers.push(PP.partition(D, rest, k)); break; }
      // tier 1: the best scores in the country. Below: split the remaining teams into k regions, and take the best from each.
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

  function makeSeason(G, y, tiers, arrival, ev) {
    const D = G.D;
    const season = { year: y, played: false, events: ev, arrival, tiers: tiers.map((tables, t) => tables.map(ids => ({ seat: ids.slice(), finish: null, c0: null, c1: null }))) };
    season.tiers.forEach((tables, t) => {
      const names = PP.nameTier(D, t, tables.map(tb => tb.seat));
      tables.forEach((tb, j) => { tb.names = names[j]; });
    });
    season.c0 = {}; for (const tables of tiers) for (const ids of tables) for (const c of ids) season.c0[c] = G.chips[c];
    season.income = {}; for (const c in season.c0) season.income[c] = D.score(+c, y);
    return season;
  }

  /* ---------------- a season, played at the Hold'em table (step 4) ---------------- */
  /** STEP 7 TODO: styles belong to managers (design.md, "Managers and your career"); when a manager moves clubs, his style
      moves with him. Managers don't exist yet, so every team gets a stand-in style here instead: drawn once, deterministically,
      from the game's seed and the team's own id (the same weighted draw a new manager would get, PP.holdem.pickStyle), so a
      team plays the same way all game, the way a manager's style would stay with him. Step 7 replaces this call with the
      team's actual manager's style and removes it. */
  function stubManagerStyle(G, c) {
    return PP.holdem.pickStyle(PP.rngFor(G.seed, 'stub-manager-style', c)());
  }
  /** design.md, "A season" (owner, 15 Dec 2026): the top table plays to a single champion, with a capped buy-in; every other
      table plays a fixed 8 hands with the full stack. */
  const TOP_TIER_CAP = 1000;        // the top table's buy-in maximum; chips above it sit out, unaffected, and return to the team after the session
  const TOP_TIER_MAX_HANDS = 20000; // effectively unlimited: the session plays until only the champion has chips (a finite cap so a bug can't hang it)
  const OTHER_TIER_HANDS = 8;       // every tier but the top plays exactly this many hands; the chip standings after them decide promotion and relegation
  /** Each table plays one Hold'em session (design.md, "A season"). Tier 1 (t === 0): every team buys in for up to
      TOP_TIER_CAP chips (more sits out safely and comes back after); blinds rise on a schedule; the session plays on until
      only the champion has chips. Every other tier: every team plays its full stack for a fixed OTHER_TIER_HANDS hands.
      Finishing order, either way: teams still in by chips (most first), then busted teams in the order they busted (last
      out first). A busted team has 0 at-risk chips and finishes below every team still in. Chips are conserved (the Hold'em
      engine itself checks this every hand, and the capped amount sitting out is untouched). Results only are kept here (no
      hand-by-hand record); step 6 records the hands at the owner's own table. */
  function playSeason(G) {
    const S = G.seasons[G.seasons.length - 1];
    if (S.played) return;
    S.tiers.forEach((tables, t) => tables.forEach((tb, j) => {
      const ids = tb.seat, start = {}, sitOut = {}, top = t === 0;
      for (const c of ids) start[c] = G.chips[c];
      const seats = ids.map(c => {
        const stake = top ? Math.min(G.chips[c], TOP_TIER_CAP) : G.chips[c];
        sitOut[c] = G.chips[c] - stake;
        return { id: c, chips: stake, style: stubManagerStyle(G, c), mgr: c };
      });
      const key = S.year + '|t' + (t + 1) + '-' + (j + 1);
      const settings = { maxHands: top ? TOP_TIER_MAX_HANDS : OTHER_TIER_HANDS };
      const res = PP.holdem.playSession({ seed: G.seed, key, seats, settings });
      for (const c of ids) G.chips[c] = res.chips[c] + sitOut[c];
      tb.finish = res.order;
      tb.c0 = res.order.map(c => start[c]);
      tb.c1 = res.order.map(c => G.chips[c]);
      tb.hands = res.hands;
    }));
    S.played = true; G.played = true;
  }

  /* ---------------- the off-season: movement, leaving, joining, new tiers, income ---------------- */
  function advance(G) {
    const D = G.D, S = G.seasons[G.seasons.length - 1], y = S.year, ny = y + 1;
    if (!S.played) playSeason(G);
    if (ny > D.y1) return false;
    const B = S.tiers.length, L = [], ev = { joined: [], returned: [], left: [], newTier: false }, move = {};
    // 1. champion up, bottom two down (nobody goes down from the bottom tier, nobody up from tier 1). cls orders a tier: stayers, came down, came up, newcomers.
    S.tiers.forEach((tables, t) => tables.forEach(tb => {
      const n = tb.finish.length;
      tb.finish.forEach((c, pos) => {
        let nt = t, cls = 0;
        if (pos === 0 && t > 0) { nt = t - 1; cls = 2; }
        else if (pos >= n - 2 && t < B - 1) { nt = t + 1; cls = 1; }
        // 2. a busted team with no income next season leaves the pyramid
        if (G.chips[c] === 0 && D.score(c, ny) === 0) { G.inP[c] = false; G.timesLeft[c]++; ev.left.push(c); move[c] = 'left'; return; }
        (L[nt] = L[nt] || []).push({ c, cls, fin: pos, from: t });
      });
    }));
    // 3. new and returning teams join the bottom tier (ordered by their score)
    const joiners = [];
    for (let i = 0; i < D.N; i++) if (!G.inP[i] && D.joinYear(i) <= ny && D.score(i, ny) > 0) joiners.push(i);
    joiners.sort((a, b) => D.score(b, ny) - D.score(a, ny) || a - b);
    joiners.forEach((c, k) => {
      (G.ever[c] ? ev.returned : ev.joined).push(c);
      (L[B - 1] = L[B - 1] || []).push({ c, cls: 3, fin: k, from: -1, ret: G.ever[c] });
      G.inP[c] = true; G.ever[c] = true;
    });
    // 4. fit the tiers to their sizes, top down: a tier with too many sends its lowest down, and (usually) one with too
    // few takes the best from below to top back up to its target. The one exception: the tier right above the bottom
    // one, while the bottom tier is still too small to have caught up to proper doubling (fewer than twice this tier's
    // own tables) -- typically for some years just after a new tier opens. During that stretch, this tier only tops up
    // to the 3-seat minimum its fixed table count needs; past that floor, its slack flows on down instead of being
    // borrowed straight back. That's what lets a newly opened bottom tier actually fill up over the next few seasons
    // (design.md, "Growing the pyramid"), rather than this tier refilling to its full (6-seat) target from below every
    // single season and undoing most of that season's relegations. Once the bottom tier has caught up, this tier goes
    // back to filling all the way, same as any other tier. The bottom tier itself takes whatever lands there -- there
    // is nothing below it to borrow from or push to.
    let M = 0; for (const l of L) if (l) M += l.length;
    const sizes = tierSizes(M);
    const key = (a, b) => a.cls - b.cls || a.fin - b.fin || G.chips[b.c] - G.chips[a.c] || a.c - b.c;
    for (let t = 0; t < sizes.length - 1; t++) {
      const cur = L[t] = (L[t] || []).sort(key);
      while (cur.length > sizes[t]) { const e = cur.pop(); e.cls = 1; (L[t + 1] = L[t + 1] || []).push(e); }
      const immature = t === sizes.length - 2 && tableCount(sizes, t + 1) < tableCount(sizes, t);
      const need = immature ? Math.min(sizes[t], MIN_SEATS * tableCount(sizes, t)) : sizes[t];
      while (cur.length < need) {
        let u = t + 1; while (u < L.length && !(L[u] && L[u].length)) u++;
        if (u >= L.length) break;
        L[u].sort(key); const e = L[u].shift(); e.cls = 2; cur.push(e);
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
    // actually landed there (realSizes), not the aggregate target (sizes) -- see the comment above step 4.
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
    for (let i = 0; i < D.N; i++) if (G.inP[i]) G.chips[i] += D.score(i, ny);
    G.seasons.push(makeSeason(G, ny, tiers, arrival, ev));
    return true;
  }

  /** a short fingerprint of the whole game so far (to prove a replay matches) */
  function gameHash(G) {
    let h = 0;
    for (const S of G.seasons) for (const tables of S.tiers) for (const tb of tables) h = PP.hashStep(h, S.year + ':' + (tb.finish || tb.seat).join(',') + ':' + (tb.c1 || []).join(','));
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
  const SUFFIX = ['', 'Association', 'Conference', 'League', 'Circuit', 'League', 'Association', 'Circuit', 'League'];
  const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI'];
  /** The tiers whose tables take each kind of name in the "mix" style (tier numbers from 1). A proposal for the owner. */
  const MIX = t => t <= 4 ? 'regions' : t <= 6 ? 'leagues' : 'places';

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
    if (t === 0) { out[0] = { regions: 'National Table', leagues: 'Continental League', places: 'National Table' }; out[0].mix = out[0].regions; return out; }
    // regions: the main region of the table's teams; where a tier has several tables in one region, add North/South (or East/West), or a town
    const byRegion = {};
    info.forEach((f, j) => (byRegion[f.region] = byRegion[f.region] || []).push(j));
    if (t === 1 && n === 2) {
      const w = info[0].cen[1] <= info[1].cen[1] ? 0 : 1;
      out[w].regions = 'Western Table'; out[1 - w].regions = 'Eastern Table';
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
    out.forEach(o => { o.mix = o[MIX(t + 1)]; });
    return out;
  }

  Object.assign(PP, { SEATS, tierSizes, tableCount, newGame, playSeason, advance, gameHash, nameTier, MIX, stubManagerStyle });
})(typeof window !== 'undefined' ? window : globalThis);
