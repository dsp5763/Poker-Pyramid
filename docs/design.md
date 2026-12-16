# Poker Pyramid: game design

**Status:** second draft, 15 Dec 2026, with the owner's decisions of that evening. Items marked **To decide** are open questions for the owner. Nothing marked that way should be built until the owner has decided. Once agreed, this file is the source of truth. Where code disagrees with it, this file wins.

## The game in one paragraph

Every team in the pyramid sits at a poker table, and each table is a division. The tables are stacked in tiers and grouped by geography, so a team rises or falls through the pyramid by how it finishes at its table. Each team earns chips every season from its real, researched strength that year. You are a **manager**: you play your team's hands, chase the goals your team sets you, and build a reputation that brings offers from bigger teams. The computer plays everyone else. The home screen is a map of the country showing where every team is and how many chips it holds. The game runs from **1920 to 2025**.

## Not in this game

The rules below come from the owner. Don't add any of these back without the owner's yes:

- No 3D city or stadium views.
- No match engine: no drives, scores, players, or stadiums.
- No investments, attendance, or loans. (Income comes only from the researched yearly score; see Chips and income.)

(The first draft also ruled out maps and any economy. The owner reversed both on 15 Dec 2026: the map is now the home screen, and teams earn chips each season.)

## Teams and data

- **Source (owner, 15 Dec 2026):** `data/game-data.json` from `dsp5763/Pyramid-Owners`, the fully researched ratings (label "December 2026"). It already includes the owner's research in `data/new-scores.csv`. It holds **1,150 teams** (547 football, 215 baseball, 195 hockey, 84 soccer, 68 basketball, 22 ultimate, 19 lacrosse), each with a score for every season from 1920 to 2025, its town, state and map position (latitude and longitude). Regions come from `data/teams.csv` (`region`, `region2`).
- **Left out:** the 27 teams in `teams.csv` with no season data (owner).
- **When a team joins:** in its founding year, or in 1920 if it was founded earlier (owner).
- **Hiatus:** a season with a score of 0 is a hiatus. The team earns no income that year.
- **Leaving and returning:** a team that busts (no chips) and has no income leaves the pyramid. It comes back in the first later season in which it has income again, joining the bottom tier.
- **Data files are copied in as they are** and changed only when the owner asks. The data is shared with Pyramid-Owners; when the owner updates the research there, it is copied here.
- **What a team keeps:** its name, sport, town, region and logo; its chips, table and tier; its manager; and its full history (see Team history).

## Chips and income

- **Income (owner):** each season a team receives its researched score for that year as chips. A hiatus year (score 0) brings nothing.
- **Carry-over (owner):** a team keeps **all** its chips from season to season, and the new season's income is added on top. Rich teams can build a lasting lead.
- **Busting:** a team that loses all its chips is out of its table for the rest of the season and finishes below every team still in.

## The pyramid

- **One table is one division:** no-limit Hold'em. **Below the poker league** (see next), 6-max, 3 to 6 seats, as before. **In the poker league**, each tier is its own single table, sized as that tier says below — these tables run bigger than 6-max.
- **The poker league: tiers 1–5 (owner, 16 Dec 2026).** The top of the pyramid is no longer a doubling shape — it's five fixed-size divisions, one table each, every team in the country funnelled up into them:
  - Tier 1: 8 teams. Tier 2: 10. Tier 3: 12. Tier 4: 16. Tier 5: 24.
  - **Buy-in and session:** every poker-league table uses the same **1,000-chip buy-in cap** as before (chips above the cap sit out safely and come back after), and plays until **one team has all the chips** — no fixed hand count here, unlike below the poker league.
  - **Movement, tiers 1–4:** the table's winner is promoted a tier (except tier 1 — see below); the first team eliminated is relegated a tier. Everyone else (2nd place down to the next-to-last eliminated) stays put. One up, one down, each season.
  - **Movement, tier 1:** there's no tier above it, so tier 1's winner isn't promoted — they're crowned that season's **World Poker Champion**. One team is still relegated (the first eliminated), same as tiers 2–4.
  - **Movement, tier 5:** the winner is promoted to tier 4, and this tier's **bottom two** eliminated are relegated (not just the first) — down to tier 6, placed by region/geography, same way teams are placed lower down. Tier 5's two open spots are filled by the winners of tier 6's two divisions (one each) — see below.
  - **Table/division branding:** each poker-league tier should have its own name, so moving up through them feels like climbing real divisions (not just "tier 3"). **To decide:** the actual names.
- **Below the poker league: tier 6 and down.** This is the same shape and the same movement rule the game used everywhere before today (owner, 16 Dec 2026, confirmed): **tier 6 is 2 divisions of 6**, and each tier below **doubles** the number of divisions (4, 8, 16, 32 …), each covering a smaller geographic region than the one above. Each division's **top chip count goes up** a tier, its **bottom two go down** a tier, same as the poker league's old tier-1-down-to-the-bottom shape used to work — all the way down to the bottom tier, where nobody goes further down. Tier 6's two division winners are this part of the pyramid's only way up into tier 5 (see above).
- **Not yet built.** Everything above is a decision, not code — the game as it stands (step 4, merged) still plays the *old* shape (tier 1 as a single doubling-tier table, tiers 2+ doubling all the way down, as it did before 16 Dec 2026). Realizing the poker league is real work for a later step: it changes the pyramid's shape, its promotion/relegation rules, the names, and probably more of `pyramid.js`'s `advance()` than it touches today.
- **Growing the pyramid — needs rechecking.** The finding below was measured against the *old*, all-doubling shape, before the poker league was decided. With 70 fixed seats now carved out at the top (8+10+12+16+24), the doubling part of the pyramid starts at tier 6 with everyone else — roughly 1,150 teams by 2025, not 1,150 minus 70, but the tier-opening years below will need to be re-measured once the poker league is actually built. Active teams grow from about 326 in 1920 to roughly 1,150 by 2025 (real data, found in testing, 15 Dec 2026 — well past the original 541-by-2025 estimate). Under the old all-doubling shape this meant two new tiers opening (around 1926 and 1999), ending at 8 tiers in 2025; expect similar growth below the poker league, but the exact years and tier count should be re-run once it's built. **Also found and fixed, 15 Dec 2026** (and still true below the poker league): for some years just after a new tier opens, the tier right above it was being topped back up to its full size from below every season, undoing most of that season's relegations out of it. Fixed in `advance()`: that tier now only tops up to the 3-seat-per-table minimum while the new tier below it is still much smaller than proper doubling would need, letting the new tier actually fill up over the next several seasons.
- **New and returning teams** join the bottom tier at the table for their region (unaffected by the poker league — it only reshapes the very top).
- **First season, 1920 (owner):** teams are placed by their 1920 score: the best scores fill the top table, and lower tiers are filled by score within each region. (With the poker league, the top table is tier 1's 8 seats, not a whole doubling tier — the rest of the placement logic is unchanged.)
- **Geography:** tables below the poker league are drawn as regions of the map, and every team plays at the table for its region in its tier. Same-city teams start together where they can.
- **Division names (owner: a mixture):** names come from three sources, mixed: the existing regions in `teams.csv` (for example "Plains & Rockies"), invented real-sounding league names (for example "Great Lakes League"), and names built from the states or towns at the table (for example "Ohio Valley"). **Decided (owner, 15 Dec 2026): mix by tier — now shifted down by the poker league's 5 new tiers.** The poker league (tiers 1–5) gets its own branded names (to decide, above). Below it: tier 6 is the "National Table"; tiers 7–9 take region names (tier 7 Western/Eastern Table, then the regions in `teams.csv`, with North/South, East/West or a town where a tier has two or more divisions in one region); tiers 10–11 take invented league names; tier 12 and below take the names of the states (and, where needed, a town) at the table.

## A season

- **Each table plays one tournament-style session** (owner; refined 15 Dec, reshaped 16 Dec 2026): every team brings its chips, and blinds rise on a schedule. **In the poker league (tiers 1–5):** every table plays with the same **1,000-chip buy-in maximum** — a team with more than that sits the rest out, safely, and gets it back after the session — and plays until **one team has all the chips**; there's no fixed hand count here. **Below the poker league (tier 6 and down):** each division plays a fixed **8 hands** with its full stack; whatever the chip standings are at the end of those 8 hands decides who goes up and down. Finishing order, either way, is the order of busting out, then chip count at the end.
- After every table has played: movement happens as described under The pyramid (tier 1's winner is crowned champion, not promoted; tiers 2–4 send one up and one down; tier 5 sends one up and two down; tier 6 and below send the top up and the bottom two down). New and returning teams join the bottom tier, a tier is added down there if needed, and income is paid for the next season.
- **Manager carousel** in the off-season (see Managers).
- **The last season is 2025** (owner). The game ends after it.

## Poker

- **Game:** no-limit Texas Hold'em with blinds, a moving button, four betting rounds, all-ins and side pots.
- **Reuse:** the multi-way Hold'em table from `dsp5763/Pyramid` (`game/src/poker.js`, from `PG.tableNew` / `PG.tableDay` on: seats, blinds, side pots, hand ranking and equity), without its football bonus and drive hooks. The Hold'em personalities (`tDecide`, `tOpt`, `match.tbl.styles`, `eqPre`) come across too.
- **Styles belong to managers (owner):** each manager has a poker style (tight or loose, passive or aggressive, how often he bluffs). When a manager moves clubs, his style moves with him.
- **Your team:** you make every decision at your own table. Shortcuts hand the rest of a hand, a session or a season to the computer.

## Managers and your career

- **You are a manager, not a club** (owner).
- **Team goals (owner):** each season a team sets its manager a goal from its score compared with its tier. A rich team in a low tier expects promotion; a poor team in a high tier just wants to avoid going down.
- **Reputation (owner)** rises from all four of: meeting the team's goal, finish and promotion, chip growth over the season, and time at a club. **To decide:** how much each counts.
- **Job offers:** a good reputation brings offers from bigger and better teams. You can take an offer or stay and build up your team. **Declining is free** (owner).
- **Manager carousel (owner):** every off-season, computer managers are hired, fired and move between clubs, as in Pyramid's `game/src/board.js`. When you leave a team, it hires a new manager through the carousel. A team that can't find one hires a brand-new manager.
- **Every manager has a career** (clubs, seasons, goals met, reputation), the computer's included.

## Team history (owner, 15 Dec 2026)

You can follow any team's rise and fall through the whole game, from its first season to 2025. Carried over from Pyramid-Owners' **Team history** screen (`viewTeams`, `teamHistory`, `tierChart` in its `src/app.js`), adapted for poker:

- **Pick a team** by typing its name or town; also open it by clicking a team anywhere in the game (map, table, pyramid, results).
- **Summary card:** logo, name, sport, town, region, first season; seasons played; seasons in tier 1 (and the first, with years after entry); highest tier; World Poker Championships (tier 1 titles); table championships; seasons on hiatus and times it left the pyramid; current chips and its best ever.
- **Tier chart:** one band per tier, tier 1 at the top, one point per season. Within a band, 1st place is at the top and last at the bottom, so a team's movement inside a tier shows as well as between tiers. Hiatus years and years out of the pyramid show as gaps. Chips are shown along it as a second line.
- **Season by season table**, newest first: year, tier and division name, finish, how it arrived (new, returned, promoted, relegated, stayed, first placement), chips at the start and end, that year's income, the manager, and what happened next (up, down, stayed). Hiatus and out-of-pyramid years appear as their own rows.
- **Managers:** each season names the team's manager, linking to his career page.

The game stores every season's table, finish, chips and manager for every team, so all of this can be shown for any year.

## Screens

1. **Map (home screen, owner):** the country, with every team as a dot **sized by its chips** and **coloured by its tier** (owner). Your team is highlighted. The pyramid sits beside it as a side panel or second tab. Click a team for its history.
2. **Start:** pick your first team (type-to-search by name or town) and a seed.
3. **Your table:** six seats with logos, cards, pot, chip stacks, blinds, actions (fold, check/call, bet/raise, all-in) and the shortcuts.
4. **The pyramid:** every tier and table, with your team highlighted. Click a table to see who sits there and their chips.
5. **Season results:** each table's finishing order, who went up and who went down.
6. **Team history** (above).
7. **Your career:** your goal, reputation, offers, and past clubs; plus career pages for every manager.

**Logos (owner):** every team shows its logo everywhere it appears. The art is on the owner's PC (`Desktop\Misc\Football as Football\Logos`, 1,150 PNGs named `sport-town-team.png`), one for each of the 1,150 teams in the data. They are used without limits (owner).

**Map home screen (owner, 15 Dec 2026; built in build step 5, `src/map.js`):** ported from Pyramid-Owners' world map (its outline `data/world-outline.json` copied unchanged), for the season picked with the year arrows (starting chips before it is played, end-of-season chips after). **Look A:** a dot's area grows with its chips (the season's richest team is biggest); tiers 1–4 dark to light blue, tier 5 and below dark to bright green. **Crowded towns as flowers:** every team is always drawn, in a small ring round its town; dots never cover each other. Tier on/off and "My table" filters; names beside dots where there is room; dots grow as you zoom in, are smaller on a phone, and turn into logos when zoomed in close; zoom out to the whole world. Click a team for its logo, name, sport, town, tier, table and chips, with a History link. The pyramid is a side panel beside the map, and a second tab at phone width. Grounds, shared grounds, capacity and owners from the old map are left out (this game has none). Logos (all 1,150, 96 px) are built into the page: it grew from 0.90 MB to 4.66 MB. Your team (gold ring, "My table") is read from `G.my` once the game has one.

The game is a single offline web page, laid out to make good use of a 2560-wide screen and still working at phone width.

## Still to decide

- How much each part of reputation counts, and what reputation a job needs.
- The blind schedule itself (how fast it rises) is still a placeholder for Balance; the session length (the poker league plays to one winner, every tier below it 8 hands) and the 1,000-chip buy-in cap across the whole poker league are decided (owner, 15 Dec 2026, reshaped 16 Dec 2026; see "A season").
- The poker league's own division/table names (to decide, see "The pyramid").
- **For Balance, worth considering (owner, 15 Dec 2026; tier numbers updated 16 Dec 2026 for the poker league):** starting blinds proportional to the average chip count at that tier's tables, rather than one fixed schedule for every tier; and an even number of hands for the fixed-hand tiers below the poker league (tier 6 and down) — 12 suggested, rather than 8 — so the button passes round the table an equal number of times. Neither is decided — both can change when Balance is actually tuned.
- Which of Pyramid's Hold'em personalities come across as they are, and which need re-tuning.

## Build order

1. **Data and pyramid:** copy in the data and logos, build the 1920 tiers and regional tables, and show the pyramid. Running a season gives random finishes, to test movement, joining, hiatus and new tiers through to 2025.
2. **The Hold'em table:** port the table from the old game without its football parts, and add tests for hand ranking, side pots and exact replay.
3. **Simulated season:** every table plays its session, with income, promotion and relegation, timed for a full season.
4. **Map home screen** with logos.
5. **Your table:** the playable table screen and shortcuts, with saving and loading.
6. **Managers:** goals, reputation, offers and the carousel.
7. **Results, team history and career screens.**
8. **Balance:** blinds, session length, personalities, reputation, and how much movement there is each season.

## Repository rules

- Work on a branch, and merge to `main` only with the owner's yes.
- Everything is deterministic: no `Math.random`; every card and decision comes from a seeded stream (the `rngFor` approach in the old game's `core.js`), so a saved game (seed plus your choices) replays exactly.
- Data files are read as they are, and changed only when the owner asks.
