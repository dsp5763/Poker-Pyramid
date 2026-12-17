/* node tests/living.test.js : step 13, a living world. The news and the division panel read the stored seasons and change nothing:
   the same game played with them looked at every season and without gives the same result. About 10 s. */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
globalThis.PP = {}; PP.rng = require(root + '/src/rng.js'); require(root + '/src/core.js'); require(root + '/src/pyramid.js'); PP.holdem = require(root + '/src/holdem.js');
for (const f of ['names', 'managers', 'history', 'flavour', 'news', 'division']) require(root + '/src/' + f + '.js');
const D = PP.loadData(JSON.parse(fs.readFileSync(root + '/data/game-data.json', 'utf8')), fs.readFileSync(root + '/data/teams.csv', 'utf8'));
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; console.log('FAIL', msg); } };
const my = D.clubs.findIndex(c => c.id === 'fb-hawaii');
function run(look) {
  const G = PP.newGame(D, 4321); G.my = my; let items = 0, panels = 0;
  for (let y = 0; y < 12; y++) {
    const S = G.seasons[G.seasons.length - 1];
    if (look) { panels += PP.division.panel(G, S, null).length > 0; }
    PP.playSeason(G);
    if (look) { const it = PP.news.items(G, S); items += it.length; check(PP.news.html(G, S).indexOf('Around the pyramid') >= 0, 'news page ' + S.year);
      check(it.every(x => x.text && typeof x.w === 'number'), 'news items well formed ' + S.year); panels += PP.division.panel(G, S, null).length > 0; }
    PP.advance(G);
  }
  return { hash: PP.gameHash(G), items, panels };
}
const a = run(false), b = run(true);
check(a.hash === b.hash, 'looking at the news and the division panel changes nothing (' + a.hash + ' / ' + b.hash + ')');
check(b.items > 12 * 5, 'news every season (' + b.items + ' items in 12 seasons)');
check(b.panels >= 20, 'your division panel before and after each season (' + b.panels + ')');
console.log(passes + ' passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
