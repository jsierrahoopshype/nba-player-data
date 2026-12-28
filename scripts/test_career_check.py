#!/usr/bin/env python3
"""Checks career_check.py (no network). python scripts/test_career_check.py"""
import contextlib
import copy
import io
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import career_check as cc  # noqa: E402

fail = 0


def ok(what, good):
    global fail
    print(('ok   ' if good else 'FAIL ') + what)
    fail += not good


def st(p, y, gp='50'):
    return {'PLAYER': p, 'YEAR': y, 'GP': gp}


YEARS = cc.careers([st('Father', '1990'), st('Father', '2003'), st('Father', '2010', '0'), st('Aba Star', '1977'), st('Rookie', '2020')], [st('Rookie', '2021')])
ok('a career runs from the first to the last season played, playoffs included', YEARS == {'Father': (1990, 2003), 'Aba Star': (1977, 1977), 'Rookie': (2020, 2021)})


def v(p, a, y):
    return {'PLAYER': p, 'AWARD': a, 'YEAR': y, 'RNK': '1'}


def found(*rows):
    a, b = cc.find(list(rows), 'PLAYER', YEARS)
    return [r['YEAR'] for r, _, _ in a], [r['PLAYER'] for r in b]


ok('before and after the career are listed', found(v('Father', 'ROY', '1989'), v('Father', 'ROY', '2014')) == (['1989', '2014'], []))
ok('the first and last season and a year in between are not', found(v('Father', 'MVP', '1990'), v('Father', 'MVP', '1996'), v('Father', 'MVP', '2003')) == ([], []))
ok('honors normal outside a career are left out', found(*[v('Father', a, '2020') for a in (
    'Hall of Fame', 'NBA Top-75', 'NBA Top-50', 'HoopsHype Top-78', 'Olympic Gold', 'Olympic MVP', 'FIBA Olympics All-Star Five', 'World Cup Silver', 'World Cup MVP',
    'Lifetime Achievement Award', 'Coach of the Year', 'Coach of the Month', 'NBA Champion Coach')]) == ([], []))
ok('an award of the same year is not', found(v('Father', 'NBA Champion', '2020')) == (['2020'], []))
ok('the 1975 ABA MVP votes are left out', found(v('Aba Star', 'MVP', '1975')) == ([], []))
ok('only those: another award, year or player is listed', found(v('Aba Star', 'MVP', '1974'), v('Aba Star', 'ROY', '1975'), v('Rookie', 'DPOY', '1975')) == (['1974', '1975', '1975'], []))
ok('a name without NBA seasons is listed apart', found(v('Fathre', 'MVP', '1996')) == ([], ['Fathre']))


def said(rows, key='PLAYER'):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        cc.report(rows, key, 'x.json')
    return out.getvalue()


rows = [v('Tim Hardaway', 'ROY', '2014')]
before = copy.deepcopy(rows)
ok('report() lists the row and changes nothing', 'Tim Hardaway / ROY / 2014 (played 1990 to 2003)' in said(rows) and rows == before)
ok('report() never stops an update', 'could not run' in said([None]))
root, cc.ROOT = cc.ROOT, '/nowhere'
ok('report() without the stats files says so and goes on', 'could not run' in said(rows))
cc.ROOT = root
print('FAIL' if fail else 'OK')
sys.exit(1 if fail else 0)
