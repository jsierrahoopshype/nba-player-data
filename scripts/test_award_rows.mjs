// The award voting rows of comparisons.json, as the comparison tool and the video generator read them.
// Run from the repo root:  node scripts/test_award_rows.mjs
// Takes the code out of the two pages as they are and runs it on awardVotes.json.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), file = (f) => readFileSync(join(root, f), 'utf8'), json = (f) => JSON.parse(file(f));
const tool = file('nba-player-comparison-tool.html'), video = file('nba-comparison-video-generator.html'), rows = json('comparisons.json'), awardVotes = json('awardVotes.json');
const fn = (s, name) => { const i = s.search(new RegExp(`^        function ${name}\\(`, 'm')); assert.ok(i >= 0, name); return s.slice(i, s.indexOf('\n        }\n', i) + 11); };
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
let n = 0; const failed = [], test = (name, f) => { try { f(); n++; console.log('PASS ', name); } catch (e) { failed.push(name); console.log('FAIL ', name, '\n     ', e.message.split('\n').slice(0, 8).join('\n      ')); } };

const sections = {}; let now; for (const r of rows) { if (!r['Who wins?'] && !r['Wheres the data?']) sections[now = r['Comparison points']] = []; else sections[now]?.push([r['Comparison points'], r['Who wins?'], r['Wheres the data?']]); }
const BEST = 'BEST AWARDS RANKING', YEARS = 'YEARS RECEIVING VOTES', SIXTH = 'Sixth Man of the Year', comparisons = rows.slice(rows.findIndex((r) => r['Comparison points'] === BEST), rows.findIndex((r) => r['Comparison points'] === 'SIGNATURE SHOES'));
const data = { awardVotes, comparisons, sneakers: [], rsStats: [], poStats: [], awards: [], salaries: [], nba2k: [] };
const own = 'function getPlayerStat(p, m, src) { if (src !== "Award-Votes.csv") throw new Error(src); return getVotingStat(p, m); }';
// the page's engine as it is in the page (compare/engine.js, put there by scripts/build_compare_page.mjs)
const engine = file('compare/engine.js'); assert.ok(tool.includes(engine.trimEnd()), 'the page carries compare/engine.js');
const T = new Function('playerData', 'hmEsc', engine + '\nreturn { performComparison, multiCategories, metricDef, cellFor, makeSide };')(data, (x) => x);
T.getVotingStat = (p, m) => T.cellFor(T.metricDef(BEST, m, 'Least', 'Award-Votes.csv'), T.makeSide([p], null)).n;
const V = new Function('playerData', [between(video, 'var SHOE_LABELS', '        function shoeSpan('), ...['getVotingStat', 'parseNumericValue', 'performCareerComparison'].map((f) => fn(video, f)), own, 'return { getVotingStat, performCareerComparison };'].join('\n'))(data);

test('Sixth Man of the Year sits after Rookie of the Year, with its neighbors\u2019 settings', () => assert.deepEqual(sections[BEST], ['Most Valuable Player', 'Defensive Player of the Year', 'Rookie of the Year', SIXTH, 'Most Improved Player', 'Clutch Player of the Year', 'Hustle Award'].map((x) => [x, 'Least', 'Award-Votes.csv'])));
test('no row twice in a section, and the Hustle Award years only under the votes', () => {
  assert.deepEqual(Object.keys(sections).filter((s) => sections[s].some(([m]) => m === 'Years with Hustle Award votes')), [YEARS]); assert.equal(sections[YEARS].filter(([m]) => m === 'Years with Hustle Award votes').length, 1);
  assert.deepEqual(sections['SIGNATURE SHOES'].map(([m]) => m), ['Number of Shoes', 'Years from first to last']); for (const [s, ms] of Object.entries(sections)) assert.equal(new Set(ms.map(([m]) => m)).size, ms.length, s);
});
test('both pages read his best Sixth Man rank: Keldon Johnson 1, for 2026', () => {
  assert.deepEqual(awardVotes.filter((v) => v.PLAYER === 'Keldon Johnson' && v.AWARD === 'Sixth Man' && v.RNK === '1').map((v) => v.YEAR), ['2026']);
  for (const p of new Set(awardVotes.filter((v) => v.AWARD === 'Sixth Man').map((v) => v.PLAYER))) { const best = Math.min(...awardVotes.filter((v) => v.PLAYER === p && v.AWARD === 'Sixth Man').map((v) => parseInt(v.RNK)).filter((x) => !isNaN(x))); for (const P of [T, V]) assert.equal(P.getVotingStat(p, SIXTH), best < Infinity ? best : null, p); }
  assert.equal(T.getVotingStat('Keldon Johnson', SIXTH), 1);
});
test('without a Sixth Man vote he is treated as with the other awards', () => {
  const has = (p, a) => awardVotes.some((v) => v.PLAYER === p && v.AWARD === a), some = (yes, no) => awardVotes.find((v) => has(v.PLAYER, yes) && !has(v.PLAYER, no)).PLAYER;
  for (const [metric, award] of [[SIXTH, 'Sixth Man'], ['Most Improved Player', 'MIP']]) {
    const a = some(award, 'MVP'), none = 'Nobody', t = T.performComparison(a, none).categories[BEST].find((x) => x.metric === metric), v = V.performCareerComparison(a, none).sections.find((s) => s.name === BEST).items.find((x) => x.metric === metric);
    assert.equal(t.player2Value, null); assert.equal(t.winner, 'player1'); assert.equal(v.winner, 'player1');
    assert.equal(T.performComparison(none, 'No One').categories[BEST].length, 0, 'neither has votes: no row');
    assert.deepEqual(T.multiCategories({ specs: [a, none, 'No One'].map((name) => ({ name })), mode: null })[BEST].find((x) => x.metric === metric).lead, [0]);
  }
});
test('the lower rank wins', () => { const by = (r) => awardVotes.find((v) => v.AWARD === 'Sixth Man' && T.getVotingStat(v.PLAYER, SIXTH) === r).PLAYER, a = by(1), b = by(3); assert.equal(T.performComparison(b, a).categories[BEST].find((x) => x.metric === SIXTH).winner, 'player2'); });

if (failed.length) { console.log(`\n${failed.length} FAILED, ${n} passed`); process.exit(1); }
console.log(`\nall ${n} passed`);
