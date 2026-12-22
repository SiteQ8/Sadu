# Design notes

What to keep when you change the look of the register. The values live at the top of `docs/assets/styles.css`, and `test/site.test.mjs` holds the stylesheet to the rules below.

## Colour

The palette is the wool of the loom. Red goes on the figures and on one control, black is for the pressed state of a switch, and everything else stays quiet.

| Use | Light | Dark |
|---|---|---|
| Page | `#f2ebdc` | `#17120f` |
| Card | `#fffbf3` | `#211a16` |
| Text | `#1e1915` | `#f1e9dc` |
| Red | `#9b2c2c` | `#e0736a` |
| Implemented | `#2e7d4f` | `#6bc48f` |
| Partially implemented | `#8f5e10` | `#d9a94a` |
| Not implemented | `#a63a2c` | `#e88b77` |
| Not applicable | `#665d4f` | `#a39a86` |

The four state colours belong to control rows only. Text on them comes from `--on-status`, white in the light theme and near black in the dark one, so it stays readable in both.

## Type and spacing

- One typeface, Readex Pro, for Arabic and Latin.
- Sizes: 12, 13, 15, 17, 20, 24, 28 and 32 pixels. 32 is kept for the overall readiness figure.
- Spacing: 4, 8, 12, 16, 24, 32, 48 and 64 pixels.
- Corners: 12 pixels for cards, 8 for controls, full for chips.
- Arabic lines are set at 1.7 and English at 1.5.
- Two figures side by side, such as 11 / 875, read from left to right in both languages.

## Layout

- Arabic comes first and the page runs from right to left. English mirrors it.
- The summary is on top, then the search, then the list of domains beside the register.
- Under 900 pixels the list of domains becomes a row of buttons and the summary cells sit two by two. Under 480 the four state buttons do the same.

## Rules

- The woven band at the top of the page and of the notice is the only ornament.
- No gradients, and no shadows except under the notice and the message at the foot of the screen.
- Movement is short, and it stops for visitors who ask for less motion.
