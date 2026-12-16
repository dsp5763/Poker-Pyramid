/* Poker Pyramid, the map home screen (build step 5).
   Ported from Pyramid-Owners' world map (its src/worldmap.js and the Map tab in its app.js, Step 14), with the owner's
   choices of 15 Dec 2026: Look A (dot area grows with chips; tiers 1-4 dark to light blue, tier 5 and below dark to
   bright green), every team always drawn, a town with several teams as a "flower" (a small ring round the town centre),
   tier on/off and "my table" filters, names beside dots where there is room, dots grow as you zoom in, logos in place
   of dots when zoomed in close, and the world outline (data/world-outline.json, copied unchanged) so you can zoom out
   to the whole world. The map shows the season picked with the header's year arrows: starting chips before the season
   is played, end-of-season chips after.
   Display only: nothing here changes the game, and there is no chance anywhere. */
(function (root) {
  'use strict';
  const PP = root.PP = root.PP || {};

  // ---------- pure parts (also used by tests/map.test.js) ----------
  const WU = 1000;                                   // the world is WU x WU units (Web Mercator)
  const proj = (lon, lat) => { const la = Math.max(-85, Math.min(85, lat)) * Math.PI / 180; return [(lon + 180) / 360 * WU, (0.5 - Math.log(Math.tan(Math.PI / 4 + la / 2)) / (2 * Math.PI)) * WU]; };
  const Y_N = proj(0, 83)[1], Y_S = proj(0, -58)[1];

  /** the outline as lists of projected points */
  function decode(W) {
    const one = (a, q) => { const n = a.length / 2, out = new Float64Array(a.length); let x = 0, y = 0; for (let i = 0; i < n; i++) { x += a[2 * i]; y += a[2 * i + 1]; const p = proj(x / q, y / q); out[2 * i] = p[0]; out[2 * i + 1] = p[1]; } return out; };
    return { land: W.land.map(a => one(a, W.q)), lakes: (W.lakes || []).map(a => one(a, W.q)), lines: W.lines.map(a => one(a, W.q)) };
  }

  /** Look A colours (step 4b): the poker league, tiers 1-5, dark to light blue; tier 6 down to the deepest tier dark to bright green (t is 1-based) */
  function tierColor(t, deep) {
    const blue = ['#0a2257', '#17468f', '#2c6cc0', '#5596dd', '#8dbef0'];
    if (t <= 5) return blue[t - 1];
    const n = Math.max(1, deep - 5), f = n === 1 ? 1 : (t - 6) / (n - 1);
    return 'hsl(' + (150 - 50 * f).toFixed(0) + ',' + (55 + 35 * f).toFixed(0) + '%,' + (24 + 28 * f).toFixed(0) + '%)';
  }

  /** Look A size: the dot's area grows with its chips (the season's richest team is the biggest) */
  const radius = (chips, max, zf) => (2.5 + 11 * Math.sqrt(Math.max(0, chips) / Math.max(1, max))) * zf;

  /** where each team of a town goes: evenly round the centre, far enough out that the dots don't touch */
  function ring(rs, gap) {
    if (rs.length === 1) return [[0, 0]];
    const circ = rs.reduce((s, r) => s + 2 * r + gap, 0), R = Math.max(6, circ / (2 * Math.PI));
    let a = -Math.PI / 2 - (rs[0] + gap / 2) / R; const out = [];
    for (const r of rs) { a += (r + gap / 2) / R; out.push([R * Math.cos(a), R * Math.sin(a)]); a += (r + gap / 2) / R; }
    return out;
  }

  /** push apart dots that touch (items [{x, y, r}], moved in place). Fixed passes and order, so always the same. */
  function separate(items, gap) {
    for (let pass = 0; pass < 600; pass++) {   // stops as soon as nothing touches (150 was not always enough on a phone in 2025: step 7a)
      let moved = false; const cell = 2 * Math.max(4, ...items.map(o => o.r)) + gap, grid = new Map();
      items.forEach((o, i) => { const k = Math.floor(o.x / cell) + ':' + Math.floor(o.y / cell); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
      items.forEach((a, i) => {
        const cx = Math.floor(a.x / cell), cy = Math.floor(a.y / cell);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get((cx + dx) + ':' + (cy + dy)) || []) {
          if (j <= i) continue; const b = items[j]; let ex = b.x - a.x, ey = b.y - a.y, d = Math.hypot(ex, ey); const need = a.r + b.r + gap;
          if (d >= need) continue;
          if (d < 1e-6) { const an = (i * 2.399963) % (2 * Math.PI); ex = Math.cos(an); ey = Math.sin(an); d = 0; } else { ex /= d; ey /= d; }
          const push = (need - d) / 2 + 0.01; a.x -= ex * push; a.y -= ey * push; b.x += ex * push; b.y += ey * push; moved = true;
        }
      });
      if (!moved) break;
    }
    return items;
  }

  /** what the map shows for one season: [{c, t (0-based tier), j (table), chips}] and the number of tiers */
  function seasonTeams(S) {
    const out = [];
    S.tiers.forEach((tables, t) => tables.forEach((tb, j) => {
      const order = tb.finish || tb.seat, end = S.played && tb.c1;
      order.forEach((c, pos) => out.push({ c, t, j, chips: end ? tb.c1[pos] : S.c0[c] }));
    }));
    return { teams: out, deep: S.tiers.length, played: !!S.played };
  }

  /** dots on screen for a zoom level k (pixels per world unit), before panning: [{c, t, j, chips, x, y, r, cx, cy}] */
  function layout(D, teams, k, zf) {
    const max = teams.reduce((m, o) => Math.max(m, o.chips), 1), gap = 1.5 + 3 * (zf - 1), towns = new Map(), items = [];
    for (const o of teams) { const cl = D.clubs[o.c], key = cl.lat.toFixed(3) + ',' + cl.lon.toFixed(3); (towns.get(key) || towns.set(key, []).get(key)).push(o); }
    for (const ts of towns.values()) {
      ts.sort((a, b) => a.t - b.t || b.chips - a.chips || a.c - b.c);
      const cl = D.clubs[ts[0].c], p = proj(cl.lon, cl.lat), cx = p[0] * k, cy = p[1] * k;
      const rs = ts.map(o => radius(o.chips, max, zf)), pos = ring(rs, gap);
      ts.forEach((o, i) => items.push(Object.assign({}, o, { x: cx + pos[i][0], y: cy + pos[i][1], r: rs[i], cx: ts.length > 1 ? cx : null, cy })));
    }
    items.sort((a, b) => b.r - a.r || a.c - b.c);
    return separate(items, 1);
  }

  // ---------- logos: built into the page as text, turned into pictures once each, when first needed ----------
  const logoUrls = {};
  PP.logoUrl = id => {
    if (logoUrls[id] !== undefined) return logoUrls[id];
    const b64 = root.PP_LOGOS && root.PP_LOGOS[id];
    if (!b64) return (logoUrls[id] = '');
    const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return (logoUrls[id] = URL.createObjectURL(new Blob([a], { type: 'image/webp' })));
  };

  Object.assign(PP, { mapParts: { WU, proj, decode, tierColor, radius, ring, separate, seasonTeams, layout } });
  if (typeof document === 'undefined') return;

  // ---------- the map view ----------
  /** el: the box to draw in. opts: { onHistory(c), my() -> team index or -1, game() -> the game (for the manager's name; clicks on it are handled by the page) } */
  PP.mapView = function (el, D, opts) {
    const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    el.innerHTML = '<div class="mbar"><span class="mtiers"></span><label class="mmy"><input type="checkbox"> My table</label>' +
      '<span class="mzoom"><button data-z="in" title="Zoom in">+</button><button data-z="out" title="Zoom out">−</button><button data-z="fit">Teams</button><button data-z="world">World</button></span>' +
      '<span class="msize"></span></div><div class="mwrap"><canvas></canvas><div class="mcard"></div><div class="mnote"></div></div>';
    const cv = el.querySelector('canvas'), g = cv.getContext('2d'), wrap = el.querySelector('.mwrap'), card = el.querySelector('.mcard');
    const O = decode(root.PP_WORLD), imgs = {};
    let W = 0, H = 0, k = 0, kFit = 0, px = 0, py = 0;           // zoom and pan: screen = world * k + (px, py)
    let S = null, info = null, style = 'mix', sel = -1, pick = -1, items = [], shown = [], itemsK = -1, lt = 0, off = new Set(), myOnly = false, raf = 0, fitted = false;

    // dots grow as you zoom in (up to 2.6 times) and are smaller on a narrow map (a phone), so the country stays readable
    const zfOf = () => Math.max(0.4, Math.min(1, W / 1500)) * Math.min(2.6, Math.max(1, Math.sqrt(k / kFit)));
    function fitTo(list) {
      // the main cluster: leave out the farthest 1% each way (a lone team in Hawaii would shrink everything else)
      const xs = [], ys = []; for (const c of list) { const p = proj(D.clubs[c].lon, D.clubs[c].lat); xs.push(p[0]); ys.push(p[1]); }
      xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
      const q = f => Math.min(xs.length - 1, Math.floor(f * xs.length)), lo = list.length > 50 ? 0.01 : 0, hi = list.length > 50 ? 0.99 : 1;
      let x0 = xs[q(lo)], x1 = xs[q(hi)], y0 = ys[q(lo)], y1 = ys[q(hi)];
      const m = 0.08 * Math.max(x1 - x0, y1 - y0) + 0.5;
      x0 -= m; x1 += m; y0 -= m; y1 += m;
      k = Math.min(W / (x1 - x0), H / (y1 - y0)); px = W / 2 - k * (x0 + x1) / 2; py = H / 2 - k * (y0 + y1) / 2;
    }
    function clamp() {
      k = Math.max(W / WU * 0.9, Math.min(kFit * 60, k));
      const yTop = Y_N * k + py, yBot = Y_S * k + py;
      if (yBot - yTop > H) { if (yTop > 0) py -= yTop; if (yBot < H) py += H - yBot; } else py = H / 2 - k * (Y_N + Y_S) / 2;
      px = Math.min(W / 2, Math.max(W / 2 - WU * k, px));
    }
    function resize() {
      const r = wrap.getBoundingClientRect(), dpr = root.devicePixelRatio || 1;
      if (!r.width || !r.height) return;
      const first = !W; W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (S) { const old = k; fitTo(info.teams.map(o => o.c)); kFit = k; if (!first && fitted) { k = old; clamp(); } fitted = true; }
      itemsK = -1; draw();
    }
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };

    function visibleTeams() {
      const my = opts.my(), myPlace = my >= 0 ? info.teams.find(o => o.c === my) : null;
      return info.teams.filter(o => !off.has(o.t) && (!myOnly || !myPlace || (o.t === myPlace.t && o.j === myPlace.j)));
    }

    function path(a, close) { g.beginPath(); for (let i = 0; i < a.length; i += 2) { const x = a[i] * k + px, y = a[i + 1] * k + py; i ? g.lineTo(x, y) : g.moveTo(x, y); } if (close) g.closePath(); }
    function logoImg(c) {
      const id = D.clubs[c].id; if (imgs[id]) return imgs[id].complete && imgs[id].naturalWidth ? imgs[id] : null;
      const u = PP.logoUrl(id); if (!u) return null;
      const im = imgs[id] = new Image(); im.onload = later; im.src = u; return null;
    }

    function draw() {
      if (!W || !S) return;
      const zf = zfOf();
      // while zooming, the last layout is stretched to the new zoom; it is laid out afresh once zooming stops
      if (itemsK !== k) {
        if (itemsK < 0) { items = layout(D, visibleTeams(), k, zf); itemsK = k; }
        else { clearTimeout(lt); lt = setTimeout(() => { items = layout(D, visibleTeams(), k, zfOf()); itemsK = k; later(); }, 150); }
      }
      const sc = k / itemsK;
      shown = sc === 1 ? items : items.map(o => Object.assign({}, o, { x: o.x * sc, y: o.y * sc, cx: o.cx == null ? null : o.cx * sc, cy: o.cy * sc }));
      g.fillStyle = '#0b1a24'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#1d2a24'; O.land.forEach(a => { path(a, true); g.fill(); });
      g.fillStyle = '#0b1a24'; O.lakes.forEach(a => { path(a, true); g.fill(); });
      g.strokeStyle = '#33463d'; g.lineWidth = 0.8; O.lines.forEach(a => { path(a); g.stroke(); });
      const on = o => o.x + px > -40 && o.x + px < W + 40 && o.y + py > -40 && o.y + py < H + 40;
      const zin = Math.sqrt(k / kFit), vis = shown.filter(on), my = opts.my(), logos = zin >= 1.8;
      g.strokeStyle = '#ffffff40'; g.lineWidth = 0.7;
      for (const o of vis) if (o.cx != null) { g.beginPath(); g.moveTo(o.cx + px, o.cy + py); g.lineTo(o.x + px, o.y + py); g.stroke(); }
      for (let i = vis.length - 1; i >= 0; i--) {                    // small dots first, so big ones sit on top
        const o = vis[i], x = o.x + px, y = o.y + py, col = tierColor(o.t + 1, info.deep), im = logos && o.r >= 9 ? logoImg(o.c) : null;
        g.beginPath(); g.arc(x, y, o.r, 0, 7); g.fillStyle = im ? '#f2f2ee' : col; g.fill();
        if (im) {
          const s = 1.5 * o.r / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
          g.drawImage(im, x - w / 2, y - h / 2, w, h);
          g.lineWidth = Math.max(2, o.r / 6); g.strokeStyle = col; g.beginPath(); g.arc(x, y, o.r, 0, 7); g.stroke();
        } else { g.lineWidth = 0.8; g.strokeStyle = '#ffffff55'; g.stroke(); }
        if (o.c === my || o.c === sel || o.c === pick) {
          g.lineWidth = 3; g.strokeStyle = o.c === my ? '#ffd34d' : '#ffffff'; g.beginPath(); g.arc(x, y, o.r + 4, 0, 7); g.stroke();
        }
      }
      // names where there is room: never over a dot or another name, biggest teams first
      if (zin >= 1.35) {
        g.font = '12px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'; g.textBaseline = 'middle';
        const boxes = [], hits = (a) => boxes.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) ||
          vis.some(o => { const nx = Math.max(a[0], Math.min(o.x + px, a[2])), ny = Math.max(a[1], Math.min(o.y + py, a[3])); return Math.hypot(nx - o.x - px, ny - o.y - py) < o.r; });
        for (const o of vis) {
          const name = D.clubs[o.c].name, w = g.measureText(name).width, x = o.x + px, y = o.y + py;
          const left = o.cx != null && o.x < o.cx, tries = left ? [-1, 1] : [1, -1];
          for (const s of tries) {
            const x0 = s > 0 ? x + o.r + 3 : x - o.r - 3 - w, b = [x0, y - 7, x0 + w, y + 7];
            if (b[0] < 0 || b[2] > W || hits(b)) continue;
            boxes.push(b); g.fillStyle = '#000a'; g.fillText(name, x0 + 1, y + 1); g.fillStyle = o.c === my ? '#ffd34d' : '#e8efe9'; g.fillText(name, x0, y); break;
          }
        }
      }
      el.querySelector('.mnote').textContent = (info.played ? 'End-of-season chips, ' : 'Starting chips, ') + S.year + ' · ' + items.length + ' teams shown';
    }

    function bar() {
      let h = '<button data-t="all">All</button>';
      for (let t = 0; t < info.deep; t++) h += '<button data-t="' + t + '" class="' + (off.has(t) ? 'off' : '') + '" style="--c:' + tierColor(t + 1, info.deep) + '">' + (t + 1) + '</button>';
      el.querySelector('.mtiers').innerHTML = 'Tiers ' + h;
      const max = info.teams.reduce((m, o) => Math.max(m, o.chips), 1), fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);
      el.querySelector('.msize').innerHTML = 'Chips ' + [max / 100, max / 10, max / 2, max].map(c => { const r = radius(c, max, Math.max(0.4, Math.min(1, W / 1500))); return '<i style="width:' + 2 * r + 'px;height:' + 2 * r + 'px"></i>' + fmt(Math.round(c)); }).join(' ');
      const my = opts.my(), box = el.querySelector('.mmy input'); box.disabled = my < 0; box.checked = myOnly && my >= 0;
      el.querySelector('.mmy').title = my < 0 ? 'You have no team yet' : 'Only your table';
    }

    function showCard() {
      const o = pick >= 0 && info.teams.find(o => o.c === pick);
      if (!o) { card.style.display = 'none'; return; }
      const cl = D.clubs[o.c], tb = S.tiers[o.t][o.j], u = PP.logoUrl(cl.id);
      card.style.display = 'block';
      card.innerHTML = '<button class="mx" title="Close">✕</button>' + (u ? '<img src="' + u + '" alt="">' : '') +
        '<b>' + esc(cl.name) + '</b><div>' + esc(cl.sport) + ' · ' + esc(cl.town) + ', ' + esc(cl.state) + '</div>' +
        '<div><span class="tdot" style="background:' + tierColor(o.t + 1, info.deep) + '"></span>Tier ' + (o.t + 1) + ' · ' + esc(tb.names[style]) + '</div>' +
        (PP.mgrUI && S.mgr && S.mgr[o.c] !== undefined && opts.game && opts.game() ? '<div>Manager: ' + PP.mgrUI.link(opts.game(), S.mgr[o.c]) + '</div>' : '') +
        '<div>' + (info.played ? 'Chips at the end of ' : 'Chips at the start of ') + S.year + ': <b>' + o.chips.toLocaleString('en-US') + '</b></div>' +
        '<button class="mh">History ▸</button>';
    }

    function zoomAt(f, sx, sy) { const wx = (sx - px) / k, wy = (sy - py) / k; k *= f; clamp(); px = sx - wx * k; py = sy - wy * k; clamp(); later(); }
    function hit(sx, sy) {
      let best = null, bd = 1e9;
      for (const o of shown) { const d = Math.hypot(o.x + px - sx, o.y + py - sy); if (d < o.r + 4 && d - o.r < bd) { bd = d - o.r; best = o; } }
      return best;
    }

    // pointer: drag to pan, two fingers to pinch, wheel to zoom, click to pick a team
    const pts = new Map(); let moved = 0, pinch = 0;
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; pinch = 0; };
    cv.onpointermove = e => {
      const p = pts.get(e.pointerId); if (!p) return;
      if (pts.size === 1) { px += e.offsetX - p[0]; py += e.offsetY - p[1]; moved += Math.abs(e.offsetX - p[0]) + Math.abs(e.offsetY - p[1]); clamp(); later(); }
      pts.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        pinch = d; moved = 99;
      }
    };
    cv.onpointerup = cv.onpointercancel = e => {
      pts.delete(e.pointerId); if (pts.size) return;
      if (moved < 5 && e.type === 'pointerup') { const o = hit(e.offsetX, e.offsetY); pick = o ? o.c : -1; showCard(); later(); }
    };
    cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });
    cv.style.touchAction = 'none';
    el.querySelector('.mzoom').onclick = e => {
      const z = e.target.dataset.z; if (!z) return;
      if (z === 'in') zoomAt(1.6, W / 2, H / 2); else if (z === 'out') zoomAt(1 / 1.6, W / 2, H / 2);
      else if (z === 'fit') { fitTo(info.teams.map(o => o.c)); clamp(); later(); }
      else { k = 0; clamp(); px = W / 2 - k * WU / 2; clamp(); later(); }
    };
    el.querySelector('.mtiers').onclick = e => {
      const t = e.target.dataset.t; if (t === undefined) return;
      if (t === 'all') off.clear(); else { const n = +t; off.has(n) ? off.delete(n) : off.add(n); }
      itemsK = -1; bar(); later();
    };
    el.querySelector('.mmy input').onchange = e => { myOnly = e.target.checked; itemsK = -1; later(); };
    card.onclick = e => {
      if (e.target.closest('.mx')) { pick = -1; showCard(); later(); }
      else if (e.target.closest('.mh')) opts.onHistory(pick);
    };
    if (root.ResizeObserver) new ResizeObserver(resize).observe(wrap); else root.addEventListener('resize', resize);

    return {
      /** show season S (style: division names; selected: the team picked elsewhere, or -1) */
      show(s, st, selected) {
        const same = S === s && S && info.played === !!s.played;
        S = s; style = st; sel = selected;
        if (!same) { info = seasonTeams(S); for (const t of [...off]) if (t >= info.deep) off.delete(t); itemsK = -1; }
        if (!kFit && W) { fitTo(info.teams.map(o => o.c)); kFit = k; fitted = true; clamp(); }
        if (!W) resize();
        bar(); showCard(); later();
      },
      /** move the map to a team and open its card */
      focus(c) {
        const o = info && info.teams.find(o => o.c === c); if (!o || !W) return;
        if (off.has(o.t)) { off.delete(o.t); itemsK = -1; bar(); }
        if (itemsK !== k) { items = layout(D, visibleTeams(), k, zfOf()); itemsK = k; }
        const it = items.find(i => i.c === c); if (!it) return;
        px = W / 2 - it.x; py = H / 2 - it.y; clamp(); pick = c; showCard(); later();
      },
      redraw: resize
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
