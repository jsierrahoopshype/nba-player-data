#!/usr/bin/env python3
"""Checks scripts/name_corrections.py (no network). python scripts/test_name_corrections.py"""
import copy
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import name_corrections as nc  # noqa: E402

fail = 0
rows = [{'CODE': 'Hathorne Wingo NYK 1973', 'RG CODE': 'Hathorne Wingo', 'PLAYER': 'Hathorne Wingo', 'YEAR': '1973'},
        {'PLAYER': 'Hathorne Wingoz', 'CODE': 'Someone Hathorne Wingo'},
        {'PLAYER': 'Bill Bradley'}]
before = copy.deepcopy(rows)
n = nc.apply_name_corrections(rows, 'test')
if n != 3 or rows[0] != {'CODE': 'Hawthorne Wingo NYK 1973', 'RG CODE': 'Hawthorne Wingo', 'PLAYER': 'Hawthorne Wingo', 'YEAR': '1973'}:
    print('FAIL: rename', rows[0]); fail += 1
if rows[1:] != before[1:]:
    print('FAIL: changed a row it should not', rows[1:]); fail += 1
if nc.apply_name_corrections(rows, 'test again') != 0:
    print('FAIL: second run changed something'); fail += 1
# the real files: after the corrections no generated file keeps an old name
for f in ('rsStats.json', 'poStats.json', 'bio.json', 'awards.json'):
    data = json.load(open(os.path.join(HERE, '..', f), encoding='utf-8'))
    nc.apply_name_corrections(data, f)
    for r in nc.load():
        if r['old_name'] in json.dumps(data, ensure_ascii=False):
            print('FAIL: old name left in', f); fail += 1
print('FAIL' if fail else 'OK')
sys.exit(1 if fail else 0)
