#!/usr/bin/env python3
"""
Fetches the awards tab from Google Sheets and regenerates awards.json.
Source: the light HoopsMatic spreadsheet (1Wxqb2qD...), Awards tab, gid 0. It was
the All-Time Database's Awards tab (gid 1456513900) until Oct 2026, when that
spreadsheet got too big to export.
The sheet is the source of truth — awards.json is fully regenerated each run.
"""

import csv
import json
import os
from io import StringIO
import requests

import career_check  # lists rows outside a player's career, changes nothing
import sheet_guard  # fail clearly and keep the committed file (scripts/sheet_guard.py)
from name_corrections import apply_name_corrections  # data-corrections/name-corrections.json

SHEET_ID = '1Wxqb2qD848ZEb0jVpVkJfN4-XzKy5qhOmdWMeFTe1ow'
GID = '0'  # Awards
OUTPUT_PATH = 'awards.json'
REQUIRED_HEADERS = ('PLAYER / COACH', 'AWARD', 'YEAR', 'TEAM')


def fetch_google_sheet_csv(sheet_id, gid):
    url = f'https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=csv&gid={gid}'
    response = requests.get(url, timeout=sheet_guard.READ_TIMEOUT, headers={'User-Agent': 'Mozilla/5.0'})
    response.raise_for_status()
    response.encoding = 'utf-8'
    return response.text


def find_header_row(rows):
    for i, row in enumerate(rows):
        upper = [str(c).strip().upper() for c in row]
        if 'PLAYER / COACH' in upper and 'AWARD' in upper:
            return i
    return 0


def parse_sheet_records(csv_text):
    rows = list(csv.reader(StringIO(csv_text)))
    if not rows:
        return []
    header_idx = find_header_row(rows)
    headers = [str(h).strip() for h in rows[header_idx]]
    headers_upper = [h.upper() for h in headers]

    # Find column indices by name
    idx = {}
    for req in REQUIRED_HEADERS:
        try:
            idx[req] = headers_upper.index(req.upper())
        except ValueError:
            raise RuntimeError(f"Could not find column '{req}' in headers: {headers}")

    def cell(row, i):
        return row[i].strip() if i < len(row) else ''

    records = []
    for row in rows[header_idx + 1:]:
        player = cell(row, idx['PLAYER / COACH'])
        award = cell(row, idx['AWARD'])
        if not player or not award:
            continue
        records.append({
            'PLAYER / COACH': player,
            'AWARD': award,
            'YEAR': cell(row, idx['YEAR']),
            'TEAM': cell(row, idx['TEAM']),
        })
    return records


CHAMPIONS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'champions.json')
YEAR_FIXES_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'award-year-corrections.json')
CORRECTIONS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data-corrections', 'awards-corrections.json')


def fix_award_years(records):
    """Correct the YEAR of the rows listed in data/award-year-corrections.json
    (same player, award and wrong year). The sheet has some years a decade off
    (Wilt Chamberlain's 1960 All-Star MVP was listed as 1950). If the sheet
    already has the right year as well, the wrong row is dropped instead.
    Changes `records` in place; returns (rows changed, rows dropped)."""
    with open(YEAR_FIXES_PATH, encoding='utf-8') as f:
        fixes = {(c['player'], c['award'], c['wrong_year']): c['year']
                 for c in json.load(f)['corrections']}
    have = {(r['PLAYER / COACH'], r['AWARD'], r['YEAR']) for r in records}
    changed = dropped = 0
    kept = []
    for r in records:
        year = fixes.get((r['PLAYER / COACH'], r['AWARD'], r['YEAR']))
        if year and (r['PLAYER / COACH'], r['AWARD'], year) in have:
            dropped += 1
            continue
        if year:
            r['YEAR'] = year
            changed += 1
        kept.append(r)
    records[:] = kept
    return changed, dropped


def fix_title_teams(records):
    """Set every 'NBA Champion' row's TEAM to that season's champion
    (data/champions.json). The sheet's TEAM for title rows is unreliable: it
    often names another team the player was on (Gary Payton II's 2022 title
    was listed under Boston). A season missing from the table is left as is.
    Returns the number of rows changed."""
    with open(CHAMPIONS_PATH, encoding='utf-8') as f:
        champs = json.load(f)['champions']
    changed = 0
    for r in records:
        team = champs.get(r['YEAR']) if r['AWARD'] == 'NBA Champion' else None
        if team and r['TEAM'] != team:
            r['TEAM'] = team
            changed += 1
    return changed


def _matches(r, c):
    """Does row r match correction c? '*' in award, year or team matches anything."""
    return (r['PLAYER / COACH'] == c['player']
            and c['award'] in ('*', r['AWARD'])
            and c['year'] in ('*', r['YEAR'])
            and c['team'] in ('*', r['TEAM']))


def apply_awards_corrections(records, path=CORRECTIONS_PATH):
    """Apply data-corrections/awards-corrections.json to the fetched rows (after the sheet is
    fetched and the year/team fixes ran, so rows are matched on their corrected values).
    remove: drop the matching row. rename: set PLAYER / COACH to new_player on every matching row.
    add: append the row (player, award, year, team) the sheet is missing.
    A remove or rename with no matching row, or an add whose row is already there, is already fixed
    in the sheet: logged and skipped.
    Changes `records` in place; returns the number of corrections applied."""
    with open(path, encoding='utf-8') as f:
        corrections = json.load(f)['corrections']
    applied = 0
    for c in corrections:
        label = f"{c['action']} {c['player']} / {c['award']} / {c['year']} / {c['team']}"
        hits = [r for r in records if _matches(r, c)]
        if c['action'] == 'add':
            if hits:
                print(f"  Correction {label}: already fixed in sheet, skipped")
                continue
            records.append({'PLAYER / COACH': c['player'], 'AWARD': c['award'], 'YEAR': c['year'], 'TEAM': c['team']})
            print(f"  Correction {label}: added 1 row")
            applied += 1
            continue
        if not hits:
            print(f"  Correction {label}: already fixed in sheet, skipped")
            continue
        if c['action'] == 'remove':
            records[:] = [r for r in records if not _matches(r, c)]
            print(f"  Correction {label}: removed {len(hits)} row(s)")
        elif c['action'] == 'rename':
            for r in hits:
                r['PLAYER / COACH'] = c['new_player']
            print(f"  Correction {label}: renamed {len(hits)} row(s) to {c['new_player']}")
        else:
            raise RuntimeError(f"Unknown correction action {c['action']!r} in {path}")
        applied += 1
    return applied


def main():
    print(f"Fetching awards from Google Sheet {SHEET_ID} (gid={GID})...")
    csv_text = sheet_guard.fetch_checked('Awards tab', 'awards.json', fetch_google_sheet_csv, SHEET_ID, GID)
    print(f"Fetched {len(csv_text)} bytes")

    records = parse_sheet_records(csv_text)
    print(f"Parsed {len(records)} records")
    print("Award years corrected / duplicate wrong-year rows dropped: %d / %d" % fix_award_years(records))
    print(f"Title rows given their season's champion: {fix_title_teams(records)}")
    print("Applying data-corrections/awards-corrections.json:")
    print(f"Corrections applied: {apply_awards_corrections(records)}")
    apply_name_corrections(records, OUTPUT_PATH)

    if not records:
        raise RuntimeError("No records parsed; refusing to overwrite awards.json")

    with open(OUTPUT_PATH, 'w', encoding='utf-8') as f:
        json.dump(records, f, ensure_ascii=False)

    print(f"Successfully wrote {OUTPUT_PATH} with {len(records)} records")
    print(f"Sample: {records[0]}")
    career_check.report(records, 'PLAYER / COACH', OUTPUT_PATH)


if __name__ == '__main__':
    main()
