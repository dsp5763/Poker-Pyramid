/* Poker Pyramid, step 13: your division as home. The panel beside your table: your division's name and what is at stake, its standings
   as the season goes, your rivals in it (their managers, styles, the seasons you have shared a table, who came out on top last time),
   and the division's own history (past champions, the most titles). Display only: it reads the stored seasons and changes nothing.
     PP.division.panel(G, S, now)   HTML; now: { id: chips } at your table right now (or null: the start of the season, or its end) */
(function (root) {
  const PP = root.PP = root.PP || {};
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : Math.round(n).toLocaleString('en-US');
  const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const LT = () => PP.LT || 5;
  const logo = (G, c) => { const u = PP.logoUrl ? PP.logoUrl(G.D.clubs[c].id) : ''; return u ? '<img src="' + u + '" alt="" class="lg16">' : ''; };
  const team = (G, c) => '<span class="tlink" data-team="' + c + '">' + logo(G, c) + esc(G.D.clubs[c].name) + '</span>';

  /** where team c sat in season S: { t, j, key (the division's identity: a poker-league tier, or a table's name in its tier) } */
  function spot(S, c) {
    for (let t = 0; t < S.tiers.length; t++) for (let j = 0; j < S.tiers[t].length; j++) {
      const tb = S.tiers[t][j]; if ((tb.finish || tb.seat).indexOf(c) >= 0) return { t, j, tb, key: t < LT() ? 'L' + t : t + '|' + tb.names.mix };
    }
    return null;
  }
  /** the division's past winners, newest first (kept per season: the past does not change) */
  function champions(G, S, key) {
    S._dch = S._dch || {}; if (S._dch[key]) return S._dch[key];
    const out = [], iS = G.seasons.indexOf(S);
    for (let i = iS - 1; i >= 0; i--) {
      const P = G.seasons[i]; if (!P.played) continue;
      if (key[0] === 'L') { const lg = P.league && P.league[+key.slice(1)]; if (lg) out.push({ year: P.year, c: lg.champion }); continue; }
      const [t, name] = [+key.split('|')[0], key.slice(key.indexOf('|') + 1)], tier = P.tiers[t]; if (!tier) continue;
      const tb = tier.find(x => x.names.mix === name); if (tb && tb.finish) out.push({ year: P.year, c: tb.finish[0] });
    }
    return (S._dch[key] = out);
  }
  /** the last season before S in which a and b sat in the same division: { year, a ahead? } */
  function lastMeeting(G, S, a, b) {
    for (let i = G.seasons.indexOf(S) - 1; i >= 0; i--) {
      const P = G.seasons[i]; if (!P.played || !PP.history) continue;
      const pl = PP.history.placeOf(P), x = pl[a], y = pl[b];
      if (x && y && x.t === y.t && (x.league || x.j === y.j)) return { year: P.year, ahead: x.pos < y.pos };
    }
    return null;
  }

  function panel(G, S, now) {
    const my = G.my; if (my == null) return '';
    const sp = spot(S, my); if (!sp) return '';
    const { t, tb } = sp, league = t < LT(), B = S.tiers.length;
    const name = league ? tb.names.tier : tb.names.mix, members = league ? S.tiers[t].flatMap(x => x.finish || x.seat) : (tb.finish || tb.seat);
    let h = '<div class="div"><h3>Your division: ' + esc(name) + '</h3>';
    const stake = league ? (t === 0 ? 'Played to one winner: the World Poker Champion. The first team out at the final table goes down.' : 'Played to one winner, who goes up. ' + (t <= 1 ? 'The first team out goes down.' : 'The first team out at each table plays for survival afterwards.'))
      : (t > 0 ? 'Top goes up' : '') + (t < B - 1 ? (t > 0 ? ' · ' : '') + 'bottom two go down' : (t > 0 ? ' · ' : '') + 'the bottom tier: nobody goes down');
    h += '<div class="zone">Tier ' + (t + 1) + ' · ' + members.length + ' teams · ' + stake + '</div>';
    const arr = S.arrival[my];
    if (!S.played && (arr === 'promoted' || arr === 'relegated')) {
      const strong = members.filter(c => c !== my && PP.mgr && PP.mgr.skillOf(G, c) >= 65).length;
      h += '<div class="zone"><b class="' + (arr === 'promoted' ? 'up' : 'down') + '">' + (arr === 'promoted' ? '▲ New here: promoted from tier ' + (t + 2) : '▼ New here: relegated from tier ' + t) + '.</b> ' + (strong ? strong + (strong === 1 ? ' manager here is' : ' managers here are') + ' Strong or Elite.' : '') + '</div>';
    }
    // the standings: below the poker league the whole division (one table); in it, the table you sit at
    let rows;
    if (S.played) rows = league ? null : tb.finish.map((c, k) => ({ c, v: tb.c1[k] }));
    else if (now) rows = league ? Object.keys(now).map(c => ({ c: +c, v: now[c] })) : members.map(c => ({ c, v: now[c] !== undefined ? now[c] : 0 }));
    else rows = (league ? members : members).map(c => ({ c, v: S.c0[c] }));
    if (league && S.played && S.league && S.league[t]) { const o = S.league[t].order, i = o.indexOf(my); rows = o.slice(0, 6).concat(i >= 6 ? [my] : []).map(c => ({ c, v: null, pos: o.indexOf(c) })); }
    if (rows) {
      if (!S.played) rows.sort((a, b) => b.v - a.v);
      const n = rows.length;
      h += '<h4>' + (S.played ? 'Final standings' : now ? (league ? 'Your table now' : 'Standings now') : 'Chips brought') + '</h4><table class="dst"><tbody>' + rows.map((r, i) => {
        const pos = r.pos !== undefined ? r.pos : i, z = !league && !now && !S.played ? '' : !league ? (pos === 0 && t > 0 ? 'up' : pos >= n - 2 && t < B - 1 ? 'down' : '') : (S.played && pos === 0 ? 'up' : '');
        return '<tr class="' + [r.c === my ? 'me' : '', z, now && r.v === 0 ? 'out' : ''].join(' ') + '"><td class="r">' + (pos + 1) + '</td><td>' + team(G, r.c) + '</td><td class="r num">' + (r.v == null ? '' : r.v === 0 && (now || S.played) ? 'bust' : fmt(r.v)) + '</td></tr>';
      }).join('') + '</tbody></table>';
    }
    // rivals here (step 11's rivalries brought forward), then the rest of the familiar faces
    if (PP.flavour) {
      const here = new Set(members), riv = PP.flavour.rivalsOf(G, my).filter(r => here.has(r.c)).slice(0, 3);
      if (riv.length) {
        h += '<h4>Rivals here</h4>' + riv.map(r => {
          const S0 = S, mid = S0.mgr ? S0.mgr[r.c] : undefined, lm = lastMeeting(G, S, my, r.c);
          return '<div class="riv">' + team(G, r.c) + ' <span class="' + (r.major ? 'gold' : 'dim') + '">' + (r.major ? 'major rival' : 'rival') + '</span>' + (r.town ? ' · same town' : '') + '<br><span class="dim">' +
            (mid !== undefined && PP.mgrUI ? PP.mgrUI.link(G, mid) + ' · ' + esc(PP.mgr.styleOf(G, r.c)) + ' · ' : '') + r.met + (r.met === 1 ? ' season' : ' seasons') + ' at the same table' +
            (lm ? ' · ' + lm.year + ': ' + (lm.ahead ? 'you finished ahead' : 'they finished ahead') : '') + '</span></div>';
        }).join('');
      }
    }
    // the division's own history
    const ch = champions(G, S, sp.key);
    if (ch.length) {
      const cnt = {}; for (const x of ch) cnt[x.c] = (cnt[x.c] || 0) + 1;
      const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      h += '<h4>' + (league ? (t === 0 ? 'Past World Poker Champions' : 'Past winners') : 'Past winners of ' + esc(name)) + '</h4><div class="riv">' + ch.slice(0, 5).map(x => '<span class="dim">' + x.year + '</span> ' + team(G, x.c)).join('<br>') + '</div>' +
        (cnt[best] > 1 ? '<div class="riv">Most titles: ' + team(G, +best) + ' ×' + cnt[best] + (cnt[my] && +best !== my ? ' · you ×' + cnt[my] : '') + '</div>' : '');
    } else if (!league) h += '<div class="riv dim">A new division: no past winners yet.</div>';
    return h + '</div>';
  }

  PP.division = { panel, spot, champions, lastMeeting };
})(typeof window !== 'undefined' ? window : globalThis);
