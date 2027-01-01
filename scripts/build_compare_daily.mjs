// The daily question on hoopsmatic.com/compare: compare-daily.json, made from finished games only.
//   node scripts/build_compare_daily.mjs                       today (New York date)
//   node scripts/build_compare_daily.mjs --day 2026-12-28      as that morning: only games before that day count
//   --h2h <dir or url>   the box scores (default: what Head to Head publishes)   --dry   print, write nothing
//   --preview 7          the last seven mornings, one after another, as a readable list
//
// It makes candidates, scores them, and takes one lead and up to three more:
//   same-stage   a young player against a great through the same number of games
//   race         the season's scoring lead, when last night changed who leads or the gap is small
//   passed       a player went past another in career points last night
//   tonight      two players of the same position whose teams meet today (nothing about who starts)
//   history      no games last night: a dated question about two careers
// Every number comes from the box scores or the season totals in this repo. A player whose box scores don't add up to
// his season totals is left out. The same day run twice gives the same file; a corrected box score gives a corrected one.
// data/compare-daily-pins.json: [{ "from": "2027-01-05", "to": "2027-01-06", "p1": "", "p2": "", "q": "", "why": "" }]
// puts a question of the editor's first on those days; after "to" it no longer counts.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), J = (f) => JSON.parse(readFileSync(join(root, f), 'utf8')), arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; };
const H2H = arg('--h2h') || 'https://jsierrahoopshype.github.io/nba-head-to-head/data/', OUT = join(root, 'compare-daily.json');
const META = J('players/meta.json'), SEASON = Math.max(...Object.keys(META.league).map(Number));

// the page's own code, so the question and the comparison it opens say the same thing
const playerData = { comparisons: J('comparisons.json') }; for (const k of ['awards', 'allStar', 'awardVotes', 'combine', 'nba2k', 'rsStats', 'poStats', 'salaries', 'sneakers', 'bio']) playerData[k] = [];
const E = new Function('playerData', 'hmEsc', 'CURRENT_SEASON', `${readFileSync(join(root, 'compare/engine.js'), 'utf8')}\n${readFileSync(join(root, 'compare/games.js'), 'utf8')}\nreturn { makeSide, readLog, countable, sayDate, seasonLabel, lastNameOf, shortNames, plural };`)(playerData, (x) => x, SEASON);

const getJSON = async (p) => { if (!/^https?:/.test(H2H)) return JSON.parse(readFileSync(join(H2H, p), 'utf8')); for (let i = 0; ; i++) { try { const r = await fetch(H2H + p); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } catch (e) { if (i > 1) throw new Error(`${p}: ${e.message}`); await new Promise((s) => setTimeout(s, 1500 * (i + 1))); } } };
const buckets = {}, got = {};
async function player(name) {
  if (name in got) return got[name];
  const file = join(root, 'players', String(name).replace(/[^A-Za-z0-9]/g, '_').toLowerCase() + '.json'); if (!existsSync(file)) return (got[name] = null);
  const f = JSON.parse(readFileSync(file, 'utf8')), l = f.links && f.links[name], id = l && parseInt(l.hs, 10); if (!id) return (got[name] = null);
  for (const k of ['rsStats', 'poStats', 'bio']) if (f[k]) playerData[k].push(...f[k].map((x) => x[1]).filter((r) => r.PLAYER === name));
  const b = 'players/bucket-' + String(id % 256).padStart(3, '0') + '.json'; buckets[b] = buckets[b] || getJSON(b); const p = (await buckets[b])[id]; if (!p) return (got[name] = null);
  const log = E.readLog(p), side = E.makeSide([name], null), c = E.countable(log, side, false);
  return (got[name] = c.gap ? null : { name, rows: c.rows, pos: log.rows.length ? p.pos : '', team: p.t, meta: META.p[name] });
}
const f = (n) => n.toLocaleString('en-US'), pts = (rows) => rows.reduce((a, r) => a + r.PTS, 0), addDay = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), ny = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const url = (a, b, rest = '') => `/compare?p1=${encodeURIComponent(a)}&p2=${encodeURIComponent(b)}${rest}`, gameSay = (r, n) => `${E.lastNameOf(n)} ${r.home ? 'vs.' : 'at'} ${r.opp}, ${E.sayDate(r.d)} (${r.PTS} points)`;
const GREATS = ['LeBron James', 'Michael Jordan', 'Kobe Bryant', 'Kevin Durant', 'Magic Johnson', 'Larry Bird', 'Tim Duncan', "Shaquille O'Neal", 'Kareem Abdul-Jabbar', 'Hakeem Olajuwon', 'Stephen Curry', 'Giannis Antetokounmpo', 'Dwyane Wade', 'Allen Iverson', 'Dirk Nowitzki', 'Kevin Garnett', 'Charles Barkley', 'Karl Malone', 'David Robinson', 'Nikola Jokic', 'Luka Doncic', 'Chris Paul', 'Patrick Ewing', 'Dominique Wilkins'];
const posOf = (n) => (META.p[n] || [])[2] || '', like = (a, b) => posOf(a) && posOf(b) && [...posOf(a).replace('-', '')].some((c) => posOf(b).includes(c));
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const M = Object.entries(META.p), act = M.filter(([, m]) => m[1] === SEASON);

/** What the front page asks on a morning. recent: what the last days showed ([{ day, lead, more }]), to not repeat it. */
async function questions(day, schedule, recent) {
  const upTo = (p) => p.rows.filter((r) => r.d < day), night = addDay(day, -1), cand = [], seen = recent.slice(0, 6).flatMap((x) => [x.lead, ...x.more]), star = new Map(); seen.forEach((x) => x.players.forEach((n) => star.set(n, (star.get(n) || 0) + 1)));
  const old = (x) => seen.some((y) => y.kind === x.kind && y.players.slice().sort().join() === x.players.slice().sort().join()), add = (x) => { if (!old(x)) cand.push(x); };
  const young = act.filter(([, m]) => m[1] - m[0] <= 3 && m[4] >= 40 && m[5] / m[4] >= 14).sort((a, b) => b[1][5] / b[1][4] - a[1][5] / a[1][4]).slice(0, 14).map((x) => x[0]), scorers = act.filter(([, m]) => m[5] / m[4] >= 17).map((x) => x[0]);

  for (const n of young) {
    const p = await player(n); if (!p) continue; const mine = upTo(p), g = mine.length, last = mine[g - 1]; if (g < 40 || !last || last.d !== night) continue;
    const opts = []; for (const h of GREATS) { if (h === n || !like(n, h) || META.p[h][0] >= META.p[n][0] - 2) continue; const q = await player(h); if (!q || q.rows.length < g) continue; const a = pts(mine), b = pts(q.rows.slice(0, g)); opts.push({ h, a, b, d: Math.abs(a - b), was: pts(mine.slice(0, -1)) - pts(q.rows.slice(0, g - 1)) }); }
    opts.sort((x, y) => x.d - y.d || (x.h < y.h ? -1 : 1)); const pick = opts.filter((o) => o.d / g < 2.5)[hash(day + n) % Math.min(3, Math.max(1, opts.filter((o) => o.d / g < 2.5).length))]; if (!pick) continue;
    const [A, B] = E.shortNames([n, pick.h]), flip = Math.sign(pick.was) && Math.sign(pick.a - pick.b) && Math.sign(pick.was) !== Math.sign(pick.a - pick.b), round = g % 50 === 0 || g === 82;
    add({ kind: 'same-stage', players: [n, pick.h], q: `How does ${n} compare with ${pick.h} through ${g} games?`, line: pick.a === pick.b ? `They are level at ${f(pick.a)} points.` : `${pick.a > pick.b ? A : B} is ahead, ${f(Math.max(pick.a, pick.b))} points to ${f(Math.min(pick.a, pick.b))}.`, why: `${flip ? `${pick.a > pick.b ? A : B} took the lead with that game. ` : ''}${A} played career game ${g} on ${E.sayDate(night)}.`, games: [gameSay(last, n)], href: url(n, pick.h, '&mode=games&n=' + g), score: 52 + (flip ? 30 : 0) + (round ? 14 : 0) + (pick.d / g < 0.6 ? 10 : 0) + META.p[n][5] / META.p[n][4] * 0.6 + (META.p[n][6] ? 4 : 0) });
  }
  const now = []; for (const n of scorers) { const p = await player(n); if (!p) continue; const s = upTo(p).filter((r) => r.y === SEASON); if (s.length) now.push({ n, p, s }); }
  const most = Math.max(0, ...now.map((x) => x.s.length)), avg = (r) => pts(r) / r.length, race = now.filter((x) => x.s.length >= most * 0.7), rank = (pre) => race.map((x) => ({ n: x.n, s: pre ? x.s.filter((r) => r.d < night) : x.s, x })).filter((x) => x.s.length).sort((a, b) => avg(b.s) - avg(a.s));
  const R1 = rank(false), R0 = rank(true); if (most >= 15 && R1.length > 1 && R0.length > 1) {
    const [a, b] = R1, gap = avg(a.s) - avg(b.s), flip = R0[0].n !== a.n, played = [a, b].filter((x) => x.s[x.s.length - 1].d === night), was = R0.find((x) => x.n === a.n) && R0.find((x) => x.n === b.n) ? avg(R0.find((x) => x.n === a.n).s) - avg(R0.find((x) => x.n === b.n).s) : null;
    if (played.length && was !== null && (flip || gap < 0.5) && gap.toFixed(2) !== was.toFixed(2)) { const [A, B] = E.shortNames([a.n, b.n]), dec = gap < 0.1 ? 2 : 1;
      add({ kind: 'race', players: [a.n, b.n], q: flip ? `Who just took the scoring lead?` : `How close is the scoring race?`, line: `${A} ${avg(a.s).toFixed(dec)}, ${B} ${avg(b.s).toFixed(dec)} points per game.`, why: flip ? `${A} went past ${E.lastNameOf(R0[0].n)} on ${E.sayDate(night)}.` : `The gap went from ${was.toFixed(2)} to ${gap.toFixed(2)} on ${E.sayDate(night)}.`, games: played.map((x) => gameSay(x.s[x.s.length - 1], x.n)), href: url(a.n, b.n, `&mode=calendar&from=${SEASON}&to=${SEASON}`), score: flip ? 92 : 58 }); }
  }
  for (const { n, p } of now) {
    const mine = upTo(p), last = mine[mine.length - 1]; if (!last || last.d !== night || mine.length < 400) continue; const a = pts(mine), b = a - last.PTS;
    const over = M.filter(([h, m]) => h !== n && m[1] < SEASON && m[5] > b && m[5] < a && m[6] >= 5).sort((x, y) => y[1][6] - x[1][6])[0]; if (!over) continue; const q = await player(over[0]); if (!q || pts(q.rows) !== over[1][5]) continue;
    add({ kind: 'passed', players: [n, over[0]], q: `Who has the better career, ${n} or ${over[0]}?`, line: `${E.lastNameOf(n)} now has ${f(a)} career points, ${E.lastNameOf(over[0])} finished with ${f(over[1][5])}.`, why: `${E.lastNameOf(n)} passed him on ${E.sayDate(night)}.`, games: [gameSay(last, n)], href: url(n, over[0]), score: 74 + Math.min(12, over[1][6]) });
  }
  for (const g of schedule.filter((x) => x[0] === day && x[4] === 'Regular Season')) {
    const on = (t) => now.filter((x) => x.p.team === t && x.s.length >= 10 && Date.parse(day) - Date.parse(x.s[x.s.length - 1].d) < 6 * 864e5).sort((x, y) => avg(y.s) - avg(x.s)).slice(0, 2); let best = null;
    on(g[2]).forEach((a) => on(g[3]).forEach((b) => { if (like(a.n, b.n) && Math.abs(avg(a.s) - avg(b.s)) < 4) { const v = avg(a.s) + avg(b.s) + (META.p[a.n][6] + META.p[b.n][6]) * 0.6; if (!best || v > best.v) best = { a, b, v }; } })); if (!best) continue; const { a, b } = best, [A, B] = E.shortNames([a.n, b.n]), x = avg(a.s), y = avg(b.s);
    add({ kind: 'tonight', players: [a.n, b.n], q: `${a.n} and ${b.n}: who is having the better season?`, line: `${A} ${x.toFixed(1)} points per game, ${B} ${y.toFixed(1)}.`, why: `Their teams play each other today, ${E.sayDate(day)}.`, games: [], href: url(a.n, b.n, `&mode=calendar&from=${SEASON}&to=${SEASON}`), score: 30 + best.v * 0.35 });
  }
  const quiet = !now.some((x) => x.s[x.s.length - 1].d === night);
  for (let i = 0; i < 180; i++) {   // 40 points first, then 35, then 30
    const a = GREATS[hash(day + 'a' + i) % GREATS.length], b = GREATS[hash(day + 'b' + i) % GREATS.length]; if (a === b || !like(a, b)) continue; const p = await player(a), q = await player(b); if (!p || !q) continue;
    const md = day.slice(5), hit = upTo(p).concat().filter((r) => r.d.slice(5) === md && r.PTS >= 40 - Math.floor(i / 60) * 5).sort((x, y) => y.PTS - x.PTS)[0]; if (!hit) continue; const n = Math.min(p.rows.length, q.rows.length), x = pts(p.rows.slice(0, n)), y = pts(q.rows.slice(0, n)), [A, B] = E.shortNames([a, b]);
    add({ kind: 'history', players: [a, b], q: `${a} or ${b}, through the same ${f(n)} games?`, line: x === y ? 'They are level in points.' : `${x > y ? A : B} scored ${f(Math.abs(x - y))} more points.`, why: `On this day in ${hit.d.slice(0, 4)}, ${A} scored ${hit.PTS} ${hit.home ? 'against' : 'at'} ${hit.opp}.`, games: [gameSay(hit, a)], href: url(a, b, '&mode=games&n=' + n), score: quiet ? 70 : 26 }); break;
  }
  // fewer repeats of the same man, more eras and positions: each time he was on the page this week costs him
  cand.forEach((x) => { x.score -= x.players.reduce((t, n) => t + (star.get(n) || 0) * 12, 0) + seen.slice(0, 4).filter((y) => y.kind === x.kind).length * 2; });
  cand.sort((a, b) => b.score - a.score || (a.q < b.q ? -1 : 1));
  const out = [], used = new Set(), kinds = {}; for (const x of cand) { if (out.length === 4) break; if (x.players.some((n) => used.has(n)) || (kinds[x.kind] || 0) >= 2) continue; x.players.forEach((n) => used.add(n)); kinds[x.kind] = (kinds[x.kind] || 0) + 1; out.push(x); }
  const pinFile = join(root, 'data/compare-daily-pins.json'), pin = existsSync(pinFile) ? JSON.parse(readFileSync(pinFile, 'utf8')).find((x) => x.p1 in META.p && x.p2 in META.p && x.q && x.from <= day && day <= x.to) : null;
  if (pin) out.unshift({ kind: 'pin', players: [pin.p1, pin.p2], q: pin.q, line: pin.line || '', why: pin.why || 'Today’s pick.', games: [], href: url(pin.p1, pin.p2, pin.query || ''), score: 999 });
  if (!out.length) return null; out.length = Math.min(out.length, 4); out.forEach((x) => { x.score = Math.round(x.score); });
  const through = now.reduce((m, x) => { const d = x.s[x.s.length - 1].d; return d > m ? d : m; }, '0000');
  // two seasons for the blind comparison: same kind of player, numbers close enough to argue about
  const pool = []; for (const n of GREATS) { const p = await player(n); if (!p) continue; const s = E.makeSide([n], null).rs.filter((r) => r.GP >= 60 && r.y < SEASON && r.y >= 1980); s.forEach((r) => pool.push({ n, y: r.y, v: r.PTS / r.GP })); }
  let blind = null; for (let i = 0; i < 400 && !blind; i++) { const a = pool[hash(day + 'x' + i) % pool.length], b = pool[hash(day + 'y' + i) % pool.length]; if (a.n !== b.n && like(a.n, b.n) && Math.abs(a.v - b.v) < 2 && a.v > 20) blind = [{ n: a.n, y: a.y }, { n: b.n, y: b.y }]; }
  return { day, through, lead: out[0], more: out.slice(1), blind };
}

const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { past: [] }, schedule = await getJSON('schedule.json').catch(() => []), day = arg('--day') || ny(), n = +arg('--preview') || 0;
if (n) {
  // today's schedule file only has games to come, so earlier mornings have no "tonight" question
  const past = []; for (let i = n - 1; i >= 0; i--) { const d = addDay(day, -i), x = await questions(d, schedule, past); if (!x) { console.log(`\n${d}: nothing strong enough`); continue; } past.unshift(x); console.log(`\n## ${d} (games through ${x.through})`); [x.lead, ...x.more].forEach((y, k) => console.log(`${k ? '-' : '**Lead**'} ${y.q}\n    ${y.line} ${y.why}\n    chosen as: ${y.kind}, score ${y.score}${y.games.length ? `; from ${y.games.join('; ')}` : ''}\n    https://hoopsmatic.com${y.href}`)); }
} else {
  const past = [prev.day ? { day: prev.day, lead: prev.lead, more: prev.more } : null, ...(prev.past || [])].filter((x) => x && x.day < day).slice(0, 7), x = await questions(day, schedule, past);
  if (!x) { console.log(day + ': nothing strong enough, the file stays as it is'); process.exit(0); }
  const text = JSON.stringify({ ...x, past }, null, 1) + '\n'; if (process.argv.includes('--dry')) console.log(text); else { writeFileSync(OUT, text); console.log(`${day}: ${x.lead.q} (${x.lead.kind}), ${x.more.length} more`); }
}
