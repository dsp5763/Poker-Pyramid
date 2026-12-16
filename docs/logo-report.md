# Logo report (build step 2)

15 Dec 2026. Branch `step-2-logos`.

## Result

Every one of the 1,150 teams in Pyramid-Owners' `data/game-data.json` has a logo, and every logo has a team.

- **Logos with no team:** none.
- **Teams with no logo:** none.
- **Doubtful matches:** none.

| Sport | Teams | Logos | Size of the shrunk set |
|---|---:|---:|---:|
| Football (`fb`) | 547 | 547 | 1,112 KB |
| Baseball (`bsb`) | 215 | 215 | 551 KB |
| Hockey (`hky`) | 195 | 195 | 510 KB |
| Soccer (`soc`) | 84 | 84 | 224 KB |
| Basketball (`bkb`) | 68 | 68 | 178 KB |
| Ultimate (`ult`) | 22 | 22 | 45 KB |
| Lacrosse (`lax`) | 19 | 19 | 46 KB |
| **Total** | **1,150** | **1,150** | **2.67 MB** (plus a 107 KB manifest) |

## What's in `assets/logos/`

- `<team id>.webp`, one for each team, for example `fb-emporia-state.webp`.
- Size: **96 px** on the longer side (the owner's choice, 15 Dec 2026), keeping each logo's shape. Wide logos are 96 px wide and less tall. The smallest are `soc-milwaukee-wave` and `bsb-gwinnett-stripers`, both about 96 × 36.
- Format: WebP, quality 80. See-through backgrounds are kept. Fully see-through margins are trimmed, so the art fills its box.
- `manifest.json`: for each team id, the file name, width and height, plus `size`, `format` and `count`.
- Inside the page this adds about **3.6 MB**, because files built into a page grow by about a third.

Options the owner was shown: 64 px (about 1.6 MB), **96 px (chosen, about 2.8 MB)**, 128 px (about 4.1 MB), or two sets at 32 + 96 px (about 3.5 MB).

## How each logo was matched

1. **By file name.** The owner's folder (`Desktop\Misc\Football as Football\Logos`, read only) holds 1,150 PNGs. Every file name, without `.png`, is exactly a team id. The per-sport counts match the data.
2. **Against the checklist.** `team-logo-checklist.xlsx` lists 1,150 rows. Every row's team id, team name and suggested file name agree with the data and with a file in the folder.
3. **By picture.** Every new logo was compared with the old game's copy of the same team (Pyramid-Owners `data/logos-128/`). All 1,150 show the same art. The three largest differences were only in the background: the old copies of `bsb-athletics` and `bsb-blackwell-flycatchers` had lost their see-through background, which was filled with black, and `bsb-aberdeen-ironbirds` is a drawing in both sets.

## Fixed by hand

- **`bsb-aberdeen-ironbirds.png` is not a PNG.** It's a vector drawing (SVG) saved with a `.png` name. The script spots this and turns it into a picture before shrinking. The owner's file was not changed. (The old game kept it as `bsb-aberdeen-ironbirds.svg`.)

Nothing else needed fixing.

## Worth knowing (not changed)

- **Most logos sit on a solid white square.** That's 1,018 of 1,150. Another 128 have art or colour running to the edge, and only 4 have see-through backgrounds. On a light page this looks fine. On a dark page or the map they will show as white tiles. One easy answer for later steps is to show every logo on a round white or light badge. Making the white see-through automatically is possible, but it can eat into logos that use white inside the art. That is the owner's call.
- **Accents are dropped in a few team ids.** Examples are `bsb-qu-bec-capitales` (Québec Capitales), `soc-cf-montr-al` (CF Montréal) and `hky-rimouski-oc-anic` (Rimouski Océanic). The team names in the data keep their accents, so players never see this. The ids come from the data and are left as they are.

## Re-making the set

```
pip install pillow cairosvg
python3 tools/make_logos.py "<folder with the original PNGs>" "<Pyramid-Owners>/data/game-data.json"
```

The script stops with a list if any team lacks a logo or any logo lacks a team. Running it twice gives byte-for-byte identical files (checked).

## For step 1 (data and page)

Step 1 owns the page and the build script. To use the logos, read `assets/logos/manifest.json` and embed each `.webp` as a `data:image/webp;base64,…` address, the way Pyramid-Owners' `build.py` does. Set the image to `object-fit: contain` in a square box.
