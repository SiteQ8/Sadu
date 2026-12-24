# Design notes

What to keep when you change the look of the register. The values live at the top of `docs/assets/styles.css`, and `test/site.test.mjs` holds the stylesheet to the rules below.

## Colour

Black on white and light grey. The red of the mark belongs to the name and to nothing else, and the other colours only say the state of a control.

| Use | Light | Dark |
|---|---|---|
| Page | `#f6f7f5` | `#0f141a` |
| Card | `#ffffff` | `#161d25` |
| Text, bars, the pressed side of a switch | `#161a19` | `#e9eef3` |
| The name | `#8c1d18` | `#ffffff` |
| Implemented | `#1b6847` | `#82cfa7` |
| Partially implemented | `#80580d` | `#dcb665` |
| Not implemented | `#a8241b` | `#f0914a` |
| Not applicable | `#57615c` | `#9eabb8` |

The four state colours belong to control rows only: the pressed button carries the colour, and a bar at the edge of the row repeats it. The words beside an implemented control take the first two of them, one when its evidence is complete and the other when some is missing. A row is never tinted. Text on them comes from `--on-status`, white in the light theme and near black in the dark one, so it stays readable in both.

## Type and spacing

- Almarai for Arabic and Libre Franklin for Latin, the faces of the page under `about/`. The files and their licence are in `docs/about/fonts`.
- Sizes: 13, 14, 15, 17, 20, 24, 30 and 32 pixels. 32 is kept for the overall compliance figure.
- Spacing: 4, 8, 12, 16, 24, 32, 48 and 64 pixels.
- Corners: square for cards, 2 pixels for what can be pressed.
- Arabic lines are set at 1.7 and English at 1.5.
- Two figures that belong together are joined by a word, 11 of 875 and «11 من 875», so they read the right way in both directions.

## Layout

- Arabic comes first and the page runs from right to left. English mirrors it.
- The summary is on top, then the search, then the list of domains beside the register.
- Every field to fill in is the `.field` block: its name above it and the box under the name. Fields stand side by side on a wide screen and one under the other on a phone.
- The assessment file reads from who, to what is left, to the download, to the long report at the end.
- Lists of the same kind of row, such as the statement of applicability and the crosswalk, are one card with a rule between the rows.
- The tags that name a reference are all of one grey. An advisory control has a dashed edge.
- Under 900 pixels the list of domains moves above the register and the summary cells sit two by two. Under 480 the four state buttons do the same, and under 640 each row of the report becomes a small block with its own labels.

## Rules

- One black line at the top of the page and of the notice, and no other ornament.
- No gradients and no shadows.
- Movement is short, and it stops for visitors who ask for less motion.
