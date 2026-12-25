#!/usr/bin/env python3
"""Checks scripts/name_guard.py and its place in the nightly jobs (no network).
python scripts/test_name_guard.py"""
import contextlib
import copy
import importlib.util
import io
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.chdir(os.path.join(HERE, '..'))
import build_season_stats as bs  # noqa: E402
import name_corrections as nc  # noqa: E402
import name_guard as ng  # noqa: E402

fail = 0


def check(label, ok, detail=''):
    global fail
    print(('ok    ' if ok else 'FAIL  ') + label + ('' if ok else f'  {detail}'))
    fail += not ok


def run(fn, *args):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        result = fn(*args)
    return result, out.getvalue()


KEY, JW, JAY = 'Tyreke Key', 'Jalen Williams', 'Jaylin Williams'
check('Key/Kay are close, Jalen/Jaylin too (so proof is what separates them)', ng.close(KEY, 'Tyreke Kay') and ng.close(JW, JAY))
check('different birth years are never close', not ng.close('Charles Jones (1957)', 'Charles Jones (1962)'))
check('an accent is not a typo', not ng.close('Karim Lopez', 'Karim López'))

# ── Season stats ──
k, w = run(ng.check_season, [('Karim López', 'Karim Lopez', 'OKC')], [], {'Karim López'}, set())
check("our spelling without NBA.com's accents: untouched, no warning", k == {} and not w, (k, w))
k, w = run(ng.check_season, [(KEY, 'Tyreke Kay', 'TOR')], [], {KEY}, set())
check('first game, sheet typo: NBA name already in our files is kept', k == {KEY: KEY} and '::warning::' in w, (k, w))
k, w = run(ng.check_season, [('T. Key', 'Tyreke Kay', 'LAL')], [('T. Key', KEY, 'TOR')], set(), set())
check('typo later in the season, even after a trade: kept', k == {'T. Key': KEY} and '::warning::' in w, (k, w))
k, _ = run(ng.check_season, [(KEY, KEY, 'TOR')], [(KEY, 'Tyreke Kay', 'TOR')], set(), set())
check('sheet fixed to the NBA spelling: accepted', k == {}, k)
both = [(JW, JW, 'OKC'), (JAY, JAY, 'OKC')]
for label, now, prev in (('both playing', both, both), ('Jaylin debuts next to Jalen', both, both[:1]),
                         ('Jalen debuts next to Jaylin', both, both[1:]),
                         ('Jaylin replaces Jalen overnight', both[1:], both[:1]),
                         ('Jalen replaces Jaylin overnight', both[:1], both[1:])):
    k, _ = run(ng.check_season, now, prev, {JW, JAY}, set())
    check(f'Jalen/Jaylin Williams, {label}: never merged', k == {}, k)
k, w = run(ng.check_season, [('X Y', 'Jaylan Williams', 'OKC')], both, {JW, JAY}, set())
check('close name without proof: warning only', k == {} and 'Left as' in w, (k, w))

# ── The build step itself: the Dec 25 case, with Key/Kay taken out of the list ──
real = nc.load()
nc.load = lambda path=nc.PATH: [r for r in real if r['old_name'] != 'Tyreke Kay'] if path == nc.PATH else []
old_read, bs.read = bs.read, lambda p: ''
hm = {KEY: 'Tyreke Kay', JW: JW}
people = [{'NBA_NAME': n, 'TEAM': t} for n, t in ((KEY, 'TOR'), (JW, 'OKC'), (JAY, 'OKC'))]
old_known = ng.known_players
ng.known_players = lambda: old_known() - {'Tyreke Kay'}
(ren, w) = run(bs.keep_names, people, 2027, hm)
check('build step keeps Tyreke Key, and only him', ren == [{'old_name': 'Tyreke Kay', 'new_name': KEY}]
      and [bs.hh_name(p['NBA_NAME'], hm) for p in people] == [KEY, JW, JAY], (ren, w))
nc.load, bs.read, ng.known_players = lambda path=nc.PATH: real if path == nc.PATH else [], old_read, old_known
check('the corrections list reaches the season rows', bs.hh_name(KEY, {KEY: 'Tyreke Kay'}) == KEY)

# a spelling kept by the build step reaches the later steps
old_kept, nc.load_kept = nc.load_kept, lambda path=None: [{'old_name': 'Jon Tpyo', 'new_name': 'Jon Typo'}]
rows = [{'PLAYER': 'Jon Tpyo'}]
run(nc.apply_name_corrections, rows, 'test')
check('kept-names.json is applied by the later steps', rows == [{'PLAYER': 'Jon Typo'}], rows)
nc.load_kept = old_kept


# ── Salaries ──
def sal(*rows):
    return [{'TEAM': t, 'YEAR': '2027', 'PLAYER': p, 'SALARY': s} for p, t, s in rows]


def salaries(old, new, known=()):
    new = copy.deepcopy(new)
    _, w = run(ng.check_salaries, old, new, set(known))
    return [r['PLAYER'] for r in new], w


n, w = salaries(sal((KEY, 'Toronto', '$5')), sal(('Tyreke Kay', 'Toronto', '$5')))
check('salary typo, same team and own salary: kept', n == [KEY] and 'Kept' in w, (n, w))
n, w = salaries(sal((KEY, 'Toronto', '$5'), ('B', 'Miami', '$5')), sal(('Tyreke Kay', 'Toronto', '$5'), ('B', 'Miami', '$5')))
check('salary shared with others: warning only', n == ['Tyreke Kay', 'B'] and 'Left as' in w, (n, w))
n, w = salaries(sal((JW, 'Oklahoma City', '$5')), sal((JAY, 'Oklahoma City', '$5')), {JW, JAY})
check('Jaylin replaces Jalen at the same salary: never merged', n == [JAY], n)
n, w = salaries(sal((JW, 'Oklahoma City', '$5')), sal((JW, 'Oklahoma City', '$5'), (JAY, 'Oklahoma City', '$2')))
check('Jaylin added next to Jalen: never merged', n == [JW, JAY], n)


# ── Bio ──
def bio(old, new, known=()):
    new = [{'PLAYER': p, 'BIRTHDAY': b, 'HEIGHT': '6-1'} for p, b in new]
    _, w = run(ng.check_bio, [{'PLAYER': p, 'BIRTHDAY': b, 'HEIGHT': '6-1'} for p, b in old], new, set(known), {KEY, JW, JAY})
    return [r['PLAYER'] for r in new], w


n, w = bio([(KEY, '10/29/1998')], [('Tyreke Kay', '10/29/1998')])
check('bio typo, everything else identical: kept', n == [KEY] and 'Kept' in w, (n, w))
n, w = bio([(JW, '4/14/2001')], [(JAY, '6/29/2002')])
check('bio, Jaylin instead of Jalen: never merged', n == [JAY] and 'Left as' in w, (n, w))

# ── The committed files ──
known = ng.known_players()
check('Jalen and Jaylin Williams are both known players', {JW, JAY} <= known)
stats = json.load(open('rsStats.json', encoding='utf-8'))
sals = json.load(open('salaries.json', encoding='utf-8'))
for who in (JW, JAY):
    check(f'{who} has his own stats and salary', any(r['PLAYER'] == who and r['YEAR'] == '2027' for r in stats)
          and any(r['PLAYER'] == who and r['YEAR'] == '2027' for r in sals))
season = [r for r in stats if r['YEAR'] == '2027']
k, w = run(ng.check_season, [(r['PLAYER'], r['PLAYER'], r['TEAM']) for r in season], [], ng.season_names(2027), known)
check("this season's real names: nothing kept, nothing warned", not k and not w, (k, w))
with open('players/tyreke_key.json', encoding='utf-8') as f:
    him = json.load(f)
check('players/tyreke_key.json has stats, bio and salary', {'rsStats', 'bio', 'salaries'} <= set(him), list(him))
check('players/tyreke_kay.json is gone', not os.path.exists('players/tyreke_kay.json'))
for p in ('rsStats.json', 'bio.json', 'salaries.json', 'players/index.json', 'data/stats/rs-stats.csv',
          'data/stats/rs-season-2027.csv', 'nba-current-season-data.json'):
    check(f'no "Tyreke Kay" in {p}', 'Tyreke Kay' not in open(p, encoding='utf-8').read())

# the update scripts that use the check must at least import
for s in ('update-bio', 'update-salaries', 'fetch_nba_data'):
    spec = importlib.util.spec_from_file_location(s.replace('-', '_'), os.path.join(HERE, s + '.py'))
    spec.loader.exec_module(importlib.util.module_from_spec(spec))
print('FAIL' if fail else 'OK')
sys.exit(1 if fail else 0)
