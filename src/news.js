/* Poker Pyramid, step 13: the living world. News from around the pyramid, read from the stored season (S.league, S.tiers, S.c0,
   S.events, S.mgr). Display only: it changes nothing in the game and uses no random numbers, and it is worked out only when a screen
   asks for it (kept on the season once made), so seasons nobody looks at, Play to 2025, endless runs and loading cost nothing extra.
     PP.news.items(G, S)          [{ t (tier the item belongs to, -1 = before play), w (weight), text (HTML) }], most important first
     PP.news.ready(G, S, items)   the items whose tier has already been played (for news dripped in while the season plays)
     PP.news.html(G, S)           the News screen for one season */
(function (root) {
  const PP = root.PP = root.PP || {};
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : Math.round(n).toLocaleString('en-US');
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const LT = () => PP.LT || 5;
  const logo = (G, c) => { const u = PP.logoUrl ? PP.logoUrl(G.D.clubs[c].id) : ''; return u ? '<img src="' + u + '" alt="" class="lg16">' : ''; };
  const team = (G, c) => '<span class="tlink" data-team="' + c + '">' + logo(G, c) + esc(G.D.clubs[c].name) + '</span>';
  const mgr = (G, id) => PP.mgrUI ? PP.mgrUI.link(G, id) : esc((G.mg.list[id] || {}).name || '');
  const tierName = (S, t) => t < LT() ? S.tiers[t][0].names.tier : 'Tier ' + (t + 1);

  /** has tier t been played yet this season? */
  const done = (S, t) => S.played || (t < LT() ? !!(S.league && S.league[t]) : S.tiers[t].every(tb => tb.finish));

  function items(G, S) {
    if (S._news && S._news.played === S.played && S._news.n === tiersDone(S)) return S._news.list;
    const D = G.D, out = [], my = G.my, iS = G.seasons.indexOf(S), P = iS > 0 ? G.seasons[iS - 1] : null;
    const add = (t, w, text) => out.push({ t, w, text });
    // before a hand is dealt: managers on the move, teams back from hiatus, a new tier
    if (S.mgr && P && P.mgr && G.mg) {
      const was = {}; for (const c in P.mgr) was[P.mgr[c]] = +c;
      const moves = [];
      for (const c in S.mgr) { const id = S.mgr[c], from = was[id]; if (from !== undefined && from !== +c) moves.push({ c: +c, id, from }); }
      const tierOf = c => { for (let t = 0; t < S.tiers.length; t++) for (const tb of S.tiers[t]) if (tb.seat.indexOf(c) >= 0) return t; return 99; };
      moves.sort((a, b) => tierOf(a.c) - tierOf(b.c) || (G.mg.list[b.id].rep - G.mg.list[a.id].rep));
      for (const m of moves.slice(0, 3)) {
        const t = tierOf(m.c), ft = (() => { for (let k = 0; k < P.tiers.length; k++) for (const tb of P.tiers[k]) if (tb.seat.indexOf(m.from) >= 0) return k; return 99; })();
        add(-1, 30 - Math.min(t, 20), mgr(G, m.id) + (t < ft ? ' is poached by ' : ' moves to ') + team(G, m.c) + ' from ' + team(G, m.from) + (t < 99 ? ' (now ' + esc(tierName(S, t)) + ')' : '') + '.');
      }
      const gone = []; for (const c in P.mgr) { const id = P.mgr[c]; if (S.mgr[c] !== undefined && S.mgr[c] !== id && !Object.values(S.mgr).includes(id) && G.mg.list[id] && G.mg.list[id].rep >= 45) gone.push({ c: +c, id }); }
      gone.sort((a, b) => G.mg.list[b.id].rep - G.mg.list[a.id].rep);
      for (const g of gone.slice(0, 2)) add(-1, 22, team(G, g.c) + ' part with ' + mgr(G, g.id) + '.');
    }
    const ev = S.events || {};
    if (ev.newTier) add(-1, 25, 'A new tier opens at the bottom of the pyramid: tier ' + S.tiers.length + '.');
    for (const c of (ev.returned || []).slice(0, 3)) add(-1, 12, team(G, c) + ' are back in the pyramid.');
    if ((ev.joined || []).length) add(-1, 8, (ev.joined.length === 1 ? team(G, ev.joined[0]) + ' join' : ev.joined.length + ' new teams join, among them ' + team(G, ev.joined[0])) + ' at the bottom.');
    // each tier played: champions, giants falling, upsets
    for (let t = 0; t < S.tiers.length; t++) {
      if (!done(S, t)) continue;
      if (t < LT()) {
        const lg = S.league && S.league[t]; if (!lg) continue;
        const ch = lg.champion, all = lg.order, rich = all.slice().sort((a, b) => S.c0[b] - S.c0[a]), rank = rich.indexOf(ch) + 1;
        add(t, 100 - t * 8, t === 0 ? '🏆 ' + team(G, ch) + ' are World Poker Champions' + (rank > 3 ? ', from ' + ord(rank) + ' of ' + all.length + ' in chips' : '') + '.'
          : team(G, ch) + ' win the ' + esc(tierName(S, t)) + ' and go up' + (rank > all.length / 2 ? ' (only ' + ord(rank) + ' of ' + all.length + ' in chips at the start)' : '') + '.');
        const big = rich[0], pos = all.indexOf(big) + 1;
        if (big !== ch && pos > all.length * 0.6) add(t, 60 - t * 5, 'The richest team in the ' + esc(tierName(S, t)) + ', ' + team(G, big) + ', go out early: ' + ord(pos) + ' of ' + all.length + '.');
        if (lg.rel) for (const c of lg.rel.down.slice(0, 2)) add(t, 40 - t * 3, team(G, c) + ' go down from the ' + esc(tierName(S, t)) + (lg.rel.kind === 'hu' ? ', beaten in the heads-up' : lg.rel.nonBuy.indexOf(c) >= 0 ? ', with no reserve to buy in' : ' at the relegation table') + '.');
      } else {
        const ups = [];
        for (const tb of S.tiers[t]) {
          if (!tb.finish || tb.finish.length < 4) continue;
          const w = tb.finish[0], n = tb.finish.length, rich = tb.seat.slice().sort((a, b) => S.c0[b] - S.c0[a]), r = rich.indexOf(w) + 1;
          if (r >= n - 1) ups.push({ tb, w, r, n, gap: S.c0[rich[0]] / Math.max(1, S.c0[w]) });
          const big = rich[0], bp = tb.finish.indexOf(big) + 1;
          if (bp >= n - 1 && t < S.tiers.length - 1 && t <= LT() + 2) add(t, 35 - t, team(G, big) + ', the richest at ' + esc(tb.names.mix) + ', finish ' + ord(bp) + ' and go down.');
        }
        ups.sort((a, b) => b.gap - a.gap);
        for (const u of ups.slice(0, t <= LT() + 2 ? 2 : 1)) add(t, 30 - t + Math.min(10, u.gap), 'Upset at ' + esc(u.tb.names.mix) + ': ' + team(G, u.w) + ' win it from ' + ord(u.r) + ' of ' + u.n + ' in chips.');
      }
    }
    // your own team is never news here: it has its own moment
    const list = out.filter(x => !(my != null && x.text.indexOf('data-team="' + my + '"') >= 0 && x.t >= 0)).sort((a, b) => b.w - a.w);
    S._news = { played: S.played, n: tiersDone(S), list };
    return list;
  }
  const tiersDone = S => { let n = 0; for (let t = 0; t < S.tiers.length; t++) if (done(S, t)) n++; return n; };
  const ready = (G, S, list) => (list || items(G, S)).filter(x => x.t < 0 || done(S, x.t));

  function html(G, S) {
    const list = items(G, S);
    let h = '<div class="panel news"><h2 class="hh">Around the pyramid · ' + S.year + '</h2>';
    if (!list.length) return h + '<p class="dim">Quiet season.</p></div>';
    const pre = list.filter(x => x.t < 0), post = list.filter(x => x.t >= 0).sort((a, b) => a.t - b.t || b.w - a.w);
    if (pre.length) h += '<h3>Before the cards were dealt</h3><ul class="newsl">' + pre.map(x => '<li>' + x.text + '</li>').join('') + '</ul>';
    if (post.length) h += '<h3>' + (S.played ? 'The season' : 'So far') + '</h3><ul class="newsl">' + post.slice(0, 16).map(x => '<li><span class="dim">' + esc(tierName(S, x.t)) + ':</span> ' + x.text + '</li>').join('') + '</ul>';
    return h + '</div>';
  }

  PP.news = { items, ready, html, done };
})(typeof window !== 'undefined' ? window : globalThis);
