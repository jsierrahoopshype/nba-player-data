#!/usr/bin/env python3
"""Checks vote_corrections.py and how update-award-votes.py uses it (no network).
python scripts/test_vote_corrections.py"""
import contextlib
import copy
import importlib.util
import io
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import vote_corrections as vc  # noqa: E402

spec = importlib.util.spec_from_file_location('update_award_votes', os.path.join(HERE, 'update-award-votes.py'))
uv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(uv)
fail = 0


def ok(what, good):
    global fail
    print(('ok   ' if good else 'FAIL ') + what)
    fail += not good


def row(p, a, y, n):
    return {'PLAYER': p, 'YEAR': y, 'AWARD': a, 'RNK': n}


SON, JJJ, LUC = 'Tim Hardaway Jr', 'Jaren Jackson Jr', 'Lucious Jackson'
OWN = [row('Tim Hardaway', a, y, n) for a, y, n in (('MIP', '1991', '5'), ('MIP', '1997', '12'), ('MVP', '1991', '19'), ('MVP', '1992', '8'), ('MVP', '1997', '4'), ('MVP', '1998', '6'))]
MOVES = [('Tim Hardaway', SON, 'ROY', '2014', '5'), ('Tim Hardaway', SON, 'MIP', '2017', '9'), ('Tim Hardaway', SON, 'Sixth Man', '2014', '13'), ('Tim Hardaway', SON, 'Sixth Man', '2017', '10'),
         ('Tim Hardaway', SON, 'Sixth Man', '2021', '5'), ('Tim Hardaway', SON, 'Sixth Man', '2024', '9'), ('Jaren Jackson', JJJ, 'ROY', '2019', '4'), ('Jaren Jackson', JJJ, 'DPOY', '2022', '5'),
         ('Jaren Jackson', JJJ, 'DPOY', '2023', '1'), ('Jaren Jackson', JJJ, 'MIP', '2022', '10'), ('Jaren Jackson', JJJ, 'MIP', '2023', '11'), ('Luke Jackson', LUC, 'ROY', '1965', '2')]
SHARED = [('Dee Brown', 'Dee Brown (1968)', 'ROY', '1991', '4'), ('Dee Brown', 'Dee Brown (1968)', 'MIP', '1999', '10'), ('Dee Brown', 'Dee Brown (1968)', 'Sixth Man', '1999', '5'),
          ('Mike James', 'Mike James (1975)', 'MIP', '2006', '8'), ('Mark Davis', 'Mark Davis (1973)', 'Sixth Man', '1997', '7')]
MOVES += SHARED
PEJA = [row('Predrag Stojakovic', 'MIP', '2001', '2'), row('Predrag Stojakovic', 'MVP', '2004', '4')]
SIXTH = [('Keldon Johnson', '1'), ('Jaime Jaquez', '2'), (SON, '3'), ('Naz Reid', '4'), ('Ajay Mitchell', '5'), ('Reed Sheppard', '6'), ('Isaiah Stewart', '7'), ('Mitchell Robinson', '8'),
         ('Ayo Dosunmu', '9'), ('Sandro Mamukelashvili', '10'), ('Dylan Harper', '11'), ('Jamal Shead', '12')]
WRONG = OWN + [row(old, a, y, n) for old, _, a, y, n in MOVES] + [row('Predrag Stojakovic', 'MIP', '1992', '4')] + PEJA + [row(p, 'Sixth', '2026', n) for p, n in SIXTH]
RIGHT = OWN + [row(new, a, y, n) for _, new, a, y, n in MOVES] + PEJA + [row(p, 'Sixth Man', '2026', n) for p, n in SIXTH]
# misspelled names: name-corrections.json, which only the whole update applies
TYPOS = [('Ban Adebayo', 'Bam Adebayo', 'DPOY', '2025', '10'), ('NIckeil Alexander-Walker', 'Nickeil Alexander-Walker', 'MIP', '2026', '1')]
WRONG_ALL = WRONG + [row(old, a, y, n) for old, _, a, y, n in TYPOS]
RIGHT_ALL = RIGHT + [row(new, a, y, n) for _, new, a, y, n in TYPOS]


def quiet(fn, *a, **k):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        got = fn(*a, **k)
    return got, out.getvalue()


rows = copy.deepcopy(WRONG)
got, log = quiet(vc.apply_vote_corrections, rows)
ok('17 rows moved, 1 left out, 12 labels corrected, the others and the order untouched', got == (17, 1) and rows == RIGHT)
got, log = quiet(vc.apply_vote_corrections, rows)
ok('a second run changes nothing', got == (0, 0) and rows == RIGHT)
ok('a corrected sheet is said so, once per correction', log.count('already fixed in sheet') == len(vc.load()) + len(vc.load_labels()) == 19)
rows = [row('Tim Hardaway', 'ROY', '1990', '2'), row('Tim Hardaway', 'MIP', '2014', '1'), row('Jaren Jackson', 'MIP', '1999', '3')]
got, _ = quiet(vc.apply_vote_corrections, rows)
ok('another year or another award of the same player is not touched', got == (0, 0) and {r['PLAYER'] for r in rows} == {'Tim Hardaway', 'Jaren Jackson'})
rows = [row('A', 'Sixth', '1990', '1'), row('B', 'Sixth', '2030', '2'), row('C', 'Sixth Man', '1990', '3'), row('Sixth', 'MVP', '1990', '4')]
got, _ = quiet(vc.fix_labels, rows)
ok('"Sixth" becomes "Sixth Man" in any season, and nothing else does', got == 2 and rows == [row('A', 'Sixth Man', '1990', '1'), row('B', 'Sixth Man', '2030', '2'), row('C', 'Sixth Man', '1990', '3'), row('Sixth', 'MVP', '1990', '4')])
rows = [row('Dee Brown', 'Sixth', '1999', '5')]
got, _ = quiet(vc.apply_vote_corrections, rows)
ok('a row with a wrong label and a shared name gets both right', rows == [row('Dee Brown (1968)', 'Sixth Man', '1999', '5')])
rows = [row('Dee Brown', 'ROY', '2007', '9'), row('Mike James', 'MIP', '2018', '9'), row('Mark Davis', 'Sixth Man', '1989', '9')]
got, _ = quiet(vc.apply_vote_corrections, rows)
ok('a season of the other Dee Brown, Mike James or Mark Davis is not touched', got == (0, 0) and [r['PLAYER'] for r in rows] == ['Dee Brown', 'Mike James', 'Mark Davis'])
try:
    quiet(vc.apply_vote_corrections, [], [{'action': 'rename'}])
    ok('an unknown action is refused', False)
except RuntimeError:
    ok('an unknown action is refused', True)


def update(committed, sheet):
    """The whole update-award-votes.py with this sheet, in a folder of its own."""
    csv_text = '\n'.join(['PLAYER,YEAR,AWARD,RNK'] + ['%s,%s,%s,%s' % (r['PLAYER'], r['YEAR'], r['AWARD'], r['RNK']) for r in sheet])
    here = os.getcwd()
    with tempfile.TemporaryDirectory() as d:
        os.chdir(d)
        try:
            with open('awardVotes.json', 'w', encoding='utf-8') as f:
                json.dump(committed, f)
            uv.sheet_guard.fetch_checked = lambda *a, **k: csv_text
            _, log = quiet(uv.main)
            with open('awardVotes.json', encoding='utf-8') as f:
                return json.load(f), log
        finally:
            os.chdir(here)


got, log = update(RIGHT_ALL, WRONG_ALL)
ok('the next daily update does not bring the errors back', got == RIGHT_ALL and log.count('1 row(s) moved to') == 17 and log.count('1 row(s) left out') == 1)
got, log = update(WRONG_ALL, WRONG_ALL)
ok('a committed file with the errors is corrected too, nothing twice', got == RIGHT_ALL)
got, log = update(RIGHT_ALL, RIGHT_ALL)
ok('the sheet corrected one day: nothing changes and the log says so', got == RIGHT_ALL and sum('Vote correction' in x and 'already fixed in sheet' in x for x in log.splitlines()) == 18)

with open(os.path.join(HERE, '..', 'awardVotes.json'), encoding='utf-8') as f:
    votes = json.load(f)
keys = {(r['PLAYER'], r['AWARD'], r['YEAR'], r['RNK']) for r in votes}
ok('awardVotes.json: every moved row is under the right player', all((new, a, y, n) in keys and (old, a, y, n) not in keys for old, new, a, y, n in MOVES + TYPOS))
ok('awardVotes.json: the 12 rows of 2026 are Sixth Man, and no row says Sixth', all((p, 'Sixth Man', '2026', n) in keys for p, n in SIXTH) and not any(a == 'Sixth' for _, a, _, _ in keys))
ok('awardVotes.json: no row twice', len(keys) == len(votes))
ok('awardVotes.json: Tim Hardaway keeps his six finishes from 1991 to 1998', sorted((r['AWARD'], r['YEAR']) for r in votes if r['PLAYER'] == 'Tim Hardaway') == sorted((r['AWARD'], r['YEAR']) for r in OWN))
ok('awardVotes.json: no 1992 vote for Predrag Stojakovic', not any(p == 'Predrag Stojakovic' and y == '1992' for p, _, y, _ in keys))
with open(os.path.join(HERE, '..', 'awards.json'), encoding='utf-8') as f:
    stars = {r['PLAYER / COACH'] for r in json.load(f) if r['AWARD'] == 'All-Star' and r['YEAR'] == '1965'}
ok('awards.json: the 1965 All-Star is Lucious Jackson', LUC in stars and 'Luke Jackson' not in stars)
print('FAIL' if fail else 'OK')
sys.exit(1 if fail else 0)
