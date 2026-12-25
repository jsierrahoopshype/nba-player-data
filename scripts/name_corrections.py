#!/usr/bin/env python3
"""Shared player-name corrections (data-corrections/name-corrections.json).

Every update script calls apply_name_corrections(records, 'rsStats.json') at the end, just before it
writes its file, so a misspelled name in the sheet comes out right in every generated file.
Run directly to apply the list to committed files no script regenerates:
    python scripts/name_corrections.py nba-historical-rs.json nba-historical-po.json
Spellings the nightly name check kept (scripts/name_guard.py, data/stats/kept-names.json) are
applied after the list.
"""
import json
import os
import sys

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data-corrections', 'name-corrections.json')
KEPT_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'stats', 'kept-names.json')


def load(path=PATH):
    with open(path, encoding='utf-8') as f:
        return json.load(f)['renames']


def load_kept(path=KEPT_PATH):
    try:
        return load(path)
    except FileNotFoundError:
        return []


def correct_name(name):
    """One name with the list applied (build_season_stats.py, before the check runs)."""
    for r in load():
        name, _ = _fix(name, r['old_name'], r['new_name'])
    return name


def _fix(value, old, new):
    if value == old:
        return new, True
    if value.startswith(old + ' '):
        return new + value[len(old):], True
    return value, False


def _rename(obj, old, new):
    """Rename in place inside lists/dicts; returns (new obj, number of strings changed)."""
    if isinstance(obj, str):
        v, hit = _fix(obj, old, new)
        return v, int(hit)
    n = 0
    if isinstance(obj, list):
        for i, x in enumerate(obj):
            obj[i], k = _rename(x, old, new)
            n += k
    elif isinstance(obj, dict):
        for key in list(obj):
            obj[key], k = _rename(obj[key], old, new)
            n += k
    return obj, n


def apply_name_corrections(records, label, path=PATH):
    """Apply every rename to records (a list or dict of rows, changed in place). Logs each one.
    Returns the number of strings changed."""
    total = 0
    for r in load(path) + (load_kept() if path == PATH else []):
        old, new = r['old_name'], r['new_name']
        _, n = _rename(records, old, new)
        if n:
            print(f"  Name correction in {label}: {old} -> {new} ({n} value(s))")
        else:
            print(f"  Name correction in {label}: {old} -> {new}: already fixed in sheet (or no such row), skipped")
        total += n
    return total


if __name__ == '__main__':
    for p in sys.argv[1:]:
        with open(p, encoding='utf-8') as f:
            raw = f.read()
        data = json.loads(raw)
        if apply_name_corrections(data, p):
            compact = '\n' not in raw.strip()
            with open(p, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False, separators=(',', ':') if compact else None,
                          indent=None if compact else 2)
