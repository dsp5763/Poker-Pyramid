/* Poker Pyramid, step 7b: the manager screens (design.md: "Managers and your career", "Team history", "Screens").
   Pure functions, like history.js: they read the game (G.mg, G.seasons, G.jobs) and return HTML text; they change nothing, and they know nothing
   about the page, so the tests can run them without a browser. app.js shows what they return and wires the clicks:
     PP.mgrUI.page(G, id, style)      one manager's page (every manager, computer or you)
     PP.mgrUI.career(G, style)        your career page: the same, plus your goal, your offers history
     PP.mgrUI.board(G, opts, style)   the managers list / leaderboard (sort, active only, tier filter)
     PP.mgrUI.offers(G, style)        the job offers screen (between seasons)
     PP.mgrUI.teamManagers(G, c)      the managers a team has had (on the team history page)
     PP.mgrUI.link(G, id)             a manager's name as a link (data-mgr="<id>"; the page opens his page)
   Nothing here changes a rule or a number of step 7a; all of it reads what 7a stores (a manager's season records `car`, his jobs `jobs`). */
(function (root) {
  const PP = root.PP = root.PP || {};
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : Math.round(n).toLocaleString('en-US');
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const last = G => G.seasons[G.seasons.length - 1];
  const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
  const logo = (G, c) => { const u = PP.logoUrl ? PP.logoUrl(G.D.clubs[c].id) : ''; return u ? '<img src="' + u + '" alt="" class="lg16">' : ''; };
  const tlink = (G, c) => '<span class="tlink" data-team="' + c + '">' + logo(G, c) + esc(G.D.clubs[c].name) + '</span>';
  const dname = (names, style) => names ? (names.tier && names[style] === undefined ? names.tier : names[style] || names.mix || names.tier || '') : '';

  /** what each style does, in plain words (ported from the old game's STYLE_ABOUT, reworded for poker) */
  const ABOUT = { Rock: 'Tight and patient: plays only strong hands', Gambler: 'Plays many hands, bets big and bluffs often', Shark: 'Solid and aggressive, plays best from late position',
    Caller: 'Calls almost anything and rarely raises', Nervous: 'Folds at the first sign of trouble', Grinder: 'Small bets, guards his chips, hard to bust',
    Bully: 'Quiet until he has the chip lead, then pushes hard', Bluffer: 'Bluffs a lot, careful with real hands', 'Clock-killer': 'Plays tight whenever he is ahead',
    Closer: 'Tight early, fearless in the late stages', 'Front-runner': 'Bold when ahead, timid when behind', Desperado: 'Careful when ahead, wild when behind',
    Trapper: 'Slow-plays his big hands and raises later', Dreamer: 'Chases flushes and straights', Tilter: 'Plays wild for a while after losing a big pot',
    Wildcard: 'A different style at every blind level', Optimal: 'Plays as well as it can be played', Prodigy: 'Reads his opponents and plays the best answer to each',
    // step 10
    Maniac: 'Raises nearly every hand', Nit: 'Plays only the very best hands', Limper: 'Calls his way in, rarely raises before the flop',
    'Check-raiser': 'Checks good hands, then raises your bet', Squeezer: 'Re-raises when several teams are already in', 'Short-stacker': 'All in or fold, even with plenty of chips',
    Overbettor: 'Makes huge bets', 'Small-ball': 'Tiny bets, plays many pots', 'Slow-player': 'Plays his big hands quietly all the way',
    'Hit-and-run': 'Tightens up for a while after winning a big pot', Copycat: 'Plays like whoever last beat him', 'Bubble-boy': 'Very tight when a team is close to busting',
    'Hero-caller': 'Calls big bets with middling hands, suspecting a bluff' };
  const HOW = { replaced: 'Replaced by a better manager', unpaid: 'The team couldn\'t pay him', sacked: 'Sacked', retired: 'Retired', 'team left': 'The team left the pyramid' };

  /** one manager's name as a link to his page; the hover note says who he is named after */
  function link(G, id) {
    const m = G.mg && id >= 0 && id != null ? G.mg.list[id] : null;
    if (!m) return '';
    const t = PP.mgr.namedAfter(m);
    const tip = m.mine ? (m.you ? 'Your manager' : 'Your manager, retired') + (t ? ' · ' + t : '') : t;
    return '<span class="mlink' + (m.mine ? ' mine' : '') + '" data-mgr="' + m.id + '"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + (m.mine ? '★ ' : '') + esc(m.name) + '</span>';
  }

  /* ---------------- what a manager's stored seasons add up to (kept: a manager's record only grows) ---------------- */
  const AGG = new WeakMap();
  function agg(m) {
    const k = m.car.length, a = AGG.get(m);
    if (a && a.k === k) return a;
    let titles = 0, wins = 0, up = 0, down = 0, met = 0, best = 99;
    for (const r of m.car) { if (r.fate === 'champion') titles++; else if (r.fin === 1 && r.tier > 1) wins++; if (r.fate === 'up') up++; else if (r.fate === 'down') down++; if (r.met) met++; if (r.tier < best) best = r.tier; }
    const o = { k, titles, wins, up, down, met, best: k ? best : 0, seasons: k };
    AGG.set(m, o); return o;
  }
  /** his jobs, team by team: consecutive seasons at one team, with how each ended */
  function stints(m) {
    const out = [], ends = {};
    for (const j of m.jobs) ends[j.team + ':' + j.from] = j;
    let cur = null;
    for (const r of m.car) {
      if (!cur || cur.team !== r.team || r.y !== cur.rows[cur.rows.length - 1].y + 1) { cur = { team: r.team, from: r.y, rows: [] }; out.push(cur); }
      cur.rows.push(r);
    }
    for (const s of out) { s.to = s.rows[s.rows.length - 1].y; s.end = ends[s.team + ':' + s.from] || null; s.current = !s.end && m.team === s.team; }
    return out;
  }
  const endText = (G, m, s) => {
    if (s.end) { const j = s.end; return j.how === 'retired' && m.mine ? 'You retired him' : j.how === 'offer' ? (m.mine ? 'You took an offer from ' : 'Left for ') + (j.next >= 0 ? esc(G.D.clubs[j.next].name) : 'another team') : HOW[j.how] || esc(j.how); }
    return s.current ? 'Current job' : (m.out ? 'Retired' : '—');
  };
  const nowText = (G, m) => {
    if (m.out) return (m.mine ? 'Retired by you' : 'Retired') + (m.gone ? ' (' + (m.gone + 1) + ', age ' + (m.gone + 1 - m.born) + ')' : '');
    if (m.team >= 0) return 'Manager of ' + tlink(G, m.team) + ' since ' + m.since;
    if (m.you && m.wait !== undefined) return 'Waiting for ' + tlink(G, m.wait) + ' to join the pyramid';
    return m.car.length ? 'Out of work, looking for a job' : 'Looking for a first job';
  };

  /* ---------------- the chart: his teams' tiers over his career, and his reputation and level ---------------- */
  function chart(G, m) {
    const rows = m.car; if (!rows.length) return '<p class="note">No season played yet, so there is nothing to chart.</p>';
    const y0 = Math.min(rows[0].y - 1, rows[0].y), y1 = Math.max(rows[rows.length - 1].y + 1, y0 + 10), span = y1 + 1 - y0;
    const NT = Math.max(2, ...rows.map(r => r.tier));
    const W = 1000, L = 64, R = 96, Tp = 8, BH = 54, PAD = 7, RH = 90, GAP = 18;
    const bandsEnd = Tp + NT * BH, repTop = bandsEnd + GAP, H = repTop + RH + 24;
    const xs = y => L + (y - y0) / span * (W - L - R), top = t => Tp + (t - 1) * BH, ry = v => repTop + RH - v / 100 * RH;
    let g = '';
    for (let t = 1; t <= NT; t++) g += '<rect x="' + L + '" y="' + top(t) + '" width="' + (W - L - R) + '" height="' + BH + '" style="fill:var(--gold)" opacity="' + (t % 2 ? 0.07 : 0) + '"/><line x1="' + L + '" x2="' + (W - R) + '" y1="' + top(t) + '" y2="' + top(t) + '" style="stroke:var(--line)"/><text x="' + (L - 8) + '" y="' + (top(t) + BH / 2 + 4) + '" text-anchor="end">Tier ' + t + '</text>';
    g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + bandsEnd + '" y2="' + bandsEnd + '" style="stroke:var(--line)"/>';
    const step = span > 60 ? 10 : span > 25 ? 5 : 1;
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) g += '<line x1="' + xs(y).toFixed(1) + '" x2="' + xs(y).toFixed(1) + '" y1="' + Tp + '" y2="' + (repTop + RH) + '" style="stroke:var(--line)" opacity="0.4"/><text x="' + xs(y).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + y + '</text>';
    for (const [a, nm] of PP.mgr.CFG.levels) if (a > 0) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + ry(a).toFixed(1) + '" y2="' + ry(a).toFixed(1) + '" style="stroke:var(--line)" stroke-dasharray="2 3"/><text x="' + (W - R + 6) + '" y="' + (ry(a) + 3).toFixed(1) + '" style="font-size:9px">' + esc(nm) + ' ' + a + '</text>';
    g += '<text x="' + (L - 8) + '" y="' + (repTop + 10) + '" text-anchor="end">100</text><text x="' + (L - 8) + '" y="' + (repTop + RH) + '" text-anchor="end">0</text>';
    let path = '', dots = '', open = false, rp = 'M' + xs(rows[0].y).toFixed(1) + ' ' + ry(rows[0].rep0).toFixed(1), prev = null;
    for (const r of rows) {
      const X = xs(r.y), X2 = xs(r.y + 1), Y = top(r.tier) + PAD + (r.n > 1 ? (r.fin - 1) / (r.n - 1) : 0.5) * (BH - 2 * PAD);
      if (prev !== null && r.y !== prev + 1) open = false;
      path += (open ? 'L' : 'M') + X.toFixed(1) + ' ' + Y.toFixed(1) + 'H' + X2.toFixed(1); open = true; prev = r.y;
      const champ = r.fate === 'champion', win = r.fin === 1;
      dots += '<circle cx="' + ((X + X2) / 2).toFixed(1) + '" cy="' + Y.toFixed(1) + '" r="' + (champ ? 4.4 : win ? 3.4 : 2.3) + '" style="fill:' + (champ ? 'var(--gold)' : 'var(--new)') + '"><title>' + r.y + ' · ' + esc(G.D.clubs[r.team].name) + ' · tier ' + r.tier + ' · ' + ord(r.fin) + ' of ' + r.n + (champ ? ' · World Poker Champion' : '') + ' · ' + esc(r.goalText) + (r.met ? ' (met)' : ' (missed)') + '</title></circle>';
      rp += 'L' + ((X + X2) / 2).toFixed(1) + ' ' + ry(r.rep).toFixed(1);
    }
    return '<div class="tscroll"><svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="min-width:600px;max-width:1100px;display:block;font-size:11px;fill:var(--dim)" role="img" aria-label="Tiers of his teams over his career, with his reputation below">' +
      g + '<path d="' + path + '" fill="none" style="stroke:var(--new)" stroke-width="2" stroke-linejoin="round"/>' + dots + '<path d="' + rp + '" fill="none" style="stroke:var(--gold)" stroke-width="1.8"/></svg>' +
      '<p class="note">Top: the tier of each team he managed (tier 1 on top; inside a band, 1st place at the top, last at the bottom; gold dots are World Poker Championships, big blue dots tier or table wins; gaps are years out of work). Below: his reputation (0-100) after each season, with the level lines.</p></div>';
  }

  /* ---------------- team by team, and season by season ---------------- */
  function byTeam(G, m, style) {
    const st = stints(m); if (!st.length) return '';
    let x = '<div class="panel"><h3>Team by team</h3><div class="tscroll"><table class="wide sortable"><thead><tr><th>Team</th><th>Years</th><th class="r">Seasons</th><th>Tiers</th><th class="r" title="Seasons in which the team\'s goal was met">Goals met</th><th class="r">Chips at start → end</th><th class="r">Pay</th><th class="r" title="Promotions">▲</th><th class="r" title="Relegations">▼</th><th class="r" title="World Poker Championships">🏆</th><th class="r" title="Table or tier wins below tier 1">Wins</th><th>How it ended</th></tr></thead><tbody>';
    for (const s of st.slice().reverse()) {
      const a = s.rows, n = a.length, tiers = a.map(r => r.tier), best = Math.min(...tiers);
      const met = a.filter(r => r.met).length, pay = a.reduce((p, r) => p + (r.pay || 0), 0);
      x += '<tr><td class="tn" data-v="' + esc(G.D.clubs[s.team].name) + '">' + tlink(G, s.team) + '</td><td class="num" data-v="' + s.from + '">' + s.from + (s.to > s.from ? '–' + s.to : '') + '</td><td class="r num">' + n + '</td>' +
        '<td data-v="' + best + '">' + (tiers[0] === tiers[n - 1] ? 'Tier ' + tiers[0] : 'Tier ' + tiers[0] + ' → ' + tiers[n - 1]) + (best < Math.min(tiers[0], tiers[n - 1]) ? ' (best ' + best + ')' : '') + '</td>' +
        '<td class="r num" data-v="' + met / n + '">' + met + ' of ' + n + '</td><td class="r num" data-v="' + a[n - 1].c1 + '">' + fmt(a[0].c0) + ' → ' + fmt(a[n - 1].c1) + '</td><td class="r num">' + fmt(pay) + '</td>' +
        '<td class="r num">' + a.filter(r => r.fate === 'up').length + '</td><td class="r num">' + a.filter(r => r.fate === 'down').length + '</td><td class="r num">' + a.filter(r => r.fate === 'champion').length + '</td><td class="r num">' + a.filter(r => r.fin === 1 && r.tier > 1).length + '</td><td>' + endText(G, m, s) + '</td></tr>';
    }
    return x + '</tbody></table></div></div>';
  }
  const RESULT = { up: ['up', '▲ promoted'], down: ['down', '▼ relegated'], champion: ['up', '🏆 World Poker Champion'], stay: ['', 'stayed'] };
  function bySeason(G, m, style) {
    if (!m.car.length) return '';
    let x = '<div class="panel"><h3>Season by season</h3><div class="tscroll"><table class="wide sortable"><thead><tr><th>Year</th><th>Team</th><th>Tier · division</th><th class="r">Finish</th><th>Goal</th><th>Met</th><th class="r">Chips start → end</th><th class="r">Pay</th><th>Result</th><th class="r">Reputation</th><th>Level</th></tr></thead><tbody>';
    for (let i = m.car.length - 1; i >= 0; i--) {
      const r = m.car[i], res = RESULT[r.fate] || ['', r.fate || ''];
      x += '<tr class="' + (r.fate === 'up' || r.fate === 'champion' ? 'z-up' : r.fate === 'down' ? 'z-down' : '') + '"><td class="num">' + r.y + '</td><td class="tn" data-v="' + esc(G.D.clubs[r.team].name) + '">' + tlink(G, r.team) + '</td>' +
        '<td data-v="' + r.tier + '">' + r.tier + ' · ' + esc(dname(r.table, style)) + '</td><td class="r num" data-v="' + (r.tier * 1000 + r.fin) + '">' + ord(r.fin) + ' of ' + r.n + '</td><td>' + esc(r.goalText) + '</td>' +
        '<td class="' + (r.met ? 'up' : 'down') + '">' + (r.met ? '✔ met' : '✘ missed') + '</td><td class="r num" data-v="' + r.c1 + '">' + fmt(r.c0) + ' → ' + fmt(r.c1) + '</td><td class="r num">' + fmt(r.pay || 0) + '</td>' +
        '<td><span class="mv ' + res[0] + '">' + res[1] + '</span>' + (r.fate !== 'champion' && r.fin === 1 && r.tier > 1 ? ' · table winner' : '') + (r.sacked ? ' · <b class="down">sacked after it</b>' : '') + '</td>' +
        '<td class="r num" data-v="' + r.rep + '">' + r.rep0.toFixed(1) + ' → ' + r.rep.toFixed(1) + '</td><td>' + esc(r.level) + '</td></tr>';
    }
    return x + '</tbody></table></div></div>';
  }

  /* ---------------- a manager's page ---------------- */
  function head(G, m, style) {
    const S = last(G), A = agg(m), lvl = PP.mgr.levelOf(m.rep), age = (m.out && m.gone ? m.gone + 1 : S.year) - m.born;
    const nx = PP.mgr.CFG.levels.find(l => l[0] > m.rep);
    const pic = m.team >= 0 ? logo(G, m.team) : '';
    const style1 = m.style, note = PP.mgr.namedAfter(m);
    return '<div class="panel"><div class="teamhead"><div class="logo-spot big-logo">' + pic + '</div><div><div class="big" title="' + esc(note) + '">' + esc(m.name) + (m.you ? ' <span class="tag" style="background:var(--gold);color:#000">YOU</span>' : m.mine ? ' <span class="tag" style="background:var(--gold);color:#000">YOURS · RETIRED</span>' : '') + '</div>' +
      '<div class="note">' + (note ? esc(note) + ' · ' : '') + 'age ' + age + (m.out ? ' when he retired' : '') + (m.mine ? ' · yours since ' + m.first : '') + ' · ' + nowText(G, m) + '</div>' + (m.you ? '<div><button data-act="rename">Rename</button> <button data-act="retire"' + (PP.mgr.whyNotRetire(G) ? ' disabled title="' + esc(PP.mgr.whyNotRetire(G)) + '"' : '') + '>Retire him…</button></div>' : '') + '</div></div>' +
      '<dl class="kv"><dt>Level</dt><dd><b>' + esc(lvl) + '</b> · reputation <b>' + m.rep.toFixed(1) + '</b> of 100' + (nx && !m.out ? ' <span class="dim">(' + esc(nx[1]) + ' from ' + nx[0] + ')</span>' : '') + '</dd>' +
      '<dt>Poker style</dt><dd><b>' + esc(style1) + '</b> <span class="dim">' + esc(ABOUT[style1] || '') + '</span></dd>' +
      '<dt>Poker skill</dt><dd><b>' + esc(PP.mgr.skillWord(m.skill)) + '</b> <span class="dim">(' + (m.skill >= 50 ? 'hard to read, adjusts to his opponents' : 'easy to read, makes mistakes') + ')</span></dd>' +
      '<dt>Loyalty</dt><dd>' + m.loy + ' <span class="dim">of 100 (his own team\'s offer counts up to ' + Math.round(PP.mgr.CFG.loyW * 100) + '% more to him)</span></dd>' +
      '<dt>Career pay</dt><dd><b>' + fmt(m.earned) + '</b> chips' + (m.team >= 0 && m.pay ? ' <span class="dim">(' + fmt(m.pay) + ' this season)</span>' : '') + '</dd>' +
      '<dt>Seasons</dt><dd>' + A.seasons + (A.seasons ? ' · ' + A.met + ' with the goal met' : '') + '</dd>' +
      '<dt>World Poker Championships</dt><dd>' + A.titles + '</dd><dt>Table and tier wins</dt><dd>' + A.wins + '</dd>' +
      '<dt>Promotions · relegations</dt><dd>▲ ' + A.up + ' · ▼ ' + A.down + '</dd>' +
      '<dt>Best tier</dt><dd>' + (A.best ? 'Tier ' + A.best : '—') + '</dd></dl></div>';
  }
  function body(G, m, style) { return head(G, m, style) + (m.car.length ? '<div class="panel">' + chart(G, m) + '</div>' : '') + byTeam(G, m, style) + bySeason(G, m, style); }
  function page(G, id, style) {
    const m = G.mg && G.mg.list[id];
    if (!m) return '<div class="empty">Pick a manager from the Managers list, or click a name anywhere in the game.</div>';
    return '<div class="panel"><button data-go="mgr">◀ All managers</button></div>' + body(G, m, style);
  }

  /* ---------------- your career ---------------- */
  /** why your last job ended, if it ended just before this season (sacked, unpaid, the team left) */
  function whyEnded(G, you, S) {
    const j = you.jobs[you.jobs.length - 1];
    if (!j || you.team >= 0 || j.to !== S.year - 1 || (j.how !== 'sacked' && j.how !== 'unpaid' && j.how !== 'team left')) return '';
    const tm = tlink(G, j.team), CFG = PP.mgr.CFG;
    if (j.how === 'sacked') {
      const rows = you.car.filter(r => r.team === j.team && r.y >= j.from && r.y <= j.to).reverse();
      let s = 0, w = 0, k = 1; for (const r of rows.slice(0, CFG.boSpan)) { s += k * (0.7 * r.exp + 0.3 * (r.met ? 1 : -0.6)); w += k; k *= CFG.boDecay; }
      return '<div class="panel" style="border-color:var(--down)"><h3 style="color:var(--down)">You were sacked by ' + tm + ' after ' + j.to + '</h3><p>A team judges its manager on his last seasons at the club, the newest counting most (each older season counts ' + Math.round(CFG.boDecay * 100) + '% as much as the one after it). Your seasons there averaged <b>' + sgn(w ? s / w : 0) + '</b>; the team sacks below <b>−' + CFG.fire.toFixed(2) + '</b>, but never in a manager\'s first ' + CFG.grace + ' seasons at a club.</p>' +
        '<ul class="notes">' + rows.slice(0, 4).map(r => '<li>' + r.y + ': ' + ord(r.fin) + ' of ' + r.n + ' in tier ' + r.tier + ' · goal "' + esc(r.goalText) + '" ' + (r.met ? 'met' : 'missed') + ' · against expectations ' + sgn(r.exp) + '</li>').join('') + '</ul></div>';
    }
    if (j.how === 'unpaid') {
      let why = '';
      if (S.tiers && !S.mgrDone) {
        const T = PP.mgr.tiersOf(G, S), c = j.team;
        if (T.tier[c] !== undefined) {
          const shim = Object.assign({}, you, { team: c }), ask = PP.mgr.ask(you), bid = PP.mgr.maxBid(G, S.year, T, c, shim), fl = Math.round(PP.mgr.floorOf(G, S.year, T, c));
          why = ' You ask <b>' + fmt(ask) + '</b> chips a season. The team has <b>' + fmt(G.chips[c]) + '</b> chips and must keep <b>' + fmt(fl) + '</b> of them (' + (T.tier[c] < PP.LT ? 'next season\'s buy-in' + (PP.LEAGUE[T.tier[c]].rel === 'out' ? '' : ' and the relegation buy-in') : 'its tier\'s average chips') + '), and it never bids more than a share of its income, so the most it could pay you was <b>' + fmt(bid) + '</b>.';
        }
      }
      return '<div class="panel" style="border-color:var(--down)"><h3 style="color:var(--down)">' + tm + ' couldn\'t pay you</h3><p>A team that can\'t pay its manager\'s asking price loses him in the off-season.' + why + '</p></div>';
    }
    return '<div class="panel" style="border-color:var(--down)"><h3 style="color:var(--down)">Your team left the pyramid</h3><p>' + tm + ' ran out of chips with no income, so it left the pyramid and you lost your job.</p></div>';
  }
  /** the switch (owner, step 9b): job offers don't stop a long run while you have a job; with no job you still choose */
  const autoBox = G => '<label><input type="checkbox" id="autodecl"' + (G.autoDecline ? ' checked' : '') + '> Decline job offers automatically while I have a job</label> <span class="note">(long runs then don\'t stop for offers; with no job you must still choose)</span>';
  /** every manager you have had, the current one and the retired */
  function yours(G) {
    const mine = G.mg.list.filter(m => m.mine); if (mine.length < 2) return '';
    return '<div class="panel"><h3>Your managers</h3><div class="tscroll"><table class="wide"><thead><tr><th>Manager</th><th>Years</th><th class="r">Seasons</th><th>Level</th><th class="r">Reputation</th><th>Now</th></tr></thead><tbody>' +
      mine.slice().reverse().map(m => '<tr class="' + (m.you ? 'z-up' : '') + '"><td class="tn">' + link(G, m.id) + '</td><td class="num">' + m.first + '–' + (m.out ? m.gone : S_year(G)) + '</td><td class="r num">' + m.car.length + '</td><td>' + esc(PP.mgr.levelOf(m.rep)) + '</td><td class="r num">' + m.rep.toFixed(1) + '</td><td>' + (m.out ? 'Retired' : 'Current') + '</td></tr>').join('') + '</tbody></table></div></div>';
  }
  const S_year = G => last(G).year;
  function offersHistory(G, you) {
    const rows = [];
    for (const S of G.seasons) {
      if (!S.offers || !S.offers.length) continue;
      const mine = S.mgrDone ? Object.keys(S.mgr).map(Number).find(c => S.mgr[c] === you.id) : -1, took = S.mgrDone && S.offers.some(o => o.team === mine);
      const ans = G.jobs[S.year];
      rows.push('<tr><td class="num">' + S.year + '</td><td>' + S.offers.map(o => tlink(G, o.team) + ' <span class="dim">(' + fmt(o.pay) + ')</span>').join('<br>') + '</td><td>' +
        (!S.mgrDone ? (ans === undefined ? '<b class="gold">waiting for your answer</b>' : ans >= 0 ? 'You chose ' + esc(G.D.clubs[ans].name) : 'You chose to stay') : took ? '<b class="up">Took</b> ' + tlink(G, mine) + (ans === undefined ? ' <span class="dim">(you had no job: the best offer)</span>' : '') : 'Declined' + (mine >= 0 ? ' · stayed at ' + esc(G.D.clubs[mine].name) : '')) + '</td></tr>');
    }
    return '<div class="panel"><h3>Your offers</h3>' + (rows.length ? '<div class="tscroll"><table class="wide"><thead><tr><th>Season</th><th>Offers (pay a season, in chips)</th><th>Your answer</th></tr></thead><tbody>' + rows.reverse().join('') + '</tbody></table></div>' : '<p class="note">No offers yet. Offers come after a season in which you beat expectations, from teams with a higher reputation than yours.</p>') + '</div>';
  }
  function career(G, style) {
    const you = PP.mgr.you(G), S = last(G);
    if (!you) return '<div class="empty">Your career starts when you pick a team.</div>';
    const goal = you.team >= 0 ? (S.goal ? S.goal[you.team] : PP.mgr.goals(G, S)[you.team]) : null;
    let tier = -1; if (you.team >= 0) S.tiers.forEach((tb, t) => tb.forEach(x => { if (x.seat.includes(you.team)) tier = t; }));
    const offs = S.mgrDone ? [] : PP.mgr.offersFor(G);
    let h = whyEnded(G, you, S) + yours(G);
    h += '<div class="panel"><h3>Now · ' + S.year + '</h3><dl class="kv"><dt>Team</dt><dd>' + (you.team >= 0 ? tlink(G, you.team) + ' · since ' + you.since + (tier >= 0 ? ' · tier ' + (tier + 1) : '') : you.wait !== undefined ? 'waiting for ' + tlink(G, you.wait) + ' to join the pyramid' : '<b class="down">No job</b>') + '</dd>' +
      '<dt>This season\'s goal</dt><dd>' + (goal ? '<b>' + esc(PP.mgr.GOAL_TEXT(goal, tier, S.tiers.length)) + '</b>' + (S.mgrDone ? '' : ' <span class="dim">(if you stay)</span>') : '—') + '</dd>' +
      '<dt>Offers</dt><dd>' + (offs.length ? '<b class="gold">' + offs.length + ' waiting</b> · <button data-go="off">See your job offers</button>' : 'none waiting') + '</dd>' +
      '<dt>Long runs</dt><dd>' + autoBox(G) + '</dd></dl></div>';
    return h + body(G, you, style) + offersHistory(G, you);
  }

  /* ---------------- the job offers screen ---------------- */
  function offers(G, style) {
    const S = last(G), you = PP.mgr.you(G);
    if (!you) return '<div class="empty">Offers come once you have a team: you are a manager from your first season.</div>';
    let h = '<div class="panel"><h2 class="hh">Job offers · before ' + S.year + '</h2>';
    if (S.mgrDone) return h + '<p>The ' + S.year + ' season has started, so this year\'s offers are answered. You are with ' + (you.team >= 0 ? tlink(G, you.team) : 'no team') + '. Offers for next season come after this one is played.</p><p><button data-go="car">See your career and past offers</button></p></div>';
    const offs = PP.mgr.offersFor(G), ans = G.jobs[S.year], jobless = you.team < 0;
    if (you.wait !== undefined && jobless) return h + '<p>You are waiting for ' + tlink(G, you.wait) + ' to join the pyramid; you take the job when they do.</p></div>';
    h += whyEnded(G, you, S) + '';
    const B = S.tiers.length, goals = PP.mgr.goals(G, S), P = PP.history.placeOf(S);
    const row = (c, pay, keep) => {
      const p = P[c]; if (!p) return '';
      const tb = S.tiers[p.t][p.j], trep = PP.mgr.teamRep(G, c), on = keep ? ans === -1 : ans === c, inc = G.mg.at[c] >= 0 ? G.mg.list[G.mg.at[c]] : null;
      return '<tr class="' + (on ? 'z-up' : '') + '"><td class="tn" data-v="' + esc(G.D.clubs[c].name) + '">' + tlink(G, c) + '</td><td data-v="' + (p.t + 1) + '">Tier ' + (p.t + 1) + ' · ' + esc(dname(tb.names, style)) + '</td>' +
        '<td class="r num" data-v="' + trep + '">' + trep.toFixed(1) + '</td><td>' + esc(PP.mgr.GOAL_TEXT(goals[c], p.t, B)) + '</td><td class="r num" data-v="' + pay + '"><b>' + fmt(pay) + '</b></td>' +
        '<td>' + (inc && !keep ? '<span class="dim">now: </span>' + link(G, inc.id) : '') + '</td><td>' + (on ? '<b class="up">✔ your choice</b>' : keep ? '<button data-offer="-1">Stay here</button>' : '<button data-offer="' + c + '" class="main">Take this job</button>') + '</td></tr>';
    };
    const stay = !jobless ? row(you.team, Math.min(PP.mgr.ask(you), G.chips[you.team]), true) : '';
    h += '<p class="note">' + (jobless ? '<b>You have no job.</b> You must take one of these offers (with no job you always get at least three).' : 'Take an offer and you leave ' + esc(G.D.clubs[you.team].name) + ' when the season starts; declining is free, and you stay where you are.') + ' Pay is chips a season, taken from the team\'s bank after its income. The goal is what the team would ask of you.</p>';
    if (!offs.length) {
      const r = you.car[you.car.length - 1], was = r && r.y === you.lastY ? r.mark : null;
      h += '<p><b>No offers this year.</b> Offers come only after a season in which you beat expectations' + (was !== null ? ' (last season\'s mark: ' + sgn(was) + ')' : '') + ', from teams with a higher reputation than yours that can pay you.</p>' + (stay ? '<div class="tscroll"><table class="wide"><thead><tr><th>Team</th><th>Tier · division</th><th class="r">Team reputation</th><th>Goal</th><th class="r">Pay</th><th></th><th></th></tr></thead><tbody>' + stay + '</tbody></table></div>' : '');
    } else {
      h += '<div class="tscroll"><table class="wide sortable"><thead><tr><th>Team</th><th>Tier · division</th><th class="r">Team reputation</th><th>Its goal for you</th><th class="r">Pay a season</th><th>Its manager now</th><th></th></tr></thead><tbody>' + stay + offs.map(o => row(o.team, o.pay, false)).join('') + '</tbody></table></div>';
    }
    h += '<p>' + (ans === undefined ? (jobless ? '<b class="gold">Pick a job to go on.</b>' : G.autoDecline ? '<span class="up">Offers are declined automatically.</span> You stay where you are unless you take one.' : '<b class="gold">Pick an offer, or stay.</b>') : '<span class="up">Your answer is saved.</span> It takes effect when the season starts.') + ' <button class="main" data-act="play"' + (ans === undefined && (jobless || (offs.length && !G.autoDecline)) ? ' disabled' : '') + '>Play season ' + S.year + '</button></p><p>' + autoBox(G) + '</p></div>';
    return h;
  }

  /* ---------------- the managers list ---------------- */
  const COLS = [['name', 'Manager', 'l'], ['now', 'Now at', 'l'], ['age', 'Age', 'r'], ['rep', 'Level', 'l'], ['rep', 'Reputation', 'r'], ['pay', 'Career pay', 'r'], ['titles', 'Titles', 'r'], ['wins', 'Wins', 'r'], ['seasons', 'Seasons', 'r'], ['best', 'Best tier', 'r']];
  function board(G, o, style) {
    o = Object.assign({ sort: 'rep', dir: -1, active: true, tier: '', limit: 300, mine: false }, o || {});
    const S = last(G), P = PP.history.placeOf(S), yr = S.year;
    const tierOfTeam = c => P[c] ? P[c].t + 1 : 0;
    let list = G.mg.list.filter(m => o.mine ? m.mine : (m.car.length || m.you) && (!o.active || !m.out));   // 'mine' shows all of yours, retired too
    if (o.tier === 'out') list = list.filter(m => m.team < 0 && !m.out);
    else if (o.tier) list = list.filter(m => m.team >= 0 && tierOfTeam(m.team) === +o.tier);
    const key = { name: m => m.name.toLowerCase(), now: m => m.team >= 0 ? G.D.clubs[m.team].name.toLowerCase() : m.out ? 'zzz' : 'zz', age: m => (m.out && m.gone ? m.gone + 1 : yr) - m.born, rep: m => m.rep, pay: m => m.earned, titles: m => agg(m).titles, wins: m => agg(m).wins, seasons: m => agg(m).seasons, best: m => agg(m).best || 99 }[o.sort] || (m => m.rep);
    const k = list.map(m => [key(m), m]);
    k.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0) * o.dir || b[1].rep - a[1].rep || a[1].id - b[1].id);
    const total = k.length, show = k.slice(0, o.limit).map(x => x[1]);
    const tiers = []; S.tiers.forEach((t, i) => tiers.push(i + 1));
    let h = '<div class="panel"><h2 class="hh">Managers</h2><div class="hsel"><label><input type="checkbox" id="lb-active"' + (o.active ? ' checked' : '') + '> Active managers only</label> ' +
      '<label><input type="checkbox" id="lb-mine"' + (o.mine ? ' checked' : '') + '> ★ Mine only (current and retired)</label> ' + '<label>Team\'s tier <select id="lb-tier"><option value="">Any</option>' + tiers.map(t => '<option value="' + t + '"' + (String(o.tier) === String(t) ? ' selected' : '') + '>Tier ' + t + '</option>').join('') + '<option value="out"' + (o.tier === 'out' ? ' selected' : '') + '>Out of work</option></select></label>' +
      ' <span class="note">' + total.toLocaleString('en-US') + (o.mine ? ' of your managers, the current one and the retired. Click a heading to sort.' : ' managers who have played at least one season' + (o.active ? ' and are still in the game (not retired)' : ', retired ones too') + '. Click a heading to sort.') + '</span></div>' +
      '<div class="tscroll"><table class="wide lb"><thead><tr><th class="r">#</th>' + COLS.map(([k2, nm, al]) => '<th class="' + (al === 'r' ? 'r ' : '') + 'sortcol" data-lbsort="' + k2 + '">' + nm + (o.sort === k2 && !(nm === 'Level' && o.sort === 'rep' && false) ? (nm === 'Level' ? '' : o.dir < 0 ? ' ▼' : ' ▲') : '') + '</th>').join('') + '</tr></thead><tbody>';
    show.forEach((m, i) => {
      const A = agg(m), lvl = PP.mgr.levelOf(m.rep);
      h += '<tr class="' + (m.mine ? 'z-up' : m.out ? 'z-out' : '') + '"><td class="r dim">' + (i + 1) + '</td><td class="tn">' + link(G, m.id) + '</td><td class="tn">' + (m.team >= 0 ? tlink(G, m.team) : m.out ? (m.mine ? 'retired by you' : 'retired') : '<span class="dim">out of work</span>') + '</td>' +
        '<td class="r num">' + ((m.out && m.gone ? m.gone + 1 : yr) - m.born) + '</td><td style="white-space:nowrap">' + esc(lvl) + '</td><td class="r num">' + m.rep.toFixed(1) + '</td><td class="r num">' + fmt(m.earned) + '</td><td class="r num">' + (A.titles || '') + '</td><td class="r num">' + (A.wins || '') + '</td><td class="r num">' + A.seasons + '</td><td class="r num">' + (A.best ? A.best : '') + '</td></tr>';
    });
    h += '</tbody></table></div>' + (total > show.length ? '<p><button data-lbmore="1">Show ' + Math.min(300, total - show.length) + ' more</button> <span class="note">showing ' + show.length + ' of ' + total.toLocaleString('en-US') + '</span></p>' : '') + '</div>';
    return h;
  }

  /* ---------------- the managers a team has had (team history page) ---------------- */
  function teamManagers(G, c) {
    const runs = [];
    for (const S of G.seasons) {
      const id = S.mgr ? S.mgr[c] : undefined; if (id === undefined) continue;
      const r = runs[runs.length - 1];
      if (r && r.id === id && r.to === S.year - 1) { r.to = S.year; r.n++; r.pay += S.pay ? S.pay[c] || 0 : 0; }
      else runs.push({ id, from: S.year, to: S.year, n: 1, pay: S.pay ? S.pay[c] || 0 : 0 });
    }
    if (!runs.length) return '';
    return '<div class="panel"><h3>Managers of this team</h3><div class="tscroll"><table class="wide sortable"><thead><tr><th>Manager</th><th>Years</th><th class="r">Seasons</th><th class="r">Pay</th></tr></thead><tbody>' +
      runs.reverse().map(r => '<tr><td class="tn">' + link(G, r.id) + '</td><td class="num" data-v="' + r.from + '">' + r.from + (r.to > r.from ? '–' + r.to : '') + '</td><td class="r num">' + r.n + '</td><td class="r num">' + fmt(r.pay) + '</td></tr>').join('') + '</tbody></table></div></div>';
  }

  PP.mgrUI = { page, career, board, offers, teamManagers, link, stints, agg, whyEnded };
})(typeof window !== 'undefined' ? window : globalThis);
