/* Poker Pyramid, step 11: team flavour (design.md, "Team flavour"). Two things, neither of which changes how the game plays:
   1. Rivalries, ported from the old Pyramid game (game/src/money.js): they grow from how often two teams share a table, from big moments
      together (a title race, a fight against the drop, a final table, a relegation table or heads-up) and from being close by or in one
      town; they fade a little every season. Each team has at most 6 rivals, its 2 strongest are major. Shown on the team's history page.
   2. Fun facts: now and then (about 1 hand in 10, more often at a new table or the final table) a short fact from the game's own history
      about a team you are playing against at that moment. At most one a hand, never the same fact twice in a game.
   Everything here reads the stored seasons and your table's recorded hands; it draws from its own random stream (rngFor(seed, 'flavour', ...)),
   which no card or decision uses, so a game plays exactly as before. The facts are worked out in hand order and attached to each recorded
   hand (ses.fx), so a reloaded save shows the same facts on the same hands.
     PP.flavour.seasonDone(G, S)        the engine calls this when a season's last hand is played: every fact of the season, then rivalries
     PP.flavour.factFor(G, S, ses, h)   the fact for hand h (a recorded hand, or the hand in progress at your table), or null
     PP.flavour.rivalsOf(G, c)          [{ c, major, met, town }] a team's rivals now, strongest first
     PP.flavour.CFG                     the numbers */
(function (root) {
  const PP = root.PP = root.PP || {};
  const CFG = {
    // rivalries (old game's numbers, meetings adapted to poker): a season at the same starting table 2 (the old game: 2 games a season);
    // both in the top 3 +2 (title race), both in the bottom 3 +1 (the drop); both at a final table +2; a relegation table together +2, a heads-up +4
    rv: { meet: 2, title: 2, drop: 1, final: 2, relTable: 2, hu: 4, decay: 0.94, geo: 8, geoKm: 80, city: 6, cityKm: 12, minHist: 3, theta: 8, cap: 6, major: 2, senior: 0.03, seniorMax: 20 },
    // fun facts (owner, 16 Dec 2026: about 1 hand in 10, a line under the table)
    chance: 0.13, chanceNew: 0.5,      // a hand; the first hand at a new table (your first hand of an event, after a move, the first final-table hand)
    gap: 5,                             // never a stream: at least this many of your hands between two facts (so 0.13 a hand comes out at about 1 in 10)
    tenure: 8,                          // same manager for at least this many seasons
    drought: 10,                        // no World Poker Championship for at least this many seasons (a team that has won one)
    never: 10,                          // this many seasons in tier 1 and never a World Poker Championship
    upRun: 2,                           // promoted at least this many seasons in a row
    fame: 4,                            // a manager named after someone this well known (1-5)
    w: { ft1: 6, back: 4, t1first: 4, upRun: 3, rivMajor: 2, rivMinor: 1, tenure: 3, drought: 3, never: 2, rec: 3, fame: 1 }
  };
  const LT = () => PP.LT || 5;
  const nm = (G, c) => G.D.clubs[c].name;
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const words = n => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n);
  function km(D, a, b) {
    const A = D.clubs[a], B = D.clubs[b], r = Math.PI / 180, dl = (B.lat - A.lat) * r, dn = (B.lon - A.lon) * r;
    const h = Math.sin(dl / 2) ** 2 + Math.cos(A.lat * r) * Math.cos(B.lat * r) * Math.sin(dn / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  const place = S => PP.history.placeOf(S);

  /* ---------------- each team's story so far (derived from the stored seasons; rebuilt on a reload) ---------------- */
  /** per-team totals over the played seasons before index upto (G.seasons[i]); built forward once and kept on G._fs (not saved) */
  function stats(G, upto) {
    const N = G.D.N;
    let F = G._fs;
    if (!F || F.n > upto) F = G._fs = { n: 0, ft: new Array(N).fill(0), ftLast: new Array(N).fill(0), t1: new Array(N).fill(0), t1Run: new Array(N).fill(0),
      t1Best: new Array(N).fill(0), wpc: new Array(N).fill(0), wpcLast: new Array(N).fill(0), last: new Array(N).fill(0), up: new Array(N).fill(0), seasons: new Array(N).fill(0) };
    while (F.n < upto) {
      const S = G.seasons[F.n]; if (!S.played) break;
      const P = place(S), inNow = new Set();
      for (const k in P) {
        const c = +k, p = P[k]; inNow.add(c); F.seasons[c]++; F.last[c] = S.year;
        if (p.t === 0) { F.t1[c]++; F.t1Run[c]++; if (F.t1Run[c] > F.t1Best[c]) F.t1Best[c] = F.t1Run[c]; if (p.pos === 0) { F.wpc[c]++; F.wpcLast[c] = S.year; } } else F.t1Run[c] = 0;
        const mv = PP.history.moveOf(G, S, c, p); F.up[c] = mv === 'up' ? F.up[c] + 1 : 0;
      }
      for (let c = 0; c < N; c++) if (!inNow.has(c)) { F.t1Run[c] = 0; F.up[c] = 0; }
      if (S.league) S.league.forEach(lg => { if (lg && lg.finalTable) for (const c of lg.finalTable) { F.ft[c]++; F.ftLast[c] = S.year; } });
      F.n++;
    }
    return F;
  }
  /** the record holders after the played seasons before index upto: most World Poker Championships, most seasons in tier 1, longest run in tier 1 */
  function records(G, upto) {
    const F = stats(G, upto);
    if (F.rec && F.rec.n === F.n) return F.rec;
    const top = a => { let best = 0, who = []; a.forEach((v, c) => { if (v > best) { best = v; who = [c]; } else if (v === best && v > 0) who.push(c); }); return { v: best, who: who.length === 1 ? who[0] : -1 }; };
    return (F.rec = { n: F.n, wpc: top(F.wpc), t1: top(F.t1), run: top(F.t1Best) });
  }

  /* ---------------- rivalries ---------------- */
  function rv(G) { if (!G.rv) G.rv = { score: new Map(), held: new Map(), riv: new Map() }; return G.rv; }
  const pk = (G, a, b) => a < b ? a * G.D.N + b : b * G.D.N + a;
  function updateRivals(G, S) {
    const R = rv(G), C = CFG.rv, N = G.D.N, map = R.score;
    for (const [k, v] of map) { const w = v * C.decay; if (w < 0.03) map.delete(k); else map.set(k, w); }
    const add = (a, b, w) => { if (a === b) return; const k = pk(G, a, b); map.set(k, (map.get(k) || 0) + w); };
    const pairs = (ids, w) => { for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) add(ids[i], ids[j], w); };
    S.tiers.forEach((tables, t) => {
      const lg = S.league && S.league[t];
      if (lg) {   // the poker league: one event a tier; meeting = the same starting table
        tables.forEach(tb => pairs(tb.seat, C.meet));
        const n = lg.order.length; pairs(lg.order.slice(0, 3), C.title); pairs(lg.order.slice(Math.max(3, n - 3)), C.drop);
        if (lg.finalTable && tables.length > 1) pairs(lg.finalTable, C.final);
        if (lg.rel && lg.rel.played) pairs(lg.rel.teams.filter(c => !lg.rel.nonBuy.includes(c)), lg.rel.kind === 'hu' ? C.hu : C.relTable);
      } else tables.forEach(tb => {
        const f = tb.finish || tb.seat, n = f.length;
        pairs(f, C.meet); pairs(f.slice(0, 3), C.title); pairs(f.slice(Math.max(3, n - 3)), C.drop);
      });
    });
    // who is a rival: score = meetings + a head start for teams close by or in one town; long-standing rivals are hard to unseat; at most C.cap each
    const cand = [];
    for (const [k, v] of map) {
      if (v < C.minHist) continue;
      const a = Math.floor(k / N), b = k % N, d = km(G.D, a, b), geo = C.geo * Math.exp(-d / C.geoKm) + (d < C.cityKm ? C.city : 0), held = R.held.get(k) || 0;
      cand.push([(v + geo * Math.min(1, v / C.minHist)) * (1 + C.senior * Math.min(C.seniorMax, held)), k, a, b]);
    }
    cand.sort((p, q) => q[0] - p[0] || p[1] - q[1]);
    const cnt = new Map(), riv = new Map(), held = new Map();
    for (const [sc, k, a, b] of cand) {
      if (sc < C.theta) break;
      const ca = cnt.get(a) || 0, cb = cnt.get(b) || 0; if (ca >= C.cap || cb >= C.cap) continue;
      cnt.set(a, ca + 1); cnt.set(b, cb + 1);
      riv.set(k, ca < C.major || cb < C.major ? 2 : 1); held.set(k, (R.held.get(k) || 0) + 1);
    }
    R.riv = riv; R.held = held; R.year = S.year;
  }
  /** how many seasons two teams started at the same table (any tier), before the season of year before (all played seasons if left out) */
  function met(G, a, b, before) {
    let n = 0;
    for (const S of G.seasons) { if (!S.played || S.year >= (before || Infinity)) continue; const P = place(S), pa = P[a], pb = P[b]; if (pa && pb && pa.t === pb.t && (S.league && S.league[pa.t] ? sameStart(S, pa.t, a, b) : pa.j === pb.j)) n++; }
    return n;
  }
  const sameStart = (S, t, a, b) => S.tiers[t].some(tb => tb.seat.includes(a) && tb.seat.includes(b));
  function rivalsOf(G, c) {
    const R = G.rv; if (!R) return [];
    const out = [], N = G.D.N;
    for (const [k, v] of R.riv) { const a = Math.floor(k / N), b = k % N; if (a === c || b === c) { const o = a === c ? b : a; out.push({ c: o, major: v === 2, held: R.held.get(k) || 0, met: met(G, c, o), town: km(G.D, c, o) < CFG.rv.cityKm }); } }
    return out.sort((x, y) => (y.major - x.major) || y.held - x.held || x.c - y.c);
  }
  const rivalKind = (G, a, b) => G.rv ? G.rv.riv.get(pk(G, a, b)) || 0 : 0;

  /* ---------------- fun facts ---------------- */
  /** every fact that could be told about team c at this hand: [key, weight, text]; facts already told are left out by the caller */
  function factsAbout(G, S, i, c, h, ids) {
    const F = stats(G, i), out = [], name = nm(G, c), C = CFG, T = place(S)[c], tier = T ? T.t + 1 : 0;
    const mgrId = S.mgr ? S.mgr[c] : undefined, m = mgrId !== undefined && PP.mgr ? PP.mgr.byId(G, mgrId) : null;
    // the first final table (the poker league)
    if (h.ftNow && F.ft[c] === 0 && F.seasons[c] > 0) out.push(['ft1:' + c, C.w.ft1, name + ': their first time at a final table.']);
    else if (h.ftNow && F.ftLast[c] && S.year - F.ftLast[c] >= 15) out.push(['ftback:' + c + ':' + S.year, C.w.ft1, name + ': back at a final table for the first time since ' + F.ftLast[c] + '.']);
    // back after a hiatus
    if (S.arrival[c] === 'returned' && F.last[c]) { const gap = S.year - F.last[c] - 1; out.push(['back:' + c + ':' + S.year, C.w.back, name + ' are back after ' + (gap === 1 ? 'a season' : gap + ' seasons') + ' away.']); }
    // a first season in tier 1
    if (tier === 1 && F.t1[c] === 0 && F.seasons[c] > 0) out.push(['t1first:' + c, C.w.t1first, name + ': their first season at the World Poker Championship, ' + words(F.seasons[c]) + ' season' + (F.seasons[c] === 1 ? '' : 's') + ' after they started.']);
    // a run of promotions (the seasons just played, up each time)
    if (F.up[c] >= C.upRun) out.push(['up:' + c + ':' + S.year, C.w.upRun, name + ' have gone up ' + words(F.up[c]) + ' seasons in a row.']);
    // the longest-serving manager
    if (m && !m.mine) {
      let n = 0; for (let k = i; k >= 0 && G.seasons[k].mgr && G.seasons[k].mgr[c] === mgrId; k--) n++;
      if (n >= C.tenure) out.push(['ten:' + c + ':' + mgrId, C.w.tenure, name + ' have had the same manager, ' + m.name + ', for ' + n + ' seasons.']);
      if (m.fame >= C.fame && m.field) out.push(['fame:' + mgrId, C.w.fame, name + '’s manager shares his name with ' + m.name + ' (' + m.field + ', born ' + m.nb + ').']);
    }
    // a title drought, or never a title
    if (F.wpc[c] > 0 && S.year - F.wpcLast[c] > C.drought) out.push(['dry:' + c + ':' + F.wpcLast[c], C.w.drought, name + ' haven’t won the World Poker Championship since ' + F.wpcLast[c] + '.']);
    else if (F.wpc[c] === 0 && F.t1[c] >= C.never && tier === 1) out.push(['never:' + c, C.w.never, name + ': ' + F.t1[c] + ' seasons at the World Poker Championship, and still no title.']);
    // records (owner: facts only, no Records screen)
    const R = records(G, i);
    if (R.wpc.who === c && R.wpc.v >= 2) out.push(['rec:wpc:' + c, C.w.rec, name + ' hold the record: ' + R.wpc.v + ' World Poker Championships, more than any other team.']);
    if (R.t1.who === c && R.t1.v >= 5) out.push(['rec:t1:' + c, C.w.rec, name + ' have spent more seasons at the World Poker Championship than anyone: ' + R.t1.v + '.']);
    if (R.run.who === c && R.run.v >= 5 && F.t1Run[c] === R.run.v && tier === 1) out.push(['rec:run:' + c, C.w.rec, name + ' are on the longest run ever at the World Poker Championship: ' + R.run.v + ' seasons in a row.']);
    // a rival at the table (you included)
    for (const o of ids) {
      if (o === c) continue;
      const k = rivalKind(G, c, o); if (!k) continue;
      const n = met(G, c, o, S.year), town = km(G.D, c, o) < CFG.rv.cityKm, kind = k === 2 ? 'major' : '';
      const with_ = o === G.my ? 'your ' + (kind ? kind + ' ' : '') + 'rivals' : (kind ? 'major ' : '') + 'rivals of ' + nm(G, o);
      out.push(['riv:' + Math.min(c, o) + ':' + Math.max(c, o), k === 2 ? C.w.rivMajor : C.w.rivMinor, name + ' are ' + with_ + (town ? ' from the same town' : '') + (n > 1 ? ': ' + ord(n + 1) + ' season at the same table.' : '.')]);
    }
    return out;
  }
  /** the seen set (facts already told this game), rebuilt from the recorded hands on a reload */
  function seenOf(G) { if (!G._fx) G._fx = { told: new Set() }; return G._fx.told; }
  /** work out the fact for one hand: h = { hn, table, ft, cpu, seats: [{ id }] }; prev = the hand before it at your table this session, or null */
  function decide(G, S, i, ses, h, prev) {
    const cnt = S._fxc || (S._fxc = { n: 0, last: -1e9 }), at = cnt.n++;   // your hands this season, in order
    if (h.cpu || G.my == null || at - cnt.last < CFG.gap) return null;
    const t = +(/\|t(\d+)/.exec(ses.key) || [0, 0])[1] - 1, league = t >= 0 && t < LT() && !/-|\|rel/.test(ses.key);
    const ftNow = league && (h.ft || S.tiers[t].length === 1);
    const fresh = !prev || prev.table !== h.table || (ftNow && !(prev.ft || S.tiers[t].length === 1));
    const u = PP.rngFor(G.seed, 'flavour', ses.key, h.hn);
    if (u() >= (fresh ? CFG.chanceNew : CFG.chance)) return null;
    const ids = h.seats.map(s => s.id), told = seenOf(G), cand = [];
    for (const c of ids) if (c !== G.my) for (const f of factsAbout(G, S, i, c, { ftNow }, ids)) if (!told.has(f[0])) cand.push(f.concat([c]));
    if (!cand.length) return null;
    let tot = 0; for (const f of cand) tot += f[1];
    let r = u() * tot, pick = cand[cand.length - 1];
    for (const f of cand) { r -= f[1]; if (r < 0) { pick = f; break; } }
    told.add(pick[0]); cnt.last = at;
    return { key: pick[0], text: pick[2], team: pick[3], hn: h.hn };
  }
  /** every season's facts in hand order, up to ses / hand hn (a recorded hand or the hand in progress, given as h) */
  function factFor(G, S, ses, h) {
    const i = S.year - G.D.y0;
    for (const s of S.mine || []) {
      const rec = (s.live && s.live.record) || s.record || [];
      const fx = s.fx || (s.fx = { n: 0, by: {}, last: null });
      while (fx.n < rec.length) { const r = rec[fx.n]; if (!(r.hn in fx.by)) fx.by[r.hn] = decide(G, S, i, s, r, fx.last); fx.last = r; fx.n++; }
      if (s === ses) { if (!(h.hn in fx.by)) fx.by[h.hn] = decide(G, S, i, s, h, fx.last); return fx.by[h.hn]; }
    }
    return null;
  }
  /** the line under the table: the latest fact told this season up to hand h of session ses (it stays until the next one) */
  function lineFor(G, S, ses, h) {
    factFor(G, S, ses, h);
    let best = null;
    for (const s of S.mine || []) {
      const by = s.fx ? s.fx.by : {};
      for (const k in by) if (by[k] && (s !== ses || +k <= h.hn) && (!best || s !== best.s || +k > best.f.hn)) best = { s, f: by[k] };
      if (s === ses) break;
    }
    return best && best.f;
  }
  function seasonDone(G, S) {
    if (S._flavDone) return; S._flavDone = true;
    for (const s of S.mine || []) { const rec = s.record || (s.live && s.live.record) || []; if (rec.length) factFor(G, S, s, rec[rec.length - 1]); }
    updateRivals(G, S);
  }
  PP.flavour = { CFG, seasonDone, factFor, lineFor, rivalsOf, rivalKind, met, km, stats, records };
  if (typeof module !== 'undefined' && module.exports) module.exports = PP.flavour;
})(typeof window !== 'undefined' ? window : globalThis);
