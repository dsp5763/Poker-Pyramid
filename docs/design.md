# Poker Pyramid: game design

**Status:** first draft, 15 Dec 2026. Items marked **To decide** are open questions for the owner. Nothing marked that way should be built until the owner has decided. Once agreed, this file is the source of truth. Where code disagrees with it, this file wins.

## The game in one paragraph

Every team in the pyramid sits at a poker table, and each table is a division. The tables are stacked in tiers, so a team rises or falls through the pyramid by how it finishes at its table. You play one team's hands yourself, and the computer plays everyone else. That is the whole game: **poker tables, plus a record of which team sits at which table.** There are no football games, players, stadiums, maps, 3D cities or economy.

## Not in this game

The rules below come from the owner. Don't add any of these back without the owner's yes:

- No 3D city or stadium views, and no maps.
- No match engine: no drives, scores, players or coaches' ratings.
- No investments, stadiums, attendance or loans.

## Teams

- **Source:** `data/teams.csv` from the old game (`dsp5763/Pyramid`): 1,177 teams across 7 sports (547 football, 220 baseball, 208 hockey, 89 soccer, 71 basketball, 22 ultimate, 20 lacrosse), in 821 towns.
- **Multi-team cities:** 181 towns have 2 or more teams. The biggest are Toronto (9), Denver and Charlotte (8 each), then Chicago, Detroit, Calgary, Ottawa and Washington (7 each).
- **What a team keeps:** its name, sport, town and region (from the file), plus its chip stack, its table and tier, its personality (how it plays poker) and its history (table and finish each season).
- **To decide:** use all 1,177 teams or a subset (for example one sport, or one sport first)? Start in a fixed year, or with everyone at once?

## Tables (divisions)

- **Table size: 6-max.** A table plays with up to 6 seats. It can also play short-handed (3 to 6) when teams bust or a tier doesn't divide evenly. A 6-seat table is easy to read on screen and gives more action per hand. Waiting isn't a concern, because computer teams act instantly.
- **Special tables (optional):** the top table, or an end-of-season final, can seat 8 or 9.
- **The pyramid (proposal):** tier 1 is one table, and each tier below has more tables, for example 1, 2, 4, 8, 16, 32, 64, then a bottom tier holding everyone else. With 1,177 teams at 6 a table that's about 197 tables over 8 tiers. **To decide:** the shape (doubling, or a flatter pyramid like 1, 3, 9, 27…) and how many tiers.
- **First placement (proposal):** the bottom tiers are grouped by region and town, so neighbours and same-city teams start at the same table. A city with more than 6 teams is split across neighbouring tables. The top tiers are filled by a starting ranking. **To decide:** the starting ranking (random, team age, sport, or a strength figure from the old game).

## A season

- **Proposal:** each table plays one tournament-style session per season. Every team starts with the same stack, blinds rise on a schedule, and the session ends when one team has all the chips or after a set number of hands. Finishing order is the order of busting out, or chip count at the end.
- **Movement:** the top finisher(s) at each table go up a tier and the bottom one(s) go down, with promotion and relegation as in the old Pyramid. Tables are then refilled for the next season, keeping teams close to their region where possible.
- **To decide:** one session a season, or several weeks of sessions with a points table? How many go up and down per table? Do chips reset every season, or carry over in part (as in Pyramid's 75% / 50% rule)?

## Poker

- **Game:** no-limit Texas Hold'em with blinds, a moving button, four betting rounds, all-ins and side pots.
- **Reuse:** the multi-way Hold'em table from `dsp5763/Pyramid` (`game/src/poker.js`, from `PG.tableNew` / `PG.tableDay` on: seats, blinds, side pots, hand ranking and equity). Remove its football bonus and drive hooks. The 17 computer personalities can come across too.
- **Personalities:** each team gets a style (tight or loose, passive or aggressive, how often it bluffs), seeded by the team, so no two teams play the same.
- **Your team:** you make every decision at your own table. Shortcuts hand the rest of a hand, a session or a season to the computer.

## Simulating 1,000+ teams

- Every table plays every season, with real hands. About 197 tables is cheap for JavaScript. A quick-resolve shortcut for distant tables would only be added if timing shows a season is too slow.
- **Everything is seeded:** no `Math.random`. Every card and decision comes from a seeded stream (the `rngFor` approach in the old game's `core.js`), so a saved game (seed plus your choices) replays exactly.

## Screens

1. **Start:** pick your team (type-to-search by name or town) and a seed.
2. **Your table:** six seats, cards, pot, chip stacks, blinds, actions (fold, check/call, bet/raise, all-in) and the shortcuts.
3. **The pyramid:** every tier and table, with your team highlighted. Click a table to see who sits there and their chips.
4. **Season results:** each table's finishing order, who went up and who went down.
5. **Team page:** a team's history, season by season: tier, table and finish.

The game is a single offline web page, laid out to make good use of a 2560-wide screen and still working at phone width.

## Build order

1. **Data and pyramid:** load the teams, build the tiers and first tables, and show the pyramid screen. Running a season does nothing yet, apart from random finishes to test movement.
2. **The Hold'em table:** port the table from the old game without its football parts, and add tests for hand ranking, side pots and exact replay.
3. **Simulated season:** every table plays its session, with promotion and relegation, timed for a full season.
4. **Your table:** the playable table screen and shortcuts, with saving and loading.
5. **Results and history screens.**
6. **Balance:** blinds, session length, personalities and how much movement there is each season.

## Repository rules

- Work on a branch, and merge to `main` only with the owner's yes.
- Everything is deterministic, and saves replay exactly.
- Data files are read as they are, and changed only when the owner asks.
