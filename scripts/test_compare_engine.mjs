// The comparison engine and the game-by-game layer of hoopsmatic.com/compare, on made-up players and on the repo's own data.
// Run from the repo root:  node scripts/test_compare_engine.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), file = (f) => readFileSync(join(root, f), 'utf8'), json = (f) => JSON.parse(file(f));
const src = file('compare/engine.js') + '\n' + file('compare/games.js'), comparisons = json('comparisons.json');
const engine = (d, season = 2027) => new Function('playerData', 'hmEsc', 'CURRENT_SEASON', src + '\nreturn { wholeSeasons, seasonCats, metricDef, makeSide, compareSides, tally, rowLeaders, overviewRows, salaryCoverage, findingText, performComparison, readLog, checkLog, countable, windowGames, addGames, compareGames, bestStretch, runningSeries, leadChanges, exactAge, dayAtAge, stints, AWARD_FIRST, VOTE_FIRST, shortNames };')({ comparisons, rsStats: [], poStats: [], awards: [], awardVotes: [], salaries: [], nba2k: [], sneakers: [], combine: [], allStar: [], bio: [], ...d }, (x) => x, season);
let n = 0; const failed = [], test = (name, f) => { try { f(); n++; console.log('PASS ', name); } catch (e) { failed.push(name); console.log('FAIL ', name, '\n     ', e.message.split('\n').slice(0, 10).join('\n      ')); } };
const season = (PLAYER, YEAR, o = {}) => ({ PLAYER, YEAR: String(YEAR), TEAM: 'AAA', GP: '80', MIN: '2400', PTS: '1600', REB: '400', AST: '400', STL: '80', BLK: '40', TOV: '200', FGM: '600', FGA: '1200', '3P': '100', '3PA': '300', FTM: '300', FTA: '400', ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) });
const row = (cats, label) => Object.values(cats).flat().find((r) => r.metric === label), vs = (d, a, b) => { const E = engine(d); return E.compareSides([E.makeSide([].concat(a), null), E.makeSide([].concat(b), null)]); };

test('a salary record with a missing season: partial, and it leads nothing', () => {
  const d = { rsStats: [season('A', 1990), season('A', 1991), season('B', 1991), season('B', 1992)], salaries: [{ PLAYER: 'A', YEAR: '1991', SALARY: '$9,000,000' }, { PLAYER: 'B', YEAR: '1991', SALARY: '$1,000,000' }, { PLAYER: 'B', YEAR: '1992', SALARY: '$2,000,000' }] }, c = vs(d, 'A', 'B');
  for (const l of ['Recorded NBA salary', 'Average recorded salary', 'Highest recorded salary', 'Lowest recorded salary']) assert.deepEqual([row(c, l).lead, row(c, l).why], [[], 'partial'], l);
  assert.match(row(c, 'Recorded NBA salary').cells[0].sub, /1 season, partial/);
  const E = engine(d); assert.deepEqual(E.salaryCoverage(E.makeSide(['A'], null)).missing, [1990]); assert.deepEqual(E.salaryCoverage(E.makeSide(['A'], new Set([1991]))).partial, false, 'a period he is complete in');
});
test('one standing reach, in feet and inches', () => {
  const m = (r, t) => ({ PLAYER: r, 'STANDING REACH': t, STANDING: '106.25', HEIGHT: '80', 'HEIGHT W/O SHOES': "6' 7.25''", 'WEIGHT (LBS)': '245', WINGSPAN: '' }), c = vs({ rsStats: [season('A', 2000), season('B', 2000)], combine: [m('A', "8' 10.25''"), m('B', "9' 0.00''")] }, 'A', 'B'), reach = c['DRAFT COMBINE'].filter((r) => /reach/i.test(r.metric));
  assert.equal(reach.length, 1); assert.deepEqual(reach[0].text, [`8' 10.25"`, `9' 0"`]); assert.deepEqual(reach[0].lead, [1]); assert.deepEqual(row(c, 'Weight').lead, [], 'heavier is not better');
});
test('hand size is length times width, not a height', () => {
  const m = (r, h) => ({ PLAYER: r, 'HAND SIZE': h }), c = vs({ rsStats: [season('A', 2014), season('B', 2014)], combine: [m('A', '66'), m('B', '92.5')] }, 'A', 'B'); assert.deepEqual(row(c, 'Hand size (length x width)').text, ['66 sq in', '92.5 sq in']); assert.deepEqual(row(c, 'Hand size (length x width)').lead, [1]);
  const all = json('combine-v3.json').map((r) => parseFloat(r['HAND SIZE'])).filter((v) => v > 0); assert.ok(all.filter((v) => v > 40 && v < 140).length > all.length * 0.98, 'every hand in the file is an area');
});
test('level, missing, zero and not given yet are four different things', () => {
  const d = { rsStats: [season('Old', 1990), season('New', 2026), season('Other', 2026)], awards: [{ 'PLAYER / COACH': 'New', AWARD: 'NBA Cup MVP', YEAR: '2026' }, { 'PLAYER / COACH': 'New', AWARD: 'All-Star', YEAR: '2026' }, { 'PLAYER / COACH': 'Old', AWARD: 'All-Star', YEAR: '1990' }] };
  let c = vs(d, 'New', 'Old'); assert.deepEqual([row(c, 'NBA Cup MVP').lead, row(c, 'NBA Cup MVP').cells[1].st], [[], 'ineligible']); assert.equal(row(c, 'All-Star selections').tie, true);
  c = vs(d, 'New', 'Other'); assert.deepEqual([row(c, 'NBA Cup MVP').lead, row(c, 'NBA Cup MVP').text[1]], [[0], '0'], 'he could have won it: a real zero');
});
test('a stat kept for part of a career never wins an average, and a partial total is a floor', () => {
  const blank = { STL: '', BLK: '', TOV: '', '3P': '', '3PA': '' }, d = (stl) => ({ rsStats: [season('A', 1973, blank), season('A', 1974, { STL: stl }), season('B', 1985, { STL: 100 })] });
  assert.equal(row(vs(d(400), 'A', 'B'), 'Steals per game').why, 'partial'); assert.deepEqual(row(vs(d(400), 'A', 'B'), 'Steals').lead, [0], 'more even without the missing year'); assert.deepEqual(row(vs(d(50), 'A', 'B'), 'Steals').lead, [], 'his real total is not known');
  assert.equal(row(vs({ rsStats: [season('A', 1965, blank), season('B', 1985)] }, 'A', 'B'), 'Steals per game').text[0], 'Not kept');
});
test('numbers that look the same get another decimal; numbers that are the same are level', () => {
  let c = vs({ rsStats: [season('A', 2000, { PTS: 1601 }), season('B', 2000, { PTS: 1603 })] }, 'A', 'B'); assert.deepEqual([row(c, 'Points per game').text, row(c, 'Points per game').lead], [['20.01', '20.04'], [1]]);
  c = vs({ rsStats: [season('A', 2000), season('B', 2001)] }, 'A', 'B'); assert.deepEqual([row(c, 'Points per game').tie, row(c, 'Points per game').text], [true, ['20.0', '20.0']]);
});
test('a season high says its season and sample; a one-game playoff run is shown but not compared; turnover highs lead nothing', () => {
  const c = vs({ rsStats: [season('A', 2000, { PTS: 2000 }), season('A', 2001, { GP: 5, PTS: 250 }), season('B', 2000)], poStats: [season('A', 2000, { GP: 1, PTS: 50, RESULT: 'First Round' }), season('B', 2000, { GP: 10, PTS: 250, RESULT: 'Finalist' })] }, 'A', 'B');
  assert.equal(row(c, 'Points per game, best season').text[0], '25.0'); assert.equal(row(c, 'Points per game, best season').cells[0].sub, '1999-00, 80 games'); const po = row(c, 'Points per game, best playoff run'); assert.deepEqual([po.cells[0].st, po.lead, po.why], ['small', [], 'sample']); assert.match(po.cells[0].sub, /1 game, under the minimum/); assert.equal(row(c, 'Turnovers per game, highest season').why, 'context');
  assert.deepEqual(row(c, 'Reached the Finals').lead, [1]);
});
test('traded in mid-season: both teams added up once, a total row not added on top', () => {
  const E = engine({ rsStats: [season('A', 2000, { TEAM: 'AAA', GP: 30, PTS: 600 }), season('A', 2000, { TEAM: 'BBB', GP: 50, PTS: 1000 }), season('B', 2000, { TEAM: 'TOT', GP: 80, PTS: 1600 }), season('B', 2000, { TEAM: 'AAA', GP: 30, PTS: 600 }), season('B', 2000, { TEAM: 'BBB', GP: 50, PTS: 1000 })] });
  for (const p of ['A', 'B']) { const s = E.makeSide([p], null); assert.equal(s.rs.length, 1); assert.deepEqual([s.rs[0].GP, s.rs[0].PTS], [80, 1600], p); }
});
test('combined players: shared titles once, percentages from makes and attempts', () => {
  const t = (p, y) => ({ 'PLAYER / COACH': p, AWARD: 'NBA Champion', YEAR: String(y), TEAM: 'AAA' }), d = { rsStats: [season('A', 2000, { FGM: 10, FGA: 20 }), season('B', 2000, { FGM: 300, FGA: 1000 }), season('C', 2000)], awards: [t('A', 2000), t('B', 2000), t('B', 2001), t('C', 1999)] }, c = vs(d, ['A', 'B'], 'C');
  assert.deepEqual(row(c, 'NBA titles').text, ['2', '1']); assert.equal(row(c, 'Field goal %').text[0], '30.4%', 'not the average of 50 and 30');
});
test('three players: joint leaders, and the split adds up', () => {
  const a = (p, k) => Array.from({ length: k }, (_, i) => ({ 'PLAYER / COACH': p, AWARD: 'All-Star', YEAR: String(2000 + i) })), E = engine({ rsStats: ['A', 'B', 'C'].map((p) => season(p, 2001)), awards: [...a('A', 2), ...a('B', 2), ...a('C', 1)] }), c = E.compareSides(['A', 'B', 'C'].map((p) => E.makeSide([p], null))); assert.deepEqual(row(c, 'All-Star selections').lead, [0, 1]);
  const t = E.tally(c, 3), rows = Object.values(c).flat(); assert.equal(rows.length, t.rows); assert.equal(rows.filter((r) => r.lead.length).length + t.level + t.out, t.rows); assert.equal(t.total.reduce((x, y) => x + y, 0), rows.reduce((x, r) => x + r.lead.length, 0)); assert.equal(t.joint, 1);
});
test('the first sentence comes from the raw numbers', () => {
  const E = engine({}); assert.equal(E.findingText({ name: 'X', g: 1000, pts: 26000 }, { name: 'Y', g: 500, pts: 15000 }), 'Y averaged 4.0 more points per game. X played 500 more games and scored 11,000 more points.');
  assert.equal(E.findingText({ name: 'X', g: 100, pts: 2000 }, { name: 'Y', g: 100, pts: 2100 }), 'Y averaged 1.0 more points per game. That came to 100 more points over the same 100 games.'); assert.match(E.findingText({ name: 'X', g: 10, pts: 200 }, { name: 'Y', g: 10, pts: 200 }), /same number/); assert.deepEqual(E.shortNames(['Jalen Williams', 'Jaylin Williams', 'Tim Hardaway Jr.']), ['Jalen Williams', 'Jaylin Williams', 'Hardaway']);
});

// ---- games ----
const game = (d, gid, pts, o = {}) => [+d.replace(/-/g, ''), gid, o.po ? 1 : 0, o.team || 'AAA', 'ZZZ', 1, 100, o.lost ? 110 : 90, 30, pts, 5, 5, 1, 1, 8, 16, 2, 1, 3, 3, 4, 1, 4, 2, 0], code = (y, i, t = 2) => String(t) + String((y - 1) % 100).padStart(2, '0') + String(i).padStart(5, '0');
const player = (name, seasons, birth = '1980-02-29') => ({ id: 1, n: name, s: name.toLowerCase(), b: birth, g: seasons.flatMap(([y, list, t]) => list.map((pts, i) => game(`${y - 1}-11-${String(i + 1).padStart(2, '0')}`, code(y, i, t), pts, { po: t === 4 }))) });
const totals = (name, y, list, o = {}) => season(name, y, { GP: list.length, PTS: list.reduce((a, b) => a + b, 0), ...o });
test('first N games: in order, each once, no playoffs, and nights he sat out are not there', () => {
  const p = player('A', [[2001, [10, 20, 30]], [2000, [1, 2]], [2000, [99], 4]]); p.g.push(p.g[0]); const E = engine({ rsStats: [totals('A', 2000, [1, 2]), totals('A', 2001, [10, 20, 30])], poStats: [totals('A', 2000, [99])] }), L = E.readLog(p), s = E.makeSide(['A'], null);
  assert.deepEqual(E.windowGames({ type: 'games', n: 4 }, L, s, false).rows.map((r) => r.PTS), [1, 2, 10, 20]); assert.match(E.windowGames({ type: 'games', n: 9 }, L, s, false).err, /has played 5 games, fewer than 9/); assert.deepEqual(E.windowGames({ type: 'games', n: 1 }, L, s, true).rows.map((r) => r.PTS), [99]);
});
test('a season missing from the box scores stops the count: a later game never becomes a debut', () => {
  const E = engine({ rsStats: [totals('A', 1999, [5, 5]), totals('A', 2000, [1, 2])] }), L = E.readLog(player('A', [[2000, [1, 2]]])), s = E.makeSide(['A'], null), w = E.windowGames({ type: 'games', n: 1 }, L, s, false);
  assert.equal(w.rows.length, 0); assert.match(w.err, /don’t add up to his 1998-99 season total/); assert.equal(E.countable(L, s, false).gap, 1999); assert.equal(E.windowGames({ type: 'last', n: 2 }, L, s, false).rows.length, 2, 'his last games are fine');
});
test('points that differ from the total are said; the season in progress may lag a few games', () => {
  let E = engine({ rsStats: [totals('A', 2000, [1, 2], { PTS: 5 })] }), L = E.readLog(player('A', [[2000, [1, 2]]])); assert.match(E.windowGames({ type: 'games', n: 2 }, L, E.makeSide(['A'], null), false).note[0], /differ slightly/);
  E = engine({ rsStats: [totals('A', 2027, [1, 2, 3])] }); L = E.readLog(player('A', [[2027, [1, 2]]])); const w = E.windowGames({ type: 'games', n: 2 }, L, E.makeSide(['A'], null), false); assert.equal(w.err, ''); assert.match(w.note[0], /box scores through Nov. 2, 2026/);
});
test('a new game moves the live count and not a fixed or dated one', () => {
  const A = (k) => engine({ rsStats: [totals('A', 2027, [1, 2, 3].slice(0, k))] }), w = (k, win, asof) => { const E = A(k); return E.windowGames(win, E.readLog(player('A', [[2027, [1, 2, 3].slice(0, k)]])), E.makeSide(['A'], null), false, asof).rows.length; };
  assert.deepEqual([w(2, { type: 'games', n: 2 }), w(3, { type: 'games', n: 2 })], [2, 2]); assert.deepEqual([w(2, { type: 'log' }, '2026-11-02'), w(3, { type: 'log' }, '2026-11-02')], [2, 2]); assert.deepEqual([w(2, { type: 'log' }), w(3, { type: 'log' })], [2, 3]);
});
test('ages to the day, with a February 29 birthday', () => {
  const E = engine({}); assert.deepEqual(E.exactAge('1980-02-29', '2001-02-28'), { y: 20, d: 365 }); assert.deepEqual(E.exactAge('1980-02-29', '2001-03-01'), { y: 21, d: 0 }); assert.deepEqual(E.exactAge('1980-02-29', '2004-02-29'), { y: 24, d: 0 }); assert.equal(E.dayAtAge('1980-02-29', 21, 10), '2001-03-11');
  const E2 = engine({ rsStats: [totals('A', 2001, [1, 2, 3])] }), L = E2.readLog(player('A', [[2001, [1, 2, 3]]], '1980-11-02')), s = E2.makeSide(['A'], null); assert.equal(E2.windowGames({ type: 'through', y: 20, d: 0 }, L, s, false).rows.length, 2, 'the birthday itself counts'); assert.equal(E2.windowGames({ type: 'atage', y: 20 }, L, s, false).rows.length, 2); assert.equal(E2.windowGames({ type: 'atage', y: 19 }, L, s, false).rows.length, 1);
});
test('two spells with one team are two stints', () => { const p = player('A', [[2001, [1, 2, 3, 4]]]); p.g.forEach((g, i) => { g[3] = ['AAA', 'BBB', 'AAA', 'AAA'][i]; }); const E = engine({ rsStats: [totals('A', 2001, [1, 2, 3, 4])] }), L = E.readLog(p); assert.deepEqual(E.stints(L).map((s) => s.code + s.no + s.n), ['AAA11', 'BBB11', 'AAA22']); assert.deepEqual(E.windowGames({ type: 'team', code: 'AAA', no: 2 }, L, E.makeSide(['A'], null), false).rows.map((r) => r.PTS), [3, 4]); });
test('honors next to a count of games: only finished seasons that fit whole', () => {
  const E = engine({ comparisons, rsStats: [season('A', 2000), season('A', 2001), season('B', 2000)], awards: [2000, 2001].map((y) => ({ 'PLAYER / COACH': 'A', AWARD: 'All-Star', YEAR: String(y), TEAM: 'AAA' })) }, 2003);
  const g = (y, i, team = 'AAA', po = false) => ({ y, gid: y * 100 + i + (po ? 50 : 0), po, team }), log = { rows: [g(2000, 1), g(2000, 2), g(2001, 1), g(2001, 2), g(2001, 3, 'AAA', true), g(2002, 1, 'AAA'), g(2002, 2, 'BBB'), g(2003, 1, 'BBB')] }, rs = log.rows.filter((r) => !r.po);
  assert.deepEqual([...E.wholeSeasons(rs.slice(0, 3), log, false)], [2000], 'half of 2001 is not a season');
  assert.deepEqual([...E.wholeSeasons(rs, log, false)], [2000, 2001, 2002], 'the season in progress never counts');
  assert.deepEqual([...E.wholeSeasons(rs.filter((r) => r.team === 'BBB'), log, false, true)], [2002], 'he finished it there'); assert.deepEqual([...E.wholeSeasons(rs.filter((r) => r.team === 'AAA'), log, false, true)], [2000, 2001]);
  const c = E.seasonCats(['A', 'B'], [new Set([2000]), new Set([2000])], false), f = c.ACCOLADES.find((x) => x.metric === 'All-Star selections'); assert.deepEqual(f.text, ['1', '0']); assert.equal(c['NBA CAREER AVERAGES'], undefined, 'the games are counted elsewhere');
  assert.deepEqual(E.seasonCats(['A', 'B'], [new Set(), new Set([2000])], false), {});
});
test('best years in a row: no gap year, half the season at least, added up by games', () => {
  const lg = { 2000: [0, 0, 0, 82], 2001: [0, 0, 0, 82], 2002: [0, 0, 0, 82], 2003: [0, 0, 0, 82], 2005: [0, 0, 0, 82], 2006: [0, 0, 0, 82], 2007: [0, 0, 0, 82] }, E = engine({ rsStats: [season('A', 2000, { PTS: 800 }), season('A', 2001, { PTS: 1600 }), season('A', 2002, { PTS: 1600 }), season('A', 2003, { GP: 20, PTS: 900 }), season('A', 2005, { PTS: 2400 }), season('A', 2006, { PTS: 2400 })] }), b = E.bestStretch(E.makeSide(['A'], null), 3, 'PTS', lg);
  assert.deepEqual(b.years, [2000, 2001, 2002]); assert.equal(b.v.toFixed(3), (4000 / 240).toFixed(3)); assert.equal(E.bestStretch(E.makeSide(['A'], null), 5, 'PTS', lg), null);
});
test('the chart stops where a stat was not kept, and counts lead changes', () => { const E = engine({}); assert.deepEqual(E.runningSeries([{ y: 1973, STL: null }], 'STL', 'game'), []); assert.deepEqual(E.leadChanges([[1, 5], [2, 6], [3, 12]], [[1, 3], [2, 8], [3, 9]]), [{ n: 2, to: 1 }, { n: 3, to: 0 }]); });

// ---- the repo's own data ----
test('first years of awards and votes are the ones in the data', () => {
  const E = engine({}), first = (rows, k) => { const m = {}; rows.forEach((r) => { const y = +r.YEAR; if (y) m[r[k]] = Math.min(m[r[k]] || 9999, y); }); return m; }, a = first(json('awards.json'), 'AWARD'), v = first(json('awardVotes.json'), 'AWARD');
  for (const k of Object.keys(E.AWARD_FIRST)) if (k in a) assert.equal(E.AWARD_FIRST[k], a[k], k); for (const k of Object.keys(E.VOTE_FIRST)) assert.equal(E.VOTE_FIRST[k], v[k], k);
});
test('every row of comparisons.json is known, once', () => { const E = engine({}); let sec; const ids = new Set(), off = []; comparisons.forEach((c) => { const m = c['Comparison points'], s = c['Wheres the data?']; if (!s) { sec = m; return; } const d = E.metricDef(sec, m, c['Who wins?'], s); if (!d) { off.push(m); return; } assert.ok(!ids.has(d.id), d.id); ids.add(d.id); }); assert.deepEqual(off, ['Standing reach (inches)', 'MVP', 'DPOY', 'ROY', 'Sixth Man', 'MIP']); });
test('James and Jordan: the rows, whatever today’s numbers are', () => {
  const d = {}; for (const [k, f] of [['rsStats', 'rsStats'], ['poStats', 'poStats'], ['awards', 'awards'], ['awardVotes', 'awardVotes'], ['salaries', 'salaries'], ['nba2k', 'nba2k'], ['combine', 'combine-v3'], ['allStar', 'allStar'], ['sneakers', 'sneakers']]) d[k] = json(f + '.json').filter((r) => ['LeBron James', 'Michael Jordan'].includes(r.PLAYER || r['PLAYER / COACH'] || r.NAME || r['Full Name']));
  const E = engine(d), S = ['LeBron James', 'Michael Jordan'].map((x) => E.makeSide([x], null)), c = E.compareSides(S); const cov = E.salaryCoverage(S[1]);
  assert.deepEqual([cov.seasons.length, cov.years[0], cov.seasons.reduce((a, s) => a + s.n, 0), cov.missing], [10, 1991, 86760000, [1985, 1986, 1987, 1988, 1989, 1990]]); assert.ok(c.SALARIES.every((r) => !r.lead.length)); assert.ok(c['NBA 2K'].every((r) => !r.lead.length)); assert.match(row(c, 'Highest rating').cells[1].sub, /2 of 15 seasons/);
  const t = E.tally(c, 2), sum = (f) => Object.values(t.sections).reduce((a, s) => a + f(s), 0); assert.equal(sum((s) => s.lead[0]), t.total[0]); assert.equal(sum((s) => s.lead[1]), t.total[1]); assert.equal(t.total[0] + t.total[1] + t.level + t.out, t.rows);
});
const radar = () => new Function('playerData', 'hmEsc', 'CURRENT_SEASON', src + '\n' + file('compare/radar.js') + '\nreturn { percentile, ranksOf, RANK_METRICS, RANK_CATS, makeSide };');
test('percentile: below everybody, above everybody, between two, and a stretch of equal values', () => {
  const { percentile } = radar()({}, String, 2027), q = [0, 10, 20, 30, 40]; assert.deepEqual([percentile(q, -1), percentile(q, 41), percentile(q, 20), percentile(q, 15)], [0, 100, 50, 37.5]); assert.equal(percentile([0, 0, 0, 10, 20], 0), 25);
});
test('the ranks file says what radar.js would: same metrics, same pools', () => {
  const E = radar()({}, String, 2027), R = json('players/ranks.json'), rs = json('rsStats.json'), py = file('scripts/build_player_files.py');
  for (const id of Object.keys(E.RANK_METRICS)) assert.ok(py.includes(`('${id}', `), id);
  for (const y of [1965, 1996, 2016]) {
    const by = {}; for (const r of rs) if (+r.YEAR === y) { const o = by[r.PLAYER] = by[r.PLAYER] || {}; for (const c of ['GP', 'MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'FGM', 'FGA', '3P', '3PA', 'FTM', 'FTA']) if (r[c] !== '' && Number.isFinite(+r[c])) o[c] = (o[c] || 0) + +r[c]; }
    const all = Object.values(by), top = Math.max(...all.map((o) => o.GP)), pool = all.filter((o) => o.GP >= top / 2 && o.MIN >= 15 * o.GP); assert.equal(R[y].n[0], pool.length);
    for (const [id, [, num, den, mult, first, need]] of Object.entries(E.RANK_METRICS)) {
      if (y < first) { assert.equal(R[y].all[id], undefined, `${id} was not kept in ${y}`); continue; }
      const v = pool.map((o) => Object.assign({ LG: top, TSA: o.FGA + 0.44 * o.FTA }, o)).filter((o) => o[num] !== undefined && o[den] && (!need || o[need[0]] >= need[1] * o.GP)).map((o) => o[num] / o[den] * mult).sort((a, b) => a - b), q = R[y].all[id];
      assert.ok(Math.abs(q[0] - v[0]) < 0.01 * Math.abs(v[0]) + 0.01 && Math.abs(q[20] - v[v.length - 1]) < 0.01 * v[v.length - 1], `${id} ${y}`);
      const x = v[Math.floor(v.length * 0.7)], real = (v.filter((z) => z < x).length + v.filter((z) => z === x).length / 2) / v.length * 100; assert.ok(Math.abs(E.percentile(q, x) - real) < 5, `${id} ${y}: ${E.percentile(q, x)} and ${real}`);
    }
  }
});
test('a number nobody kept is no rank, not a low one, and a short season does not count', () => {
  const ks = ['rsStats'], d = Object.fromEntries(ks.map((k) => [k, json(k + '.json').filter((r) => ['Wilt Chamberlain', 'Michael Jordan'].includes(r.PLAYER))])), E = radar()(d, String, 2027), R = json('players/ranks.json');
  const w = E.ranksOf(E.makeSide(['Wilt Chamberlain'], null), R, 'all'); assert.equal(w.c['3-pointers'], null); assert.equal(w.c['Steals and blocks'], null); assert.ok(w.c.Rebounding > 90);
  const j = E.ranksOf(E.makeSide(['Michael Jordan'], null), R, 'all'); assert.ok(j.c.Scoring > 97); assert.equal(j.m.ppg.value.toFixed(1), '30.1', 'the number shown is the career one'); assert.equal(j.m.ppg.n, j.m.gp.n - 2, 'his 18 and 17 game seasons rank only for games played');
});
test('the vote questions: unique ids, honors that are in the data, and a real choice in each', () => {
  const V = json('compare-votes.json'), aw = json('awards.json'), ids = [...V.careers, ...V.seasons, ...V.trades].map((q) => q.id).concat(V.prices), H = V.honors.length; assert.equal(new Set(ids).size, ids.length); assert.ok(ids.length > 300);
  for (const q of [...V.careers, ...V.seasons]) { const d = q.p[0].x.slice(0, H).map((v, i) => v - q.p[1].x[i]); assert.ok(d.some((v) => v > 0) && d.some((v) => v < 0), q.id + ': one side has more of everything'); }
  const t = V.honors.findIndex((h) => h[0] === 'title'); for (const q of V.careers.slice(0, 40)) for (const p of q.p) assert.equal(p.x[t], aw.filter((r) => r['PLAYER / COACH'] === p.n && r.AWARD === 'NBA Champion').length, p.n);
  for (const q of V.trades) for (const [k, n] of [q.a, q.b]) assert.ok(V.honors.some((h) => h[0] === k) && n >= 1);
});
if (failed.length) { console.log(`\n${failed.length} FAILED, ${n} passed`); process.exit(1); }
console.log(`\nall ${n} passed`);
