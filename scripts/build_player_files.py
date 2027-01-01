#!/usr/bin/env python3
"""Split the big data files into one small JSON per player for the comparison tool.

The comparison tool (nba-player-comparison-tool.html, served at hoopsmatic.com/compare)
used to download every data file (~15 MB raw) before showing anything. It only ever
needs the rows of the players being compared, so this writes:

  players/index.json        sorted list of player names (search box, URL validation)
  players/meta.json         years, position, draft, games, points and All-Star count of
                            every player, and league totals per season (see build_meta())
  players/<slug>.json       every row, from every dataset the tool reads, that
                            belongs to the players whose name maps to <slug>

The full files (rsStats.json, awards.json, ...) are left untouched: other tools
still read them.

Per-player file format:
  { "<dataset>": [[<row index in the full file>, <row>], ...], ...,
    "links": { "<player name>": { "hub": "<Head to Head hub slug>", "hs": "<headshot stem>" } } }
"links" (from data/h2h-players.json, see h2h_links()) is only for the page's look:
the player's HoopsMatic Head to Head page and headshot.
The row index lets the page rebuild, for the players it has loaded, exactly the
same rows in exactly the same order as the full file, so every filter()/find()
in the page returns what it returned before. Rows are copied as-is.

Matching mirrors the page: a row belongs to a player when the page's lookup field
equals the player's name exactly (no trimming). nba2k rows match on 'Full Name'
or 'First Name' + ' ' + 'Last Name', so they go under both.

slug(): lowercase ASCII letters and digits are kept, every other character becomes
'_' (and a leading '_' gets a 'p' prefix, since GitHub Pages skips '_' files). The page computes the same slug to fetch a file without waiting for the
index. Different names can share a slug (e.g. accented vs plain spelling); they
share the file, and the page de-duplicates rows by index.

Run from the repo root:  python scripts/build_player_files.py
Writes only under players/, removes stale player files, and exits 1 without
writing anything if a source file is missing or malformed.
"""
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'players')

# dataset key in the page -> (source file, function returning the lookup keys of a row)
def _field(name):
    return lambda row: [row.get(name)]

def _nba2k_keys(row):
    keys = [row.get('Full Name')]
    first, last = row.get('First Name'), row.get('Last Name')
    # Page builds row['First Name'] + ' ' + row['Last Name'] (JS string concat).
    if isinstance(first, str) and isinstance(last, str):
        keys.append(first + ' ' + last)
    return keys

DATASETS = {
    'awards':     ('awards.json',     _field('PLAYER / COACH')),
    'allStar':    ('allStar.json',    _field('NAME')),
    'awardVotes': ('awardVotes.json', _field('PLAYER')),
    'combine':    ('combine-v3.json', _field('PLAYER')),
    'nba2k':      ('nba2k.json',      _nba2k_keys),
    'poSeries':   ('poSeries.json',   _field('NAME')),
    'poStats':    ('poStats.json',    _field('PLAYER')),
    'rsStats':    ('rsStats.json',    _field('PLAYER')),
    'salaries':   ('salaries.json',   _field('PLAYER')),
    'sneakers':   ('sneakers.json',   _field('PLAYER')),
    'bio':        ('bio.json',        _field('PLAYER')),
}


def slug(name):
    # Same rule as playerSlug() in the page: per code point, ASCII letters
    # lowercased, ASCII digits kept, anything else '_'.
    # A leading '_' gets a 'p' prefix: GitHub Pages (Jekyll) does not publish files
    # whose names start with '_'.
    s = ''.join(c.lower() if (c.isascii() and c.isalnum()) else '_' for c in name)
    return 'p' + s if s.startswith('_') else s


H2H_FILE = os.path.join(ROOT, 'data', 'h2h-players.json')


def h2h_slugify(s):
    # nba-head-to-head build/build.mjs slugify(): NFKD, accents dropped, lowercase,
    # every run of other characters -> '-', no leading/trailing '-'.
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not ('\u0300' <= c <= '\u036f')).lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def h2h_links(names, rs_rows):
    """name -> {"hub": Head to Head hub slug, "hs": headshot stem or absent}.

    From data/h2h-players.json (scripts/update_h2h_players.py). A player is matched by
    name (Head to Head's slug rule, then a looser one) and career years: our rsStats
    YEAR is the season's end year, Head to Head's first/last its start year. Only a
    single candidate whose career overlaps ours gets a link; none or several: no link.
    Missing file: no links (the page then shows plain names, no faces)."""
    try:
        with open(H2H_FILE, encoding='utf-8') as f:
            h2h = json.load(f)
    except (OSError, ValueError):
        print('note: data/h2h-players.json missing or unreadable, no Head to Head links')
        return {}
    by = {}
    for e in h2h:
        by.setdefault(h2h_slugify(e[0]), []).append(e)
    years = {}
    for r in rs_rows:
        n, y = r.get('PLAYER'), str(r.get('YEAR', ''))
        if isinstance(n, str) and y.isdigit():
            lo, hi = years.get(n.strip(), (9999, 0))
            years[n.strip()] = (min(lo, int(y) - 1), max(hi, int(y) - 1))

    def overlaps(e, yr):
        return yr is None or not (isinstance(e[2], int) and isinstance(e[3], int)) or \
            (e[2] <= yr[1] + 1 and yr[0] - 1 <= e[3])

    def loose(n):
        # second try: no "(1965)" tag, no Jr./Sr./II-V, no punctuation ("AJ" = "A.J.", "Amare" = "Amar'e")
        n = re.sub(r'\s*\(\d{4}\)\s*$', '', n)
        k = h2h_slugify(n)
        k = re.sub(r'-(jr|sr|ii|iii|iv|v)$', '', k)
        return k.replace('-', '')

    by_loose = {}
    for e in h2h:
        by_loose.setdefault(loose(e[0]), []).append(e)

    out = {}
    for n in sorted(names):  # sorted: the same file bytes on every run
        cands = [e for e in by.get(h2h_slugify(n), []) if overlaps(e, years.get(n))]
        if not cands:
            cands = [e for e in by_loose.get(loose(n), []) if overlaps(e, years.get(n))]
        # several players fit (same name, overlapping careers): no link rather than a wrong one
        if len(cands) == 1:
            e = cands[0]
            link = {'hub': e[1]}
            if e[4]:
                link['hs'] = e[4]
            out[n] = link
    return out


def build_meta(names, data, links):
    """players/meta.json: what the comparison page needs to know about everybody at once
    (search results, peers, league context). Nothing in it is typed in by hand.

      league: {season end year: [points, FGA, FTA of every player, most games anybody played]}
      fields: the order of each player's list in p
      p:      {name: [first year, last year, position, draft year, games, points, All-Star selections, last team]}
    Regular season only. Players without a regular-season row are left out."""
    num = lambda v: float(v) if re.fullmatch(r'\d+(\.\d+)?', str(v or '').strip()) else 0.0
    league, per = {}, {}
    for r in data['rsStats']:
        n, y = r.get('PLAYER'), str(r.get('YEAR', ''))
        if not isinstance(n, str) or not y.isdigit():
            continue
        y = int(y)
        row = per.setdefault(n.strip(), {}).setdefault(y, [0, 0, ''])
        row[0] += num(r.get('GP'))
        row[1] += num(r.get('PTS'))
        row[2] = r.get('TEAM') or ''
        lg = league.setdefault(y, [0, 0, 0, 0])
        for i, c in enumerate(('PTS', 'FGA', 'FTA')):
            lg[i] += num(r.get(c))
        lg[3] = max(lg[3], row[0])
    stars = {}
    for r in data['awards']:
        if r.get('AWARD') == 'All-Star':
            stars.setdefault(r.get('PLAYER / COACH'), set()).add(r.get('YEAR'))
    bio = {r.get('PLAYER'): r for r in data['bio']}
    p = {}
    for n in sorted(names):
        ys = per.get(n)
        if not ys:
            continue
        b = bio.get(n) or {}
        p[n] = [min(ys), max(ys), b.get('POS') or '', int(b['DRAFT']) if str(b.get('DRAFT') or '').isdigit() else 0,
                int(sum(v[0] for v in ys.values())), int(sum(v[1] for v in ys.values())), len(stars.get(n, ())), ys[max(ys)][2]]
    return {'fields': ['first', 'last', 'pos', 'draft', 'gp', 'pts', 'allstar', 'team'],
            'league': {str(y): [int(x) for x in v] for y, v in sorted(league.items())}, 'p': p}


# players/ranks.json: where a season's numbers stand against that season's players.
# The metrics are the ones of RANK_METRICS in compare/radar.js (scripts/test_compare_engine.mjs
# works some of them out again from there and compares).
#   (id, number made, divided by, times, first season kept, attempts needed per game played)
RANK_METRICS = [
    ('ppg', 'PTS', 'GP', 1, 0, None), ('p36', 'PTS', 'MIN', 36, 1952, None),
    ('ts', 'PTS', 'TSA', 50, 0, None), ('fg', 'FGM', 'FGA', 100, 0, None), ('ft', 'FTM', 'FTA', 100, 0, ('FTA', 1)),
    ('apg', 'AST', 'GP', 1, 0, None), ('a36', 'AST', 'MIN', 36, 1952, None), ('ato', 'AST', 'TOV', 1, 1978, None),
    ('rpg', 'REB', 'GP', 1, 1951, None), ('r36', 'REB', 'MIN', 36, 1952, None),
    ('s36', 'STL', 'MIN', 36, 1974, None), ('b36', 'BLK', 'MIN', 36, 1974, None),
    ('gp', 'GP', 'LG', 100, 0, None), ('mpg', 'MIN', 'GP', 1, 1952, None),
    ('tpm', '3P', 'GP', 1, 1980, None), ('tp', '3P', '3PA', 100, 1980, ('3PA', 1)),
]


def build_ranks(data):
    """{season: {"all": {metric: 21 steps from the lowest to the highest}, "stars": {metric: 11 steps}, "n": [players in each]}}
    all: everybody with at least half of the season's games and 15 minutes a night. stars: that season's All-Stars."""
    cols, per, lg, stars = ('GP', 'MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'FGM', 'FGA', '3P', '3PA', 'FTM', 'FTA'), {}, {}, {}
    for r in data['rsStats']:
        n, y = r.get('PLAYER'), str(r.get('YEAR', ''))
        if not isinstance(n, str) or not y.isdigit():
            continue
        o = per.setdefault(int(y), {}).setdefault(n.strip(), {})
        for c in cols:
            try:
                o[c] = o.get(c, 0) + float(r.get(c))
            except (TypeError, ValueError):
                pass
    for r in data['awards']:
        if r.get('AWARD') == 'All-Star' and str(r.get('YEAR', '')).isdigit():
            stars.setdefault(int(r['YEAR']), set()).add((r.get('PLAYER / COACH') or '').strip())

    def steps(v, k):
        v = sorted(v)
        out = []
        for i in range(k + 1):
            x = i / k * (len(v) - 1)
            a = int(x)
            out.append(float('%.4g' % (v[a] + (v[min(a + 1, len(v) - 1)] - v[a]) * (x - a))))
        return out

    res = {}
    for y, players in sorted(per.items()):
        top = max(o.get('GP', 0) for o in players.values())
        for o in players.values():
            o['LG'] = top
            if 'FGA' in o and 'FTA' in o:
                o['TSA'] = o['FGA'] + 0.44 * o['FTA']
        reg = [o for o in players.values() if o.get('GP', 0) >= top / 2 and (y < 1952 or o.get('MIN', 0) >= 15 * o['GP'])]
        sel = [players[n] for n in stars.get(y, ()) if players.get(n, {}).get('GP', 0) >= top / 4]
        e = {'n': [len(reg), len(sel)], 'lg': int(top), 'all': {}, 'stars': {}}
        for who, pool, k in (('all', reg, 20), ('stars', sel, 10)):
            for mid, num, den, mult, first, need in RANK_METRICS:
                if y < first:
                    continue
                v = [o[num] / o[den] * mult for o in pool if num in o and o.get(den) and (not need or o.get(need[0], 0) >= need[1] * o['GP'])]
                if len(v) >= 10:
                    e[who][mid] = steps(v, k)
        res[str(y)] = e
    return res


def main():
    data = {}
    for key, (fname, _) in DATASETS.items():
        path = os.path.join(ROOT, fname)
        try:
            with open(path, encoding='utf-8') as f:
                rows = json.load(f)
        except (OSError, ValueError) as e:
            print(f'ERROR: cannot read {fname}: {e}', file=sys.stderr)
            return 1
        if not isinstance(rows, list) or not rows:
            print(f'ERROR: {fname} is not a non-empty list', file=sys.stderr)
            return 1
        data[key] = rows

    # Player list exactly as the page built it: rsStats PLAYER + awards 'PLAYER / COACH', trimmed.
    names = set()
    for row in data['rsStats']:
        if isinstance(row.get('PLAYER'), str) and row['PLAYER']:
            names.add(row['PLAYER'].strip())
    for row in data['awards']:
        if isinstance(row.get('PLAYER / COACH'), str) and row['PLAYER / COACH']:
            names.add(row['PLAYER / COACH'].strip())
    names.discard('')

    files = {}  # slug -> {dataset: [[idx, row], ...]}
    for key, (_, keyfn) in DATASETS.items():
        for idx, row in enumerate(data[key]):
            if not isinstance(row, dict):
                continue
            seen = set()
            for k in keyfn(row):
                if not isinstance(k, str) or not k:
                    continue
                s = slug(k)
                if s in seen:
                    continue
                seen.add(s)
                files.setdefault(s, {}).setdefault(key, []).append([idx, row])

    # Head to Head hub link + headshot per listed player, under "links" in his file.
    links = h2h_links(names, data['rsStats'])
    for n, link in links.items():
        files.setdefault(slug(n), {}).setdefault('links', {})[n] = link

    # Every listed player must have a file (they all come from rsStats/awards rows).
    missing = [n for n in names if slug(n) not in files]
    if missing:
        print(f'ERROR: no rows for {len(missing)} listed players, e.g. {missing[:3]}', file=sys.stderr)
        return 1

    os.makedirs(OUT_DIR, exist_ok=True)
    written = changed = 0
    for s, content in files.items():
        path = os.path.join(OUT_DIR, s + '.json')
        text = json.dumps(content, ensure_ascii=False, separators=(',', ':'))
        old = None
        if os.path.exists(path):
            with open(path, encoding='utf-8') as f:
                old = f.read()
        if old != text:
            with open(path, 'w', encoding='utf-8') as f:
                f.write(text)
            changed += 1
        written += 1

    index_text = json.dumps(sorted(names), ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(OUT_DIR, 'index.json'), 'w', encoding='utf-8') as f:
        f.write(index_text)

    with open(os.path.join(OUT_DIR, 'meta.json'), 'w', encoding='utf-8') as f:
        json.dump(build_meta(names, data, links), f, ensure_ascii=False, separators=(',', ':'))

    with open(os.path.join(OUT_DIR, 'ranks.json'), 'w', encoding='utf-8') as f:
        json.dump(build_ranks(data), f, separators=(',', ':'))

    keep = {s + '.json' for s in files} | {'index.json', 'meta.json', 'ranks.json'}
    removed = 0
    for fn in os.listdir(OUT_DIR):
        if fn.endswith('.json') and fn not in keep:
            os.remove(os.path.join(OUT_DIR, fn))
            removed += 1

    print(f'{len(names)} players ({len(links)} with a Head to Head page), {written} player files ({changed} changed, {removed} removed)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
