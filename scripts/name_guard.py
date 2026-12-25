#!/usr/bin/env python3
"""Nightly guard against a sheet typo splitting a player in two (Tyreke Key / "Tyreke Kay", Dec 2026).

When a NEW name shows up one or two letters away from a player of the same season, the previous
spelling is kept and a ::warning:: is printed, but only with proof that both are the same person:

  build_season_stats.py  NBA's own name for him in the box score: his row had the previous spelling
                         under the same NBA name, or the previous spelling IS NBA's name for him.
                         What it keeps goes to data/stats/kept-names.json, which
                         name_corrections.py applies in every later step (bio, salaries, ...).
  update-salaries.py     same team, same season, same salary, and nobody else has that salary
  update-bio.py          every other field of his bio is identical, and he is on a team this season

Without proof the names are left as they are and only the warning is printed: two real players
(Jalen Williams and Jaylin Williams) are never merged. Never treated as a typo either:
  - a name that belongs to a known player (any season's stats, the Head to Head list)
  - a name whose close match is still in the new data (both exist)
  - names that differ only in accents (NBA.com's "Karim López" is our "Karim Lopez")
  - names whose digits differ ("Charles Jones (1957)" / "Charles Jones (1962)")
To accept a new spelling, or to settle a warning, add it to data-corrections/name-corrections.json
(old_name -> new_name). Tests: python scripts/test_name_guard.py
"""
import json
import os
import re
import unicodedata

import name_corrections

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MAX_LETTERS = 2


def plain(name):
    """The name without accents."""
    name = name.translate(str.maketrans('đĐłŁøØ', 'dDlLoO'))
    return ''.join(c for c in unicodedata.normalize('NFKD', name) if not unicodedata.combining(c))


def letters_apart(a, b):
    """Edits (add, drop or change a letter) between two names, ignoring case and accents."""
    a, b = plain(a).lower(), plain(b).lower()
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[-1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def close(a, b):
    return (plain(a) != plain(b) and abs(len(a) - len(b)) <= MAX_LETTERS
            and re.findall(r'\d+', a) == re.findall(r'\d+', b)
            and letters_apart(a, b) <= MAX_LETTERS)


def _warn(text):
    print('::warning::Name check: ' + ' '.join(text.split()))


def _warn_kept(label, new, old, why):
    _warn(f'{label}: new name "{new}" looks like a misspelling of "{old}" ({why}). Kept "{old}". '
          f'Fix the sheet, or add it to data-corrections/name-corrections.json')


def _warn_only(label, new, old):
    _warn(f'{label}: new name "{new}" is close to "{old}", but nothing proves they are the same player. '
          f'Left as "{new}". If it is a typo, add it to data-corrections/name-corrections.json')


def _load(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return json.load(f)


def known_players():
    """Names that belong to real players: our stats (all seasons), Head to Head's list of NBA
    players, and the spellings chosen in name-corrections.json."""
    names = {r['PLAYER'] for r in _load('rsStats.json')} | {e[0] for e in _load('data/h2h-players.json')}
    return names | {r['new_name'] for r in name_corrections.load()}


def season_names(year):
    """Spellings our files already use for this season's players: the salaries' one, else
    NBA.com's without accents."""
    names = {}
    current = _load('nba-current-season-data.json')
    if str(current.get('season', ''))[:4] == str(year - 1):
        for r in current.get('advanced', []):
            if isinstance(r.get('PLAYER_NAME'), str):
                name = plain(re.sub(r' (Jr|Sr)\.$', r' \1', r['PLAYER_NAME']))
                names[name] = name
    for r in _load('salaries.json'):
        if r.get('YEAR') == str(year):
            names[plain(r['PLAYER'])] = r['PLAYER']
    return set(names.values())


def check_season(players, previous, season, known):
    """players: [(NBA name, our name for him today, team)]; previous: the committed season rows as
    [(NBA name, our name, team)]; season: season_names(); known: known_players().
    Returns {NBA name: spelling to keep}."""
    kept = {}
    before = {ours for _, ours, _ in previous}
    today = {ours for _, ours, _ in players}
    nba_names = {nba for nba, _, _ in players}
    for nba, new, team in players:
        own = re.sub(r' (Jr|Sr)\.$', r' \1', nba)
        if new in before or new in season or new in known or new in nba_names or new == own:
            continue                     # not new, or a real player's name
        same_nba = {ours for n, ours, _ in previous if n == nba}
        same_nba |= {n for n in season if plain(n) == plain(own)}
        proof = sorted(p for p in same_nba if p not in today and close(new, p))
        if len(proof) == 1:
            kept[nba] = proof[0]
            _warn_kept('Season stats', new, proof[0], f'NBA.com calls him "{nba}"')
            continue
        for old in sorted({ours for _, ours, t in previous if t == team and close(new, ours)} | set(proof)):
            _warn_only('Season stats', new, old)
    return kept


def _gone_and_new(old_names, new_names, known):
    """(new name, close names that disappeared) for every name that was not there before."""
    gone = old_names - new_names
    for new in sorted(new_names - old_names - known):
        near = sorted(p for p in gone if close(new, p))
        if near:
            yield new, near


def check_salaries(old_rows, new_rows, known):
    """One season's rows, committed and new. Renames in new_rows, in place."""
    old_by, new_by = {}, {}
    for rows, by in ((old_rows, old_by), (new_rows, new_by)):
        for r in rows:
            by.setdefault(r['PLAYER'], []).append(r)
    amounts = [r['SALARY'] for r in old_rows]
    new_amounts = [r['SALARY'] for r in new_rows]
    for new, near in _gone_and_new(set(old_by), set(new_by), known):
        rows, was = new_by[new], old_by[near[0]]
        # A minimum or two-way salary many players share proves nothing.
        if (len(near) == 1 and len(rows) == len(was) == 1 and rows[0]['TEAM'] == was[0]['TEAM']
                and rows[0]['SALARY'] == was[0]['SALARY']
                and amounts.count(was[0]['SALARY']) == new_amounts.count(was[0]['SALARY']) == 1):
            rows[0]['PLAYER'] = near[0]
            _warn_kept('salaries.json', new, near[0], f"same team, season and salary, {was[0]['TEAM']}")
        else:
            for old in near:
                _warn_only('salaries.json', new, old)


def check_bio(old_rows, new_rows, known, active):
    """bio.json rows, committed and new; active: this season's players. Renames in place."""
    old_by = {r['PLAYER']: r for r in old_rows}
    new_by = {r['PLAYER']: r for r in new_rows}

    def rest(r):
        return {k: v for k, v in r.items() if k != 'PLAYER'}

    for new, near in _gone_and_new(set(old_by), set(new_by), known):
        old = near[0]
        if len(near) == 1 and old in active and new_by[new].get('BIRTHDAY') and rest(new_by[new]) == rest(old_by[old]):
            new_by[new]['PLAYER'] = old
            _warn_kept('bio.json', new, old, 'same birthday and every other field')
        else:
            for o in near:
                _warn_only('bio.json', new, o)


def run(check, *args):
    """Run a check; if it cannot run (a file missing or unreadable), say so and change nothing."""
    try:
        return check(*args)
    except (OSError, ValueError, KeyError, TypeError) as e:
        _warn(f'could not run ({type(e).__name__}: {e}); names left as the sheet has them')
        return None
