#!/usr/bin/env python3
"""Checks where build_season_stats.py takes the current season from (no network).
Runs the whole script on a small made-up season, in a temporary folder.
python scripts/test_season_source.py"""
import contextlib
import copy
import io
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_season_stats as bs  # noqa: E402
import name_guard  # noqa: E402

fail = 0


def check(label, ok, detail=''):
    global fail
    print(('ok    ' if ok else 'FAIL  ') + label + ('' if ok else f'\n{detail}'))
    fail += not ok


# ── A season of three nights: AAA @ BBB, BBB @ AAA, AAA @ BBB ──
G1, G2, G3, SOON = '0022600001', '0022600002', '0022600003', '0022600004'
DATES = {G1: '2026-12-24', G2: '2026-12-25', G3: '2026-12-26', SOON: '2099-01-01'}
HOME = {G1: 'BBB', G2: 'AAA', G3: 'BBB', SOON: 'AAA'}
NAMES = {**{i: f'Player {chr(64 + i)}' for i in range(1, 11)}, 3: 'Bobby Portis Jr.'}   # 1-5 AAA, 6-10 BBB
BDL_NAMES = {**NAMES, 3: 'Bobby Portis'}
HEADER = ('CODE,RG CODE,NB CODE,PLAYER,YEAR,TEAM,GP,MIN,PTS,FGM,FGA,FG%,3P,3PA,3P%,FTM,FTA,FT%,ORB,DRB,REB,AST,STL,'
          'BLK,TOV,PF,AGE (Feb 1),PTS / G,REB / G,AST / G,TOV / G,STL / G,BLK / G,FG%,3P%,FT%,RAT')
OLD = 'Old Star AAA 2026,,Old Star,Old Star,2026,AAA,82' + ',1' * 30
FROZEN = bs.CRLF.join([HEADER, OLD, ',' * 36])


def team_of(pid):
    return 'AAA' if pid <= 5 else 'BBB'


def away(gid):
    return 'AAA' if HOME[gid] == 'BBB' else 'BBB'


def schedule(final):
    return {'leagueSchedule': {'seasonYear': '2026-27', 'gameDates': [{'games': [{
        'gameId': g, 'gameStatus': 3 if g in final else 1, 'gameDateTimeUTC': DATES[g] + 'T23:00:00Z',
        'gameDateEst': DATES[g] + 'T00:00:00Z', 'postponedStatus': 'N',
        'homeTeam': {'teamTricode': HOME[g]}, 'awayTeam': {'teamTricode': away(g)}} for g in DATES]}]}}


def nba_box(gid):
    def team(code):
        return {'teamTricode': code, 'score': 10, 'players': [
            {'personId': i, 'name': n, 'played': '1', 'statistics': {
                'minutes': 'PT20M30.00S', **{src: 2 for _, src in bs.STATS}}}
            for i, n in NAMES.items() if team_of(i) == code]}
    return {'game': {'homeTeam': team(HOME[gid]), 'awayTeam': team(away(gid))}}


LINE = {**{k: 2 for k in bs.EXPORT_STATS}, 'fgm': 1, 'tpm': 0, 'ftm': 0, 'oreb': 0, 'ast': 3}


def export(gids):
    """The export's three files; BDL has 3 assists where NBA.com has 2, so the source shows."""
    games = [{'gameId': g, 'date': DATES[g], 'home': HOME[g], 'away': away(g), 'homeScore': 10, 'awayScore': 10}
             for g in gids]
    lines = [{'gameId': g, 'team': team_of(i), 'personId': i, 'name': n, 'min': 21,
              **LINE} for g in gids for i, n in BDL_NAMES.items()]
    base = bs.EXPORT_BASE + 'data/2027/'
    manifest = {'seasons': {'2027': {'boxscores': base + 'b', 'games_file': base + 'g', 'games': len(games),
                                     'player_lines': len(lines), 'left_out': {'players_without_nba_id': 0}}}}
    return {'manifest': manifest, 'g': games, 'b': lines}


def run(final, exp, setting=None, boxes=None, edit=None):
    """One run of the script in the current folder. exp None = export missing. Returns
    (rows of the season file by NB CODE, printed text, exit code, addresses asked for)."""
    asked = []

    def get(url, tries=3):
        asked.append(url)
        if url == bs.SCHEDULE_URL:
            return json.dumps(schedule(final)).encode()
        if url == bs.HM_CODES_URL:
            return ('NBA Name,HH Name\n' + ''.join(f'Someone {i},Somebody {i}\n' for i in range(120))).encode()
        if url.startswith(bs.EXPORT_BASE) and exp is not None:
            if url == bs.EXPORT_URL:
                return json.dumps(exp['manifest']).encode()
            part = exp[url[-1]]
            return part if isinstance(part, bytes) else ''.join(json.dumps(r) + '\n' for r in part).encode()
        if 'boxscore_' in url:
            gid = url[-15:-5]
            if boxes is None or gid in boxes:
                box = nba_box(gid)
                if edit:
                    edit(box)
                return json.dumps(box).encode()
        raise RuntimeError(f'{url}: 404')

    bs.get = get
    os.environ.pop('SEASON_STATS_SOURCE', None)
    if setting is not None:
        os.environ['SEASON_STATS_SOURCE'] = setting
    out, code = io.StringIO(), 0
    with contextlib.redirect_stdout(out):
        try:
            bs.main()
        except SystemExit as e:
            code = e.code
    rows = {r[2]: r for r in bs.csv.reader(bs.lines_of(bs.read('data/stats/rs-season-2027.csv')))}
    return rows, out.getvalue(), code, asked


@contextlib.contextmanager
def folder():
    with tempfile.TemporaryDirectory() as d:
        back = os.getcwd()
        os.chdir(d)
        try:
            os.makedirs('data/stats')
            for p in (bs.RS_FROZEN, bs.PO_FROZEN, bs.RS_OUT, bs.PO_OUT):
                bs.write(p, FROZEN)
            bs.write('bio.json', json.dumps([{'PLAYER': n, 'BIRTHDAY': '1/1/2000'} for n in NAMES.values()]
                                            + [{'PLAYER': str(i)} for i in range(1000)]))
            yield
        finally:
            os.chdir(back)


def files():
    return {f: bs.read(f'data/stats/{f}') for f in os.listdir('data/stats')}


def from_bdl(rows):
    return bool(rows) and all(int(r[21]) == 3 * int(r[6]) for r in rows.values())


def from_nba(rows):
    return bool(rows) and all(int(r[21]) == 2 * int(r[6]) for r in rows.values())


def games_played(rows):
    return {r[6] for r in rows.values()}


name_guard.run = lambda check_: {}   # the name check has its own tests and reads the real repo
three = export([G1, G2, G3])

with folder():
    rows, out, code, asked = run([G1, G2, G3], three)
    check('export up to date: used', code == 0 and from_bdl(rows) and games_played(rows) == {'3'}
          and "Source: Ball Don't Lie" in out, out)
    check("players matched by id: NBA.com's and our spelling, never BDL's",
          'Bobby Portis Jr.' in rows and rows['Bobby Portis Jr.'][3] == 'Bobby Portis Jr' and 'Bobby Portis' not in rows, rows)
    check('ten players, whole minutes', len(rows) == 10 and {r[7] for r in rows.values()} == {'63'}, rows)
    check('past seasons byte for byte', bs.read(bs.RS_OUT).startswith(HEADER + bs.CRLF + OLD + bs.CRLF)
          and bs.read(bs.RS_OUT).endswith(bs.CRLF + ',' * 36) and bs.read(bs.PO_OUT) == FROZEN)
    before = files()
    rows, out, code, asked = run([G1, G2, G3], three)
    check('a night with no games: same files, no box scores asked for', code == 0 and files() == before
          and not any('boxscore_' in u for u in asked), out)

    rows, out, code, _ = run([G1, G2, G3], three, setting='nba')
    check('going back to NBA.com: export not asked for', code == 0 and from_nba(rows) and 'SEASON_STATS_SOURCE' in out
          and not any(u.startswith(bs.EXPORT_BASE) for u in _), out)
    rows, out, code, _ = run([G1, G2, G3], three, setting='')
    check('setting empty (variable not set in GitHub): BDL', code == 0 and from_bdl(rows), out)
    before = files()
    _, out, code, _ = run([G1, G2, G3], three, setting='espn')
    check('unknown setting: stops, nothing written', code == 1 and files() == before, out)

with folder():
    rows, out, code, _ = run([G1, G2, G3], None)
    check('export missing: NBA.com', code == 0 and from_nba(rows) and 'missing or broken' in out, out)
with folder():
    rows, out, code, _ = run([G1, G2, G3], export([G1, G2]))
    check('export a day old: NBA.com, and says which game', code == 0 and from_nba(rows) and games_played(rows) == {'3'}
          and 'AAA @ BBB 2026-12-26' in out, out)
with folder():
    rows, out, code, _ = run([G1, G2], three)
    check('late game NBA.com has not posted yet: the export has it', code == 0 and from_bdl(rows)
          and games_played(rows) == {'3'}, out)
    before = files()
    _, out, code, _ = run([G1, G2], None)
    check('then falling back to NBA.com without it: games would go down, stops', code == 1 and files() == before
          and 'games played would go down' in out, out)
with folder():
    rows, out, code, _ = run([G1, G2], export([G1, G2]))
    check('a game over by now in neither source: warned', code == 0 and 'Not in the stats yet' in out
          and 'AAA @ BBB 2026-12-26' in out and '2099' not in out, out)


def broken(change):
    e = copy.deepcopy(three)
    change(e)
    return e


def cut(e):
    e['b'] = ''.join(json.dumps(r) + '\n' for r in e['b']).encode()[:-40]


for label, change in {
    'cut off': cut,
    'a line missing': lambda e: e['b'].pop(),
    'a web page instead of data': lambda e: e.update(b=b'<html>Not found</html>'),
    'a negative stat': lambda e: e['b'][0].update(ast=-1),
    'a stat as text': lambda e: e['b'][0].update(ast='3'),
    'a stat missing': lambda e: e['b'][0].pop('ast'),
    'more made than attempted': lambda e: e['b'][0].update(ftm=3),
    'rebounds that do not add up': lambda e: e['b'][0].update(reb=9),
    '500 minutes in a game': lambda e: e['b'][0].update(min=500),
    'the same line twice': lambda e: e['b'].__setitem__(1, e['b'][0]),
    'points that do not add up': lambda e: e['b'][0].update(pts=9),
    'a team NBA.com does not have there': lambda e: e['g'][0].update(home='CCC'),
    'a game that is not on the schedule': lambda e: e['g'][0].update(gameId='0022609999'),
    'files on another site': lambda e: e['manifest']['seasons']['2027'].update(boxscores='https://example.com/b'),
    'lines it says it left out': lambda e: e['manifest']['seasons']['2027']['left_out'].update(players_without_nba_id=1),
    'no current season': lambda e: e['manifest'].update(seasons={'2026': {}}),
    'an empty manifest': lambda e: e.update(manifest=[]),
}.items():
    with folder():
        rows, out, code, _ = run([G1, G2, G3], broken(change))
        check(f'broken file, {label}: NBA.com', code == 0 and from_nba(rows) and 'Source: NBA.com' in out, out)

# ── Players with no match ──
with folder():
    rows, out, code, asked = run([G1, G2, G3], three, boxes=[G3])
    check('new players: names from the box score of their latest game only', code == 0 and from_bdl(rows)
          and sum('boxscore_' in u for u in asked) == 1, out)
    rows, out, code, asked = run([G1, G2, G3], three, boxes=[])
    check('names already known: no box score needed', code == 0 and from_bdl(rows), out)
    bs.write(bs.IDS_OUT, 'not json')
    rows, out, code, asked = run([G1, G2, G3], three)
    check('player-ids.json unreadable: filled again', code == 0 and from_bdl(rows) and len(bs.load_ids()) == 10, out)
with folder():
    stranger = copy.deepcopy(three)
    for r in stranger['b']:
        if r['personId'] == 10:
            r['personId'] = 999
    rows, out, code, _ = run([G1, G2, G3], stranger)
    check('a player id NBA.com does not have: NBA.com, and says who', code == 0 and from_nba(rows) and '999' in out
          and len(rows) == 10 and 999 not in bs.load_ids(), out)
with folder():
    before = files()
    _, out, code, _ = run([G1, G2, G3], None, boxes=[G1, G2])
    check('both sources down: stops, nothing written', code == 1 and files() == before, out)

print('all passed' if not fail else f'{fail} failed')
sys.exit(bool(fail))
