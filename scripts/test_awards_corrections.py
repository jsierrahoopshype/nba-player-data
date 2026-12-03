#!/usr/bin/env python3
"""Checks apply_awards_corrections() in update-awards.py (no network).
python scripts/test_awards_corrections.py"""
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
spec = importlib.util.spec_from_file_location('update_awards', os.path.join(HERE, 'update-awards.py'))
ua = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ua)

with open(os.path.join(HERE, '..', 'awards.json'), encoding='utf-8') as f:
    rows = json.load(f)
before = len(rows)
corr = json.load(open(ua.CORRECTIONS_PATH, encoding='utf-8'))['corrections']

ua.apply_awards_corrections(rows)
fail = 0
for c in corr:
    if c['action'] == 'remove' and any(ua._matches(r, c) for r in rows):
        print('FAIL: still present:', c); fail += 1
    if c['action'] == 'add' and sum(1 for r in rows if ua._matches(r, c)) != 1:
        print('FAIL: added row missing or duplicated:', c); fail += 1
    if c['action'] == 'rename':
        if any(r['PLAYER / COACH'] == c['player'] for r in rows):
            print('FAIL: old name still present:', c['player']); fail += 1
        if not any(r['PLAYER / COACH'] == c['new_player'] for r in rows):
            print('FAIL: new name missing:', c['new_player']); fail += 1
# Second run: everything is already fixed, nothing changes
snap = json.dumps(rows)
if ua.apply_awards_corrections(rows) != 0 or json.dumps(rows) != snap:
    print('FAIL: second run changed rows'); fail += 1
print(f'{before} -> {len(rows)} rows')
print('FAIL' if fail else 'OK')
sys.exit(1 if fail else 0)
