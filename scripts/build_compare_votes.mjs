// compare-votes.json: the questions of "What is an honor worth?" on the Compare page.
//   node scripts/build_compare_votes.mjs           writes it
//   node scripts/build_compare_votes.mjs --check   fails if the file is not what the data gives
// Three kinds, each with an id that never changes meaning, because votes are counted under it:
//   careers   two finished NBA careers without names: honors and averages. Only players who are long done, so their
//             honors can't change, and only pairs where neither has more of everything (those teach nothing).
//   seasons   two regular seasons without names: what he won that year, and his averages.
//   trades    so many of one honor against so many of another (written by hand below).
//   prices    an MVP is worth 100: how much is one of these?
// The Worker (POST /api/compare-vote) takes votes for the ids in this file and nothing else, and works out the values
// from x, the honors and averages of each career.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), J = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'));

export const HONORS = [   // key, one, many, the awards it counts
  ['title', 'NBA title', 'NBA titles', ['NBA Champion']], ['fmvp', 'Finals MVP', 'Finals MVPs', ['Finals MVP']], ['mvp', 'MVP', 'MVPs', ['Most Valuable Player']],
  ['nba1', 'All-NBA First Team', 'All-NBA First Teams', ['All-NBA First Team']], ['nba23', 'All-NBA Second or Third Team', 'All-NBA Second or Third Teams', ['All-NBA Second Team', 'All-NBA Third Team']],
  ['star', 'All-Star selection', 'All-Star selections', ['All-Star']], ['dpoy', 'Defensive Player of the Year', 'Defensive Player of the Year awards', ['Defensive Player of the Year']],
  ['def', 'All-Defensive Team', 'All-Defensive Teams', ['All-Defensive First Team', 'All-Defensive Second Team']], ['score', 'scoring title', 'scoring titles', ['Scoring Leader']],
  ['roy', 'Rookie of the Year', 'Rookie of the Year awards', ['Rookie of the Year']], ['six', 'Sixth Man of the Year', 'Sixth Man of the Year awards', ['Sixth Man of the Year']],
];
const T = (id, a, n, b, m) => ({ id: 't-' + id, a: [a, n], b: [b, m] });
export const TRADES = [
  T('1', 'mvp', 1, 'title', 1), T('2', 'mvp', 1, 'title', 2), T('3', 'mvp', 1, 'fmvp', 1), T('4', 'fmvp', 1, 'title', 2), T('5', 'mvp', 1, 'nba1', 3), T('6', 'mvp', 1, 'nba1', 5), T('7', 'title', 1, 'nba1', 2), T('8', 'title', 1, 'nba1', 4),
  T('9', 'title', 1, 'star', 3), T('10', 'title', 1, 'star', 6), T('11', 'mvp', 1, 'star', 5), T('12', 'mvp', 1, 'star', 10), T('13', 'nba1', 1, 'star', 2), T('14', 'nba1', 1, 'star', 4), T('15', 'nba1', 1, 'nba23', 2), T('16', 'nba23', 1, 'star', 2),
  T('17', 'dpoy', 1, 'nba1', 1), T('18', 'dpoy', 1, 'nba1', 2), T('19', 'dpoy', 1, 'def', 3), T('20', 'dpoy', 1, 'def', 5), T('21', 'dpoy', 1, 'title', 1), T('22', 'mvp', 1, 'dpoy', 2), T('23', 'score', 1, 'nba1', 1), T('24', 'score', 2, 'nba1', 1),
  T('25', 'score', 1, 'star', 2), T('26', 'score', 2, 'title', 1), T('27', 'score', 1, 'dpoy', 1), T('28', 'mvp', 1, 'score', 3), T('29', 'roy', 1, 'star', 1), T('30', 'roy', 1, 'six', 1), T('31', 'six', 1, 'star', 1), T('32', 'six', 2, 'star', 1),
  T('33', 'def', 2, 'star', 1), T('34', 'def', 1, 'star', 1), T('35', 'fmvp', 1, 'nba1', 3), T('36', 'fmvp', 1, 'star', 5), T('37', 'roy', 1, 'nba23', 1), T('38', 'title', 2, 'nba1', 3), T('39', 'def', 3, 'nba1', 1), T('40', 'fmvp', 1, 'dpoy', 2),
];
const MAX = 200, PER = 8;   // career questions in all, and for one player

export function buildVotes() {
  const rs = J('rsStats.json'), aw = J('awards.json'), C = {}, last = Math.max(...rs.map((r) => +r.YEAR));
  for (const r of rs) { const c = C[r.PLAYER] = C[r.PLAYER] || { ys: new Set(), g: 0, p: 0, r: 0, a: 0, fga: 0, fta: 0 }; c.ys.add(+r.YEAR); c.g += +r.GP || 0; c.p += +r.PTS || 0; c.r += +r.REB || 0; c.a += +r.AST || 0; c.fga += +r.FGA || 0; c.fta += +r.FTA || 0; }
  const by = {}; for (const r of aw) { const n = r['PLAYER / COACH']; if (C[n]) { (by[n] = by[n] || {})[r.AWARD] = (by[n][r.AWARD] || 0) + 1; } }
  const list = Object.keys(C).sort().map((n) => {
    const c = C[n], ys = [...c.ys], x = HONORS.map(([, , , l]) => l.reduce((t, k) => t + ((by[n] || {})[k] || 0), 0));
    return { n, from: Math.min(...ys), to: Math.max(...ys), s: ys.length, x: x.concat([c.p / c.g, c.r / c.g, c.a / c.g, c.p / (2 * (c.fga + 0.44 * c.fta)) * 100].map((v) => +v.toFixed(1))), g: c.g };
    // done for three seasons, from the years every one of these awards existed, and a career with something to weigh
  }).filter((p) => p.to <= last - 3 && p.from >= 1983 && p.g >= 400 && p.x[5] >= 1 && p.x.slice(0, 5).reduce((a, b) => a + b, 0) >= 1);
  const H = HONORS.length, cost = [12, 12, 15, 8, 4, 2, 8, 2, 5, 1, 2], all = [];   // only to find careers of about the same size: never shown, never part of a result
  const size = (p) => p.x.slice(0, H).reduce((t, v, i) => t + v * cost[i], 0);
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    const d = a.x.slice(0, H).map((v, k) => v - b.x[k]), up = d.filter((v) => v > 0).length, dn = d.filter((v) => v < 0).length, big = Math.max(size(a), size(b)), gap = Math.abs(size(a) - size(b)) / big;
    if (!up || !dn || gap > 0.45 || big < 30) return;
    all.push([a, b, Math.abs(a.x[H] - b.x[H]) * 0.12 + gap * 2 - Math.min(up, dn) * 0.35 - Math.min(big, 120) / 120]);
  }));
  const used = {}, out = [], slug = (n) => n.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  all.sort((p, q) => p[2] - q[2] || (p[0].n + p[1].n < q[0].n + q[1].n ? -1 : 1)).forEach(([a, b]) => { if (out.length >= MAX || (used[a.n] || 0) >= PER || (used[b.n] || 0) >= PER) return; used[a.n] = (used[a.n] || 0) + 1; used[b.n] = (used[b.n] || 0) + 1; out.push([a, b]); });
  // ---- seasons ----
  const won = {}; for (const r of aw) { const k = r['PLAYER / COACH'] + '|' + r.YEAR; (won[k] = won[k] || new Set()).add(r.AWARD); }
  const S = {}; for (const r of rs) { const k = r.PLAYER + '|' + r.YEAR, o = S[k] = S[k] || { n: r.PLAYER, y: +r.YEAR, g: 0, p: 0, r: 0, a: 0, fga: 0, fta: 0 }; o.g += +r.GP || 0; o.p += +r.PTS || 0; o.r += +r.REB || 0; o.a += +r.AST || 0; o.fga += +r.FGA || 0; o.fta += +r.FTA || 0; }
  const ss = Object.keys(S).sort().map((k) => { const o = S[k], w = won[k] || new Set(); return { n: o.n, y: o.y, g: o.g, x: HONORS.map(([, , , l]) => +l.some((q) => w.has(q))).concat([o.p / o.g, o.r / o.g, o.a / o.g, o.p / (2 * (o.fga + 0.44 * o.fta)) * 100].map((v) => +v.toFixed(1))) }; })
    .filter((o) => o.y >= 1984 && o.y < last && o.g >= (o.y === 1999 ? 40 : 60) && o.x.slice(0, 5).some(Boolean) && o.x[H] >= 14);
  const pairs = []; ss.forEach((a, i) => ss.slice(i + 1).forEach((b) => {
    if (a.n === b.n) return; const d = a.x.slice(0, H).map((v, k) => v - b.x[k]), up = d.filter((v) => v > 0).length, dn = d.filter((v) => v < 0).length; if (!up || !dn) return;
    const gap = Math.abs(size(a) - size(b)) / Math.max(size(a), size(b)); if (gap > 0.5) return;
    pairs.push([a, b, gap * 2 + Math.abs(a.x[H] - b.x[H]) * 0.1 - (size(a) + size(b)) / 50]);
  }));
  const u1 = {}, u2 = {}, so = []; pairs.sort((p, q) => p[2] - q[2] || (p[0].n + p[0].y + p[1].n + p[1].y < q[0].n + q[0].y + q[1].n + q[1].y ? -1 : 1)).forEach(([a, b]) => { const ka = a.n + a.y, kb = b.n + b.y; if (so.length >= 120 || (u1[a.n] || 0) >= 9 || (u1[b.n] || 0) >= 9 || (u2[ka] || 0) >= 3 || (u2[kb] || 0) >= 3) return; for (const n of [a.n, b.n]) u1[n] = (u1[n] || 0) + 1; for (const n of [ka, kb]) u2[n] = (u2[n] || 0) + 1; so.push([a, b]); });
  return {
    about: 'Questions of the Compare page. Made by scripts/build_compare_votes.mjs; do not edit by hand.',
    honors: HONORS.map(([k, one, many]) => [k, one, many]), stats: ['Points', 'Rebounds', 'Assists', 'True shooting'],
    careers: out.map(([a, b]) => ({ id: 'c-' + [a, b].map((p) => slug(p.n)).join('~'), p: [a, b].map((p) => ({ n: p.n, s: p.s, x: p.x })) })),
    seasons: so.map(([a, b]) => ({ id: 's-' + [a, b].map((p) => slug(p.n) + '-' + p.y).join('~'), p: [a, b].map((p) => ({ n: p.n, y: p.y, g: p.g, x: p.x })) })),
    trades: TRADES, prices: HONORS.filter(([k]) => k !== 'mvp').map(([k]) => 'p-' + k), priceMax: 200, priceStep: 10,
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(root, 'compare-votes.json'), d = buildVotes();
  // one question a line, so a change reads well
  const text = JSON.stringify(d).replace(/\{"id":"[cs]-/g, '\n$&').replace(/,"trades":/, ',\n"trades":') + '\n';
  if (process.argv.includes('--check')) { if (readFileSync(file, 'utf8') !== text) { console.error('compare-votes.json is out of date'); process.exit(1); } console.log('OK'); }
  else { writeFileSync(file, text); console.log(`${d.careers.length} career and ${d.seasons.length} season questions, ${new Set(d.careers.flatMap((c) => c.p.map((p) => p.n))).size} players, ${d.trades.length} trades, ${Math.round(text.length / 1024)} KB`); }
}
