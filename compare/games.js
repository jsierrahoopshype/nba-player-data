        // ==========================================
        // GAME BY GAME: the same number of games, the same age, stints, last games, dates
        // The box scores are the ones Head to Head publishes (one file per 1/256 of the players). They are
        // checked against the season totals first: a season whose games don't all appear stops every view
        // that would have to count through it, so a missing season can't turn a later game into a debut.
        // ==========================================
        const H2H_DATA = (typeof location !== 'undefined' && /(^|\.)hoopsmatic\.com$/.test(location.hostname) ? '/head-to-head/data/' : 'https://jsierrahoopshype.github.io/nba-head-to-head/data/');
        // column numbers of a published game row (nba-head-to-head src/core.js, R)
        const GC = { date: 0, gid: 1, ph: 2, team: 3, opp: 4, home: 5, ts: 6, os: 7, MIN: 8, PTS: 9, REB: 10, AST: 11, STL: 12, BLK: 13, FGM: 14, FGA: 15, TOV: 16, '3P': 17, '3PA': 18, FTM: 19, FTA: 20 };
        const GSTATS = ['MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'FGM', 'FGA', 'TOV', '3P', '3PA', 'FTM', 'FTA'];
        const isoDay = n => { const s = String(n); return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8); };
        const MONTHS = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
        const sayDate = (d, year = true) => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}${year ? ', ' + d.slice(0, 4) : ''}`;

        /** The published record of one player -> { id, slug, birth, rows: [{ d, gid, po, team, opp, home, win, y, PTS, ... }] }, oldest first, no game twice. */
        function readLog(p) {
            const seen = new Set(), rows = [];
            (p.g || []).forEach(r => {
                if (seen.has(r[GC.gid])) return; seen.add(r[GC.gid]);
                const yy = +String(r[GC.gid]).slice(1, 3), o = { d: isoDay(r[GC.date]), gid: r[GC.gid], po: r[GC.ph] === 1, team: r[GC.team], opp: r[GC.opp], home: r[GC.home] === 1, win: r[GC.ts] > r[GC.os], y: (yy >= 46 ? 1900 : 2000) + yy + 1 };
                GSTATS.forEach(k => { o[k] = TRACKED[k] && o.y < TRACKED[k] ? null : r[GC[k]]; });
                rows.push(o);
            });
            rows.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.gid < b.gid ? -1 : 1));
            return { id: p.id, slug: p.s, name: p.n, birth: p.b || null, rows };
        }

        /**
         * Season by season, do the games add up to the season totals?
         * ok: same games and points. points: same games, points differ (the games can be counted). lag: the season
         * in progress, totals up to 4 games ahead or behind. gap: games missing or too many: nothing counts through it.
         */
        function checkLog(log, side, po) {
            const key = po ? 'po' : 'rs', out = new Map(), last = Math.max(0, ...log.rows.map(r => r.y)), mine = log.rows.filter(r => r.po === po);
            const years = new Set([...side[key].map(r => r.y), ...mine.map(r => r.y)]);
            [...years].sort((a, b) => a - b).forEach(y => {
                const t = side[key].find(r => r.y === y), g = mine.filter(r => r.y === y), gp = t ? t.GP : 0, pts = g.reduce((a, r) => a + (r.PTS || 0), 0);
                out.set(y, g.length === gp ? (t && t.PTS === pts ? 'ok' : 'points') : y === last && y >= CURRENT_SEASON && Math.abs(gp - g.length) <= 4 ? 'lag' : 'gap');
            });
            return out;
        }
        /** The games that can be counted from the first one on: everything before the first gap. */
        function countable(log, side, po) {
            const chk = checkLog(log, side, po), gap = [...chk].find(([, v]) => v === 'gap'), rows = log.rows.filter(r => r.po === po);
            return { rows: gap ? rows.filter(r => r.y < gap[0]) : rows, gap: gap ? gap[0] : null, chk, total: side[po ? 'po' : 'rs'].reduce((a, r) => a + (r.GP || 0), 0) };
        }

        // ---- ages ----
        const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
        const DAY = 864e5, toDay = d => Date.parse(d + 'T00:00:00Z');
        const addDays = (d, n) => new Date(toDay(d) + n * DAY).toISOString().slice(0, 10);
        /** His birthday in a year. Born on February 29: March 1 in years without one. */
        function birthdayIn(birth, year) { return birth.slice(5) === '02-29' && !isLeap(year) ? year + '-03-01' : year + birth.slice(4); }
        function exactAge(birth, day) {
            let y = +day.slice(0, 4) - +birth.slice(0, 4);
            if (day < birthdayIn(birth, +birth.slice(0, 4) + y)) y--;
            return { y, d: Math.round((toDay(day) - toDay(birthdayIn(birth, +birth.slice(0, 4) + y))) / DAY) };
        }
        const dayAtAge = (birth, y, d) => addDays(birthdayIn(birth, +birth.slice(0, 4) + y), d || 0);

        // ---- team stints ----
        /** Runs of games for one franchise: [{ code, no, from, to, n }]. A stint ends when he plays for somebody else. */
        function stints(log) {
            const out = [], no = {};
            log.rows.forEach(r => { const l = out[out.length - 1]; if (l && l.code === r.team) { l.to = r.d; l.y2 = r.y; l.n++; } else { no[r.team] = (no[r.team] || 0) + 1; out.push({ code: r.team, no: no[r.team], from: r.d, to: r.d, y1: r.y, y2: r.y, n: 1 }); } });
            out.forEach(s => { s.many = no[s.code] > 1; });
            return out;
        }

        /**
         * The games of one column for a window. w.type: games (first n) | last | through (up to an exact age) | atage (from that
         * birthday to the day before the next) | dates | team | log (all). asof: nothing after that day counts.
         * Returns { rows, err, note }: err when the window can't be counted from what is on file.
         */
        function windowGames(w, log, side, po, asof) {
            po = !!po;
            const C = countable(log, side, po), inDay = rows => (asof ? rows.filter(r => r.d <= asof) : rows), all = log.rows.filter(r => r.po === po), what = po ? 'playoff games' : 'games';
            const blocked = `${side.name}’s box scores on file don’t add up to his ${C.gap ? seasonLabel(C.gap) : ''} season total, so his ${what} can’t be counted past it.`;
            const lagged = [...C.chk.values()].includes('lag'), pts = [...C.chk].filter(([, v]) => v === 'points').map(([y]) => y);
            let rows, err = '';
            if (w.type === 'games') { rows = inDay(C.rows).slice(0, w.n); if (rows.length < w.n && C.gap) err = blocked; else if (rows.length < w.n) err = `${side.name} has played ${plural(rows.length, po ? 'playoff game' : 'game')}${asof ? ' by ' + sayDate(asof) : ''}, fewer than ${w.n.toLocaleString('en-US')}.`; }
            else if (w.type === 'last') { rows = inDay(all).slice(-w.n); const ys = new Set(rows.map(r => r.y)); if ([...ys].some(y => C.chk.get(y) === 'gap')) err = blocked; }
            else if (w.type === 'through' || w.type === 'atage') {
                if (!log.birth) return { rows: [], err: `No birth date on file for ${side.name}.` };
                const from = w.type === 'atage' ? dayAtAge(log.birth, w.y) : '0000', to = w.type === 'atage' ? addDays(dayAtAge(log.birth, w.y + 1), -1) : dayAtAge(log.birth, w.y, w.d);
                rows = inDay(all).filter(r => r.d >= from && r.d <= to);
                if (C.gap && (w.type === 'through' ? all.some(r => r.y >= C.gap && r.d <= to) : rows.some(r => C.chk.get(r.y) === 'gap'))) err = blocked;
                if (!rows.length && !err) err = `${side.name} has no ${what} ${w.type === 'atage' ? 'at' : 'through'} that age.`;
            } else {
                rows = inDay(all);
                if (w.type === 'dates') rows = rows.filter(r => r.d >= w.from && r.d <= w.to);
                if (w.type === 'team') { const s = stints({ rows: log.rows }).filter(x => x.code === w.code && (!w.no || x.no === w.no)); rows = rows.filter(r => s.some(x => r.d >= x.from && r.d <= x.to && r.team === x.code)); }
                if ([...new Set(rows.map(r => r.y))].some(y => C.chk.get(y) === 'gap')) err = blocked;
                if (!rows.length && !err) err = `${side.name} has no ${what} on file there.`;
            }
            const note = [], ys = new Set(rows.map(r => r.y));
            if (pts.some(y => ys.has(y))) note.push(`${side.name}: points in the box scores differ slightly from the official total for ${spans(pts.filter(y => ys.has(y)))}.`);
            if (lagged && rows.some(r => C.chk.get(r.y) === 'lag')) note.push(`${side.name}: box scores through ${sayDate(log.rows[log.rows.length - 1].d)}.`);
            return { rows: err ? [] : rows, err, note, lastDay: rows.length ? rows[rows.length - 1].d : null };
        }

        /** Totals of a list of games. c[k]: { n, have } (have: games in which the number was kept). */
        function addGames(rows) {
            const t = { g: rows.length, w: rows.filter(r => r.win).length, c: {} };
            GSTATS.forEach(k => { const v = rows.filter(r => r[k] !== null && r[k] !== undefined); t.c[k] = { n: v.reduce((a, r) => a + r[k], 0), have: v.length }; });
            const big = r => ['PTS', 'REB', 'AST', 'STL', 'BLK'].filter(k => r[k] >= 10).length;
            t.g30 = rows.filter(r => r.PTS >= 30).length; t.g40 = rows.filter(r => r.PTS >= 40).length; t.dd = rows.filter(r => big(r) >= 2).length; t.td = rows.filter(r => big(r) >= 3).length;
            t.high = rows.length ? rows.reduce((a, r) => ((r.PTS || 0) > (a.PTS || 0) ? r : a)) : null;
            return t;
        }
        const GAME_ROWS = [
            ['Per game', [['mpg', 'Minutes', 'avg', 'MIN'], ['ppg', 'Points', 'avg', 'PTS'], ['rpg', 'Rebounds', 'avg', 'REB'], ['apg', 'Assists', 'avg', 'AST'], ['spg', 'Steals', 'avg', 'STL'], ['bpg', 'Blocks', 'avg', 'BLK'], ['tpg', 'Turnovers', 'avg', 'TOV', 'low'], ['3pg', '3-pointers made', 'avg', '3P']]],
            ['Shooting', [['ts', 'True shooting', 'ts'], ['fg', 'Field goal %', 'pct', 'FGM', 'high', 'FGA'], ['ft', 'Free throw %', 'pct', 'FTM', 'high', 'FTA'], ['tp', 'Three-point %', 'pct', '3P', 'high', '3PA']]],
            ['Totals', [['g', 'Games', 'games'], ['pts', 'Points', 'total', 'PTS'], ['reb', 'Rebounds', 'total', 'REB'], ['ast', 'Assists', 'total', 'AST'], ['stl', 'Steals', 'total', 'STL'], ['blk', 'Blocks', 'total', 'BLK'], ['tov', 'Turnovers', 'total', 'TOV', 'low'], ['3pm', '3-pointers made', 'total', '3P']]],
            ['Big games', [['g30', '30-point games', 'count', 'g30'], ['g40', '40-point games', 'count', 'g40'], ['dd', 'Double-doubles', 'count', 'dd'], ['td', 'Triple-doubles', 'count', 'td'], ['high', 'Most points in a game', 'high']]],
            ['His team', [['win', 'Team won', 'win']]]
        ];
        /** The same shape as compareSides(), for columns made of games. */
        function compareGames(totals) {
            const cats = {};
            GAME_ROWS.forEach(([sec, list]) => {
                cats[sec] = [];
                list.forEach(([id, label, kind, k, dir, att]) => {
                    const unit = /ts|pct|win/.test(kind) ? '%' : '', d = { id: 'g-' + id, label, name: label, kind, dec: /avg|ts|pct|win/.test(kind) ? 1 : 0, unit, dir: dir || 'high', section: sec, family: 'Basketball', src: 'box scores', agg: kind === 'avg' ? 'total divided by games' : kind === 'pct' ? 'makes divided by attempts' : 'sum', more: '' };
                    const cells = totals.map(t => {
                        if (kind === 'games') return cell(t.g); if (kind === 'count') return cell(t[k]);
                        if (kind === 'win') return t.g ? cell(t.w / t.g * 100, { sub: `${t.w}-${t.g - t.w}` }) : cell(null);
                        if (kind === 'high') return t.high ? cell(t.high.PTS, { sub: `${t.high.home ? 'vs.' : 'at'} ${t.high.opp}, ${sayDate(t.high.d)}` }) : cell(null);
                        const need = kind === 'ts' ? 'FGA' : att || k, x = t.c[need];
                        if (!x.have) return cell(null, { st: 'untracked' });
                        const part = x.have < t.g, sub = part ? `kept in ${x.have.toLocaleString('en-US')} of ${plural(t.g, 'game')}` : '';
                        if (kind === 'total') return cell(x.n, { part, floor: part, sub });
                        if (kind === 'avg') return cell(x.n / x.have, { part, sub });
                        if (kind === 'ts') { const a = 2 * (t.c.FGA.n + 0.44 * t.c.FTA.n); return a && !part ? cell(t.c.PTS.n / a * 100) : cell(null); }
                        return x.n ? cell(t.c[k].n / x.n * 100, { part, sub }) : cell(null, { st: 'none' });
                    });
                    const dec = decimalsFor(d, cells), L = rowLeaders(d, cells);
                    if (kind === 'games' || cells.some(c => c.n)) cats[sec].push({ id: d.id, d, metric: label, cells, vals: cells.map(c => c.n === null ? null : formatCell(d, c, dec)), text: cells.map(c => formatCell(d, c, dec)), lead: L.lead, tie: L.tie, why: L.why });
                });
                if (!cats[sec].length) delete cats[sec];
            });
            return cats;
        }

        // ---- what is counted by season, next to a count of games ----
        /**
         * The finished seasons that fit whole inside a list of games: every game he played that season is in it. A team stint
         * (team: true) also takes the season he joined in, when he finished it there. The season in progress never counts.
         */
        function wholeSeasons(rows, log, po, team) {
            const mine = new Set(rows.map(r => r.gid)), out = new Set();
            [...new Set(rows.map(r => r.y))].forEach(y => {
                const all = log.rows.filter(r => r.y === y && r.po === po); if (y >= CURRENT_SEASON || !all.length) return;
                if (team ? mine.has(all[all.length - 1].gid) : all.every(r => mine.has(r.gid))) out.add(y);
            });
            return out;
        }
        /**
         * Honors, award votes, salaries, season highs, 2K ratings and the playoffs of those seasons, in compareSides() shape.
         * Averages and totals of the games counted are left to compareGames(). {} when one of them has no whole season in it.
         */
        function seasonCats(names, years, po) {
            if (years.some(y => !y.size)) return {};
            const c = compareSides(names.map((n, i) => makeSide([n], years[i])), (sec, src) => sec === 'DRAFT COMBINE' || sec === 'SIGNATURE SHOES' || src === 'All-Star.csv'), out = {};
            Object.keys(c).forEach(k => {
                const dup = k === 'NBA CAREER AVERAGES' || k === 'NBA CAREER TOTALS';
                if (po && dup) return;
                const l = c[k].filter(x => po ? x.d.phase === 'po' || ['NBA Champion', 'Finals MVP', 'Conference Finals MVP'].includes(x.d.name) : !dup || x.d.phase === 'po');
                if (l.length) out[dup ? k.replace('NBA CAREER', 'PLAYOFF') : k] = l;
            });
            return out;
        }

        // ---- best stretch of seasons ----
        /**
         * His best n league seasons in a row by points, rebounds or assists per game. Every season in the run has to be there
         * (no gap year) with at least half of the most games anybody played that season, and be finished.
         */
        function bestStretch(side, n, col, league) {
            const by = new Map(side.rs.map(r => [r.y, r])), ok = y => { const r = by.get(y), lg = league[y]; return r && lg && y < CURRENT_SEASON && r[col] !== null && r.GP >= lg[3] / 2; };
            let best = null;
            by.forEach((_, y) => {
                const ys = Array.from({ length: n }, (_, i) => y + i);
                if (!ys.every(ok)) return;
                const gp = ys.reduce((t, q) => t + by.get(q).GP, 0), v = ys.reduce((t, q) => t + by.get(q)[col], 0) / gp;
                if (!best || v > best.v) best = { years: ys, v, gp };
            });
            return best;
        }

        // ---- the chart ----
        const CHART_STATS = [['PTS', 'Points'], ['REB', 'Rebounds'], ['AST', 'Assists'], ['ppg', 'Points per game'], ['ts', 'True shooting %'], ['3P', '3-pointers made']];
        /** Running numbers, one point a game: [[x, value, row index]]. align: game | age | season. The line stops where the data does. */
        function runningSeries(rows, stat, align, birth) {
            const out = []; let a = 0, b = 0, g = 0; const first = {}; let no = 0, last = null;
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i];
                if (r.y !== last) { no++; last = r.y; first[r.y] = { no, i }; }
                if (stat === 'ts') { if (r.FGA === null || r.FTA === null) break; a += r.PTS; b += 2 * (r.FGA + 0.44 * r.FTA); } else { const v = r[stat === 'ppg' ? 'PTS' : stat]; if (v === null || v === undefined) { if (!out.length) return []; break; } a += v; }
                g++;
                const x = align === 'game' ? g : align === 'age' ? (() => { const e = exactAge(birth, r.d); return e.y + e.d / 365.25; })() : first[r.y].no - 1 + (i - first[r.y].i + 1) / Math.max(1, rows.filter(q => q.y === r.y).length);
                out.push([x, stat === 'ppg' ? a / g : stat === 'ts' ? (b ? a / b * 100 : 0) : a, i]);
            }
            return out;
        }
        /** Two lines by game number: how often the lead changed hands, and where. Level stretches don't count as a change. */
        function leadChanges(A, B) {
            const out = []; let who = 0;
            for (let i = 0; i < Math.min(A.length, B.length); i++) { const s = Math.sign(A[i][1] - B[i][1]); if (s && s !== who) { if (who) out.push({ n: i + 1, to: s > 0 ? 0 : 1 }); who = s; } }
            return out;
        }
