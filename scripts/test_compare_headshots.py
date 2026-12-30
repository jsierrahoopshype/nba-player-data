#!/usr/bin/env python3
"""Compare Players shows headshots in the one HoopsMatic look: nba-headshots face-fill up
to 64px and face-fill-320 above, filling a full circle on #f0f0f2, with no crop of its own
and nothing for a player without a file.

Run: python3 scripts/test_compare_headshots.py [headshots listing]
With a listing of players/headshots/face-fill (one file name per line), every photo named in
players/*.json must be in it."""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
page = open(os.path.join(ROOT, 'nba-player-comparison-tool.html'), encoding='utf-8').read()
fails = []


def check(name, cond):
    print(('PASS  ' if cond else 'FAIL  ') + name)
    if not cond:
        fails.append(name)


body = page[page.index('function playerFace('):page.index('// The players behind a side')]
check('playerFace: face-fill-320 above 64px, face-fill otherwise', "size > 64 ? HS_FILL_320 : HS_FILL" in body)
folders = set(re.findall(r"const HS_\w+ = '[^']*/headshots/([a-z0-9-]+)/'", page))
check(f'the page faces name only face-fill and face-fill-320 {sorted(folders)}', folders == {'face-fill', 'face-fill-320'})
check('no file: an empty space, no other folder tried and no initials', "this.parentNode.classList.add('none');this.remove()" in page
      and '.ph.none, .f.none, .fm.none { background: none; box-shadow: none !important; }' in page and 'initials(' not in body)
css = re.search(r'\.ph, \.f, \.fm \{([^}]*)\}', page).group(1)
check('a full circle on #f0f0f2', 'border-radius: 50%' in css and '#f0f0f2' in css)
img = re.search(r'\.ph > img, \.f > img, \.fm > img \{([^}]*)\}', page).group(1)
check('no crop, zoom or offset of its own', not re.search(r'object-position|scale|translate', img))
if len(sys.argv) > 1:
    have = set(re.sub(r'\.webp$', '', os.path.basename(x)) for x in open(sys.argv[1]).read().split())
    named = {l['hs'] for f in glob.glob(os.path.join(ROOT, 'players', '*.json'))
             for d in [json.load(open(f, encoding='utf-8'))] if isinstance(d, dict)
             for l in (d.get('links') or {}).values() if l.get('hs')}
    check(f'all {len(named)} named photos exist {sorted(named - have)[:5]}', len(named) > 1000 and not named - have)
sys.exit(1 if fails else 0)
