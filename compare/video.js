        // ==========================================
        // THE NEW COMPARISONS, IN THE VIDEO AND IMAGE GENERATOR
        // Built into nba-comparison-video-extras.js with engine.js, games.js and radar.js, so a video and the
        // page at /compare can't disagree. nba-comparison-video-generator.html asks window.HM_VIDEO at a few
        // places (search for HM_VIDEO there); for the comparison types it always had, and with both extra
        // blocks off, every answer is "nothing to add" and it works as it did before this file existed.
        // ==========================================
        const BASE = 'https://jsierrahoopshype.github.io/nba-player-data/', $id = id => document.getElementById(id), num0 = id => parseInt($id(id).value, 10), int = n => Math.round(n).toLocaleString('en-US');
        const TYPES = [['hm-games', 'Same number of games'], ['hm-through', 'Through the same exact age'], ['hm-last', 'Last games'], ['hm-team', 'With one team'], ['hm-stretch', 'Best seasons in a row'], ['hm-playoffs', 'Playoff careers']];
        const owns = t => TYPES.some(x => x[0] === t), byGame = t => ['hm-games', 'hm-through', 'hm-last', 'hm-team'].includes(t), type = () => $id('comparisonType').value;
        const tryJSON = async u => { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }, once = {}, load = u => once[u] = once[u] || tryJSON(u).catch(e => { delete once[u]; throw e; });
        const logs = {}; let ranks = null, league = null, teams = {}, ready = '';

        /** The player's box scores, or null when Head to Head has none for him. */
        async function loadLog(name) {
            if (name in logs) return logs[name];
            const s = [...name].map(c => (/[a-zA-Z0-9]/.test(c) ? c.toLowerCase() : '_')).join(''), l = ((await load(BASE + 'players/' + (s[0] === '_' ? 'p' : '') + s + '.json')).links || {})[name]; if (!l) return (logs[name] = null);
            let id = parseInt(l.hs, 10); if (!id) { const r = (await load(H2H_DATA + 'search.json')).find(x => x[2] === l.hub); if (!r) return (logs[name] = null); id = r[0]; }
            const p = (await load(H2H_DATA + 'players/bucket-' + String(id % 256).padStart(3, '0') + '.json'))[id]; return (logs[name] = p && p.s === l.hub ? readLog(p) : null);
        }
        const teamOf = (code, y) => { const t = (teams[code] || []).find(x => y - 1 >= x[0] && y - 1 <= x[1]); return t ? t[2] : code; };
        function slice(names) { const d = pageData(); if (!CURRENT_SEASON) CURRENT_SEASON = (d.rsStats || []).reduce((m, r) => Math.max(m, Number(r.YEAR) || 0), 0); const by = (k, f) => (d[k] || []).filter(r => names.includes(r[f] || r.NAME)); playerData = Object.assign({}, d, { rsStats: by('rsStats', 'PLAYER'), poStats: by('poStats', 'PLAYER'), awards: by('awards', 'PLAYER / COACH'), awardVotes: by('awardVotes', 'PLAYER'), salaries: by('salaries', 'PLAYER'), nba2k: (d.nba2k || []).filter(r => names.includes(r['Full Name']) || names.includes(r['First Name'] + ' ' + r['Last Name'])), combine: by('combine', 'PLAYER') }); }
        const extra = k => $id('hmx-' + k) && $id('hmx-' + k).checked, po = () => byGame(type()) && $id('hmPhase').value === 'po';

        /** Downloads what the choice needs. Returns a message when it can't be done. images: both extra blocks are offered there. */
        async function prepare(images) {
            const t = type(), a = ['player1', 'player2'].map(i => $id(i).value.trim()); if (!owns(t) && !images && !extra('radar') && !extra('chart')) return '';
            if (a.some(n => !pagePlayers().includes(n))) return '';   // the page has its own message for that
            try {
                const jobs = [], must = byGame(t), soft = p => Promise.race([p.catch(e => { console.warn('[video extras]', e); }), new Promise(r => setTimeout(r, 8000))]);   // soft: the chart or radar is left out, the rest goes on
                if (must || images || extra('chart')) { const j = Promise.all(a.map(loadLog)).then(() => 1); jobs.push(must ? j : soft(j)); jobs.push(soft(load(H2H_DATA + 'team-names.json').then(x => { teams = x.teams || {}; }))); }
                if (images || extra('radar')) jobs.push(soft(load(BASE + 'players/ranks.json').then(x => { ranks = x; })));
                if (t === 'hm-stretch') jobs.push(load(BASE + 'players/meta.json').then(x => { league = x.league; }));
                await Promise.all(jobs);
            } catch (e) { console.error('[video extras]', e); return 'The box scores didn’t load. Try again in a moment.'; }
            ready = a.join('|'); return '';
        }

        // ---- comparison -> blocks of the generator ----
        const isThree = m => /3-pointer|three[- ]point/i.test(m), NAMES = { 'Per game': 'Per game', Shooting: 'Shooting', Totals: 'Totals', 'Big games': 'Big games', 'His team': 'Team record' };
        const SEASON_NAMES = { ACCOLADES: 'Accolades', 'NBA CAREER AVERAGES': 'Averages', 'NBA CAREER TOTALS': 'Totals', 'NBA SEASON PEAK': 'Season peaks', 'PLAYOFF SUCCESS': 'Playoff success', SALARIES: 'Salaries', 'BEST AWARDS RANKING': 'Best award finishes', 'YEARS RECEIVING VOTES': 'Years receiving votes', 'NBA 2K': 'NBA 2K ratings' };
        function blocksOf(cats, sub) {
            const out = Object.keys(cats).map((k, i) => {
                const rows = cats[k].filter(x => x.cells.every(c => c.n !== null)).map((x, j) => ({ key: 'h' + i + '|' + j, label: x.metric, v1: x.text[0], v2: x.text[1], winner: x.lead.length === 1 ? (x.lead[0] ? 'player2' : 'player1') : 'tie', three: isThree(x.metric) }));
                const l = rows.filter(r => !r.three).concat(rows.filter(r => r.three)), n = w => l.filter(r => r.winner === w).length;
                return { key: 'sec:' + k, name: k, title: NAMES[k] || SEASON_NAMES[k] || k[0] + k.slice(1).toLowerCase(), subline: sub, rows: l, why: l.length ? '' : 'no stat they both have', p1: n('player1'), p2: n('player2') };
            }).filter(b => b.rows.length);
            const boxes = [...document.querySelectorAll('#sectionFilterList .section-filter-check')], off = boxes.filter(b => !b.checked).map(b => b.value);   // "Sections to Include"
            return out.filter(b => !off.includes(b.name));
        }
        const yearsText = ys => (ys.length ? seasonLabel(Math.min(...ys)) + (ys.length > 1 && Math.min(...ys) !== Math.max(...ys) ? ' to ' + seasonLabel(Math.max(...ys)) : '') : '');
        /** What gather() of the generator returns, for one of the new types: { err } or its info with hmBlocks, hmLines, hmTag, hmTeams, hmRows. */
        function gather(s1, s2, t) {
            const names = [s1[0], s2[0]], fail = err => ({ err }); if (ready !== names.join('|')) return fail('Load the players again.');
            slice(names); const sides = names.map(n => makeSide([n], null)), P = po(), w0 = P ? 'playoff games' : 'games';
            const info = { data: { sections: [], player1Name: names[0], player2Name: names[1] }, side1: [names[0]], side2: [names[1]], isCombine: false, compType: t, season1: null, season2: null };
            if (byGame(t)) {
                const L = names.map(n => logs[n]), none = names.find((n, i) => !L[i]); if (none) return fail(`There are no box scores on file for ${none}.`);
                let W, text;
                if (t === 'hm-games' || t === 'hm-last') {
                    let n = num0('hmN'); if (t === 'hm-games' && !n) n = Math.min(...L.map((l, i) => countable(l, sides[i], P).rows.length)); if (!(n > 0)) return fail(t === 'hm-games' ? `One of them has no ${w0} on file.` : 'Type how many games.');
                    W = [0, 1].map(() => ({ type: t === 'hm-games' ? 'games' : 'last', n })); text = [0, 1].map(() => `${t === 'hm-games' ? 'First' : 'Last'} ${int(n)} ${w0}`);
                } else if (t === 'hm-through') {
                    let y = num0('hmAge'), d = num0('hmDays') || 0;
                    if (!y) { if (L.some(l => !l.birth)) return fail('No birth date on file for one of them.'); const a = L.map(l => exactAge(l.birth, l.rows[l.rows.length - 1].d)).sort((p, q) => p.y - q.y || p.d - q.d)[0]; y = a.y; d = a.d; }
                    W = [0, 1].map(() => ({ type: 'through', y, d })); text = [0, 1].map(() => `Through age ${y}${d ? ` and ${plural(d, 'day')}` : ''}`);
                } else {
                    const pick = [0, 1].map(i => $id('hmTeam' + (i + 1)).value); if (pick.some(x => !x)) return fail('Choose a team for each player.');
                    W = pick.map(x => { const [code, no] = x.split('-'); return { type: 'team', code, no: +no || 0 }; }); info.hmTeams = W.map(x => x.code);
                    text = W.map((x, i) => { const st = stints(L[i]).filter(q => q.code === x.code && (!x.no || q.no === x.no)); return st.length ? 'With the ' + teamOf(x.code, st[st.length - 1].y2) : ''; });
                }
                const g = W.map((w, i) => windowGames(w, L[i], sides[i], P, null)), bad = g.filter(x => x.err); if (bad.length) return fail(bad.map(x => x.err).join(' '));
                info.hmRows = g.map(x => x.rows); info.hmLines = text.map((x, i) => `${x} · ${yearsText(g[i].rows.map(r => r.y))}`); info.hmTag = text[0] === text[1] ? text[0] : text.join(' vs ');
                info.hmBlocks = blocksOf(compareGames(g.map(x => addGames(x.rows))), text[0] === text[1] ? text[0] : P ? 'Playoffs' : 'Regular season');
            } else if (t === 'hm-stretch') {
                const n = num0('hmRun'), by = $id('hmBy').value, best = sides.map(x => bestStretch(x, n, by, league)), no = names.filter((_, i) => !best[i]), what = { PTS: 'points', REB: 'rebounds', AST: 'assists' }[by];
                if (no.length) return fail(`${no.join(' and ')} never had ${n} seasons in a row that qualify: at least half of the season’s games in each, and no year missing.`);
                info.hmYears = best.map(b => new Set(b.years)); const part = names.map((x, i) => makeSide([x], info.hmYears[i]));
                info.hmBlocks = blocksOf(compareSides(part, (sec, src) => sec === 'DRAFT COMBINE' || sec === 'SIGNATURE SHOES' || src === 'All-Star.csv'), `Best ${n} seasons in a row by ${what} per game`);
                info.hmLines = best.map(b => `Best ${n} in a row · ${yearsText(b.years)}`); info.hmTag = `best ${n} seasons by ${what}`;
            } else {
                const c = compareSides(sides, () => false), keep = {}; Object.keys(c).forEach(k => { const l = c[k].filter(x => x.d.phase === 'po' || ['NBA Champion', 'Finals MVP', 'Conference Finals MVP'].includes(x.d.name)); if (l.length) keep[k] = l; });
                if (sides.some(x => !x.po.length)) return fail(`${names.filter((_, i) => !sides[i].po.length).join(' and ')} never played in the playoffs.`);
                info.hmBlocks = blocksOf(keep, 'Playoffs'); info.hmLines = sides.map(x => `Playoffs · ${yearsText(x.po.map(r => r.y))}`); info.hmTag = 'playoffs';
            }
            if (!info.hmBlocks.length) return fail('No comparison data found for these players.');
            return info;
        }

        // ---- the two extra blocks: drawn on the canvas, no rows, nothing added to the score ----
        const last = n => { const w = n.replace(/ (Jr\.?|Sr\.?|II|III|IV)$/, '').split(' '); return w[w.length - 1]; }, c01 = v => Math.max(0, Math.min(1, v)), ease = v => 1 - Math.pow(1 - c01(v), 3);
        /** A side's color as text: mixed toward the theme's text color, so a dark red still reads on the dark background. */
        function text(k, j) { const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), c = h(k.colors[j]), dark = h(/^#[0-9a-f]{6}$/i.test(k.th.text) ? k.th.text : '#ffffff')[0] > 127, to = dark ? 255 : 0; return 'rgb(' + c.map(v => Math.round(v + (to - v) * 0.42)).join() + ')'; }
        function radarBlock(info) {
            const b = { key: 'hm-radar', name: 'HOW THEY RANK', title: 'How they rank', subline: 'Against the league, season by season', rows: [], p1: 0, p2: 0, hold: 5 }, no = why => Object.assign(b, { why });
            if (info.isCombine || info.side1.length > 1 || info.side2.length > 1) return no('one player on each side'); if (byGame(info.compType) || info.compType === 'hm-playoffs') return no('whole regular seasons only'); if (!ranks) return no('the ranks didn’t load');
            const names = [info.side1[0], info.side2[0]]; slice(names); let ys = info.hmYears || [null, null];
            if (/Range$/.test(info.compType)) { const q = pageRange(names); ys = q.map(l => new Set(l.map(Number))); } else if (info.compType === 'season') ys = [info.season1, info.season2].map(y => new Set([parseInt(y, 10)]));
            const v = names.map((n, i) => ranksOf(makeSide([n], ys[i]), ranks, 'all')), axes = RANK_CATS.map(c => c[0]).filter(c => v.every(x => x.c[c] !== null)); if (axes.length < 3) return no('not enough stats kept for both'); b.axes = axes; b.scores = v.map(x => axes.map(c => Math.round(x.c[c])));
            b.draw = (ctx, k, y, h, sec) => {
                const S = k.S, R = Math.min(h * 0.345, k.cw * 0.3), cx = k.mid, cy = y + h * 0.495, at = (i, s) => { const a = -Math.PI / 2 + i / axes.length * 2 * Math.PI; return [cx + Math.cos(a) * R * s, cy + Math.sin(a) * R * s]; };
                const ring = f => { ctx.beginPath(); axes.forEach((_, i) => { const p = at(i, f(i)); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); };
                ctx.save(); ctx.globalAlpha *= c01(sec / 0.4); ctx.strokeStyle = k.th.line; ctx.lineWidth = 2 * S; [.25, .5, .75, 1].forEach(s => { ring(() => s); ctx.stroke(); }); axes.forEach((_, i) => { const p = at(i, 1); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p[0], p[1]); ctx.stroke(); });
                v.forEach((x, j) => { const g = ease((sec - 0.5 - j * 1.1) / 1); if (g <= 0) return; ring(i => Math.max(2, x.c[axes[i]]) / 100 * g); ctx.fillStyle = k.colors[j] + '3d'; ctx.fill(); ctx.strokeStyle = k.colors[j]; ctx.lineWidth = 6 * S; ctx.lineJoin = 'round'; ctx.stroke(); });
                axes.forEach((c, i) => {
                    const p = at(i, 1.12), side = Math.abs(p[0] - cx) < 10 * S ? 0 : p[0] > cx ? 1 : -1, a = String(b.scores[0][i]), z = String(b.scores[1][i]), up = p[1] < cy - R ? -30 * S : p[1] > cy + R * 0.85 ? 18 * S : -8 * S; ctx.textBaseline = 'middle'; ctx.textAlign = side ? (side > 0 ? 'left' : 'right') : 'center';
                    ctx.font = k.font(600, 23 * S); ctx.fillStyle = k.th.sub; ctx.fillText(c, p[0], p[1] + up);
                    ctx.globalAlpha *= c01((sec - 2.4) / 0.5); ctx.font = k.font(700, 30 * S); const wa = ctx.measureText(a).width, t = wa + 16 * S + ctx.measureText(z).width, x0 = side > 0 ? p[0] : side < 0 ? p[0] - t : p[0] - t / 2; ctx.textAlign = 'left'; ctx.fillStyle = text(k, 0); ctx.fillText(a, x0, p[1] + up + 33 * S); ctx.fillStyle = text(k, 1); ctx.fillText(z, x0 + wa + 16 * S, p[1] + up + 33 * S); ctx.globalAlpha = k.alpha * c01(sec / 0.4);
                });
                ctx.restore();
            };
            return b;
        }
        function chartBlock(info) {
            const st = $id('hmStat').value, word = CHART_STATS.find(x => x[0] === st)[1], b = { key: 'hm-chart', name: 'GAME BY GAME', title: 'Game by game', subline: word + (po() ? ', playoffs' : ', regular season'), rows: [], p1: 0, p2: 0, hold: 7.5 }, no = why => Object.assign(b, { why });
            if (info.isCombine || info.side1.length > 1 || info.side2.length > 1) return no('one player on each side'); const names = [info.side1[0], info.side2[0]];
            if (!info.hmRows && !['career', 'hm-playoffs'].includes(info.compType)) return no('careers and counts of games only'); if (names.some(n => !logs[n])) return no('no box scores on file'); slice(names);
            const P = info.compType === 'hm-playoffs' || po(), rows = info.hmRows || names.map(n => countable(logs[n], makeSide([n], null), P).rows); if (!info.hmRows) { b.subline = word + (P ? ', playoffs' : ', regular season'); const c = names.map(n => countable(logs[n], makeSide([n], null), P).gap); if (c.some(Boolean)) return no('box scores missing for part of a career'); }
            const A = rows.map(r => runningSeries(r, st, 'game', null)); if (A.some(a => a.length < 2)) return no('not enough games'); const N = Math.max(...A.map(a => a.length)), m = Math.min(...A.map(a => a.length)), rate = st === 'ppg' || st === 'ts', f = v => rate ? v.toFixed(1) + (st === 'ts' ? '%' : '') : int(v), from = rate ? Math.min(10, m - 1) : 0;
            const vals = A.flatMap(a => a.slice(from).map(p => p[1])), lo = rate ? Math.floor(Math.min(...vals) - 1) : 0, hi = Math.max(...vals) * (rate ? 1.02 : 1), end = [A[0][m - 1][1], A[1][m - 1][1]], gap = Math.abs(end[0] - end[1]);
            b.end = `After ${int(m)} games: ${f(gap) === f(0) ? 'level' : `${last(names[end[0] > end[1] ? 0 : 1])} by ${f(gap)}`}`; b.totals = end.map(f);
            b.draw = (ctx, k, y, h, sec) => {
                const S = k.S, x0 = k.cL + 10 * S, x1 = k.cR - 150 * S, y0 = y + h - 92 * S, y1 = y + 26 * S, X = g => x0 + (g - 1) / (N - 1) * (x1 - x0), Y = v => y0 - (v - lo) / (hi - lo) * (y0 - y1), T = 4.4, upto = Math.max(1, Math.round(ease(0) + c01((sec - 0.4) / T) * (N - 1)) + 1);
                ctx.save(); ctx.globalAlpha *= c01(sec / 0.4); ctx.textBaseline = 'middle'; ctx.strokeStyle = k.th.line; ctx.lineWidth = 2 * S; [lo, (lo + hi) / 2, hi].forEach(v => { ctx.beginPath(); ctx.moveTo(x0, Y(v)); ctx.lineTo(x1, Y(v)); ctx.stroke(); ctx.font = k.font(600, 19 * S); ctx.fillStyle = k.th.muted; ctx.textAlign = 'left'; ctx.fillText(f(v), x0, Y(v) - 14 * S); });
                ctx.textAlign = 'left'; ctx.fillText('Game 1', x0, y0 + 20 * S); ctx.textAlign = 'right'; ctx.fillText(int(N), x1, y0 + 20 * S);
                const heads = A.map((a, j) => { const n = Math.min(upto, a.length), step = Math.max(1, Math.floor(N / 700)); ctx.beginPath(); for (let i = Math.min(from, n - 1); i < n; i += step) { const q = a[i]; if (i === Math.min(from, n - 1)) ctx.moveTo(X(q[0]), Y(q[1])); else ctx.lineTo(X(q[0]), Y(q[1])); } const e = a[n - 1]; ctx.lineTo(X(e[0]), Y(e[1])); ctx.strokeStyle = k.colors[j]; ctx.lineWidth = 6 * S; ctx.lineJoin = 'round'; ctx.stroke(); ctx.beginPath(); ctx.arc(X(e[0]), Y(e[1]), 9 * S, 0, 7); ctx.fillStyle = k.colors[j]; ctx.fill(); return { j, x: X(e[0]), y: Y(e[1]), v: e[1] }; });
                const near = Math.abs(heads[0].y - heads[1].y) < 34 * S && Math.abs(heads[0].x - heads[1].x) < 150 * S, top = heads[0].y <= heads[1].y ? 0 : 1, mid = (heads[0].y + heads[1].y) / 2;
                heads.forEach(q => { const ly = near ? mid + (q.j === top ? -18 : 18) * S : q.y; ctx.font = k.font(700, 28 * S); const over = m < N && A[q.j].length === m && sec > T * (m / N); ctx.textAlign = over ? 'right' : 'left'; ctx.fillStyle = text(k, q.j); ctx.fillText(f(q.v), q.x + (over ? -14 : 18) * S, over ? q.y + (end[q.j] >= end[1 - q.j] ? -26 : 34) * S : ly); });   // the shorter line's number stays off the longer line
                if (sec > T + 0.4) { ctx.globalAlpha *= c01((sec - T - 0.4) / 0.5); if (m < N) { ctx.setLineDash([8 * S, 8 * S]); ctx.strokeStyle = k.th.muted; ctx.lineWidth = 2 * S; ctx.beginPath(); ctx.moveTo(X(m), y1); ctx.lineTo(X(m), y0); ctx.stroke(); ctx.setLineDash([]); } ctx.textAlign = 'center'; ctx.font = k.font(700, 32 * S); ctx.fillStyle = k.th.text; ctx.fillText(b.end, k.mid, y0 + 58 * S); }
                ctx.restore();
            };
            return b;
        }
        /** The blocks the generator asked for, plus the extra ones: those ticked for a video, both on offer for images. */
        function addExtras(blocks, info, images) { const out = blocks.slice(); if (images || extra('chart')) out.push(chartBlock(info)); if (images || extra('radar')) out.push(radarBlock(info)); return out; }

        // ---- the controls ----
        const TEAM_KEY = () => ['player1', 'player2'].map(i => $id(i).value.trim());
        async function fillTeams() {
            if (type() !== 'hm-team') return; const n = TEAM_KEY(); if (n.some(x => !pagePlayers().includes(x))) return; if (await prepare(false)) return;
            n.forEach((x, i) => { const el = $id('hmTeam' + (i + 1)), was = el.value, l = logs[x]; if (el.dataset.of === x) return; el.dataset.of = x; el.innerHTML = l ? stints(l).map(s => `<option value="${s.code}-${s.no}">${hmEsc(teamOf(s.code, s.y2))}, ${seasonLabel(s.y1)}${s.y2 !== s.y1 ? ' to ' + seasonLabel(s.y2) : ''}</option>`).join('') : '<option value="">No box scores on file</option>'; if (was && [...el.options].some(o => o.value === was)) el.value = was; else if (l) { const s = stints(l).sort((p, q) => q.n - p.n)[0]; el.value = s.code + '-' + s.no; } });
        }
        function sync() {
            const t = type(), on = owns(t), show = (id, v) => { $id(id).style.display = v ? '' : 'none'; }; show('hmPanel', on); if (!on) return;
            show('hmRowN', t === 'hm-games' || t === 'hm-last'); $id('hmNLabel').textContent = t === 'hm-games' ? 'How many games (empty: as many as the shorter career)' : 'How many games'; if (t === 'hm-last' && !$id('hmN').value) $id('hmN').value = 82;
            show('hmRowAge', t === 'hm-through'); show('hmRowTeam', t === 'hm-team'); show('hmRowRun', t === 'hm-stretch'); show('hmRowPhase', byGame(t)); fillTeams();
        }
        function controls() {
            const sel = $id('comparisonType'), g = document.createElement('optgroup'); g.label = 'New style only'; g.innerHTML = TYPES.map(([v, t]) => `<option value="${v}">${t}</option>`).join(''); sel.appendChild(g);
            const box = document.createElement('div'); box.className = 'setting-group'; box.id = 'hmPanel'; box.style.cssText = 'grid-column:1/-1;display:none'; const f = (id, inner) => `<div id="${id}" class="range-inputs" style="margin-bottom:10px">${inner}</div>`, inp = (id, label, more) => `<div><label for="${id}"${id === 'hmN' ? ' id="hmNLabel"' : ''}>${label}</label><input type="number" id="${id}" ${more}></div>`;
            box.innerHTML = f('hmRowN', inp('hmN', 'How many games', 'min="1" max="2000"')) + f('hmRowAge', inp('hmAge', 'Age (empty: as old as the younger one is now)', 'min="17" max="50"') + inp('hmDays', 'and days', 'min="0" max="365"')) + f('hmRowTeam', [1, 2].map(i => `<div><label for="hmTeam${i}">Team for player ${i}</label><select id="hmTeam${i}"></select></div>`).join(''))
                + f('hmRowRun', inp('hmRun', 'Seasons in a row', 'min="2" max="10" value="5"') + '<div><label for="hmBy">Chosen by</label><select id="hmBy"><option value="PTS">Points per game</option><option value="REB">Rebounds per game</option><option value="AST">Assists per game</option></select></div>') + f('hmRowPhase', '<div><label for="hmPhase">Games</label><select id="hmPhase"><option value="rs">Regular season</option><option value="po">Playoffs</option></select></div>');
            $id('rangeSettingsGroup').after(box);
            const x = document.createElement('div'); x.className = 'settings-section'; x.id = 'hmExtras'; x.innerHTML = `<h3>Extra blocks <span style="font-weight:400;font-size:13px;color:#888">(New style)</span></h3><div class="ns-controls"><label class="ns-check"><input type="checkbox" id="hmx-chart"> Game-by-game chart</label><div class="ns-group"><label for="hmStat">Chart of</label><select id="hmStat">${CHART_STATS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div><label class="ns-check"><input type="checkbox" id="hmx-radar"> How they rank (radar)</label></div><div class="ns-hint">They close the video before the final score and don’t change it. For images, tick them in the list of blocks.</div>`;
            $id('sectionFilterSection').before(x);
            sel.addEventListener('change', () => { $id('sectionFilterList').innerHTML = ''; sync(); }); ['player1', 'player2'].forEach(i => ['change', 'blur'].forEach(e => $id(i).addEventListener(e, () => setTimeout(sync, 250)))); document.addEventListener('click', e => { if (e.target.closest('.autocomplete-suggestions')) setTimeout(sync, 50); });
            $id('hmStat').addEventListener('change', () => { if ($id('nsImagePanel').classList.contains('active') && window.NS_NEWSTYLE.state.loaded) window.NS_NEWSTYLE.loadImageData(); });
            // "Load sections for these players" lists the new comparisons' own sections
            const old = window.loadSectionFilterList; window.loadSectionFilterList = async function () {
                if (!owns(type())) return old.apply(this, arguments); $id('sectionFilterList').innerHTML = ''; const e = await prepare(false); if (e) return window.showStatus(e, 'error'); const i = window.NS_NEWSTYLE.gather(false); if (i.err) return window.showStatus(i.err, 'error');
                $id('sectionFilterList').innerHTML = '<div class="section-filter-hint">Uncheck any section to exclude it from the video and the score.</div>' + i.hmBlocks.map(b => `<label><input type="checkbox" class="section-filter-check" value="${hmEsc(b.name)}" checked> ${hmEsc(b.title)}</label>`).join('');
            };
            // Classic has no screen for the new comparisons: say so instead of rendering whole careers
            window.addEventListener('click', e => { const b = $id('generateBtn'); if (!b || !b.contains(e.target) || !owns(type()) || window.NS_NEWSTYLE.state.style === 'new') return; e.stopImmediatePropagation(); e.preventDefault(); window.showStatus('This comparison needs the New style. Classic does the first five types.', 'error'); }, true);
            sync();
        }
        /** ?type=hm-games&n=500 | hm-through&age=25&days=40 | hm-last&n=82 | hm-team&t1=MIA-1&t2=CLE-2 | hm-stretch&n=5&by=PTS, &ph=po, &chart=PTS, &radar=1 */
        async function fromAddress() {
            const q = new URLSearchParams(location.search), t = q.get('type'), set = (id, v) => { if (v && $id(id)) $id(id).value = v; };
            if (q.get('radar') === '1') $id('hmx-radar').checked = true; if (q.get('chart')) { $id('hmx-chart').checked = true; set('hmStat', q.get('chart')); } if (!owns(t)) return;
            set(t === 'hm-stretch' ? 'hmRun' : 'hmN', q.get('n')); set('hmAge', q.get('age')); set('hmDays', q.get('days')); set('hmBy', q.get('by')); set('hmPhase', q.get('ph')); sync(); if (t === 'hm-team') { await fillTeams(); set('hmTeam1', q.get('t1')); set('hmTeam2', q.get('t2')); }
        }
        window.HM_VIDEO = { owns, prepare, gather, addExtras, fromAddress };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', controls); else controls();
