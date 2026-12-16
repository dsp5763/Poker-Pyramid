/* Poker Pyramid, core: seeded random numbers, the team data, geography.
   Deterministic: no unseeded randomness anywhere, so a game (seed + choices) replays exactly. */
(function (root) {
  const PP = root.PP = root.PP || {};

  /* ---- random numbers (the old game's mulberry32 / hash32 / rngFor) ---- */
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash32(seed, str) {
    let h = (seed ^ 0x811C9DC5) >>> 0;
    for (let k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D) >>> 0; h ^= h >>> 12;
    return h >>> 0;
  }
  /** One independent random stream per purpose: rngFor(seed, 1931, 'finish', 3, 2). */
  const rngFor = (seed, ...parts) => mulberry32(hash32(seed >>> 0, parts.join('|')));
  function shuffle(arr, u) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  /** FNV-1a over a string, to prove two runs match. */
  function hashStep(h, str) {
    h = h >>> 0;
    for (let k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }

  /* ---- region names for provinces/states that teams.csv has no football team in (not in the data file; decided in code, see design notes) ---- */
  const EXTRA_REGION = { NS: 'Northeastern', NB: 'Northeastern', PE: 'Northeastern', MX: 'Southwestern' };

  /** Build the team table from data/game-data.json and data/teams.csv (both as they are).
      Regions: teams.csv gives a region only for football rows; every state there has exactly one region, so other sports take their state's. */
  function loadData(raw, teamsCsv) {
    const lines = teamsCsv.trim().split(/\r?\n/), head = splitCsv(lines[0]);
    const iState = head.indexOf('state'), iReg = head.indexOf('region');
    const stateRegion = Object.assign({}, EXTRA_REGION);
    for (let k = 1; k < lines.length; k++) { const r = splitCsv(lines[k]); if (r[iReg]) stateRegion[r[iState]] = r[iReg]; }
    const y0 = raw.firstYear, y1 = raw.lastYear;
    const clubs = raw.clubs.map((c, i) => ({
      i, id: c.id, name: c.name, sport: c.sport, town: c.town, state: c.state, lat: c.lat, lon: c.lon,
      founded: c.founded, region: stateRegion[c.state] || '', sc: c.scores.split(',').map(v => +v || 0)
    }));
    const D = { y0, y1, clubs, N: clubs.length, label: raw.ratingsLabel };
    /** the researched score (this season's income); 0 = hiatus or not playing */
    D.score = (i, y) => (y < y0 || y > y1) ? 0 : clubs[i].sc[y - y0];
    /** the season a team joins: its founding year, or 1920 if founded earlier */
    D.joinYear = i => Math.max(y0, clubs[i].founded || y0);
    return D;
  }
  function splitCsv(line) {
    const out = []; let cur = '', q = false;
    for (let k = 0; k < line.length; k++) {
      const ch = line[k];
      if (q) { if (ch === '"') { if (line[k + 1] === '"') { cur += '"'; k++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); return out;
  }

  /* ---- geography ---- */
  /** Split teams into k compact, evenly sized groups by repeatedly cutting along the longer side (west-east or north-south).
      The same teams always give the same groups. (The old game's partition.) */
  function partition(D, ids, k) {
    if (k <= 1 || ids.length <= 1) return [ids.slice()];
    const C = D.clubs, mlat = ids.reduce((s, c) => s + C[c].lat, 0) / ids.length, cs = Math.cos(mlat * Math.PI / 180);
    let xa = Infinity, xb = -Infinity, ya = Infinity, yb = -Infinity;
    for (const c of ids) { const x = C[c].lon * cs; xa = Math.min(xa, x); xb = Math.max(xb, x); ya = Math.min(ya, C[c].lat); yb = Math.max(yb, C[c].lat); }
    const byX = xb - xa >= yb - ya;
    const sorted = ids.slice().sort((a, b) => (byX ? C[a].lon - C[b].lon : C[a].lat - C[b].lat) || a - b);
    const kL = Math.floor(k / 2), cut = Math.round(sorted.length * kL / k);
    return partition(D, sorted.slice(0, cut), kL).concat(partition(D, sorted.slice(cut), k - kL));
  }
  function centroid(D, ids) {
    let la = 0, lo = 0; for (const c of ids) { la += D.clubs[c].lat; lo += D.clubs[c].lon; }
    return ids.length ? [la / ids.length, lo / ids.length] : [39, -98];
  }

  Object.assign(PP, { mulberry32, hash32, rngFor, shuffle, hashStep, loadData, splitCsv, partition, centroid });
})(typeof window !== 'undefined' ? window : globalThis);
