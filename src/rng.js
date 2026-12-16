/* Poker Pyramid: seeded random streams (ported from dsp5763/Pyramid game/src/core.js).
   Everything is deterministic: no Math.random anywhere. A stream is named by its purpose, so streams never disturb each other:
   rngFor(seed, 1950, 'table', 't3-2', 'cards') always gives the same numbers for that seed and those names.
   Works in a plain browser page (as globalThis.PP.rng) and in node (require('./rng.js')). */
(function (root) {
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
  /** A random stream for one purpose: rngFor(seed, ...names). Independent of every other stream. */
  const rngFor = (seed, ...parts) => mulberry32(hash32(seed >>> 0, parts.join('|')));
  function shuffle(arr, u) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  /** Rolling hash used to prove a replay matches (FNV-1a over a string). */
  function hashStep(h, str) {
    h = h >>> 0;
    for (let k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  const api = { mulberry32, hash32, rngFor, shuffle, hashStep };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.PP = root.PP || {}; root.PP.rng = api; }
})(typeof window !== 'undefined' ? window : globalThis);
