/* Poker Pyramid, the page: the pyramid screen (step 1), beside the map home screen (step 5, src/map.js). */
(function () {
  const PP = window.PP, $ = id => document.getElementById(id);
  const D = PP.loadData(window.PP_RAW, window.PP_TEAMS_CSV);
  const SPORT = { Football: 'FB', Baseball: 'BSB', Hockey: 'HKY', Soccer: 'SOC', Basketball: 'BKB', 'Ultimate Frisbee': 'ULT', Lacrosse: 'LAX' };
  let G, view = 0, style = 'mix', sel = -1, screen = 'pyr', showMgr = false, mgrSel = -1;
  const LB = { sort: 'rep', dir: -1, active: true, tier: '', limit: 300, mine: false };   // step 7b: the managers list's choices
  const SCR = ['pyr', 'res', 'news', 'team', 'tbl', 'hands', 'mgr', 'car', 'off', 'mpage'], BTN = k => $('s-' + (k === 'mpage' ? 'mgr' : k));
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n.toLocaleString('en-US');
  const teamName = c => D.clubs[c].name;

  // step 5: the map. "History" opens step 8's team history page in the side panel. G.my = your team, once there is one.
  const MAP = PP.mapView($('map'), D, { my: () => (G && G.my != null ? G.my : -1), game: () => G, onHistory: c => { sel = c; tab('pyr'); show('team'); MAP.show(G.seasons[view], style, sel); $('side').scrollTop = 0; } });
  const tab = which => { $('home').classList.toggle('pyr', which === 'pyr'); document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === which)); if (which === 'map') MAP.redraw(); };
  $('tabs').onclick = e => { if (e.target.dataset.tab) tab(e.target.dataset.tab); };
  const fitHeader = () => document.documentElement.style.setProperty('--hh', document.querySelector('header').offsetHeight + 'px');
  window.addEventListener('resize', fitHeader); fitHeader();

  function newSeed() { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % 1e9; }
  function start(seed, my, name, age) { G = PP.newGame(D, seed); G.my = my == null ? null : my; if (G.my != null) PP.mgr.setMine(G, name, age); view = 0; sel = -1; $('seed').textContent = seed; if (TB) TB.reset(); show('pyr'); render(); }

  /* step 6: your table (src/table.js). It runs seasons in slices, so the buttons are off while it works. */
  let TB = null, working = false;
  const setG = g => { G = g; view = G.seasons.length - 1; sel = -1; $('seed').textContent = G.seed; render(); };
  function openTable(which) { screen = which; $('home').hidden = true; $('tabs').hidden = true; $('tscr').hidden = false; for (const k of SCR) if (BTN(k)) BTN(k).classList.toggle('on', k === which || (which === 'mpage' && k === 'mgr')); }

  /** where each team sat in a season: c -> {t, j, pos} */
  function placeMap(S) {
    if (S._place && S._place.n === (S.played ? 1 : 0)) return S._place.m;
    const m = {};
    S.tiers.forEach((tables, t) => tables.forEach((tb, j) => (tb.finish || tb.seat).forEach((c, pos) => { m[c] = { t, j, pos }; })));
    S._place = { n: S.played ? 1 : 0, m }; return m;
  }

  function render() {
    const S = G.seasons[view], last = view === G.seasons.length - 1, B = S.tiers.length;
    $('yr').textContent = S.year;
    $('prev').disabled = view === 0; $('next').disabled = last;
    $('play').disabled = !last || S.played || working;
    // step 8b: when 2025 has been played in a standard game, Next season offers endless mode; in endless mode the long run plays 10 seasons
    const offerEndless = !G.endless && S.year >= D.y1 && S.played;
    $('go').textContent = offerEndless ? 'Play on past ' + D.y1 + '…' : 'Next season →'; $('all').textContent = G.endless ? 'Play 10 seasons' : 'Play to ' + D.y1;
    $('go').disabled = !last || (S.year >= PP.lastYear(G) && !offerEndless) || working; $('all').disabled = !last || (S.year >= PP.lastYear(G) && S.played) || working;
    const nTeams = Object.keys(S.c0).length, nTables = S.tiers.reduce((a, t) => a + t.length, 0), ev = S.events;
    const list = (a, cls) => a.length ? a.slice(0, 6).map(c => '<span class="' + cls + '">' + esc(teamName(c)) + '</span>').join(', ') + (a.length > 6 ? ' and ' + (a.length - 6) + ' more' : '') : 'none';
    $('summary').innerHTML = '<span><b>' + nTeams + '</b> teams</span><span><b>' + B + '</b> tiers</span><span><b>' + nTables + '</b> tables</span>' +
      (ev.newTier ? '<span><b style="color:var(--gold)">A new tier opened this season</b></span>' : '') +
      '<span>New: ' + list(ev.joined, '') + '</span><span>Back: ' + list(ev.returned, '') + '</span><span>Left last off-season: ' + list(ev.left, '') + '</span>' +
      '<label><input type="checkbox" id="shm"' + (showMgr ? ' checked' : '') + '> Show managers</label>' + '<span class="legend">' + (S.played ? 'number = finish (in the poker league, tiers 1–5, the place in the whole tier) · ▲ goes up · ▼ goes down · ✕ busted with no income next year, leaves' : 'Season not played yet: chips shown are this season\'s starting stacks (carried over + this year\'s income)') + '</span>';
    let h = '';
    S.tiers.forEach((tables, t) => {
      const n = tables.reduce((a, tb) => a + tb.seat.length, 0);
      const lg = t < PP.LT ? ' · ' + esc(tables[0].names.tier) + (S.played && S.league[t] ? ' · ' + (t === 0 ? '🏆 World Poker Champion: ' : 'winner: ') + esc(teamName(S.league[t].champion)) : '') : '';
      h += '<section class="tier"><h2>Tier ' + (t + 1) + lg + ' <span>· ' + tables.length + (tables.length === 1 ? ' table' : ' tables') + ' · ' + n + ' teams' + (t === B - 1 && B > 1 ? ' · bottom tier' : '') + '</span></h2><div class="tables">';
      tables.forEach(tb => {
        const order = tb.finish || tb.seat.slice().sort((x, y) => S.c0[y] - S.c0[x]), chips = tb.c1 || order.map(c => S.c0[c]);   // step 13: before play, most chips first
        h += '<div class="tb"><div class="nm"><span>' + esc(tb.names[style]) + '</span><small>' + order.length + ' seats</small></div>';
        order.forEach((c, pos) => {
          let mv = '';
          if (S.played) {
            const m = PP.history.moveOf(G, S, c, PP.history.placeOf(S)[c]);
            mv = m === 'up' ? '<span class="mv up">▲</span>' : m === 'down' ? '<span class="mv down">▼</span>' : m === 'left' ? '<span class="mv left">✕</span>' : '<span></span>';
          } else mv = '<span></span>';
          const a = S.arrival[c], tag = a === 'new' ? '<span class="tag new">NEW</span>' : a === 'returned' ? '<span class="tag ret">BACK</span>' : '';
          const cl = D.clubs[c];
          h += '<div class="row' + (c === sel ? ' sel' : '') + '" data-c="' + c + '" title="' + esc(cl.name + ' · ' + cl.sport + ' · ' + cl.town + ', ' + cl.state + ' · ' + cl.region + ' · income ' + S.income[c]) + '">' +
            '<span class="f">' + (S.played ? PP.history.placeOf(S)[c].pos + 1 : '') + '</span><span class="t"><img src="' + PP.logoUrl(cl.id) + '" alt=""><i>' + SPORT[cl.sport] + '</i>' + esc(cl.name) + tag + (showMgr && S.mgr && S.mgr[c] !== undefined ? '<small class="mg">' + PP.mgrUI.link(G, S.mgr[c]) + '</small>' : '') + '</span>' +
            '<span class="c' + (chips[pos] === 0 ? ' z' : '') + '">' + fmt(chips[pos]) + '</span>' + mv + '</div>';
        });
        h += '</div>';
      });
      h += '</div></section>';
    });
    $('pyr').innerHTML = h;
    badge();
    if (screen !== 'pyr' && screen !== 'tbl' && screen !== 'hands') show(screen);   // step 8: keep the open history screen in step
    MAP.show(S, style, sel);
  }

  /* step 8: three screens (Pyramid, Results, Team history). Clicking any team (data-team, or a pyramid row) opens its history. */
  function show(s) {
    screen = s; $('tscr').hidden = true; $('home').hidden = false; $('tabs').hidden = false;
    for (const k of SCR) if (BTN(k)) BTN(k).classList.toggle('on', k === s || (s === 'mpage' && k === 'mgr'));
    $('pyr').hidden = $('summary').hidden = s !== 'pyr'; $('hist').hidden = s === 'pyr';
    if (s === 'res') $('hist').innerHTML = storyBar('res') + PP.history.results(G, view, style);
    else if (s === 'news') $('hist').innerHTML = storyBar('news') + PP.news.html(G, G.seasons[view]);
    else if (s === 'team') renderTeamScreen();
    else if (s === 'mgr') $('hist').innerHTML = G.mg ? PP.mgrUI.board(G, LB, style) : '<div class="empty">The managers appear when the first season starts.</div>';
    else if (s === 'mpage') $('hist').innerHTML = PP.mgrUI.page(G, mgrSel, style);
    else if (s === 'car') $('hist').innerHTML = G.mg ? PP.mgrUI.career(G, style) : '<div class="empty">Your career starts when the first season starts.</div>';
    else if (s === 'off') $('hist').innerHTML = storyBar('off') + (G.mg && G.my != null ? PP.mgrUI.offers(G, style) : '<div class="empty">Offers come once you have a team and the first season has started.</div>');
  }
  /** step 13 (owner): the end of a season you played, as steps in a story: your moment, the results, the news, the off-season */
  let storyYear = null;
  function storyBar(at) {
    const S = G && G.seasons[G.seasons.length - 1];
    if (!S || storyYear !== S.year || !S.played || view !== G.seasons.length - 1) return '';
    const steps = [['m', 'Your moment'], ['res', 'Results'], ['news', 'News'], ['off', 'Off-season']], i = steps.findIndex(x => x[0] === at);
    const next = at === 'res' ? '<button data-go="news" class="main">The news ▶</button>' : at === 'news' ? '<button data-story="off" class="main">The off-season ▶</button>' : '<button data-story="next" class="main">Next season ▶</button>';
    return '<div class="story">' + steps.map((x, k) => '<span class="s' + (k < i ? ' dn' : k === i ? ' on' : '') + '">' + (k < i ? '✓ ' : (k + 1) + ' ') + x[1] + '</span>').join('<span class="dim">›</span>') + '<span class="sp2"></span>' + next + '</div>';
  }
  /** the Job offers button shows how many offers wait for your answer */
  function badge() {
    let n = 0; try { if (G && G.my != null && G.mg && !working) { const S = G.seasons[G.seasons.length - 1]; if (!S.mgrDone && G.jobs[S.year] === undefined) n = PP.mgr.waiting(G).length; } } catch (e) { n = 0; }
    $('s-off').textContent = 'Job offers' + (n ? ' (' + n + ')' : ''); $('s-off').classList.toggle('pend', n > 0);
  }
  function openMgr(id) { mgrSel = id; show('mpage'); window.scrollTo(0, 0); $('side').scrollTop = 0; }
  function renderTeamScreen() {
    const q = '<div class="panel"><input id="tq" placeholder="Type a team name or town" size="30" list="teamlist" value="' + (sel >= 0 ? esc(teamName(sel)) : '') + '"> <span class="note">or click any team in the game</span></div>';
    $('hist').innerHTML = q + (sel >= 0 ? PP.history.team(G, sel, style) : '<div class="empty">Pick a team to follow it through the pyramid, season by season.</div>');
    $('tq').onchange = e => findTeam(e.target.value);
    const spot = document.querySelector('[data-team-logo]'); if (spot) { const u = PP.logoUrl(D.clubs[+spot.dataset.teamLogo].id); if (u) { spot.innerHTML = '<img src="' + u + '" alt="" style="max-width:60px;max-height:60px">'; spot.style.border = '0'; spot.title = ''; } }   // step 5
  }
  function findTeam(v) {
    v = v.toLowerCase();
    const c = D.clubs.find(c => (c.name + ' — ' + c.town + ', ' + c.state).toLowerCase() === v || c.name.toLowerCase() === v) || D.clubs.find(c => c.name.toLowerCase().includes(v) || c.town.toLowerCase().includes(v));
    if (c) { sel = c.i; show('team'); }
  }
  $('s-pyr').onclick = () => show('pyr'); $('s-res').onclick = () => show('res'); $('s-news').onclick = () => show('news'); $('s-team').onclick = () => show('team');
  $('s-mgr').onclick = () => show('mgr'); $('s-car').onclick = () => show('car'); $('s-off').onclick = () => show('off');
  document.addEventListener('click', e => { const mg = e.target.closest('[data-mgr]'); if (mg) { openMgr(+mg.dataset.mgr); return; } const el = e.target.closest('[data-team]'); if (el) { sel = +el.dataset.team; show('team'); window.scrollTo(0, 0); $('side').scrollTop = 0; } });
  $('pyr').onclick = e => { if (e.target.closest('[data-mgr]')) return; const r = e.target.closest('.row'); if (r) { sel = +r.dataset.c; show('team'); window.scrollTo(0, 0); $('side').scrollTop = 0; MAP.focus(sel); } };
  $('summary').onchange = e => { if (e.target.id === 'shm') { showMgr = e.target.checked; render(); } };
  /** step 7b: the managers list (sort, filters), the offers (answer), "go to" buttons, and any sortable table */
  $('hist').addEventListener('click', e => {
    const t = e.target, lbs = t.closest('[data-lbsort]'), go = t.closest('[data-go]'), of = t.closest('[data-offer]'), act = t.closest('[data-act]'), more = t.closest('[data-lbmore]');
    if (lbs) { const k = lbs.dataset.lbsort; if (LB.sort === k) LB.dir = -LB.dir; else { LB.sort = k; LB.dir = k === 'name' || k === 'now' || k === 'best' ? 1 : -1; } LB.limit = 300; show('mgr'); }
    else if (more) { LB.limit += 300; show('mgr'); }
    else if (go) show(go.dataset.go);
    else if (t.closest('[data-story]')) { const k = t.closest('[data-story]').dataset.story; if (k === 'off') show('off'); else { storyYear = null; TB.nextSeason(); } }
    else if (of) { if (working) return; try { PP.mgr.answer(G, +of.dataset.offer); TB.autosave(); } catch (err) { alert(err.message); } badge(); show('off'); }
    else if (act && act.dataset.act === 'rename') TB.renameDialog();
    else if (act && act.dataset.act === 'retire') TB.retireDialog();
    else if (act && act.dataset.act === 'play') { if (!act.disabled) { show('pyr'); $('play').click(); } }
    else { const th = t.closest('table.sortable th'); if (th) sortTable(th); }
  });
  $('hist').addEventListener('change', e => { if (e.target.id === 'autodecl') { G.autoDecline = e.target.checked; TB.autosave(); badge(); show(screen); } else if (e.target.id === 'lb-mine') { LB.mine = e.target.checked; LB.limit = 300; show('mgr'); } else if (e.target.id === 'lb-active') { LB.active = e.target.checked; LB.limit = 300; show('mgr'); } else if (e.target.id === 'lb-tier') { LB.tier = e.target.value; LB.limit = 300; show('mgr'); } });
  /** click a heading of a small table to sort its rows (cells give their sort value in data-v, else their text) */
  function sortTable(th) {
    const table = th.closest('table'), i = th.cellIndex, body = table.tBodies[0], dir = th.dataset.dir === '1' ? -1 : 1;
    table.querySelectorAll('th').forEach(x => { delete x.dataset.dir; });
    th.dataset.dir = String(dir);
    const val = r => { const c = r.cells[i], v = c.dataset.v !== undefined ? c.dataset.v : c.textContent.trim(), n = parseFloat(v.replace(/,/g, '')); return isNaN(n) || !/^[-+−]?[\d.,]/.test(v) ? v.toLowerCase() : n; };
    const rows = Array.from(body.rows).map((r, k) => [val(r), k, r]);
    rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0) * dir || a[1] - b[1]);
    rows.forEach(x => body.appendChild(x[2]));
  }
  $('prev').onclick = () => { if (view > 0) { view--; render(); } };
  $('next').onclick = () => { if (view < G.seasons.length - 1) { view++; render(); } };
  $('play').onclick = () => { view = G.seasons.length - 1; TB.playSeason(); };
  $('go').onclick = () => TB.nextSeason();
  $('all').onclick = () => TB.playToEnd();
  $('s-tbl').onclick = () => TB.openTable(); $('s-hands').onclick = () => TB.openHands();
  $('save').onclick = () => TB.saveNow(); $('load').onclick = () => TB.loadMenu();
  $('names').onchange = e => { style = e.target.value; render(); };
  $('new').onclick = () => { if (!working) TB.startScreen(false); };
  $('teamlist').innerHTML = D.clubs.map(c => '<option value="' + esc(c.name + ' — ' + c.town + ', ' + c.state) + '">').join('');
  $('find').onchange = e => {
    const v = e.target.value.toLowerCase(), c = D.clubs.find(c => (c.name + ' — ' + c.town + ', ' + c.state).toLowerCase() === v) || D.clubs.find(c => c.name.toLowerCase().includes(v) || c.town.toLowerCase().includes(v));
    if (!c) return;
    sel = c.i; show('team'); MAP.focus(sel);
  };
  TB = PP.tableUI({ D, esc, fmt, newSeed, start, setG, openTable, G: () => G,
    render: () => { view = G.seasons.length - 1; render(); },
    story: y => { storyYear = y; },
    showMain: s => { show(s); if (s === 'res' || s === 'pyr') { view = G.seasons.length - 1; render(); } },
    busy: b => { working = b; for (const id of ['new', 'prev', 'next']) $(id).disabled = b || (id === 'prev' && view === 0) || (id === 'next' && view === G.seasons.length - 1); render(); } });
  // ?seed=5&team=<team id or number> starts a game straight away (for testing); otherwise the start screen
  const q = new URLSearchParams(location.search), qt = q.get('team');
  const qc = qt == null ? null : D.clubs.find(c => c.id === qt || String(c.i) === qt);
  start(q.get('seed') ? +q.get('seed') >>> 0 : newSeed(), qc ? qc.i : null);
  if (!qc) TB.startScreen(true);
})();
