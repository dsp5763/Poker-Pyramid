/* Poker Pyramid, step 6: your table. The start screen (pick your team), the table screen (3 to 10 seats round an oval), the hands at your
   table played step by step (ported from the old game's step 17 table replay), the shortcuts (the computer plays the rest of a hand, a
   session or a season, in a style you pick: your manager's or one of the fifteen common ones, as in the old game's step 16e), multi-table
   events (moves, broken tables, the final table), relegation tables and heads-up, the replay of your hands, saving and loading, and
   seasons played in slices so the page keeps responding ("Play to 2025" with progress and a Stop button).
   Everything that decides the game happens in pyramid.js and holdem.js; this file only shows it and passes your decisions in. */
(function () {
  const PP = window.PP;
  PP.tableUI = function (ctx) {
    const $ = id => document.getElementById(id), D = ctx.D, esc = ctx.esc, fmt = ctx.fmt, HE = PP.holdem;
    const RK = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], SU = ['♠', '♥', '♦', '♣'];
    const cardH = (c, big) => c == null ? '<span class="cd e' + (big ? ' big' : '') + '"></span>' : '<span class="cd' + (big ? ' big' : '') + (c >= 13 && c < 39 ? ' red' : '') + '">' + RK[c % 13] + '<i>' + SU[(c / 13) | 0] + '</i></span>';
    const BACK = '<span class="cd b"></span>', STREET = ['Before the flop', 'Flop', 'Turn', 'River'];
    const nm = c => D.clubs[c].name, logo = c => { const u = PP.logoUrl(D.clubs[c].id); return u ? '<img src="' + u + '" alt="">' : ''; };
    const last = G => G.seasons[G.seasons.length - 1];
    const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
    let stepOn = true; try { stepOn = localStorage.getItem('pp-step') !== 'off'; } catch (e) { /* storage may be blocked */ }

    /* ---------------- running the game in slices (the page keeps responding) ---------------- */
    let busy = false, stopAsked = false;
    function drive(gen, h) {
      busy = true; ctx.busy(true);
      const end = () => { busy = false; ctx.busy(false); };
      const step = input => {
        const t0 = performance.now(); let x;
        try {
          x = gen.next(input);
          while (!x.done) {
            const v = x.value;
            if (v.need) { h.need(v, d => setTimeout(() => step(d), 0)); return; }
            if (h.tick) h.tick(v);
            if (h.stop && h.stop(v)) { end(); prog(null); if (h.stopped) h.stopped(); return; }
            if (performance.now() - t0 > 40) { setTimeout(() => step(), 0); return; }
            x = gen.next();
          }
        } catch (e) { end(); prog(null); console.error(e); alert('Something went wrong: ' + e.message); return; }
        end(); if (h.done) h.done(x.value);
      };
      setTimeout(() => step(), 0);
    }
    function prog(text, frac, canStop) {
      const el = $('prog');
      if (text == null) { el.hidden = true; return; }
      el.hidden = false;
      if (!$('ptxt')) { el.innerHTML = '<span id="ptxt"></span><span class="pbar"><i id="pfill"></i></span><button id="pstop">Stop</button>'; $('pstop').onclick = () => { stopAsked = true; $('pstop').textContent = 'Stopping after this season…'; $('pstop').disabled = true; }; }
      $('ptxt').textContent = text; $('pfill').style.width = Math.round(100 * (frac || 0)) + '%';
      $('pstop').hidden = !canStop; if (!stopAsked) { $('pstop').textContent = 'Stop'; $('pstop').disabled = false; }
    }

    /* ---------------- the season you play ---------------- */
    let cur = null, shown = {}, part = null, quiet = {}, notes = [], seen = {}, phase = 'idle', lastHand = null, viewMode = 'play';
    const resetSeason = () => { shownHand = null; cur = null; shown = {}; part = null; quiet = {}; notes = []; seen = {}; };
    const handlers = S => ({
      need: (ev, resume) => atNeed(S, ev, resume),
      tick: v => { if (v.tier !== undefined && !cur) { prog('Playing ' + S.year + ': tier ' + (v.tier + 1) + ' of ' + S.tiers.length + ' done', (v.tier + 1) / S.tiers.length); if (phase === 'wait') bar(); } },
      done: () => { prog(null); finishSeason(S); }
    });
    function playSeason() {
      const G = ctx.G(), S = last(G);
      if (S.played || busy) return;
      if (offerCheck()) return;
      if (G.my == null || !G.inP[G.my]) { if (G.my != null) dialog('<h2>' + esc(nm(G.my)) + ' sit this season out</h2><p>They are not in the pyramid in ' + S.year + ' (' + (D.joinYear(G.my) > S.year ? 'they join in ' + D.joinYear(G.my) + ', or the first season after that with income' : 'they come back the first season they have income again') + '). The computer plays the season.</p><p><button data-x class="main">OK</button></p>'); computerSeason(); return; }
      resetSeason(); phase = 'wait'; viewMode = 'play'; lastHand = null; open(); bar(); info();
      drive(PP.seasonSteps(G, true), handlers(S));
    }
    function atNeed(S, ev, resume) {
      prog(null);
      cur = { S, ev, resume };
      for (const m of ev.live.moves || []) if (m.id === ctx.G().my && !seen['m' + m.hand + ':' + m.to]) { seen['m' + m.hand + ':' + m.to] = 1; notes.unshift({ hand: m.hand, text: m.why === 'break' ? 'Table ' + (m.from + 1) + ' was broken up: you moved to Table ' + (m.to + 1) + '.' : 'You moved from Table ' + (m.from + 1) + ' to Table ' + (m.to + 1) + ' to even out the tables.' }); }
      if (ev.live.finalAt && !seen['f' + ev.key]) { seen['f' + ev.key] = 1; notes.unshift({ hand: ev.live.finalAt, text: 'The final table: everyone left now sits at one table.' }); }
      if (!seen['s' + ev.key]) { seen['s' + ev.key] = 1; notes.unshift({ hand: 0, text: 'Started: ' + labelOf(ev.label) + '.' }); }
      phase = 'anim'; info();
      playQueue(pending(S, ev), () => { phase = 'decide'; draw(partialOf(ev), ev.need.hist.length, 'decide'); bar(); info(); });
    }
    function decide(d) {
      if (!cur) return;
      const r = cur.resume, S = cur.S, ev = cur.ev;
      if (d.auto === 'season') quiet.season = true; else if (d.auto === 'session') quiet[ev.key] = true;
      if (d.auto) notes.unshift({ hand: ev.need.hn, text: 'The computer plays the rest of ' + (d.auto === 'hand' ? 'this hand' : d.auto === 'session' ? 'this session' : 'this season') + ' for you' + (d.as ? ', as a ' + d.as : ', in your manager\'s style') + '.' });
      cur = null; phase = 'wait'; bar(); info();
      decided++; if (decided % 25 === 0) autosave(true);
      void S; r(d);
    }
    let decided = 0;
    function finishSeason(S) {
      cur = null; ctx.render(); autosave();
      if (viewMode !== 'play' || $('tscr').hidden) { phase = 'idle'; return; }
      phase = 'anim'; bar();
      playQueue(pending(S, null), () => { phase = 'over'; if (lastHand) draw(lastHand, lastHand.hist.length, 'result'); bar(); info(); });
    }
    /** hands at your table not shown yet, then the hand in progress up to your turn (quiet after a session or season shortcut) */
    function pending(S, ev) {
      const out = [];
      for (const ses of S.mine || []) {
        const rec = (ses.live && ses.live.record) || ses.record || [];
        for (let n = shown[ses.key] || 0; n < rec.length; n++) {
          const from = part && part.key === ses.key && part.hn === rec[n].hn ? part.k : 0;
          if (!quiet.season && !quiet[ses.key]) out.push({ h: handOf(rec[n], ses, S), from });
          lastHand = handOf(rec[n], ses, S);
        }
        shown[ses.key] = rec.length;
      }
      if (ev) { const h = partialOf(ev), from = part && part.key === ev.key && part.hn === h.hn ? part.k : 0; out.push({ h, from }); part = { key: ev.key, hn: h.hn, k: h.hist.length }; }
      else part = null;
      return out;
    }
    const handOf = (r, ses, S) => ({ hn: r.hn, table: r.table, ft: r.ft, cpu: r.cpu, ses, S, bb: r.bb, sb: r.sb, btn: r.btn, board: r.board, hist: r.hist, done: true,
      seats: r.seats.map(s => ({ id: s.id, c0: s.c0, hole: s.hole, fold: s.fold, chips: s.chips, won: s.won, hand: s.hand, style: s.style })) });
    const partialOf = ev => { const n = ev.need; return { hn: n.hn, table: n.table, ft: !!(ev.live && ev.live.final), cpu: false, ses: ev.ses, S: last(ctx.G()), bb: n.bb, sb: n.sb, btn: n.btn, board: n.board, hist: n.hist, done: false, toCall: n.toCall,
      seats: n.seats.map(s => ({ id: s.id, c0: s.c0, hole: s.id === n.id ? n.hole : null })) }; };
    function labelOf(L) {
      if (!L) return '';
      if (L.kind === 'main') return 'Tier ' + (L.t + 1) + ' · ' + L.name + ', the main event' + (L.tables > 1 ? ' (' + L.tables + ' tables to start)' : '');
      if (L.kind === 'hu') return 'Tier ' + (L.t + 1) + ' · ' + L.name + ', the relegation heads-up (the loser goes down)';
      if (L.kind === 'table') return 'Tier ' + (L.t + 1) + ' · ' + L.name + ', the relegation table (' + L.down + ' going down)';
      return 'Tier ' + (L.t + 1) + ' · ' + L.name + ', ' + L.hands + ' hands';
    }

    /* ---------------- a hand, step by step ---------------- */
    function frames(h, from) {
      const F = []; let st = from ? h.hist[from - 1][3] : 0;
      if (!from) F.push({ k: 0, t: 'start' });
      for (let i = from; i < h.hist.length; i++) { const a = h.hist[i]; if (a[3] > st) { st = a[3]; F.push({ k: i, t: 'street', st }); } F.push({ k: i + 1, t: 'act', a }); }
      if (h.done) F.push({ k: h.hist.length, t: 'result' });
      return F;
    }
    function stateAt(h, k) {
      const ss = {}; for (const s of h.seats) ss[s.id] = { put: 0, bet: 0, fold: false, all: false, act: '' };
      let st = 0, max = 0, lastId = null; const log = [];
      for (let i = 0; i < k; i++) {
        const [id, a, tot, street, cue] = h.hist[i];   // step 10: cue, a weak player's give-away ('hesitates', 'bets fast', 'calls at once')
        if (street > st) { for (const q of Object.values(ss)) { q.put += q.bet; q.bet = 0; q.act = q.fold ? 'Folded' : q.all ? 'All in' : ''; } st = street; max = 0; log.push('— ' + STREET[st] + ' —'); }
        const q = ss[id]; if (!q) continue;
        const lab = a === 'fold' ? 'Fold' : a === 'check' ? 'Check' : a === 'call' ? 'Call ' + fmt(tot - q.bet) : a === 'raise' ? (max === 0 && st > 0 ? 'Bet ' : 'Raise to ') + fmt(tot) : a === 'allin' ? 'All in (' + fmt(tot) + ')' : a === 'sb' ? 'Small blind ' + fmt(tot) : 'Big blind ' + fmt(tot);
        q.bet = tot; if (a === 'fold') q.fold = true; if (a === 'allin') q.all = true; q.act = lab; max = Math.max(max, tot); lastId = id;
        log.push(nm(id) + ': ' + lab + (cue ? ' — ' + cue : ''));
        if (cue) q.act = lab + ' · ' + cue;
      }
      let pot = 0; for (const id in ss) { const q = ss[id], s = h.seats.find(z => z.id === +id || z.id === id); q.chips = s.c0 - q.put - q.bet; pot += q.put; }
      return { ss, st, pot, lastId, log };
    }
    /** the manager at team c in the season being shown (the replay of an old season shows that season's manager) */
    function mgrName(G, c) {
      const S = viewMode === 'replay' && R ? G.seasons[R.year - D.y0] : last(G), id = S && S.mgr ? S.mgr[c] : undefined;
      return id === undefined ? '' : PP.mgrUI.link(G, id);
    }
    /** draw the table: h a hand, k hist entries applied, t the frame type ('start', 'street', 'act', 'result', 'decide') */
    function draw(h, k, t) {
      const G = ctx.G(), my = G.my, X = stateAt(h, k), n = h.seats.length;
      const live = h.seats.filter(s => !X.ss[s.id].fold), show = t === 'result' && live.length > 1;
      let st = X.st; if (t === 'street') st = h.hist[k][3];
      const nb = t === 'result' ? (show ? 5 : (st ? st + 2 : 0)) : (st ? st + 2 : 0);
      const mi = Math.max(0, h.seats.findIndex(s => s.id === my)), seats = h.seats.slice(mi).concat(h.seats.slice(0, mi));
      let html = '<div class="felt"></div>';
      seats.forEach((s, i) => {
        const ang = Math.PI / 2 + i * 2 * Math.PI / n, x = 50 + 41 * Math.cos(ang), y = 50 + 36 * Math.sin(ang), bx = 50 + 26 * Math.cos(ang), by = 50 + 22 * Math.sin(ang);
        const q = X.ss[s.id], me = s.id === my, res = t === 'result', delta = res ? s.chips - s.c0 : 0, out = res && s.chips <= 0;
        const cards = q.fold ? '' : (me || (show && !s.fold)) && s.hole ? s.hole.map(c => cardH(c)).join('') : BACK + BACK;
        const lit = !res && X.lastId === s.id && t === 'act';
        html += '<div class="seat' + (me ? ' me' : '') + (q.fold ? ' fold' : '') + (lit ? ' lit' : '') + (res && s.won > 0 ? ' win' : '') + '" style="left:' + x + '%;top:' + y + '%" data-team="' + s.id + '">' +
          '<div class="lg">' + logo(s.id) + (s.id === h.btn ? '<span class="dealer">D</span>' : '') + '</div><div class="nm">' + esc(nm(s.id)) + '</div><div class="mg">' + mgrName(G, s.id) + '</div>' +
          '<div class="ch">' + (out ? '<b class="z">OUT</b>' : fmt(res ? s.chips : q.chips)) + (res && delta ? ' <b class="' + (delta > 0 ? 'up' : 'down') + '">' + (delta > 0 ? '+' : '−') + fmt(Math.abs(delta)) + '</b>' : '') + '</div>' +
          '<div class="hc">' + cards + '</div><div class="ac">' + (res ? (show && !s.fold ? esc(s.hand) : s.won > 0 ? 'Wins' : q.fold ? 'Folded' : '') : esc(q.act || (q.all ? 'All in' : ''))) + '</div></div>';
        if (q.bet > 0 && !res) html += '<div class="bet" style="left:' + bx + '%;top:' + by + '%">' + fmt(q.bet) + '</div>';
      });
      const pot = res => res ? 0 : X.pot;
      let win = '';
      if (t === 'result') { const w = h.seats.filter(s => s.won > 0); win = w.map(s => esc(nm(s.id)) + ' wins ' + fmt(s.won) + (show ? ' with ' + esc(s.hand).toLowerCase() : '')).join(' · '); }
      html += '<div class="mid"><div class="st">' + (t === 'result' ? 'Result' : STREET[st]) + ' · hand ' + h.hn + (h.table !== undefined && cur && cur.ev.label.tables > 1 ? ' · Table ' + (h.table + 1) : '') + '</div>' +
        '<div class="board">' + [0, 1, 2, 3, 4].map(j => cardH(j < nb ? h.board[j] : null)).join('') + '</div>' +
        '<div class="pot">' + (t === 'result' ? '<span class="win">' + win + '</span>' : 'Pot ' + fmt(pot(false)) + (h.seats.some(s => X.ss[s.id].bet) ? ' <span class="dim">(+ bets ' + fmt(h.seats.reduce((a, s) => a + X.ss[s.id].bet, 0)) + ')</span>' : '')) + '</div>' +
        '<div class="bl dim">Blinds ' + fmt(h.sb) + ' / ' + fmt(h.bb) + '</div></div>';
      $('oval').innerHTML = html;
      factLine(h);
      shownHand = { h, k, t, X };
      if (viewMode === 'play') { logBox(X.log, h); const t2 = $('ti-hn'); if (t2) t2.textContent = h.hn; }
    }
    let shownHand = null;
    /** step 11: the fun fact line under the table (owner: one gold line; it stays until the next fact or the season ends) */
    function factLine(h) {
      const el = $('tfact'); if (!el) return;
      const f = h && h.ses && h.S && PP.flavour ? PP.flavour.lineFor(ctx.G(), h.S, h.ses, h) : null;
      el.innerHTML = f ? '<span class="fx' + (f.hn === h.hn ? ' new' : '') + '" data-team="' + f.team + '">' + esc(f.text) + '</span>' : '';
    }

    /* the queue of hands to play step by step; at each hand's result it stops until you press Next */
    let A = null;
    const DELAY = { start: 350, street: 650, act: 400 };
    function playQueue(items, onEnd) {
      stopAnim();
      items = items.filter(it => frames(it.h, it.from).length);
      if (!stepOn || !items.length) { onEnd(); return; }
      A = { items, ii: 0, fi: 0, F: frames(items[0].h, items[0].from), onEnd, wait: false };
      frame();
    }
    function frame() {
      const it = A.items[A.ii], f = A.F[A.fi];
      draw(it.h, f.k, f.t); A.wait = f.t === 'result'; bar();
      if (!A.wait) A.timer = setTimeout(nextFrame, f.t === 'act' && f.a[1] === 'fold' ? 200 : DELAY[f.t]);
    }
    function nextFrame() { if (!A) return; clearTimeout(A.timer); A.fi++; if (A.fi < A.F.length) frame(); else nextItem(); }
    function nextItem() { A.ii++; if (A.ii >= A.items.length) { const e = A.onEnd; A = null; e(); return; } A.fi = 0; A.F = frames(A.items[A.ii].h, A.items[A.ii].from); frame(); }
    function endOfHand() { if (!A) return; clearTimeout(A.timer); A.fi = A.F.length - 1; frame(); }
    function skipAll() { if (!A) return; clearTimeout(A.timer); const e = A.onEnd; A = null; e(); }
    function stopAnim() { if (A) clearTimeout(A.timer); A = null; }

    /* ---------------- the bar under the table: your cards, the decision, the shortcuts ---------------- */
    function bar() {
      const G = ctx.G(), el = $('tbar');
      if (viewMode === 'replay') { el.innerHTML = animCtrl(true); wire(); return; }
      if (phase === 'anim' && A) { el.innerHTML = animCtrl(false); wire(); return; }
      if (phase === 'decide' && cur) {
        const n = cur.ev.need, X = shownHand.X, myBet = X.ss[n.id].bet, lvl = myBet + n.toCall, potAll = n.pot;
        const to = m => Math.max(n.minTo, Math.min(n.maxTo, Math.round(lvl + (potAll + n.toCall) * m)));
        const word = n.toCall > 0 || n.street === 0 ? 'Raise to' : 'Bet';
        el.innerHTML = '<div class="mycards">' + n.hole.map(c => cardH(c, true)).join('') + '<div class="dim">' + esc(nm(n.id)) + '<br>' + fmt(n.stack) + ' chips</div></div>' +
          '<div class="acts"><div class="row1">' +
          (n.canCheck ? '' : '<button data-d="fold" class="bad">Fold</button>') +
          (n.canCheck ? '<button data-d="check">Check</button>' : '<button data-d="call">' + (n.toCall >= n.stack ? 'Call all in ' : 'Call ') + fmt(n.toCall) + '</button>') +
          (n.canRaise && n.minTo < n.maxTo ? '<span class="raise"><button data-d="raise" class="main">' + word + ' <b id="rto">' + fmt(n.minTo) + '</b></button><input id="rr" type="range" min="' + n.minTo + '" max="' + n.maxTo + '" value="' + n.minTo + '" step="1"><input id="rn" type="number" min="' + n.minTo + '" max="' + n.maxTo + '" value="' + n.minTo + '">' +
            '<button data-q="' + to(0.5) + '">½ pot</button><button data-q="' + to(1) + '">Pot</button></span>' : '') +
          (n.stack > n.toCall ? '<button data-d="allin" class="allin">All in ' + fmt(n.stack + myBet) + '</button>' : '') +
          '</div><div class="row2"><span class="dim">Let the computer play</span> <button data-s="hand">the rest of this hand</button><button data-s="session">this session</button><button data-s="season">this season</button>' +
          ' <span class="dim">as</span> <select id="as"><option value="">my manager (' + esc(PP.mgr.styleOf(G, G.my)) + ')</option>' + HE.COMMON.map(s => '<option' + (s === asPick ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></div></div>';
        const rr = $('rr'), rn = $('rn'), setR = v => { v = Math.max(n.minTo, Math.min(n.maxTo, Math.round(+v || n.minTo))); if (rr) rr.value = v; if (rn) rn.value = v; if ($('rto')) $('rto').textContent = v >= n.maxTo ? 'all in' : fmt(v); };
        if (rr) { rr.oninput = () => setR(rr.value); rn.onchange = () => setR(rn.value); }
        el.querySelectorAll('[data-q]').forEach(b => { b.onclick = () => setR(b.dataset.q); });
        el.querySelectorAll('[data-d]').forEach(b => { b.onclick = () => { const a = b.dataset.d; if (a === 'raise') { const v = +rn.value; decide(v >= n.maxTo ? { a: 'allin' } : { a: 'raise', to: v }); } else decide({ a }); }; });
        $('as').onchange = e => { asPick = e.target.value; };
        el.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => decide({ auto: b.dataset.s, as: $('as').value }); });
        return;
      }
      if (phase === 'over') {
        const S = last(G), my = G.my, pl = PP.history.placeOf(S)[my];
        let txt = 'Your team sat out this season.';
        if (pl) {
          const lg = S.league && S.league[pl.t], tb = S.tiers[pl.t][pl.j], of = lg ? lg.order.length : tb.finish.length, pos = (lg ? lg.order.indexOf(my) : tb.finish.indexOf(my)) + 1;
          const f = S.fate[my], leaves = G.chips[my] === 0 && D.score(my, S.year + 1) === 0 && S.year < D.y1;   // (never after 2025: nobody leaves in endless mode)
          txt = '<b>' + S.year + ' is over.</b> ' + esc(nm(my)) + ' finished <b>' + ord(pos) + ' of ' + of + '</b> in tier ' + (pl.t + 1) + ' (' + esc(lg ? tb.names.tier : tb.names.mix) + ').' +
            (pl.t === 0 && pos === 1 ? ' <b class="gold">World Poker Champions!</b>' : '') +
            (leaves ? ' <b class="down">Out of chips with no income next season: the team leaves the pyramid.</b>' : f === 'up' ? ' <b class="up">▲ Promoted to tier ' + pl.t + '.</b>' : f === 'down' ? ' <b class="down">▼ Relegated to tier ' + (pl.t + 2) + '.</b>' : ' Stays in tier ' + (pl.t + 1) + '.') +
            ' Chips ' + fmt(S.c0[my]) + ' → ' + fmt(G.chips[my]) + '.';
        }
        el.innerHTML = '<div class="over">' + txt + '</div><div class="acts"><button id="o-res" class="main">See the results</button><button id="o-map">Back to the map</button><button id="o-hands">Replay my hands</button>' + (lastHand ? '<button id="o-last">Show the last hand again</button>' : '') + '</div>';
        $('o-res').onclick = () => ctx.showMain('res'); $('o-map').onclick = () => ctx.showMain('pyr'); $('o-hands').onclick = () => openHands();
        if (lastHand) $('o-last').onclick = () => playQueue([{ h: lastHand, from: 0 }], () => { phase = 'over'; bar(); });
        return;
      }
      if (phase === 'wait') { el.innerHTML = '<div class="dim waitmsg">' + (busy ? 'The other tables are playing…' : '') + '</div>'; return; }
      el.innerHTML = '<div class="dim waitmsg">' + (G.my == null ? 'You have no team yet: start a new game.' : last(G).played && last(G).year >= PP.lastYear(G) ? 'The game is over: ' + D.y1 + ' was the last season. <button id="w-endless">Play on past ' + D.y1 + '…</button>' : last(G).played ? 'This season is over. Press <b>Next season →</b>, then <b>Play season</b> to sit at your table.' : 'Press <b>Play season</b> to sit down at your table.') + '</div>';
      const we = $('w-endless'); if (we) we.onclick = offerEndless;   // step 8b
    }
    let asPick = '';
    function animCtrl(rep) {
      return '<div class="acts"><div class="row1">' + (rep ? '<button id="a-prev">◀ Previous hand</button>' : '') +
        (A && A.wait ? '<button id="a-next" class="main">Next ▶</button>' : '<button id="a-next">Next step</button>') + '<button id="a-end">To the end of this hand</button>' +
        (rep ? '<button id="a-nh">Next hand ▶</button>' : '<button id="a-skip">' + (phase === 'anim' && cur ? 'Skip to my turn' : 'Skip to the end') + '</button>') +
        '<label class="dim"><input type="checkbox" id="a-on"' + (stepOn ? ' checked' : '') + '> Show the table step by step</label></div></div>';
    }
    function wire() {
      const on = (id, f) => { const b = $(id); if (b) b.onclick = f; };
      on('a-next', () => { if (A) nextFrame(); else if (viewMode === 'replay') replayStep(1); });
      on('a-end', () => { if (A) endOfHand(); });
      on('a-skip', () => skipAll());
      on('a-prev', () => replayStep(-1)); on('a-nh', () => replayStep(1));
      const cb = $('a-on'); if (cb) cb.onchange = () => { stepOn = cb.checked; try { localStorage.setItem('pp-step', stepOn ? 'on' : 'off'); } catch (e) { /* ignore */ } if (!stepOn && viewMode !== 'replay') skipAll(); };
    }

    /* ---------------- the panel beside the table ---------------- */
    function info() {
      if (viewMode === 'replay') return;
      const G = ctx.G(), el = $('tinfo'), S = last(G);
      if (G.my == null) { el.innerHTML = ''; return; }
      let h = '<div class="ti-team">' + logo(G.my) + '<div><b>' + esc(nm(G.my)) + '</b><br><span class="dim">' + S.year + ' · ' + (S.played ? fmt(G.chips[G.my]) + ' chips in the bank' : fmt(S.c0[G.my] || 0) + ' chips at the start of the season') + '</span></div></div>';
      if (cur) {
        const ev = cur.ev, L = ev.label, lv = ev.live, n = ev.need;
        h += '<h3>' + esc(labelOf(L)) + '</h3><dl class="kv">';
        const hn = '<span id="ti-hn">' + (shownHand ? shownHand.h.hn : n.hn) + '</span>';
        if (L.kind === 'div') h += '<dt>Hand</dt><dd>' + hn + ' of ' + L.hands + '</dd>';
        else h += '<dt>Hand</dt><dd>' + hn + '</dd><dt>Teams left</dt><dd>' + lv.left + '</dd>';
        if (L.tables > 1) h += '<dt>Your table</dt><dd>Table ' + (n.table + 1) + (lv.final ? ' · <b class="gold">final table</b>' : ' · ' + lv.open + ' of ' + L.tables + ' tables open') + '</dd>';
        h += '<dt>Blinds</dt><dd>' + fmt(n.sb) + ' / ' + fmt(n.bb) + ' (level ' + (n.level + 1) + ')</dd></dl>';
      } else if (phase === 'wait') h += '<p class="dim">Waiting for your table…</p>';
      if (notes.length) h += '<h3>This season</h3><ul class="notes">' + notes.slice(0, 12).map((x, i) => '<li' + (i === 0 ? ' class="new"' : '') + '>' + (x.hand ? '<span class="dim">Hand ' + x.hand + ':</span> ' : '') + esc(x.text) + '</li>').join('') + '</ul>';
      h += '<h3>This hand</h3><div id="hlog" class="hlog"></div>';
      el.innerHTML = h;
      if (shownHand) logBox(shownHand.X.log, shownHand.h);
    }
    function logBox(log) { const b = $('hlog'); if (b) { b.innerHTML = log.map(l => '<div>' + esc(l) + '</div>').join(''); b.scrollTop = b.scrollHeight; } }

    /* ---------------- the replay of your hands ---------------- */
    let R = null;   // { year, si, list, i }
    function openHands() {
      stopAnim(); viewMode = 'replay'; open();
      const G = ctx.G(), years = G.seasons.filter(S => S.mine && S.mine.some(m => ((m.live && m.live.record) || m.record || []).length));
      const el = $('tinfo');
      if (!years.length) { el.innerHTML = '<h3>My hands</h3><p class="dim">No hands yet: your hands are kept for every season you play yourself (Play season).</p>'; ($('oval').innerHTML = '<div class="felt"></div>', factLine(null)); $('tbar').innerHTML = '<div class="acts"><button id="h-back">Back to my table</button></div>'; $('h-back').onclick = () => backToTable(); return; }
      if (!R || !years.some(S => S.year === R.year)) R = { year: years[years.length - 1].year, si: 0, i: 0 };
      const S = years.find(S => S.year === R.year), sess = S.mine.filter(m => ((m.live && m.live.record) || m.record || []).length);
      if (R.si >= sess.length) R.si = 0;
      const ses = sess[R.si], rec = (ses.live && ses.live.record) || ses.record || []; R.ses = ses; R.S = S;
      R.list = rec; if (R.i >= rec.length) R.i = 0;
      const my = G.my;
      el.innerHTML = '<h3>My hands</h3><div class="hsel"><select id="h-y">' + years.map(s => '<option' + (s.year === R.year ? ' selected' : '') + '>' + s.year + '</option>').join('') + '</select>' +
        '<select id="h-s">' + sess.map((m, j) => '<option value="' + j + '"' + (j === R.si ? ' selected' : '') + '>' + esc(labelOf(m.label)) + '</option>').join('') + '</select>' +
        '<button id="h-back">Back to my table</button></div><div class="hlist">' +
        rec.map((r, j) => { const me = r.seats.find(s => s.id === my), d = me ? me.chips - me.c0 : 0; return '<div class="hrow' + (j === R.i ? ' on' : '') + '" data-i="' + j + '"><span>Hand ' + r.hn + '</span><span>' + (me ? me.hole.map(c => cardH(c)).join('') : '') + '</span><span class="' + (d > 0 ? 'up' : d < 0 ? 'down' : 'dim') + '">' + (d > 0 ? '+' : d < 0 ? '−' : '') + fmt(Math.abs(d)) + '</span><span class="dim">' + (!me || me.fold ? 'folded' : r.seats.filter(s => !s.fold).length > 1 ? esc(me.hand) : 'won uncalled') + '</span></div>'; }).join('') + '</div>';
      $('h-y').onchange = e => { R = { year: +e.target.value, si: 0, i: 0 }; openHands(); };
      $('h-s').onchange = e => { R.si = +e.target.value; R.i = 0; openHands(); };
      $('h-back').onclick = () => backToTable();
      el.querySelectorAll('.hrow').forEach(r => { r.onclick = () => { R.i = +r.dataset.i; markRow(); replayOne(); }; });
      replayOne();
    }
    function markRow() { document.querySelectorAll('.hrow').forEach(r => r.classList.toggle('on', +r.dataset.i === R.i)); const on = document.querySelector('.hrow.on'); if (on) on.scrollIntoView({ block: 'nearest' }); }
    function replayOne() { const h = handOf(R.list[R.i], R.ses, R.S); stopAnim(); if (stepOn) { A = { items: [{ h, from: 0 }], ii: 0, fi: 0, F: frames(h, 0), onEnd: () => bar(), wait: false }; frame(); } else { draw(h, h.hist.length, 'result'); bar(); } }
    function replayStep(d) { if (!R) return; R.i = Math.max(0, Math.min(R.list.length - 1, R.i + d)); markRow(); replayOne(); }
    function backToTable() {
      viewMode = 'play'; stopAnim();
      if (cur) { phase = 'decide'; draw(partialOf(cur.ev), cur.ev.need.hist.length, 'decide'); }
      else if (lastHand) draw(lastHand, lastHand.hist.length, 'result'); else ($('oval').innerHTML = '<div class="felt"></div>', factLine(null));
      if (phase === 'anim') phase = cur ? 'decide' : last(ctx.G()).played ? 'over' : 'idle';
      bar(); info();
    }

    /* ---------------- opening the screen ---------------- */
    function open() { ctx.openTable(viewMode === 'replay' ? 'hands' : 'tbl'); }
    function openTable() {
      if (viewMode === 'replay') { viewMode = 'play'; stopAnim(); }
      open();
      if (cur) { if (phase !== 'anim') { draw(partialOf(cur.ev), cur.ev.need.hist.length, 'decide'); phase = 'decide'; } }
      else if (!A) { if (lastHand) draw(lastHand, lastHand.hist.length, 'result'); else ($('oval').innerHTML = '<div class="felt"></div>', factLine(null)); if (phase !== 'wait') phase = phase === 'over' && last(ctx.G()).played ? 'over' : 'idle'; }
      bar(); info();
    }

    /* ---------------- the computer's seasons: one, or on to 2025 with progress and a Stop button ---------------- */
    function* seasonsGen(G, many, upTo) {
      for (;;) {
        const S = last(G);
        if (!S.played) { if (G.my != null && !(S.year in G.auto)) G.auto[S.year] = ''; yield* PP.seasonSteps(G, true); }
        yield { season: S.year };
        if (!PP.advance(G)) return;
        if (G.year > upTo) { yield { season: G.year, next: true }; return; }   // step 8b: endless mode plays 10 seasons at a time
        if (offersWait(G)) { yield { season: G.year, offers: true }; return; }   // step 7b (owner): playing on stops for your job offers
        if (!many) { yield { season: G.year, next: true }; return; }
      }
    }
    /** step 7b (owner: "stop and show offers"): offers you have not answered yet for the season about to start */
    function offersWait(G) {
      const S = last(G); if (G.my == null || S.played || S.mgrDone || !G.mg || !PP.mgr.you(G) || G.jobs[S.year] !== undefined) return false;
      return PP.mgr.waiting(G).length > 0;   // step 9b: with "decline offers automatically" on, a manager with a job is not stopped
    }
    /** if offers wait, open the Job offers screen (and report it so the caller stops) */
    function offerCheck() { const G = ctx.G(); if (!offersWait(G)) return false; ctx.showMain('off'); return true; }
    function computerSeason() { runSeasons(false, true); }
    function nextSeason() { if (busy || offerCheck()) return; if (canEndless()) { offerEndless(); return; } runSeasons(false, false); }
    /* ---------------- step 8b: endless mode, offered when 2025 has been played (owner, 16 Dec 2026: offered then, not at the start) ---------------- */
    function canEndless() { const G = ctx.G(); return !G.endless && last(G).year >= D.y1 && last(G).played; }
    function offerEndless() {
      if (!canEndless()) return;
      dialog('<h2>Play on past ' + D.y1 + '?</h2><p>' + D.y1 + ' is the last season with real team ratings. In <b>endless mode</b> you can carry on for as long as you like.</p>' +
        '<ul><li>Each season\'s income is <b>prize money for the season before</b>: ' + PP.PRIZE_TOP.toLocaleString() + ' chips for the World Poker Champion, sliding smoothly down to ' + PP.PRIZE_BOTTOM + ' for last place in the bottom tier. Every table\'s winner earns its tier\'s top prize.</li>' +
        '<li>Each off-season every team pays an <b>upkeep of ' + Math.round(100 * PP.BAL.upkeep) + '% of its chips</b>, so the richest teams can\'t hoard for ever.</li>' +
        '<li>Plus a <b>legacy</b>, fixed when ' + D.y1 + ' ends: half the team\'s average yearly income up to ' + D.y1 + ', plus 5 × its team reputation. The history part falls a point a year, from 100% in ' + (D.y1 + 1) + ' to 10% in ' + (D.y1 + 91) + '; then the reputation part falls the same way, to 10% in ' + (D.y1 + 181) + '. Both stay at 10% for good.</li>' +
        '<li>No team leaves the pyramid and no new teams join: the ' + D.N.toLocaleString() + ' teams play on. A team out of the pyramid in ' + D.y1 + ' comes back in ' + (D.y1 + 1) + ', in the bottom tier.</li>' +
        '<li>Team goals come from the chips a team brings, against its tier.</li>' +
        '<li>Loading a saved game replays every season from ' + D.y0 + ', so it takes longer the further you go.</li></ul>' +
        '<p><button class="main" id="e-yes">Play on</button> <button data-x>Not now</button></p>');
      $('e-yes').onclick = () => { ctx.G().endless = true; closeDlg(); autosave(); ctx.render(); bar(); };
    }
    function playToEnd() { if (busy || offerCheck()) return; runSeasons(true, false); }
    function runSeasons(many, justThis) {
      if (busy) return;
      const G = ctx.G(), y0 = last(G).year, n = G.endless ? 10 : D.y1 - y0 + 1, upTo = y0 + n - 1; stopAsked = false; resetSeason(); lastHand = null; phase = 'idle';
      const S0 = last(G); let drawn = 0;
      if (justThis) { if (G.my != null && !(S0.year in G.auto)) G.auto[S0.year] = ''; drive(PP.seasonSteps(G, true), { tick: v => { if (v.tier !== undefined) prog('Playing ' + S0.year + ': tier ' + (v.tier + 1) + ' of ' + S0.tiers.length, (v.tier + 1) / S0.tiers.length); }, done: () => { prog(null); ctx.render(); autosave(); } }); return; }
      drive(seasonsGen(G, many, many ? upTo : Infinity), {
        tick: v => {
          const S = last(G), k = S.year - y0;
          if (v.tier !== undefined) prog((many ? 'Playing to ' + upTo + ': ' : 'Playing ') + S.year + ', tier ' + (v.tier + 1) + ' of ' + S.tiers.length + (many ? ' · season ' + (k + 1) + ' of ' + n : ''), many ? (k + (v.tier + 1) / S.tiers.length) / n : (v.tier + 1) / S.tiers.length, many);
          if (v.season !== undefined && (!many || performance.now() - drawn > 1500)) { drawn = performance.now(); ctx.render(); if (many && S.played) autosave(); }   // during a long run, redraw the map and pyramid at most every 1.5 s
        },
        stop: v => many && stopAsked && v.season !== undefined,
        stopped: () => { stopAsked = false; ctx.render(); autosave(); },
        done: () => { prog(null); ctx.render(); autosave(); if (!offerCheck() && canEndless()) offerEndless(); }
      });
    }

    /* ---------------- saving and loading ---------------- */
    const KEY = 'poker-pyramid-save';
    function saveObj(mid) { const G = ctx.G(), sv = PP.saveGame(G, mid); sv.when = new Date().toLocaleString(); sv.team = G.my != null ? nm(G.my) : ''; return sv; }
    function autosave(mid) { if (ctx.G().my == null) return; try { localStorage.setItem(KEY, JSON.stringify(saveObj(!!mid && !!cur))); } catch (e) { /* storage full or blocked: the Save button offers a file */ } }
    function savedHere() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
    function saveNow() {
      if (busy && !cur) return;
      const sv = saveObj(!!cur), txt = JSON.stringify(sv); let ok = true;
      try { localStorage.setItem(KEY, txt); } catch (e) { ok = false; }
      const url = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
      dialog('<h2>Saved</h2><p>' + (ok ? 'The game is saved in this browser' : 'This browser would not keep the save') + ': ' + esc(sv.team) + ', ' + sv.year + (cur ? ', at your table' : '') + '.</p>' +
        '<p><a class="btn" download="poker-pyramid-' + sv.year + '.json" href="' + url + '">Download a save file</a> <span class="dim">(keep it to load on another computer)</span></p><p><button data-x>Close</button></p>');
    }
    function loadMenu() {
      if (busy && !cur) return;
      const sv = savedHere();
      dialog('<h2>Load a game</h2>' + (sv ? '<p><button class="main" id="l-here">Load the game saved in this browser</button><br><span class="dim">' + esc(sv.team) + ' · ' + sv.year + (sv.mid ? ' (at your table)' : '') + ' · seed ' + sv.seed + ' · saved ' + esc(sv.when || '') + '</span></p>' : '<p class="dim">No game is saved in this browser.</p>') +
        '<p><button id="l-file">Load a save file…</button><input type="file" id="l-in" accept=".json,application/json" hidden></p><p class="dim">Loading plays the game again from its seed and your choices, so it can take a little while for a late year.</p><p><button data-x>Cancel</button></p>');
      if (sv) $('l-here').onclick = () => { closeDlg(); loadSave(sv); };
      $('l-file').onclick = () => $('l-in').click();
      $('l-in').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { closeDlg(); try { loadSave(JSON.parse(t)); } catch (err) { alert('That file is not a Poker Pyramid save.'); } }); };
    }
    function loadSave(sv) {
      if (busy && !cur) return;
      if (cur) { cur = null; }
      stopAnim(); resetSeason(); lastHand = null; phase = 'idle'; viewMode = 'play'; ctx.showMain('pyr');
      let G = null;
      const check = () => { if (sv.hash !== undefined && PP.gameHash(G) !== sv.hash) alert('Warning: this save did not replay exactly as it was saved. Please report it.'); };
      drive(PP.loadSteps(D, sv), {
        tick: v => { if (v.G) { G = v.G; ctx.setG(G); } const S = last(G); prog('Loading: replaying ' + S.year + ' (' + (S.year - D.y0 + 1) + ' of ' + (sv.year - D.y0 + 1) + ')', (S.year - D.y0) / Math.max(1, sv.year - D.y0)); },
        need: (ev, resume) => { check(); ctx.render(); const S = last(G); phase = 'wait'; open(); handlers(S).need(ev, resume); },
        done: () => { prog(null); check(); ctx.render(); const S = last(G); if (S.played && S.mine) { open(); phase = 'over'; lastHand = null; bar(); info(); } }
      });
    }
    function dialog(html) { const d = $('dlg'); d.innerHTML = '<div class="dlgbox">' + html + '</div>'; d.hidden = false; d.querySelectorAll('[data-x]').forEach(b => { b.onclick = closeDlg; }); }
    function closeDlg() { $('dlg').hidden = true; }

    /* ---------------- the start screen: pick your team ---------------- */
    let sg = null;
    function startScreen(first) {
      const sv = savedHere(), seed = ctx.newSeed();
      dialog('<h2>Poker Pyramid</h2><p>You are a manager. Pick the team you start with (type its name or town):</p>' +
        '<p><input id="st-team" list="teamlist" size="36" placeholder="Team name or town"></p><p id="st-info" class="dim"> </p>' +
        '<p><label>Name your manager <input id="st-name" size="22" maxlength="' + PP.mgr.NAME_MAX + '" placeholder="You"></label> <label>Age <input id="st-age" type="number" size="3" min="' + PP.mgr.AGE_MIN + '" max="' + PP.mgr.AGE_MAX + '" value="40" style="width:56px"></label> <span class="dim">(you can rename him later; he starts as a Fish)</span></p>' +
        '<p><label class="dim">Seed <input id="st-seed" size="10" value="' + seed + '"></label> <span class="dim">(the same seed and the same choices always play the same game)</span></p>' +
        '<p><button class="main" id="st-go" disabled>Start</button>' + (first ? '' : ' <button data-x>Cancel</button>') + '</p>' +
        '<hr><p>' + (sv ? '<button id="st-cont">Continue the game saved in this browser</button> <span class="dim">' + esc(sv.team) + ' · ' + sv.year + ' · saved ' + esc(sv.when || '') + '</span><br>' : '') + '<button id="st-load">Load a save file…</button></p>');
      let pick = -1;
      const upd = () => {
        const v = $('st-team').value.toLowerCase(), s = +$('st-seed').value >>> 0;
        const c = D.clubs.find(c => (c.name + ' — ' + c.town + ', ' + c.state).toLowerCase() === v || c.name.toLowerCase() === v) || (v.length > 2 ? D.clubs.find(c => c.name.toLowerCase().includes(v) || c.town.toLowerCase().includes(v)) : null);
        pick = c ? c.i : -1; $('st-go').disabled = pick < 0;
        if (pick < 0) { $('st-info').innerHTML = '&nbsp;'; return; }
        if (!sg || sg.seed !== s) sg = PP.newGame(D, s);
        const pl = PP.history.placeOf(sg.seasons[0])[pick];
        $('st-info').innerHTML = logo(pick) + ' <b>' + esc(nm(pick)) + '</b> · ' + esc(D.clubs[pick].sport) + ' · ' + esc(D.clubs[pick].town) + ': ' +
          (pl ? 'starts ' + D.y0 + ' in tier ' + (pl.t + 1) + ' (' + esc(sg.seasons[0].tiers[pl.t][pl.j].names.mix) + ') with ' + fmt(sg.chips[pick]) + ' chips.' : 'not in the pyramid in ' + D.y0 + ' (joins ' + D.joinYear(pick) + ' or when it first has income); you wait until then.');
      };
      $('st-team').oninput = upd; $('st-seed').oninput = upd;
      $('st-go').onclick = () => { if (pick < 0) return; closeDlg(); ctx.start(+$('st-seed').value >>> 0, pick, $('st-name').value, $('st-age').value); };
      if (sv) $('st-cont').onclick = () => { closeDlg(); loadSave(sv); };
      $('st-load').onclick = () => { closeDlg(); loadMenu(); };
      setTimeout(() => $('st-team').focus(), 0);
    }

    /* ---------------- step 9b: rename your manager, retire him and start a new one ---------------- */
    function renameDialog() {
      const G = ctx.G(), you = PP.mgr.you(G), cur = you ? you.name : (G.mine && G.mine[0] ? G.mine[0].name : 'You');
      dialog('<h2>Rename your manager</h2><p>The new name shows everywhere, in the past too.</p><p><input id="rn-name" size="26" maxlength="' + PP.mgr.NAME_MAX + '" value="' + esc(cur) + '"></p><p><button class="main" id="rn-go">Rename</button> <button data-x>Cancel</button></p>');
      $('rn-go').onclick = () => { try { PP.mgr.rename(G, $('rn-name').value); } catch (e) { alert(e.message); return; } closeDlg(); autosave(); ctx.render(); };
      setTimeout(() => $('rn-name').select(), 0);
    }
    function retireDialog() {
      const G = ctx.G(), you = PP.mgr.you(G), why = you ? PP.mgr.whyNotRetire(G) : 'You have no manager yet';
      if (why) { alert(why + '.'); return; }
      dialog('<h2>Retire ' + esc(you.name) + '?</h2><p>He retires at ' + (last(G).year - you.born) + ' and stays in the records for good: the leaderboards (marked ★), his manager page and career, and the team histories for the seasons he managed. His team hires a new manager in the carousel as for any manager who leaves. He never comes back.</p>' +
        '<p>Your new manager starts as a Fish (the lowest level) with no job, and you pick from at least three offers.</p>' +
        '<p><label>His name <input id="rt-name" size="22" maxlength="' + PP.mgr.NAME_MAX + '"></label> <label>Age <input id="rt-age" type="number" min="' + PP.mgr.AGE_MIN + '" max="' + PP.mgr.AGE_MAX + '" value="40" style="width:56px"></label></p>' +
        '<p><button class="main" id="rt-go">Retire ' + esc(you.name) + ' and start the new manager</button> <button data-x>Cancel</button></p>');
      $('rt-go').onclick = () => { try { PP.mgr.retire(G, $('rt-name').value, $('rt-age').value); } catch (e) { alert(e.message); return; } closeDlg(); autosave(); ctx.render(); ctx.showMain('off'); };
      setTimeout(() => $('rt-name').focus(), 0);
    }

    return { renameDialog, retireDialog, autosave: () => autosave(), playSeason, nextSeason, playToEnd, openTable, openHands, saveNow, loadMenu, loadSave, startScreen, busy: () => busy, reset: () => { stopAnim(); resetSeason(); lastHand = null; phase = 'idle'; viewMode = 'play'; } };
  };
})();
