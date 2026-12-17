/* Poker Pyramid, step 8: the history screens (design.md: "Season results" and "Team history").
   Pure functions: they read the stored seasons (G.seasons) and return HTML text. They change nothing in the game, and they know nothing
   about the page, so tests can run them without a browser. The page (app.js) only shows what they return.
     PP.history.results(G, view, style)   one season: every table's finish, chips, who went up and who went down
     PP.history.team(G, c, style)         one team: summary card, tier chart, chips line, season-by-season table
   Clicking is wired by app.js: anything with data-team="<team number>" opens that team's page. */
(function (root) {
  const PP = root.PP = root.PP || {};
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : Math.round(n).toLocaleString('en-US');
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const SPORT = { Football: 'FB', Baseball: 'BSB', Hockey: 'HKY', Soccer: 'SOC', Basketball: 'BKB', 'Ultimate Frisbee': 'ULT', Lacrosse: 'LAX' };
  const link = (G, c) => '<span class="tlink" data-team="' + c + '">' + esc(G.D.clubs[c].name) + '</span>';
  /** step 13: a team's logo, for every list of teams (none in the tests, where there is no page) */
  const logo = (G, c) => { const u = PP.logoUrl ? PP.logoUrl(G.D.clubs[c].id) : ''; return u ? '<img src="' + u + '" alt="" class="lg16">' : ''; };
  /** step 13: before a season is played, a table or tier is listed by the chips its teams bring, most first (owner); after, by finish */
  const byChips = (S, a) => a.map((c, k) => [c, k]).sort((x, y) => S.c0[y[0]] - S.c0[x[0]] || x[1] - y[1]).map(x => x[0]);

  const LT = () => PP.LT || 5;
  const mgOf = (G, S, c) => (S.mgr && PP.mgrUI && S.mgr[c] !== undefined ? PP.mgrUI.link(G, S.mgr[c]) : '');
  /** Where every team sat in one season: team -> {t (tier, 0 = top), j (table), pos (0 = first), n (seats), k (index at its table: tb.c0/c1)}.
      In the poker league (step 4b) pos and n are the place in the whole tier, since a tier is one tournament. Built once per season and kept. */
  function placeOf(S) {
    const key = S.played ? 1 : 0;
    if (S._hp && S._hp.key === key) return S._hp.m;
    const m = {};
    S.tiers.forEach((tables, t) => {
      const lg = S.league && S.league[t], all = t < LT() ? (lg ? lg.order : tables.flatMap(tb => tb.seat)) : null;
      tables.forEach((tb, j) => { const order = tb.finish || tb.seat; order.forEach((c, k) => { m[c] = all ? { t, j, k, pos: all.indexOf(c), n: all.length, league: true } : { t, j, k, pos: k, n: order.length }; }); });
    });
    S._hp = { key, m }; return m;
  }
  /** What happened to a team after a season: 'up', 'down', 'stay', 'left', or null (season not played, or the last season of the game).
      The engine writes S.move when the next season is made; for the newest played season it is worked out the same way the pyramid page does. */
  function moveOf(G, S, c, p) {
    if (!S.played) return null;
    if (S.move && S.move[c] !== undefined) return S.move[c];
    const D = G.D, B = S.tiers.length;
    if (S.year >= PP.lastYear(G)) return null;
    const chips = (S.tiers[p.t][p.j].c1 || [])[p.k];
    if (S.year < D.y1 && chips === 0 && D.score(c, S.year + 1) === 0) return 'left';   // step 8b: nobody leaves after 2025
    if (S.fate && S.fate[c]) return S.fate[c];
    return p.pos === 0 && p.t > 0 ? 'up' : p.pos >= p.n - 2 && p.t < B - 1 ? 'down' : 'stay';
  }
  /** a team's relegation table or heads-up that season (poker league tiers 3-5), or null: {kind 'hu'|'table', played, nonBuy (couldn't buy in), down, stake} */
  function relOf(S, t, c) {
    const lg = S.played && S.league && S.league[t], r = lg && lg.rel;
    if (!r || r.teams.indexOf(c) < 0) return null;
    return { kind: r.kind, played: r.played, noBuy: r.nonBuy.indexOf(c) >= 0, down: r.down.indexOf(c) >= 0, stake: r.stake[c] || 0, n: r.teams.length };
  }
  const relText = r => (r.kind === 'hu' ? 'Heads-up' : 'Relegation table') + ': ' + (r.noBuy ? 'couldn\'t buy in, relegated' : r.down ? 'lost, relegated' : r.played ? 'survived' : 'safe (others couldn\'t buy in)');
  const ARRIVED = { placed: 'First placement', new: 'New', returned: 'Returned', stayed: 'Stayed', promoted: 'Promoted', relegated: 'Relegated' };
  const NEXT = { up: ['up', '▲ Up'], down: ['down', '▼ Down'], stay: ['', 'Stays'], left: ['left', '✕ Left the pyramid'] };

  /** One team's story, one entry per season, from its first season to the last one stored. */
  function teamHistory(G, c) {
    const D = G.D, out = [], join = D.joinYear(c);
    let seen = false;
    for (const S of G.seasons) {
      const p = placeOf(S)[c];
      if (p) {
        seen = true;
        const tb = S.tiers[p.t][p.j], start = S.c0[c], inc = S.income[c];
        out.push({ year: S.year, in: true, S, p, tier: p.t + 1, div: tb.names, finish: S.played ? p.pos + 1 : null, arrived: S.arrival[c],
          carried: start - inc, income: inc, start, end: S.played ? tb.c1[p.k] : null, next: moveOf(G, S, c, p), played: S.played,
          wpc: S.played && p.t === 0 && p.pos === 0, rel: relOf(S, p.t, c) });
      } else if (S.year >= join) out.push({ year: S.year, in: false, waiting: !seen, S });
    }
    return out;
  }

  /* ---------------- Season results ---------------- */
  function results(G, view, style) {
    const D = G.D, S = G.seasons[view], B = S.tiers.length, ev = S.events;
    let up = 0, down = 0, left = 0;
    let h = '<div class="panel"><h2 class="hh">Season results · ' + S.year + '</h2>';
    const bodies = S.tiers.map((tables, t) => {
      if (t < LT()) return leagueTier(G, S, t, style, m => { if (m === 'up') up++; else if (m === 'down') down++; else if (m === 'left') left++; });
      let x = '<section class="tier"><h2>Tier ' + (t + 1) + ' <span>· ' + tables.length + (tables.length === 1 ? ' table' : ' tables') + '</span></h2><div class="tables">';
      tables.forEach((tb, j) => {
        const order = tb.finish || byChips(S, tb.seat), c1 = tb.c1, n = order.length;
        x += '<div class="tb"><div class="nm"><span>' + esc(tb.names[style]) + '</span><small>' + n + ' seats</small></div>' +
          '<table class="res"><thead><tr><th></th><th>Team</th><th class="r">Start</th><th class="r">End</th><th></th><th>Manager</th></tr></thead><tbody>';
        order.forEach((c, pos) => {
          const m = moveOf(G, S, c, { t, j, pos, n }), cl = D.clubs[c];
          if (m === 'up') up++; else if (m === 'down') down++; else if (m === 'left') left++;
          const tag = S.arrival[c] === 'new' ? '<span class="tag new">NEW</span>' : S.arrival[c] === 'returned' ? '<span class="tag ret">BACK</span>' : '';
          x += '<tr class="' + (m === 'up' ? 'z-up' : m === 'down' ? 'z-down' : '') + '"><td class="r dim">' + (S.played ? pos + 1 : '') + '</td>' +
            '<td class="tn">' + logo(G, c) + '<i class="sp">' + (SPORT[cl.sport] || '') + '</i>' + link(G, c) + tag + '</td>' +
            '<td class="r num dim">' + fmt(tb.c0 && tb.finish ? tb.c0[pos] : S.c0[c]) + '</td><td class="r num' + (c1 && c1[pos] === 0 ? ' z' : '') + '">' + (c1 ? fmt(c1[pos]) : '') + '</td>' +
            '<td class="mv ' + (m || '') + '" title="' + (m ? NEXT[m][1] : '') + '">' + (m === 'up' ? '▲' : m === 'down' ? '▼' : m === 'left' ? '✕' : '') + '</td><td class="tn">' + mgOf(G, S, c) + '</td></tr>';
        });
        x += '</tbody></table></div>';
      });
      return x + '</div></section>';
    });
    const nTeams = Object.keys(S.c0).length;
    h += '<div class="legend" style="margin:4px 0 8px">' + (S.played
      ? '<b>' + nTeams + '</b> teams · <span class="up">▲ ' + up + ' up</span> · <span class="down">▼ ' + down + ' down</span> · ✕ ' + left + ' left the pyramid · new ' + ev.joined.length + ' · back ' + ev.returned.length +
        (ev.newTier ? ' · <b style="color:var(--gold)">a new tier opened</b>' : '') + (S.year >= PP.lastYear(G) ? ' · last season of the game, so nothing is decided after it' : '') + (S.year > D.y1 ? ' · endless mode: income is prize money for the season before' : '')
      : 'This season is not played yet. Start = chips carried over plus this year\'s income. Press <b>Play season</b> on the Pyramid screen.') + '</div>';
    return h + bodies.join('') + '</div>';
  }

  /** One poker-league tier in the results: the tournament's standings across all its tables, the champion, and the relegation. */
  function leagueTier(G, S, t, style, count) {
    const D = G.D, tables = S.tiers[t], lg = S.played && S.league && S.league[t], P = placeOf(S);
    const tierName = tables[0].names.tier || tables[0].names[style], all = lg ? lg.order : byChips(S, tables.flatMap(tb => tb.seat));
    let x = '<section class="tier"><h2>Tier ' + (t + 1) + ' · ' + esc(tierName) + ' <span>· ' + all.length + ' teams · starts at ' + tables.length + (tables.length === 1 ? ' table' : ' tables') + ' · poker league</span></h2>';
    if (lg) {
      const ch = lg.champion;
      x += '<p class="note">' + (t === 0 ? '<b style="color:var(--gold)">🏆 World Poker Champion ' + S.year + ': </b>' + link(G, ch) : '<b>Winner (goes up): </b>' + link(G, ch)) +
        ' · played to one winner in ' + lg.hands + ' hands' + (tables.length > 1 ? ' · ' + lg.broke + (lg.broke === 1 ? ' table' : ' tables') + ' broken, ' + lg.moves + (lg.moves === 1 ? ' move' : ' moves') + ' to balance them, a final table of ' + lg.finalTable.length : '') + '</p>';
      const r = lg.rel;
      if (r) {
        x += '<div class="tb"><div class="nm"><span>' + (r.kind === 'hu' ? 'Heads-up' : 'Relegation table') + '</span><small>first team out at each table · second buy-in up to ' + (PP.REL_CAP || 200) + ' · ' + r.down.length + ' down</small></div><table class="res"><tbody>';
        const ord2 = (r.order || []).concat(r.nonBuy.filter(c => !(r.order || []).includes(c)));
        ord2.forEach((c, i) => {
          const dn = r.down.indexOf(c) >= 0;
          x += '<tr class="' + (dn ? 'z-down' : '') + '"><td class="r dim">' + (r.nonBuy.indexOf(c) >= 0 ? '' : i + 1) + '</td><td class="tn">' + logo(G, c) + link(G, c) + '</td><td class="dim">' +
            (r.nonBuy.indexOf(c) >= 0 ? 'no reserve, couldn\'t buy in' : r.played ? 'bought in for ' + fmt(r.stake[c]) : '') + '</td><td class="mv ' + (dn ? 'down' : '') + '">' + (dn ? '▼' : '') + '</td></tr>';
        });
        if (!r.played) x += '<tr><td></td><td colspan="3" class="dim">Not played: ' + (r.nonBuy.length > r.down.length ? 'more teams than places couldn\'t buy in, so the tie-break (rating, then a coin flip) chose who goes down' : 'the teams that couldn\'t buy in go down') + '.</td></tr>';
        x += '</tbody></table></div>';
      }
    }
    x += '<div class="tb wide1"><table class="res"><thead><tr><th></th><th>Team</th>' + (tables.length > 1 ? '<th>Started at</th>' : '') + '<th class="r">Start</th><th class="r">End</th><th></th><th>Manager</th></tr></thead><tbody>';
    all.forEach((c, pos) => {
      const p = P[c], tb = tables[p.j], m = moveOf(G, S, c, p), cl = D.clubs[c]; count(m);
      const tag = S.arrival[c] === 'new' ? '<span class="tag new">NEW</span>' : S.arrival[c] === 'returned' ? '<span class="tag ret">BACK</span>' : '';
      const rl = relOf(S, t, c), c1 = tb.c1 ? tb.c1[p.k] : null;
      x += '<tr class="' + (m === 'up' ? 'z-up' : m === 'down' ? 'z-down' : '') + '"><td class="r dim">' + (S.played ? pos + 1 : '') + '</td>' +
        '<td class="tn">' + logo(G, c) + '<i class="sp">' + (SPORT[cl.sport] || '') + '</i>' + link(G, c) + tag + (t === 0 && S.played && pos === 0 ? ' <span class="tag" style="background:var(--gold);color:#000">WORLD CHAMPION</span>' : '') +
        (rl ? ' <span class="tag ret" title="' + esc(relText(rl)) + '">' + (rl.kind === 'hu' ? 'HEADS-UP' : 'REL. TABLE') + '</span>' : '') + '</td>' +
        (tables.length > 1 ? '<td class="dim">' + esc(tb.names.regions.split(' · ').pop()) + '</td>' : '') +
        '<td class="r num dim">' + fmt(S.c0[c]) + '</td><td class="r num' + (c1 === 0 ? ' z' : '') + '">' + (c1 != null ? fmt(c1) : '') + '</td>' +
        '<td class="mv ' + (m || '') + '" title="' + (m ? NEXT[m][1] : '') + '">' + (m === 'up' ? '▲' : m === 'down' ? '▼' : m === 'left' ? '✕' : '') + '</td><td class="tn">' + mgOf(G, S, c) + '</td></tr>';
    });
    return x + '</tbody></table></div></section>';
  }

  /* ---------------- Team history ---------------- */
  function tierChart(G, hist, c) {
    const D = G.D, played = hist.filter(x => x.in && x.played);
    if (played.length < 1) return '<p class="note">No season played yet for this team, so there is nothing to chart.</p>';
    const NT = Math.max(2, ...hist.filter(x => x.in).map(x => x.tier));
    const W = 1000, L = 64, R = 46, Tp = 8, BH = 54, PAD = 7, CH = 64, GAP = 18;
    const bandsEnd = Tp + NT * BH, chipTop = bandsEnd + GAP, H = chipTop + CH + 24;
    const y0 = D.y0, y1 = Math.max(D.y1, G.seasons[G.seasons.length - 1].year), xs =   // step 8b: the axis grows in endless mode
      y => L + (y - y0) / (y1 + 1 - y0) * (W - L - R);
    const top = t => Tp + (t - 1) * BH;
    let g = '';
    for (let t = 1; t <= NT; t++) {
      g += '<rect x="' + L + '" y="' + top(t) + '" width="' + (W - L - R) + '" height="' + BH + '" style="fill:var(--gold)" opacity="' + (t % 2 ? 0.07 : 0.0) + '"/>' +
        '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + top(t) + '" y2="' + top(t) + '" style="stroke:var(--line)"/>' +
        '<text x="' + (L - 8) + '" y="' + (top(t) + BH / 2 + 4) + '" text-anchor="end">Tier ' + t + '</text>' +
        '<text x="' + (W - R + 6) + '" y="' + (top(t) + PAD + 3) + '" style="font-size:9px">1st</text><text x="' + (W - R + 6) + '" y="' + (top(t) + BH - PAD + 3) + '" style="font-size:9px">last</text>';
    }
    g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + bandsEnd + '" y2="' + bandsEnd + '" style="stroke:var(--line)"/>';
    const lab = y1 - y0 > 150 ? 40 : 20;   // label every 20 years, every 40 on a long endless game
    for (let y = 1920; y <= y1; y += 10) g += '<line x1="' + xs(y).toFixed(1) + '" x2="' + xs(y).toFixed(1) + '" y1="' + Tp + '" y2="' + (chipTop + CH) + '" style="stroke:var(--line)" opacity="' + (y % lab ? 0.3 : 0.7) + '"/>' +
      ((y - 1920) % lab ? '' : '<text x="' + xs(y).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + y + '</text>');
    // position line (one step per season; a gap where the team is out) and dots
    let path = '', dots = '', open = false, maxChips = 1, chipPath = '', chipOpen = false;
    for (const x of hist) if (x.in && x.end != null) maxChips = Math.max(maxChips, x.end);
    const cy = v => chipTop + CH - Math.log10(1 + v) / Math.log10(1 + maxChips) * (CH - 6) - 3;
    for (const x of hist) {
      if (!x.in || !x.played) { open = false; chipOpen = false; continue; }
      const X = xs(x.year), X2 = xs(x.year + 1), n = x.p.n, Y = top(x.tier) + PAD + (n > 1 ? x.p.pos / (n - 1) : 0.5) * (BH - 2 * PAD);
      path += (open ? 'L' : 'M') + X.toFixed(1) + ' ' + Y.toFixed(1) + 'H' + X2.toFixed(1); open = true;
      const CY = cy(x.end);
      chipPath += (chipOpen ? 'L' : 'M') + ((X + X2) / 2).toFixed(1) + ' ' + CY.toFixed(1); chipOpen = true;
      const champ = x.tier === 1 && x.p.pos === 0, win = x.p.pos === 0;
      dots += '<circle cx="' + ((X + X2) / 2).toFixed(1) + '" cy="' + Y.toFixed(1) + '" r="' + (champ ? 4.4 : win ? 3.4 : 2.3) + '" style="fill:' + (champ ? 'var(--gold)' : 'var(--new)') + '"><title>' +
        x.year + ' · ' + esc(x.div.mix) + ' · ' + ord(x.finish) + ' of ' + n + (champ ? ' · World Poker Champion' : win ? (x.p.league ? ' · tier winner' : ' · table champion') : '') + (x.rel ? ' · ' + relText(x.rel) : '') + ' · ' + fmt(x.end) + ' chips' +
        (x.next === 'up' ? ' · goes up' : x.next === 'down' ? ' · goes down' : x.next === 'left' ? ' · leaves the pyramid' : '') + '</title></circle>';
    }
    g += '<text x="' + (L - 8) + '" y="' + (chipTop + 10) + '" text-anchor="end">' + fmt(maxChips) + '</text><text x="' + (L - 8) + '" y="' + (chipTop + CH) + '" text-anchor="end">0</text>' +
      '<text x="' + (W - R + 6) + '" y="' + (chipTop + CH / 2 + 4) + '" style="font-size:9px">chips</text>';
    return '<div class="tscroll"><svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="min-width:600px;max-width:1100px;display:block;font-size:11px;fill:var(--dim)" role="img" aria-label="Tier and finish by season, with chips below">' +
      g + '<path d="' + path + '" fill="none" style="stroke:var(--new)" stroke-width="2" stroke-linejoin="round"/>' + dots +
      '<path d="' + chipPath + '" fill="none" style="stroke:var(--gold)" stroke-width="1.6" stroke-dasharray="4 2"/></svg>' +
      '<p class="note">Each band is a tier, tier 1 on top; inside it, 1st place is at the top and last at the bottom. Gold dots are World Poker Championships, big blue dots tier or table wins. ' +
      'Gaps are hiatus years or years out of the pyramid. The dashed line below is chips at the end of each season (log scale, so poor and rich years both show).</p></div>';
  }

  function team(G, c, style) {
    const D = G.D, cl = D.clubs[c], hist = teamHistory(G, c), mine = hist.filter(x => x.in), done = mine.filter(x => x.played);
    const tiers = done.map(x => x.tier), t1 = done.filter(x => x.tier === 1), firstT1 = t1[0], first = mine[0];
    const titles = t1.filter(x => x.p.pos === 0).map(x => x.year), wins = done.filter(x => x.p.pos === 0 && x.tier > 1).map(x => x.year);
    const rels = done.filter(x => x.rel), relsUp = rels.filter(x => !x.rel.down);
    const hiatus = hist.filter(x => (x.in ? x.income === 0 : true)).length, lefts = hist.filter(x => x.in && x.next === 'left').length;
    let best = 0, bestY = null; for (const x of done) if (x.end > best) { best = x.end; bestY = x.year; }
    const last = G.seasons[G.seasons.length - 1], lp = placeOf(last)[c];
    const now = hist.length ? hist[hist.length - 1] : null;
    const list = a => a.length ? a.slice(0, 12).join(', ') + (a.length > 12 ? ' and ' + (a.length - 12) + ' more' : '') : '—';
    let h = '<div class="panel"><div class="teamhead"><div class="logo-spot" title="Logo goes here once step 5 (the map home screen) has merged" data-team-logo="' + c + '">logo</div><div>' +
      '<div class="big">' + esc(cl.name) + '</div><div class="note">' + esc(cl.sport) + ' · ' + esc(cl.town) + ', ' + esc(cl.state) + ' · ' + esc(cl.region) + ' · first season ' + (first ? first.year : '—') + '</div></div></div>' +
      '<dl class="kv"><dt>Seasons played</dt><dd>' + done.length + '</dd>' +
      '<dt>Seasons in tier 1</dt><dd>' + t1.length + (firstT1 ? ' (first in ' + firstT1.year + ', ' + (firstT1.year - first.year) + ' years after entry)' : '') + '</dd>' +
      '<dt>Highest tier</dt><dd>' + (tiers.length ? 'Tier ' + Math.min(...tiers) : '—') + '</dd>' +
      '<dt>World Poker Championships</dt><dd>' + (titles.length ? titles.length + ' · ' + list(titles) : '—') + '</dd><dt>Tier and table wins</dt><dd>' + (wins.length ? wins.length + ' · ' + list(wins) : '—') + '</dd>' +
      '<dt>Relegation tables and heads-ups</dt><dd>' + (rels.length ? rels.length + ' (survived ' + relsUp.length + ') · ' + list(rels.map(x => x.year)) : '—') + '</dd>' +
      '<dt>Seasons on hiatus</dt><dd>' + hiatus + '</dd><dt>Times left the pyramid</dt><dd>' + lefts + '</dd>' +
      '<dt>Chips now</dt><dd>' + (lp ? fmt(last.played ? last.tiers[lp.t][lp.j].c1[lp.k] : last.c0[c]) + ' (' + last.year + (last.played ? ', end of season' : ', start of season') + ')' : 'not in the pyramid (' + last.year + ')') + '</dd>' +
      '<dt>Best ever</dt><dd>' + (bestY ? fmt(best) + ' (' + bestY + ')' : '—') + '</dd></dl></div>';
    // a small "now" card
    h += '<div class="panel"><h3>Now · ' + last.year + '</h3><span class="note">' + (lp
      ? 'Tier ' + (lp.t + 1) + ' · ' + esc(last.tiers[lp.t][lp.j].names[style]) + ' · ' + (last.played ? 'finished ' + ord(lp.pos + 1) + ' of ' + lp.n : 'season not played yet, ' + fmt(last.c0[c]) + ' chips at the start')
      : (now && now.in === false ? 'Not in the pyramid this season (' + (now.waiting ? 'not yet joined' : 'out') + ', no income).' : 'Not in the pyramid.')) + '</span></div>';
    if (!hist.length) return h + '<div class="empty">This team has no seasons in the game yet.</div>';
    h += '<div class="panel">' + tierChart(G, hist, c) + '</div>';
    if (PP.mgrUI) h += PP.mgrUI.teamManagers(G, c);
    h += rivalsCard(G, c, last);
    h += '<div class="panel"><div class="tscroll"><table class="wide"><thead><tr><th>Year</th><th>Tier · division</th><th class="r">Finish</th><th>Arrived</th><th class="r" title="Chips carried over from last season">Carried</th>' +
      '<th class="r">Income</th><th class="r">End chips</th><th title="The team’s manager that season">Manager</th><th>Next</th></tr></thead><tbody>' +
      hist.slice().reverse().map(x => {
        if (!x.in) return '<tr class="z-out"><td class="num">' + x.year + '</td><td colspan="8">' + (x.waiting ? 'Hiatus · not in the pyramid yet (no income)' : 'Out of the pyramid · hiatus, no income') + '</td></tr>';
        const nx = x.next ? NEXT[x.next] : null;
        return '<tr class="' + (x.next === 'up' ? 'z-up' : x.next === 'down' ? 'z-down' : '') + '"><td class="num">' + x.year + '</td>' +
          '<td>' + x.tier + ' · ' + esc(x.div[style]) + '</td><td class="r num">' + (x.finish ? ord(x.finish) + ' of ' + x.p.n : '') +
          (x.wpc ? ' <span class="tag" style="background:var(--gold);color:#000">WORLD CHAMPION</span>' : '') + (x.rel ? '<br><small class="dim">' + esc(relText(x.rel)) + '</small>' : '') + '</td>' +
          '<td>' + (ARRIVED[x.arrived] || x.arrived) + '</td><td class="r num">' + fmt(x.carried) + '</td><td class="r num">' + (x.income ? '+' + fmt(x.income) : '<span class="dim">0 · hiatus</span>') + '</td>' +
          '<td class="r num">' + (x.end != null ? fmt(x.end) : '') + '</td>' + mgrCell(G, x.year, c) +
          '<td>' + (nx ? '<span class="mv ' + nx[0] + '">' + nx[1] + '</span>' : (x.played ? '' : '<span class="dim">not played yet</span>')) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
    return h;
  }

  /** step 11: the team's rivals (ported from the old game's club page): major first, with their tier now and the seasons they shared a table */
  function rivalsCard(G, c, last) {
    const riv = PP.flavour ? PP.flavour.rivalsOf(G, c) : [], P = placeOf(last);
    return '<div class="panel"><h3>Rivals</h3>' + (riv.length ? '<table class="wide nosort"><thead><tr><th>Team</th><th>Rivalry</th><th>Tier now</th><th class="r">Seasons at the same table</th></tr></thead><tbody>' +
      riv.map(r => '<tr><td>' + logo(G, r.c) + link(G, r.c) + (r.town ? ' <small class="dim">same town</small>' : '') + '</td><td>' + (r.major ? '<b style="color:var(--gold)">Major</b>' : 'Minor') + '</td><td>' +
        (P[r.c] ? 'Tier ' + (P[r.c].t + 1) : '<span class="dim">not in the pyramid</span>') + '</td><td class="r num">' + r.met + '</td></tr>').join('') + '</tbody></table>'
      : '<div class="note">None yet: rivalries grow from sharing a table season after season, big moments together (a title race, a fight against the drop, a final table, a relegation table) and being close by.</div>') + '</div>';
  }
  /** the season's manager: his name, linking to his page (step 7b); who he is named after shows on hover */
  function mgrCell(G, y, c) {
    const S = G.seasons[y - G.D.y0], m = S && S.mgr && PP.mgr ? PP.mgr.byId(G, S.mgr[c]) : null;
    if (!m) return '<td class="dim">—</td>';
    const t = PP.mgr.namedAfter(m), pay = S.pay && S.pay[c] ? 'pay ' + S.pay[c] + ' chips' : '';
    return '<td title="' + esc([t, m.style + ' style', pay].filter(Boolean).join(' · ')) + '">' + (PP.mgrUI ? PP.mgrUI.link(G, m.id) : esc(m.name)) + '</td>';
  }
  PP.history = { results, team, teamHistory, placeOf, moveOf, relOf };
})(typeof window !== 'undefined' ? window : globalThis);
