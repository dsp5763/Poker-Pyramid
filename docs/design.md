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
- **Manager pay** comes out of a team's chips each off-season (see Managers).

## The pyramid

- **One table is one division** below the poker league: no-limit Hold'em, 6-max, 3 to 6 seats. In the poker league a tier is one division that may start at several tables (next).
- **The poker league: tiers 1–5 (owner, 16 Dec 2026; table layout revised the same morning).** The top of the pyramid is five divisions, **130 teams**. No table has more than 10 seats (a 52-card deck can't deal Hold'em to more than 23, and real tables stop at 9 or 10):

  | Tier | Tables at the start | Teams | Up | Down |
  |---|---|---|---|---|
  | 1 | 1 × 8 | 8 | none: the winner is that season's **World Poker Champion** | the first team out |
  | 2 | 1 × 10 | 10 | the winner | the first team out |
  | 3 | 2 regional × 8 | 16 | the winner | 1: the loser of a heads-up between the first team out at each table |
  | 4 | 4 regional × 8 | 32 | the winner | 1, from a 4-team **relegation table** of the first team out at each table |
  | 5 | 8 regional × 8 | 64 | the winner | 2, from an 8-team relegation table of the first team out at each table |

  - **Played like real poker tournaments (owner):** a tier with several tables starts at its regional tables; as teams bust, players are moved to keep the tables balanced and tables are broken, down to one **final table**. The last team with chips wins the tier. So each tier sends one team up, matching the one coming down from the tier above. Tier 5's two places freed by relegation (beyond the one swap with tier 4) are filled by tier 6's two division winners.
  - **Buy-in (owner):** every poker-league table, the final tables included, has the **1,000-chip buy-in cap** (500 until 1980, see "Still to decide") (chips above it sit out safely and come back after). The main event plays until **one team has all the chips**; no fixed hand count.
  - **Relegation tables and heads-up (owner, 16 Dec 2026):** played after the main event, with a **second buy-in from the team's bank, capped at 200 chips**. A team with less than 200 in reserve plays with what it has. The last team with chips survives; teams go down in the order they bust (tier 3: the heads-up loser).
  - **No reserves left (owner):** a team that can't buy in at all can't play the relegation table and goes down first. If more teams can't buy in than there are places going down, the tie-break below decides who goes down; if fewer, the rest are decided at the table by the teams that can play.
  - **Tie-break (owner, 16 Dec 2026; used everywhere a chip count or relegation is tied):** the higher **team rating for that year** (its researched score) stays up; then the higher current **team reputation**; then a coin flip (from the seeded random stream).
  - **Table/division branding:** each poker-league tier should have its own name, so moving up through them feels like climbing real divisions (not just "tier 3"). **Decided (owner, 16 Dec 2026):** the Tour set: World Poker Championship, Championship Table, Grand Tour, Pro Circuit, Open Circuit.
- **Below the poker league: tier 6 and down.** This is the same shape and the same movement rule the game used everywhere before today (owner, 16 Dec 2026, confirmed): **tier 6 is 2 divisions of 6**, and each tier below **doubles** the number of divisions (4, 8, 16, 32 …), each covering a smaller geographic region than the one above. Each division's **top chip count goes up** a tier, its **bottom two go down** a tier, same as the poker league's old tier-1-down-to-the-bottom shape used to work — all the way down to the bottom tier, where nobody goes further down. Tier 6's two division winners are this part of the pyramid's only way up into tier 5 (see above).
- **Built in step 4b (16 Dec 2026).** How the engine plays it, where the design left a detail open: every poker-league tier is one tournament. Each round, every table plays one hand; the blinds are set from the middle stack of the whole tier. Between rounds, a table is broken whenever the teams left would fit at one table fewer (at most 10 a table), and tables are evened out (never two or more apart) by moving the team that would post the next big blind, as real tournaments do. The relegation table or heads-up is only played when it is needed: if enough teams can't buy in to fill the places going down, the tie-break picks among them and no hands are played. Teams leave the pyramid only when they bust and have no income the next season (unchanged); their places are filled by double promotion (see "Growing the pyramid"). In seed 12345, 27 teams leave over 1920–2025, most of them in the 1940s (wartime hiatus years).
- **Growing the pyramid (re-measured 16 Dec 2026, step 4b, seed 12345; the tier counts depend almost only on how many teams are active).** Active teams grow from 326 in 1920 to 1,150 by 2025. With the poker league taking 130, the doubling part below it already reaches tier 10 in 1920 (**10 tiers** in 1920). **Tier 11 opens in 1968 and tier 12 in 2013: 12 tiers in 2025.** Time: a season takes about 0.4 s on average (1.3 s at most) on the test machine; 1920 to 2025 takes about 41 s, during which the page does not respond. **Higher tiers always full (owner, 16 Dec 2026):** every tier but the bottom one is full every season. An empty place (a team that left, or a new tier opening below) is filled by promoting another team from the tier below ("double promotion"): the best finishers who stayed there first, then teams that had just come up, then newcomers; a team that was just relegated only comes straight back if nobody else is left in the tier below. This replaces the 15 Dec exception that let the tier above a new bottom tier stay part-empty (it had left, for example, tier 11 at 64 tables of 3 from 2013 to 2025). Expect it: for a few seasons after a new tier opens, most teams relegated into it come straight back, since the new tier has few others to promote. With this rule, tier 11 opens in 1968 and tier 12 in 2013 (12 tiers in 2025).
- **New and returning teams** join the bottom tier at the table for their region (unaffected by the poker league — it only reshapes the very top).
- **First season, 1920 (owner):** teams are placed by their 1920 score: the best scores fill the top table, and lower tiers are filled by score within each region. (With the poker league, the best 130 by 1920 score fill tiers 1–5 in order, 8 / 10 / 16 / 32 / 64, the regional tables of tiers 3–5 by region; the rest of the placement logic is unchanged.)
- **Geography:** tables below the poker league are drawn as regions of the map, and every team plays at the table for its region in its tier. Same-city teams start together where they can.
- **Division names (owner: a mixture):** names come from three sources, mixed: the existing regions in `teams.csv` (for example "Plains & Rockies"), invented real-sounding league names (for example "Great Lakes League"), and names built from the states or towns at the table (for example "Ohio Valley"). **Decided (owner, 15 Dec 2026): mix by tier — shifted down for the poker league.** The poker league (tiers 1–5) gets its own branded names (to decide, above). Tier 6 has two divisions, like the old tier 2, so the old scheme moves down by **4** (corrected 16 Dec 2026; the first write-up said 5, which would have called tier 6's two divisions "the National Table"): tier 6 is the Western/Eastern Table; tiers 7–8 take region names (with North/South, East/West or a town where a tier has two or more divisions in one region); tiers 9–10 take invented league names; tier 11 and below take the names of the states (and, where needed, a town) at the table.

## A season

- **Each division plays one tournament-style session** (owner; refined 15 Dec, reshaped 16 Dec 2026): blinds rise on a schedule. **In the poker league (tiers 1–5):** a 1,000-chip buy-in maximum (a team with more sits the rest out, safely, and gets it back after), played like a real tournament across the tier's tables to one final table and one winner; then the relegation table or heads-up with a 200-chip second buy-in (see The pyramid). **Below the poker league (tier 6 and down):** each division plays a fixed **8 hands** with its full stack; the chip standings at the end decide who goes up and down. Finishing order, either way, is the order of busting out, then chip count at the end, with ties broken by the tie-break under The pyramid.
- After every division has played: movement happens as described under The pyramid (tier 1's winner is crowned World Poker Champion; tiers 2–4 send one up and one down; tier 5 sends one up and two down; tier 6 and below send the top up and the bottom two down). Team reputation is updated, new and returning teams join the bottom tier, a tier is added down there if needed, income is paid, and the manager carousel runs (managers are paid from the team's chips).
- **Manager carousel** in the off-season (see Managers).
- **The last season is 2025** (owner). The game ends after it. **Idea for later: endless mode** (owner, 16 Dec 2026; noted, not decided or scheduled): play on past 2025, with each team's next season's chips coming from its **position in the pyramid** instead of a researched score (there are no scores after 2025).

## Poker

- **Game:** no-limit Texas Hold'em with blinds, a moving button, four betting rounds, all-ins and side pots.
- **Reuse:** the multi-way Hold'em table from `dsp5763/Pyramid` (`game/src/poker.js`, from `PG.tableNew` / `PG.tableDay` on: seats, blinds, side pots, hand ranking and equity), without its football bonus and drive hooks. The Hold'em personalities (`tDecide`, `tOpt`, `match.tbl.styles`, `eqPre`) come across too.
- **Styles belong to managers (owner):** each manager has a poker style (tight or loose, passive or aggressive, how often he bluffs). When a manager moves clubs, his style moves with him.
- **Poker AI: variety and difficulty (owner, 16 Dec 2026).** The whole game hinges on intelligent poker AI where every opponent plays differently and difficulty varies. **Lower tiers should be easy to read and make bad decisions** (obvious tells in how they bet, calling too much, bluffing at the wrong times, chasing draws, misjudging hand strength). **Higher tiers should be hard to beat** (balanced, harder to read, adjusting to opponents). Difficulty belongs to the manager, like his style: each manager has a **skill** as well as a style, and the manager market (good managers poached by rich, high-reputation teams) is what pushes skill up the pyramid. **Decided (owner, 16 Dec 2026): skill follows the market only** — no floor or ceiling by tier. Teams identify good managers from their results (reputation, beating expectations) and pay a lot for them, **you included when you do well**; the rich teams at the top end up with the best managers, so the top tiers get harder on their own. **To decide:** whether a manager's skill grows with experience.
- **Your team:** you make every decision at your own table. Shortcuts hand the rest of a hand, a session or a season to the computer.

## Managers and your career

- **You are a manager, not a club** (owner).
- **Team goals (owner):** each season a team sets its manager a goal from its score compared with its tier. A rich team in a low tier expects promotion; a poor team in a high tier just wants to avoid going down.
- **Manager reputation and level (owner, 15–16 Dec 2026):** every manager, you included, has a reputation, shown as a **level** too, so you can see at a glance how highly rated a manager is. It rises from all four of: meeting the team's goal, finish and promotion, chip growth over the season, and time at a club. What counts most is **beating expectations**: doing better than the team's goal and its rating suggest. **To decide:** how much each part counts, and the levels' names and where they start.
- **Two reputations, two sides of the market (owner, 16 Dec 2026):** teams have a reputation (from their finishes) and managers have one (from beating expectations). Managers who outperform are sought out by the higher-reputation teams, and good managers want those teams in turn. **This applies to you exactly as to computer managers:** your offers come from how far you beat expectations, judged by the same rules.
- **Job offers:** a good reputation brings offers from higher-reputation teams. You can take an offer or stay and build up your team. **Declining is free** (owner).
- **Manager carousel (owner):** every off-season, computer managers are hired, fired and move between clubs, as in Pyramid's `game/src/board.js`. When you leave a team, it hires a new manager through the carousel. A team that can't find one hires a brand-new manager.
- **Team reputation (owner, 16 Dec 2026):** teams have a reputation too. It rises with where the team finishes in each tier: higher tiers and better finishes give bigger boosts. **To decide:** the size of each boost and how fast old reputation fades.
- **Managers want good teams (owner):** the better a manager, the more he wants to work for a team with a high reputation.
- **Teams pay managers in chips (owner):** pay comes out of the team's bank. **Teams bid:** in the off-season carousel each team offers chips, and a manager takes the offer with the best mix of pay and team reputation. A team that can't afford its manager's pay loses him in the off-season and hires someone it can afford, or a brand-new manager (owner).
- **Teams value managers, but never overspend (owner, 16 Dec 2026):** teams should spend a lot of chips to secure a good manager, but never so much it hurts them. A team's bid never takes its bank below what it needs for **next season's full buy-in** (1,000 chips in the poker league), unless it has no choice (for example, it can't afford any manager at all otherwise). Example: a tier 1 team would never pay so much that it can't bring the full 1,000 to next year's tournament. **To decide:** the floor below the poker league, where there is no buy-in cap (for example a share of the bank, or the next tier's cap for a team chasing promotion), and whether the floor also keeps the 200-chip relegation-table buy-in in reserve.
- **The intended result (owner):** the best managers end up poached by poker-league teams with chips to spare. That's the idea, not a bug.
- **To decide:** what a manager's pay means to him (for you: a running total, a leaderboard?), how much a brand-new manager costs, and whether pay is taken before or after the season's income.
- **Every manager has a career** (clubs, seasons, goals met, reputation), the computer's included.
- **Manager page (owner, 16 Dec 2026):** every manager, you and the computer's, has a page showing his career team by team and season by season: each team he managed, the years, the tier and division, finish, goal and whether he met it, chips at the start and end, his pay, promotions, relegations and titles (World Poker Championships, table wins), his reputation and level over time, and how each job ended (left for an offer, couldn't be paid, sacked). A chart shows his teams' tiers over his career, like the team history's tier chart. Open it by clicking a manager's name anywhere (team history, tables, results, the carousel, offers).
- **Famous names (owner, 16 Dec 2026: "as we have done in the past"):** computer managers are named after real famous people, ported from the old games' `names.js` (`dsp5763/Pyramid` `game/src/names.js`; Pyramid-Owners' `src/names.js` and its design's "Famous names" entry): about 12,700 people with birth year, field and how well known they are. Each new manager is named after someone born about the right number of years before he starts (widening the range when none is left), never the same person twice, lesser-known names more common; past the end of the list, made-up names that never repeat. A hover note says who he's named after ("Named after Arthur Rubinstein: musician, born 1887"). Porting rule applies: list the old feature first and ask about every gap. **To decide:** your own manager's name (type your own, or "You" as in the old game), and whether better managers get better-known names (Pyramid-Owners did this by difficulty).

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
7. **Your career:** your goal, reputation and level, offers, and past clubs; plus a manager page for every manager (see Managers).

**Logos (owner):** every team shows its logo everywhere it appears. The art is on the owner's PC (`Desktop\Misc\Football as Football\Logos`, 1,150 PNGs named `sport-town-team.png`), one for each of the 1,150 teams in the data. They are used without limits (owner).

**Map home screen (owner, 15 Dec 2026; built in build step 5, `src/map.js`):** ported from Pyramid-Owners' world map (its outline `data/world-outline.json` copied unchanged), for the season picked with the year arrows (starting chips before it is played, end-of-season chips after). **Look A:** a dot's area grows with its chips (the season's richest team is biggest); the poker league (tiers 1–5) dark to light blue, tier 6 and below dark to bright green (step 4b). **Crowded towns as flowers:** every team is always drawn, in a small ring round its town; dots never cover each other. Tier on/off and "My table" filters; names beside dots where there is room; dots grow as you zoom in, are smaller on a phone, and turn into logos when zoomed in close; zoom out to the whole world. Click a team for its logo, name, sport, town, tier, table and chips, with a History link. The pyramid is a side panel beside the map, and a second tab at phone width. Grounds, shared grounds, capacity and owners from the old map are left out (this game has none). Logos (all 1,150, 96 px) are built into the page: it grew from 0.90 MB to 4.66 MB. Your team (gold ring, "My table") is read from `G.my` once the game has one.

The game is a single offline web page, laid out to make good use of a 2560-wide screen and still working at phone width.

## Still to decide

- How much each part of reputation counts, and what reputation a job needs.
- The blind schedule itself (how fast it rises) is still a placeholder for Balance; the session length (the poker league plays to one winner, every tier below it 8 hands) and the 1,000-chip buy-in cap across the whole poker league are decided (owner, 15 Dec 2026, reshaped 16 Dec 2026; see "A season").
- The poker league's own division/table names (decided: Tour). Step 4b offered four sets (Tour: World Poker Championship, Championship Table, Grand Tour, Pro Circuit, Open Circuit · Casino rooms: Diamond, Platinum, Gold, Silver, Bronze Room · Poker hands: Royal Flush, Straight Flush, Four of a Kind, Full House, Flush League · Classic: Main Event, High Rollers, Premier League, Major League, Challenger League); **Decided (owner, 16 Dec 2026): Tour.** Regional tables add their region ("Grand Tour · West").
- **Early buy-in cap (owner, 16 Dec 2026):** the poker league's buy-in cap is **500 until 1980, then 1,000**, so teams keep a reserve for the relegation buy-in. (Found in step 4b: the main event plays until one team has every chip, so every team but the tier's winner loses its whole buy-in each season; with a 1,000 cap from 1920, teams whose bank was under 1,000 ended the season with nothing, and 139 of 318 relegation tables were never played. The owner suggested 500 for the first 10–15 years; measured with seed 12345, a switch in 1935 still left 1940–1970 with only 12–18 of 30 played per decade, so the switch year was tested at 1980, where 25–30 of 30 are played in every decade. Switch year confirmed by the owner, 16 Dec 2026.)
- **Personalities at 8–10 seats (measured in step 4b; tuning is step 9):** they play the same way as at 6 seats but the spread grows: in 300 ten-seat sessions the Gambler won 48% (a fair share is 10%) and the Closer 35%, while the Rock, Nervous and Grinder never or almost never won; Optimal and the Prodigy, meant to be strong, won 6–7%.
- Team reputation: the size of each finish's boost and how fast it fades. Manager reputation: how much each part counts, and the levels' names and thresholds. Manager pay: what pay means to a manager, what a brand-new manager costs, and when pay is taken.
- **For Balance, worth considering (owner, 15 Dec 2026; tier numbers updated 16 Dec 2026 for the poker league):** starting blinds proportional to the average chip count at that tier's tables, rather than one fixed schedule for every tier; and an even number of hands for the fixed-hand tiers below the poker league (tier 6 and down) — 12 suggested, rather than 8 — so the button passes round the table an equal number of times. Neither is decided — both can change when Balance is actually tuned.
- Which of Pyramid's Hold'em personalities come across as they are, and which need re-tuning.
- Poker AI difficulty: whether a manager's skill grows with experience (step 10). (Skill follows the market only: decided.)

## Build order

Revised 16 Dec 2026 for the poker league and manager pay. Steps 1–5 and 8 of the session plan are built (data and pyramid, logos, the Hold'em engine, simulated seasons, the map, history screens). What's left, in order:

- **4b. The poker league** (built 16 Dec 2026 on branch `step-4b-poker-league`; names: Tour) (alone; it rewrites the season engine the rest builds on). The engine from 6 seats to 10; tiers 1–5 with their tables, multi-table tournaments with table balancing and a final table, the 1,000 cap, relegation tables and heads-up with the 200-chip second buy-in, the no-reserves rule and the tie-break; 1920 placement; the corrected name shift and the poker league's own names (owner to choose); map colours; World Poker Champion in results and history; re-measure when new tiers open below; time a season.
- **6. Your table:** the playable table screen for 3 to 10 seats, multi-table events (your table moving and breaking), relegation tables, the shortcuts (sessions to one winner can be long), a replay of your hands, saving and loading.
- **7. Managers and team reputation:** team reputation from finishes; team goals (including win the World Poker Championship, reach the poker league, stay in it); manager reputation and level from beating expectations, the same rules for you and the computer; pay in chips with teams bidding in the off-season carousel; managers who can't be paid leave; poker styles owned by managers (replacing step 4's stand-in styles); job offers for you; famous names for computer managers (ported from the old games' `names.js`); manager pages with each manager's team history and results; the manager column in team history.
- **9. Balance:** blinds per tier (including blinds from a tier's average chips), the 8- or 12-hand question below the poker league, personalities at 8- to 10-seat tables (they were tuned for 6), reputation and pay sizes, how much movement each season; ending with a full 1920–2025 play-through.

- **10. AI variety and enhancements** (last; the game hinges on it). Many distinct personalities that feel different to play against; a skill level for each manager (step 7 gives every manager a rough skill number to start), from easy-to-read players who make bad decisions (lower tiers) to strong, hard-to-read players who adjust to opponents (higher tiers); checking at the table, as a player, that each level feels right; and re-balancing anything it changes.

- **11. Team flavour** (owner, 16 Dec 2026; after step 10). Now and then, while you play, a short fun fact chimes in about a team at your table, for example "Georgia Tech: their first time at a final table" or "Penn State have had the same manager for 15 years". Facts come from the game's own history (first final table, longest-serving manager, a title drought, back after a hiatus, a run of promotions, a famous name managing them, a rivalry between same-city teams) and only about teams you are playing against at that moment. Occasional, never a stream: at most one at a time, and not the same fact twice. **To decide:** how often, and where it shows (a line under the table, a small pop-up, or the table's event feed).

Steps 6 and 7 both change how a season runs; run them one after the other (either order), after 4b.

## Repository rules

- Work on a branch, and merge to `main` only with the owner's yes.
- Everything is deterministic: no `Math.random`; every card and decision comes from a seeded stream (the `rngFor` approach in the old game's `core.js`), so a saved game (seed plus your choices) replays exactly.
- Data files are read as they are, and changed only when the owner asks.
