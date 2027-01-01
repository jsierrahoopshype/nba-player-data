# The comparison at hoopsmatic.com/compare

`node scripts/build_compare_page.mjs` puts these files together into `nba-player-comparison-tool.html`, the one file the
hoopsmatic-worker serves. Edit here, never in the built file. **Merging to `main` is the deploy**: the Worker reads the file
from `main` and keeps it 5 minutes.

| File | What |
|---|---|
| `page.html` | the page's frame and the early downloads |
| `compare.css` | Market Value's look (`hoopsmatic-market-value/public/market-value/mv.css`), then Compare's own parts |
| `data.js` | loads `players/<slug>.json`, `players/index.json`, `players/meta.json`, `comparisons.json` |
| `engine.js` | the metric registry (`metricDef`) and the one engine (`makeSide`, `compareSides`, `rowLeaders`, `tally`) for 2, 3 or 4 columns, combined sides and any range of seasons |
| `games.js` | box scores: same number of games, exact age, last games, dates, team stints, best years in a row, the running chart |
| `ui.js` | the state, the address, choosing players and periods, drawing |
| `extras.js` | chart, what next, follow, share and images, slideshow, the daily question, the blind comparison |

## When nobody leads a row
Missing, partial or not comparable numbers never give the other player the row. Salaries: every season he played must be on file
(the data starts in 1990-91). NBA 2K: ratings for 80% of his seasons. Awards: the award must have existed in his career. Season highs:
20 games (playoffs 4) plus attempts for percentages. Stats not kept in part of a career: averages are not compared, a total is a floor.
Turnover highs, weight and body fat are shown only.

## Box scores
Read from what Head to Head publishes (`/head-to-head/data/players/bucket-NNN.json`), one file for 1 in 256 players, downloaded only when
the chart or a count of games needs it. Each season is checked against the season totals first (`checkLog`). A season that doesn't add up
stops every count that would pass through it. The season in progress may be up to 4 games apart and then says through which day it goes.
Play-In games and the NBA Cup final are in neither the regular season nor the playoffs.

## Addresses
| Address | What | Google |
|---|---|---|
| `/compare` | the front page | own canonical, indexed |
| `?p1=A&p2=B`, in `data/compare-pairs.json` of the Worker | careers | own canonical, indexed, in the sitemap |
| the same pair in the other order | shown in that order | canonical to the listed order |
| any other pair | careers | canonical to one order (A to Z), not in the sitemap |
| `&mode=seasons\|ages\|calendar&from=&to=[&from2=&to2=...]`, `&p3=&p4=` | as always | canonical to the pair |
| `&mode=games&n=100` / `n=auto`, `last`, `through&age=&days=`, `atage&age=`, `dates&start=&end=`, `team&t1=MIA&t2=CLE-2`, `stretch&n=5&by=pts`, `&ph=po`, `&asof=2026-12-30`, `&at=100` | new | canonical to the pair |
| `p1=A,B` (combined) | as always | noindex |

`n=auto` follows the shorter career; a number or `asof` stays as it is when new games come in.

## Every day
`compare-daily.json` is the question on the front page, written by `.github/workflows/build-compare-daily.yml` after Head to Head publishes.
`node scripts/build_compare_daily.mjs --preview 7` shows the last seven mornings. To choose it yourself, edit `data/compare-daily-pins.json`.
A file older than three days is not shown.

## Kept in the reader's browser
`localStorage.hmCompare`: pinned rows, followed comparisons (up to 12) and "only differences". Nothing is sent anywhere.

## Tests
`node scripts/test_compare_engine.mjs`, `node scripts/test_award_rows.mjs`, `node scripts/test_signature_shoes.mjs`,
`node scripts/build_compare_page.mjs --check`, `python scripts/test_compare_headshots.py`, `python scripts/test_player_files.py`

## Going back
Revert the merge commit of the page (pull request 2). The old page needs nothing from the others, which can stay.
