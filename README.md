# nba-player-data

Data files behind the HoopsMatic comparison tools and games. Most are rebuilt daily from Google Sheets by the workflows in `.github/workflows/`.

## Known issue: title rows in the Awards sheet

The Awards sheet's TEAM column is wrong for many "NBA Champion" rows: it often names a team the player was on in another season (for example, Gary Payton II's 2022 title was listed under Boston). The sheet itself has not been corrected.

`scripts/update-awards.py` fixes this after every fetch. `fix_title_teams()` sets each title row's TEAM to that season's champion from `data/champions.json`, so `awards.json` is correct even though the sheet is not. Add the new champion to `data/champions.json` each June.

## Known issue: wrong years in the Awards sheet

A few Awards sheet rows have the wrong YEAR, for example Wilt Chamberlain's 1960 All-Star MVP is listed as 1950 (six All-Star MVP rows were a decade off). The sheet itself has not been corrected.

`scripts/update-awards.py` fixes these after every fetch too. `fix_award_years()` changes each row listed in `data/award-year-corrections.json` (player, award, wrong year, right year and the reason) to the right year. To fix another row, add it to that file.

## Other Awards sheet fixes: data-corrections/awards-corrections.json

Rows the sheet has wrong in other ways (a title the player did not win, a misspelled name) are listed in `data-corrections/awards-corrections.json`, one entry per fix: `action` (`remove` or `rename`), the row's `player`, `award`, `year` and `team` (`*` = any), `new_player` for a rename, and the `source` (the team's Wikipedia season page). `scripts/update-awards.py` applies them after every fetch (`apply_awards_corrections()`) and logs each one; when the sheet already matches a correction it logs "already fixed in sheet" and skips it. Tests: `python scripts/test_awards_corrections.py`.

## Votes given to the wrong player: data-corrections/award-votes-corrections.json

The Award Votes sheet has votes of sons under their fathers' names (Tim Hardaway, Jaren Jackson), one of Lucious Jackson's under Luke Jackson, and votes under a name two players share, without the birth year (Dee Brown, Mike James, Mark Davis). A rename would move the father's own votes too, so each entry names one row: `player`, `award` (as written in `awardVotes.json`), `year` (the year the season ended) and the `reason`. `action: "move"` gives the row to `new_player`; `action: "remove"` leaves it out (a 1992 vote for Predrag Stojakovic, who was 14). `labels` in the same file corrects an award label in every season, before those entries (the sheet's 2026 rows said `Sixth` for `Sixth Man`). `scripts/update-award-votes.py` applies them (`scripts/vote_corrections.py`) to the sheet's rows and to the committed file before it merges them, and logs "already fixed in sheet" when the sheet no longer has the row. Tests: `python scripts/test_vote_corrections.py`.

## Career check

At the end of the awards and award votes updates, `scripts/career_check.py` prints the rows from seasons outside a player's NBA career (first to last season in `rsStats.json` and `poStats.json`) and the rows under a name without NBA seasons. It only prints: it changes nothing and never stops an update. Left out: Hall of Fame, anniversary teams, FIBA, Olympics, HoopsHype lists, lifetime awards, coaching awards, and the 1975 MVP votes of ABA players. Run it any time: `python scripts/career_check.py`. Tests: `python scripts/test_career_check.py`.

## Player names the sheet misspells: data-corrections/name-corrections.json

One shared list of renames (`old_name` -> `new_name`, with a `source`), applied by `scripts/name_corrections.py` at the end of every update script (awards, award votes, bio, combine, 2K, RS and PO stats, salaries), just before the file is written (award votes: before the sheet's rows and the committed ones are put together, or both spellings would stay): a field equal to the old name, or starting with it and a space (codes like "Hathorne Wingo NYK 1973"), gets the new name. A file with no such row logs "already fixed in sheet". For committed files no script regenerates (the `nba-historical-*.json` files), run `python scripts/name_corrections.py <file> ...` once. Tests: `python scripts/test_name_corrections.py`.

`scripts/build_season_stats.py` applies the list to the season it rebuilds (`data/stats/`; frozen past seasons are not touched) and `players/` is built from the corrected files.

### Nightly name check

`scripts/name_guard.py` runs inside the season stats, bio and salaries jobs. When a new name is one or two letters away from the spelling already in use for a player this season, it keeps the old spelling and prints a `::warning::`, but only with proof they are the same person (NBA.com's own name for him, an identical bio, or the same team and a salary nobody else has). Without proof it only warns, so real players such as Jalen and Jaylin Williams are never merged. Spellings kept by the season stats job go to `data/stats/kept-names.json`, which the later jobs apply. To settle a warning, add the rename to `name-corrections.json`. Tests: `python scripts/test_name_guard.py`.

`awards-corrections.json` also takes `action: "add"` for a row the sheet is missing (Sam Hauser's 2024 title).

## Birth dates: overrides and placeholders

`scripts/update-bio.py` applies `data/bio_birthdate_overrides.json` after every fetch: each entry replaces the sheet's BIRTHDAY with `correct_value` while the sheet still holds `wrong_value`, and says where the date came from (`source`, `reason`). The sources are NBA.com (www.nba.com/player/<id>) and Wikidata. `data/bio_birthdate_review.json` lists the cases a person should look at.

NBA.com fills an unknown birth date with January 1, or with a date in 1905. Such a date is a placeholder (`scripts/birthdate_rules.py`): when the same player's Wikidata item has one different full date, that date is used (Ray Corley 1/14/1928, Herm Hedderick 1/10/1930, Jimmy Jones 1/4/1945); otherwise NBA.com's date is kept and listed in the review file as `nba_placeholder`. `update-bio.py` prints any placeholder-looking date that is not in the review file yet. Tests: `python scripts/test_birthdate_rules.py`.
