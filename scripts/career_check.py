#!/usr/bin/env python3
"""Lists votes and awards from seasons outside a player's NBA career, the sign of a row given to the wrong
player (a son's votes under his father's name). It only prints: it never changes data and never stops an update.

A career runs from the first to the last season a player has in rsStats.json or poStats.json. Left out: honors
that are normal outside a career, coaching awards, and the 1975 MVP votes for players of the ABA who came to the
NBA in 1976-77. The update scripts call report() after writing their file. Run directly for both committed files:
    python scripts/career_check.py
"""
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
# Awards that start with or contain one of these: given after a career, before it, or to coaches
OUTSIDE = ('Hall of Fame', 'NBA Top-', 'HoopsHype', 'Olympic', 'World Cup', 'FIBA', 'Lifetime Achievement', 'Coach')


def careers(*stats):
    """{player: (first season, last season)}, each season by the year it ended."""
    out = {}
    for rows in stats:
        for r in rows:
            name, year = str(r.get('PLAYER') or '').strip(), str(r.get('YEAR') or '')
            if name and year.isdigit() and str(r.get('GP') or '0') != '0':
                y = int(year)
                lo, hi = out.get(name, (y, y))
                out[name] = (min(lo, y), max(hi, y))
    return out


def find(rows, name_key, years):
    """(rows outside the player's career as (row, first, last), rows whose name has no NBA season)."""
    outside, unknown = [], []
    for r in rows:
        award, year = str(r.get('AWARD') or ''), str(r.get('YEAR') or '')
        if any(x in award for x in OUTSIDE) or not year.isdigit():
            continue
        span = years.get(str(r.get(name_key) or '').strip())
        if not span:
            unknown.append(r)
        elif not span[0] <= int(year) <= span[1] and not (award == 'MVP' and year == '1975' and span[0] >= 1977):
            outside.append((r, span[0], span[1]))
    return outside, unknown


def report(rows, name_key, label):
    """Print what find() finds. Any problem in here is printed too, never raised."""
    try:
        stats = []
        for name in ('rsStats.json', 'poStats.json'):
            with open(os.path.join(ROOT, name), encoding='utf-8') as f:
                stats.append(json.load(f))
        outside, unknown = find(rows, name_key, careers(*stats))
        print(f"Career check of {label}: {len(outside)} row(s) from a season outside the player's NBA career, "
              f"{len(unknown)} under a name without NBA seasons (nothing is changed)")
        for r, first, last in outside:
            print(f"  outside his career: {r[name_key]} / {r['AWARD']} / {r['YEAR']} (played {first} to {last})")
        for r in unknown:
            print(f"  no NBA seasons under this name: {r[name_key]} / {r['AWARD']} / {r['YEAR']}")
    except Exception as e:
        print(f"Career check of {label} could not run: {type(e).__name__}: {e}")


if __name__ == '__main__':
    for path, key in (('awardVotes.json', 'PLAYER'), ('awards.json', 'PLAYER / COACH')):
        with open(os.path.join(ROOT, path), encoding='utf-8') as f:
            report(json.load(f), key, path)
