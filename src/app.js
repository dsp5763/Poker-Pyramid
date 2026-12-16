/* Poker Pyramid, the page: the pyramid screen (step 1), beside the map home screen (step 5, src/map.js). */
(function () {
  const PP = window.PP, $ = id => document.getElementById(id);
  const D = PP.loadData(window.PP_RAW, window.PP_TEAMS_CSV);
  const SPORT = { Football: 'FB', Baseball: 'BSB', Hockey: 'HKY', Soccer: 'SOC', Basketball: 'BKB', 'Ultimate Frisbee': 'ULT', Lacrosse: 'LAX' };
  let G, view = 0, style = 'mix', sel = -1;
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n.toLocaleString('en-US');
  const teamName = c => D.clubs[c].name;

  // step 5: the map. "History" opens the team box (step 8 replaces it with the team history page). G.my = your team, once there is one.
  const MAP = PP.mapView($('map'), D, { my: () => (G && G.my != null ? G.my : -1), onHistory: c => { sel = c; tab('pyr'); render(); $('side').scrollTop = 0; } });
  const tab = which => { $('home').classList.toggle('pyr', which === 'pyr'); document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === which)); if (which === 'map') MAP.redraw(); };
  $('tabs').onclick = e => { if (e.target.dataset.tab) tab(e.target.dataset.tab); };
  const fitHeader = () => document.documentElement.style.setProperty('--hh', document.querySelector('header').offsetHeight + 'px');
  window.addEventListener('resize', fitHeader); fitHeader();

  function newSeed() { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % 1e9; }
  function start(seed) { G = PP.newGame(D, seed); view = 0; $('seed').value = seed; render(); }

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
    $('play').disabled = !last || S.played;
    $('go').disabled = !last || S.year >= D.y1; $('all').disabled = !last || (S.year >= D.y1 && S.played);
    const nTeams = Object.keys(S.c0).length, nTables = S.tiers.reduce((a, t) => a + t.length, 0), ev = S.events;
    const list = (a, cls) => a.length ? a.slice(0, 6).map(c => '<span class="' + cls + '">' + esc(teamName(c)) + '</span>').join(', ') + (a.length > 6 ? ' and ' + (a.length - 6) + ' more' : '') : 'none';
    $('summary').innerHTML = '<span><b>' + nTeams + '</b> teams</span><span><b>' + B + '</b> tiers</span><span><b>' + nTables + '</b> tables</span>' +
      (ev.newTier ? '<span><b style="color:var(--gold)">A new tier opened this season</b></span>' : '') +
      '<span>New: ' + list(ev.joined, '') + '</span><span>Back: ' + list(ev.returned, '') + '</span><span>Left last off-season: ' + list(ev.left, '') + '</span>' +
      '<span class="legend">' + (S.played ? '1–6 = finish · ▲ goes up · ▼ goes down · ✕ busted with no income next year, leaves' : 'Season not played yet: chips shown are this season\'s starting stacks (carried over + this year\'s income)') + '</span>';
    let h = '';
    S.tiers.forEach((tables, t) => {
      const n = tables.reduce((a, tb) => a + tb.seat.length, 0);
      h += '<section class="tier"><h2>Tier ' + (t + 1) + ' <span>· ' + tables.length + (tables.length === 1 ? ' table' : ' tables') + ' · ' + n + ' teams' + (t === B - 1 && B > 1 ? ' · bottom tier' : '') + '</span></h2><div class="tables">';
      tables.forEach(tb => {
        const order = tb.finish || tb.seat, chips = tb.c1 || order.map(c => S.c0[c]);
        h += '<div class="tb"><div class="nm"><span>' + esc(tb.names[style]) + '</span><small>' + order.length + ' seats</small></div>';
        order.forEach((c, pos) => {
          let mv = '';
          if (S.played) {
            const m = S.move ? S.move[c] : (chips[pos] === 0 && D.score(c, S.year + 1) === 0 ? 'left' : pos === 0 && t > 0 ? 'up' : pos >= order.length - 2 && t < B - 1 ? 'down' : 'stay');
            mv = m === 'up' ? '<span class="mv up">▲</span>' : m === 'down' ? '<span class="mv down">▼</span>' : m === 'left' ? '<span class="mv left">✕</span>' : '<span></span>';
          } else mv = '<span></span>';
          const a = S.arrival[c], tag = a === 'new' ? '<span class="tag new">NEW</span>' : a === 'returned' ? '<span class="tag ret">BACK</span>' : '';
          const cl = D.clubs[c];
          h += '<div class="row' + (c === sel ? ' sel' : '') + '" data-c="' + c + '" title="' + esc(cl.name + ' · ' + cl.sport + ' · ' + cl.town + ', ' + cl.state + ' · ' + cl.region + ' · income ' + S.income[c]) + '">' +
            '<span class="f">' + (S.played ? pos + 1 : '') + '</span><span class="t"><img src="' + PP.logoUrl(cl.id) + '" alt=""><i>' + SPORT[cl.sport] + '</i>' + esc(cl.name) + tag + '</span>' +
            '<span class="c' + (chips[pos] === 0 ? ' z' : '') + '">' + fmt(chips[pos]) + '</span>' + mv + '</div>';
        });
        h += '</div>';
      });
      h += '</div></section>';
    });
    $('pyr').innerHTML = h;
    renderTeam();
    MAP.show(S, style, sel);
  }

  function renderTeam() {
    const box = $('team');
    if (sel < 0) { box.style.display = 'none'; return; }
    const cl = D.clubs[sel];
    let path = '';
    for (const S of G.seasons) {
      const p = placeMap(S)[sel];
      path += p ? '<span title="' + S.year + ': tier ' + (p.t + 1) + (S.played ? ', finished ' + (p.pos + 1) : '') + '" style="background:hsl(' + (140 - p.t * 18) + ',45%,' + (38 - p.t * 3) + '%)">' + String(S.year).slice(2) + '·' + (p.t + 1) + '</span>'
        : '<span title="' + S.year + ': not in the pyramid" style="opacity:.35">' + String(S.year).slice(2) + '</span>';
    }
    const p = placeMap(G.seasons[view])[sel];
    box.style.display = 'block';
    box.innerHTML = '<b>' + esc(cl.name) + '</b> · ' + esc(cl.sport) + ' · ' + esc(cl.town) + ', ' + esc(cl.state) + ' · ' + esc(cl.region) + ' · joins ' + D.joinYear(sel) +
      ' · in ' + G.seasons[view].year + ': ' + (p ? 'tier ' + (p.t + 1) + ', ' + esc(G.seasons[view].tiers[p.t][p.j].names[style]) : 'not in the pyramid') +
      ' <button id="unsel" style="float:right;padding:2px 8px">✕</button><div class="legend">Each box: season ·tier (hover for the finish)</div><div class="path">' + path + '</div>';
    $('unsel').onclick = () => { sel = -1; render(); };
  }

  $('pyr').onclick = e => { const r = e.target.closest('.row'); if (r) { sel = +r.dataset.c; render(); MAP.focus(sel); } };
  $('prev').onclick = () => { if (view > 0) { view--; render(); } };
  $('next').onclick = () => { if (view < G.seasons.length - 1) { view++; render(); } };
  $('play').onclick = () => { PP.playSeason(G); render(); };
  $('go').onclick = () => { PP.advance(G); view = G.seasons.length - 1; render(); };
  $('all').onclick = () => { do PP.playSeason(G); while (PP.advance(G)); PP.playSeason(G); view = G.seasons.length - 1; render(); };
  $('names').onchange = e => { style = e.target.value; render(); };
  $('new').onclick = () => { const v = parseInt($('seed').value, 10); start(Number.isFinite(v) && v >= 0 ? v : newSeed()); };
  $('teamlist').innerHTML = D.clubs.map(c => '<option value="' + esc(c.name + ' — ' + c.town + ', ' + c.state) + '">').join('');
  $('find').onchange = e => {
    const v = e.target.value.toLowerCase(), c = D.clubs.find(c => (c.name + ' — ' + c.town + ', ' + c.state).toLowerCase() === v) || D.clubs.find(c => c.name.toLowerCase().includes(v) || c.town.toLowerCase().includes(v));
    if (!c) return;
    sel = c.i; render(); MAP.focus(sel);
    const r = document.querySelector('.row.sel'); if (r) r.scrollIntoView({ block: 'center' });
  };
  start(newSeed());
})();
