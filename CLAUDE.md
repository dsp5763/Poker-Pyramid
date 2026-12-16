# Working notes

- **`docs/design.md` is the source of truth.** Where code disagrees with it, the design wins. Its "Build order" is the roadmap: one step per session; don't start the next step until the owner says yes. Anything marked **To decide** is not built until the owner decides.
- **The owner is not a developer.** Explain in plain words, ask before decisions that are theirs, and keep credit use low.
- **Branches:** work on a branch (e.g. `step-2-holdem`). Merge to `main` only with the owner's yes.
- **Determinism:** everything comes from seeded random streams (`PP.rngFor(seed, ...parts)` in `src/core.js`, the old game's `rngFor`). No `Math.random` anywhere (the test checks). A new game's seed may be picked with `crypto.getRandomValues`; all else derives from it.
- **Data is copied in unchanged:** `data/game-data.json` and `data/teams.csv` come from `dsp5763/Pyramid-Owners` and are changed only when the owner asks. When the owner updates the research there, copy the files across again.
- **Repos:** work in `dsp5763/Poker-Pyramid`. `dsp5763/Pyramid-Owners` is the data source (read only). `dsp5763/Pyramid` is reference only (its Hold'em table is in `game/src/poker.js`).
- **GitHub access:** attaching a repo or getting write access may take 2 tries. Tell the owner in every note how many tries it took.
- **Build:** `python3 build.py` writes `index.html` (never edit it by hand; edit `src/`).
- **Test:** `node tests/pyramid.test.js` (also `tests/holdem-tests.js`, `history.test.js`, `map.test.js`, and step 6's `table.test.js`: your table, saves replay exactly, chips never created or lost; step 7a's `managers.test.js`: pay, the floor, offers, replay; step 8b's `endless.test.js`: the standard game unchanged, endless mode's chips, prize money and legacy, replay; about 4 min). `tests/managers-lab.js` measures the manager market over 1920-2025 (`--my=<team>`, `--policy=take|decline`, `--cfg.<name>=<value>`; about 45 s). Step 9 added `tests/balance.test.js` (the step 9 numbers, about 10 s) and the labs `tests/chips-lab.js` and `tests/movement-lab.js` (about 60 s each; see design.md, Balance).
- **The page must work offline:** one single file, no outside fonts, scripts or links that load anything.
- **Play it through:** every step ends with a play-through as a player would (open the page, look at the 1920 pyramid, play a season, look at the results, play on to 2025, and look at whatever the step changed), looked at on screen. Report any problem met in testing; never work around it in silence.
- **Porting from the old game:** list the old game's features in the area first (its design doc and code), compare them with this game, and ask the owner about every gap before building.
- **Handoff:** at the end of a step, write the owner a text-only prompt for the next step, with a suggested model. That prompt must tell the next session to write the prompt for the step after it, and to pass this same instruction on.
