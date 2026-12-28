#!/usr/bin/env python3
"""Votes the Award Votes sheet gives to the wrong player (data-corrections/award-votes-corrections.json).

name-corrections.json renames a player everywhere; these entries move or leave out one row each, found by
player, award and year. update-award-votes.py applies them to the sheet's rows and to the committed ones
before it puts both together, so a wrong row cannot come back as a new one.
Run directly to correct the committed awardVotes.json without reading the sheet:
    python scripts/vote_corrections.py
"""
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PATH = os.path.join(ROOT, 'data-corrections', 'award-votes-corrections.json')


def load(path=PATH):
    with open(path, encoding='utf-8') as f:
        return json.load(f)['corrections']


def apply_vote_corrections(rows, corrections=None, log=True):
    """Apply the corrections to rows (changed in place). A correction without a matching row does nothing
    and says so. Returns (rows moved, rows left out)."""
    say = print if log else (lambda *a: None)
    moved = removed = 0
    for c in load() if corrections is None else corrections:
        if c['action'] not in ('move', 'remove'):
            raise RuntimeError(f"Unknown correction action {c['action']!r} in {PATH}")
        hits = [r for r in rows if (r['PLAYER'], r['AWARD'], r['YEAR']) == (c['player'], c['award'], c['year'])]
        label = f"{c['player']} / {c['award']} / {c['year']}"
        if not hits:
            say(f"  Vote correction {label}: already fixed in sheet, skipped")
        elif c['action'] == 'move':
            for r in hits:
                r['PLAYER'] = c['new_player']
            moved += len(hits)
            say(f"  Vote correction {label}: {len(hits)} row(s) moved to {c['new_player']}")
        else:
            gone = {id(r) for r in hits}
            rows[:] = [r for r in rows if id(r) not in gone]
            removed += len(hits)
            say(f"  Vote correction {label}: {len(hits)} row(s) left out")
    return moved, removed


if __name__ == '__main__':
    path = os.path.join(ROOT, 'awardVotes.json')
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    print('Moved %d, left out %d' % apply_vote_corrections(data))
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')
