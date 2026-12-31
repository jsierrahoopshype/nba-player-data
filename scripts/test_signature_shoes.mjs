// The SIGNATURE SHOES section of the comparison tool and the video generator.
// Run from the repo root:  node scripts/test_signature_shoes.mjs
// Takes the code out of the two pages as they are and runs it on sneakers.json and on made-up players.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), file = (f) => readFileSync(join(root, f), 'utf8'), json = (f) => JSON.parse(file(f));
const tool = file('nba-player-comparison-tool.html'), video = file('nba-comparison-video-generator.html'), sneakers = json('sneakers.json'), index = new Set(json('players/index.json'));
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, `not found: ${a}`); return s.slice(i, j); };
const fn = (s, name) => { const i = s.search(new RegExp(`^        function ${name}\\(`, 'm')); assert.ok(i >= 0, name); return s.slice(i, s.indexOf('\n        }\n', i) + 11); };
let n = 0; const failed = [], test = (name, f) => { try { f(); n++; console.log('PASS ', name); } catch (e) { failed.push(name); console.log('FAIL ', name, '\n     ', e.message.split('\n').slice(0, 8).join('\n      ')); } };

const block = (s) => between(s, '        // ===== SIGNATURE SHOES (', '        // ===== end of SIGNATURE SHOES');
const { shoeVerdict, shoeSpan } = new Function(block(tool) + 'return { shoeVerdict, shoeSpan };')();
// The two pages' own scoring, on the shoe section plus one other section, with the given shoe rows.
const COMPARISONS = json('comparisons.json').filter((c, i, a) => c['Wheres the data?'] === 'Sneakers.csv' || c['Comparison points'] === 'SIGNATURE SHOES');
const page = (rows) => {
  const playerData = { sneakers: rows, comparisons: COMPARISONS };
  const t = new Function('playerData', [between(tool, '        // ===== SIGNATURE SHOES (', '        function get2KRating('), ...['parseNumericValue', 'performComparison', 'multiLeaders', 'multiCategories', 'hmEsc'].map((f) => fn(tool, f)),
    between(tool, '        const MULTI_ALWAYS', '        function multiLeaders'), 'function getPlayerStat(p, m) { return getSneakerStat(p, m); }', 'return { performComparison, multiCategories, shoeNotes };'].join('\n'))({ ...playerData, rsStats: [], poStats: [], awards: [], awardVotes: [], salaries: [], nba2k: [] });
  const v = new Function('playerData', [between(video, '        // ===== SIGNATURE SHOES (', '        function get2KRating('), fn(video, 'parseNumericValue'), fn(video, 'performCareerComparison'), 'function getPlayerStat(p, m) { return getSneakerStat(p, m); }', 'return performCareerComparison;'].join('\n'))(playerData);
  const two = (a, b) => { const r = t.performComparison(a, b), items = r.categories['SIGNATURE SHOES']; return { r, items, row: (m) => items.find((x) => x.metric === m), notes: t.shoeNotes([a, b], items) }; };
  const clip = (a, b) => { const r = v(a, b), items = r.sections[0]?.items || []; return { r, items, row: (m) => items.find((x) => x.metric === m) }; };
  const many = (...names) => { const items = t.multiCategories({ specs: names.map((name) => ({ name })), mode: null })['SIGNATURE SHOES']; return { items, row: (m) => items.find((x) => x.metric === m), notes: t.shoeNotes(names, items) }; };
  return { two, clip, many };
};
const M = 'Signature models', Y = 'Years from first to last', live = page(sneakers);
const p = (PLAYER, NUMBER_OF_SHOES, o = {}) => ({ PLAYER, BRAND: 'Nike', NUMBER_OF_SHOES, FIRST_YEAR: 2000, LAST_YEAR: 2010, COULD_BE: NUMBER_OF_SHOES, DONE: true, SECONDARY: 0, SLUG: PLAYER.toLowerCase(), ...o });
const open = (name, k, could, o = {}) => p(name, k, { COULD_BE: could, DONE: false, ...o });
// The unfinished histories in these tests are made up: a real player's is finished one day.
const some = page([p('Settled One', 7), open('Unsettled', 5, 8, { LAST_YEAR: 2015 }), p('Settled Two', 5)]);
// Both pages give the same answer: w is the winner's name, 'tie' or 'unsettled'.
const both = (pg, a, b, metric, w) => {
  for (const [x, y] of [[a, b], [b, a]]) {
    const want = w === x ? 'player1' : w === y ? 'player2' : w, t = pg.two(x, y), c = pg.clip(x, y), row = t.row(metric);
    assert.equal(row?.winner, want, `tool, ${x} vs ${y}`); assert.equal(c.row(metric)?.winner, w === 'unsettled' ? undefined : want, `video, ${x} vs ${y}`);
    for (const [k, kc] of [['player1', 'sectionP1'], ['player2', 'sectionP2']]) { const wins = t.items.filter((i) => i.winner === k).length; assert.equal(t.r.sectionScores['SIGNATURE SHOES'][k], wins); assert.equal(t.r[k + 'Score'], wins); assert.equal(c.r[k + 'Score'], wins, 'video score'); }
    const lead = pg.many(x, y).row(metric); assert.deepEqual(lead.lead.map((i) => [x, y][i]), [a, b].includes(w) ? [w] : [], 'the three-or-four code agrees'); assert.equal(lead.wait.length > 0, w === 'unsettled');
  }
};

test('sneakers.json: the format, and every name is in players/index.json', () => {
  assert.equal(new Set(sneakers.map((r) => r.PLAYER)).size, sneakers.length);
  for (const r of sneakers) { assert.deepEqual(Object.keys(r), ['PLAYER', 'BRAND', 'NUMBER_OF_SHOES', 'FIRST_YEAR', 'LAST_YEAR', 'COULD_BE', 'DONE', 'SECONDARY', 'SLUG'], r.PLAYER); assert.ok(index.has(r.PLAYER), r.PLAYER); assert.ok(r.COULD_BE >= r.NUMBER_OF_SHOES && (!r.DONE || r.COULD_BE === r.NUMBER_OF_SHOES), r.PLAYER); }
  for (const x of ['Walt Frazier', 'Anfernee Hardaway', 'Louis Williams', 'Dee Brown (1968)', 'Larry Johnson (1969)']) assert.ok(sneakers.some((r) => r.PLAYER === x), x);
  assert.ok(index.has('Darius Acuff')); for (const x of ['Clyde Frazier', 'Penny Hardaway', 'Lou Williams', 'Darius Acuff Jr.', 'Dee Brown', 'Larry Johnson']) assert.ok(!sneakers.some((r) => r.PLAYER === x), x);
});
test('a player without a signature shoe left: out of the file, or in it at 0 without a page to link to', () => {
  assert.equal(sneakers.length, 143); for (const x of ['George Gervin', 'Sasha Vujacic']) assert.ok(!sneakers.some((r) => r.PLAYER === x), x);
  const w = sneakers.find((r) => r.PLAYER === 'Dominique Wilkins'); assert.deepEqual([w.NUMBER_OF_SHOES, w.SLUG], [0, '']); assert.ok(sneakers.every((r) => r.SLUG || !r.NUMBER_OF_SHOES));
  for (const [name, k] of [['Jason Kidd', 6], ['Rajon Rondo', 5], ['Kyle Lowry', 1]]) assert.equal(sneakers.find((r) => r.PLAYER === name).NUMBER_OF_SHOES, k, name);
});
test('both pages carry the same rule, word for word', () => assert.equal(block(tool), block(video)));
test('the numbers agreed on December 29, 2026, in both pages', () => {
  // A later import may change these: then update them from Signature Sneakers.
  for (const [name, k, could, span] of [['Michael Jordan', 41, 41, 42], ['LeBron James', 24, 24, 23], ['Kobe Bryant', 21, 21, 22], ['Kevin Durant', 19, 19, 17], ['Dwyane Wade', 18, 18, 20], ["Shaquille O'Neal", 19, 19, 18], ['Kevin Garnett', 16, 16, 18], ['Allen Iverson', 15, 15, 18], ['Stephen Curry', 13, 13, 11], ['Tim Duncan', 6, 6, 12]]) {
    const r = sneakers.find((x) => x.PLAYER === name); assert.deepEqual([r.NUMBER_OF_SHOES, r.COULD_BE], [k, could], name);
    const t = live.two(name, 'Nobody'), c = live.clip(name, 'Nobody'); assert.deepEqual([t.row(M).player1Value, t.row(Y).player1Value], [k, span], name); assert.equal(c.row(M).p1Value, String(k), name);
  }
});
test('the winners agreed on, in both pages', () => {
  both(live, 'LeBron James', 'Michael Jordan', M, 'Michael Jordan'); both(live, 'Kobe Bryant', 'LeBron James', M, 'LeBron James'); both(live, 'LeBron James', 'Tim Duncan', M, 'LeBron James');
  both(live, "Shaquille O'Neal", 'Allen Iverson', M, "Shaquille O'Neal"); both(live, 'Kevin Durant', 'Dwyane Wade', M, 'Kevin Durant'); both(live, 'Kevin Garnett', 'Allen Iverson', M, 'Kevin Garnett'); both(live, 'Dwyane Wade', "Shaquille O'Neal", M, "Shaquille O'Neal"); both(live, 'Kevin Durant', "Shaquille O'Neal", M, 'tie'); both(some, 'Settled One', 'Unsettled', M, 'unsettled');
});
test('models: the count must pass the other player\u2019s highest possible count', () => {
  const pg = page([p('A', 10), open('B', 5, 9), open('C', 5, 10), open('D', 5, 12), p('E', 9), open('F', 11, 15)]);
  both(pg, 'A', 'B', M, 'A'); both(pg, 'A', 'C', M, 'unsettled'); both(pg, 'A', 'D', M, 'unsettled'); both(pg, 'A', 'E', M, 'A'); both(pg, 'A', 'F', M, 'F');
});
test('models: a tie needs both histories complete', () => { const pg = page([p('A', 5), p('B', 5), open('C', 5, 5), open('D', 5, 5)]); both(pg, 'A', 'B', M, 'tie'); both(pg, 'A', 'C', M, 'unsettled'); both(pg, 'C', 'D', M, 'unsettled'); });
test('years: higher, and the other history complete; a tie needs both complete', () => {
  const y = (LAST_YEAR) => ({ LAST_YEAR }), pg = page([p('A', 5, y(2012)), p('B', 5, y(2008)), open('C', 5, 5, y(2008)), open('D', 5, 5, y(2015)), p('E', 5, y(2012)), open('F', 5, 5, y(2012))]);
  both(pg, 'A', 'B', Y, 'A'); both(pg, 'A', 'C', Y, 'unsettled'); both(pg, 'A', 'D', Y, 'D'); both(pg, 'A', 'E', Y, 'tie'); both(pg, 'A', 'F', Y, 'unsettled'); both(pg, 'C', 'D', Y, 'unsettled');
});
test('not in the file: 0 shoes, and he loses', () => {
  const pg = page([p('A', 1), open('B', 1, 3)]); both(pg, 'A', 'Nobody', M, 'A'); both(pg, 'B', 'Nobody', M, 'B'); both(pg, 'A', 'Nobody', Y, 'A'); both(pg, 'B', 'Nobody', Y, 'B');
  assert.equal(pg.two('Nobody', 'No One').items.length, 0); assert.equal(pg.clip('Nobody', 'No One').items.length, 0);
});
test('no confirmed model and an unfinished history: a dash, not 0', () => {
  const none = { FIRST_YEAR: null, LAST_YEAR: null, BRAND: '' }, pg = page([open('A', 0, 2, none), p('B', 3), p('C', 2), p('Z', 0, none)]);
  assert.equal(pg.two('A', 'B').row(M).player1Value, '–'); assert.equal(pg.clip('A', 'B').row(M).p1Value, '–'); assert.equal(pg.many('A', 'B', 'C').row(M).vals[0], '–'); assert.equal(pg.two('Z', 'B').row(M).player1Value, 0);
  both(pg, 'A', 'B', M, 'B'); both(pg, 'A', 'C', M, 'unsettled'); both(pg, 'A', 'Nobody', M, 'unsettled'); both(pg, 'A', 'B', Y, 'unsettled');
});
test('confirmed models without a season: the years are unknown, not 0', () => {
  const pg = page([p('A', 3, { FIRST_YEAR: null, LAST_YEAR: null }), p('B', 2)]); assert.equal(pg.two('A', 'B').row(Y).player1Value, null); both(pg, 'A', 'B', Y, 'unsettled'); both(pg, 'A', 'B', M, 'A');
  assert.match(pg.two('A', 'B').notes, /Nobody gets the point for “Years from first to last”: we don’t know the release seasons for A yet\./);
});
test('three and four players: the leader must pass the rule against each of the others', () => {
  const pg = page([p('A', 10), p('B', 8), open('C', 2, 9), open('D', 2, 10), p('E', 10), open('F', 10, 10), open('G', 1, 12)]), lead = (...x) => { const r = pg.many(...x).row(M); return [r.lead.map((i) => x[i]).join(), r.wait.join()]; };
  assert.deepEqual(lead('A', 'B', 'C'), ['A', '']); assert.deepEqual(lead('A', 'B', 'D'), ['', 'D']); assert.deepEqual(lead('B', 'C', 'A', 'D'), ['', 'D']); assert.deepEqual(lead('A', 'B', 'C', 'Nobody'), ['A', '']);
  assert.deepEqual(lead('A', 'B', 'E'), ['A,E', ''], 'level, both complete: each gets it, as in every other category'); assert.deepEqual(lead('A', 'B', 'F'), ['', 'F']); assert.deepEqual(lead('A', 'D', 'G', 'B'), ['', 'D,G']);
  const real = live.many('LeBron James', 'Michael Jordan', 'Kobe Bryant', 'Dwyane Wade'); assert.deepEqual(real.row(M).lead, [1]); assert.deepEqual(live.many('Dwyane Wade', "Shaquille O'Neal", 'Allen Iverson').row(M).lead, [1]); assert.deepEqual(some.many('Settled One', 'Unsettled', 'Settled Two').row(M).wait, ['Unsettled']);
});
test('three and four players: every pair of the file, the leader passes the pair rule', () => {
  let seed = 7; const pick = () => sneakers[(seed = (seed * 48271) % 2147483647) % sneakers.length];
  for (let k = 0; k < 3000; k++) { const g = [...new Set([pick(), pick(), pick(), pick()])]; if (g.length < 3) continue;
    for (const metric of ['Number of Shoes', Y]) { const v = shoeVerdict(g, metric), val = (r) => metric === Y ? shoeSpan(r) : r.NUMBER_OF_SHOES, high = (r) => metric === Y ? (r.DONE && val(r) !== null ? val(r) : Infinity) : r.COULD_BE;
      const beats = (a, b) => val(a) > high(b), level = (a, b) => a.DONE && b.DONE && val(a) !== null && val(a) === val(b), ok = g.map((a, i) => i).filter((i) => g.every((b, j) => i === j || beats(g[i], b) || level(g[i], b)));
      assert.deepEqual(v.lead, ok.length === g.length ? [] : ok, g.map((r) => r.PLAYER).join()); assert.equal(v.wait.length > 0, !ok.length, g.map((r) => r.PLAYER).join()); } }
});
test('the text under the section', () => {
  const t = live.two('LeBron James', 'Michael Jordan').notes, link = 'https://hoopsmatic.com/signature-sneakers/';
  assert.ok(t.includes(`Confirmed lead models only. Retros, colorways, low versions and secondary lines are not counted. <a href="${link}method/">How we count</a>`));
  assert.ok(t.includes(`<a href="${link}player/lebron-james/">LeBron James</a> also has 24 secondary models.`)); assert.doesNotMatch(t, /Michael Jordan|Nobody/);
  assert.match(some.two('Settled One', 'Unsettled').notes, /Nobody gets the point for “Signature models”: Unsettled may have more shoes than the ones we have confirmed\./);
  const pg = page([open('A', 5, 9, { SECONDARY: 1 }), open('B', 5, 9), p('C', 5, { SLUG: '"><b>', SECONDARY: 2, PLAYER: '<i>' })]);
  assert.match(pg.two('A', 'B').notes, /Nobody gets the point for “Signature models” and “Years from first to last”: A and B may have more shoes than the ones we have confirmed\./); assert.match(pg.two('A', 'B').notes, /also has 1 secondary model\./);
  assert.match(pg.two('A', '<i>').notes, /&lt;i&gt; also has 2 secondary models/); assert.doesNotMatch(pg.two('A', '<i>').notes, /<i>|<b>/);
});
test('the section stays out of ranges and combined players', () => {
  assert.doesNotMatch(between(tool, 'const RANGE_SECTIONS', ']);'), /SHOES/); assert.match(fn(video, 'buildRangeComparisons'), /excludeSections = \['DRAFT COMBINE', 'SIGNATURE SHOES'\]/); assert.match(fn(video, 'buildCombineComparisons'), /buildRangeComparisons\(\)/);
});

test('no "being checked" in either page, and the four players without a page keep their row without a link', () => {
  for (const s of [tool, video]) assert.doesNotMatch(s, /being checked|not settled(?!\w)[:<']/i); assert.match(tool, /<span class="not-settled">Too close to call<\/span>/);
  for (const [name, could] of [['Jamal Mashburn', 2], ['John Salley', 1], ['Spud Webb', 1], ['Willis Reed', 1]]) { const r = sneakers.find((x) => x.PLAYER === name); assert.deepEqual([r.NUMBER_OF_SHOES, r.COULD_BE, r.DONE, r.SLUG], [0, could, false, ''], name); }
  assert.equal(live.two('Spud Webb', 'LeBron James').row(M).player1Value, '–'); both(live, 'Spud Webb', 'LeBron James', M, 'LeBron James'); assert.doesNotMatch(live.two('Spud Webb', 'LeBron James').notes, /player\/spud/);
  const end = new Function(block(video) + fn(video, 'valOrZero') + 'return valOrZero;')(), row = live.clip('Spud Webb', 'LeBron James').row(M); assert.equal(end(row.p1Value, row.metric), '–', 'the last screen of the video'); assert.equal(end('–', 'Points'), '0'); assert.equal(end('-', M), '0');
});

if (failed.length) { console.log(`\n${failed.length} FAILED, ${n} passed`); process.exit(1); }
console.log(`\nall ${n} passed`);
