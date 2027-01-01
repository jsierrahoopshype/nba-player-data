        // The one HoopsMatic look: nba-headshots face-fill up to 64px, face-fill-320 above that,
        // on a light grey disc. A player without a file gets no face and no initials, only the
        // same empty space, so the names stay level (none at all when nobody there has a photo).
        const HM_HUB = 'https://hoopsmatic.com/head-to-head/player/';
        const HS_FILL = 'https://jsierrahoopshype.github.io/nba-headshots/players/headshots/face-fill/';
        const HS_FILL_320 = 'https://jsierrahoopshype.github.io/nba-headshots/players/headshots/face-fill-320/';
        const HS_ERR = "this.onerror=null;this.parentNode.classList.add('none');this.remove()";
        function hmEsc(v) {
            return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        }
        // His Head to Head page on HoopsMatic, or '' when there is none.
        function playerPageUrl(name) {
            const l = playerLinks[name];
            return l && l.hub && /^[a-z0-9-]+$/.test(l.hub) ? HM_HUB + l.hub + '/' : '';
        }
        // A face disc (cls 'ph' with a size, or 'f' / 'fm'); a link to his page when he has one.
        function playerFace(name, cls, size) {
            const l = playerLinks[name] || {}, url = playerPageUrl(name);
            const st = size ? ` style="--s:${size}px"` : '';
            if (!(l.hs && /^[0-9a-z-]+$/.test(l.hs))) return cls === 'fm' ? '' : `<span class="${cls} none"${st}></span>`;
            const img = `<img src="${(size > 64 ? HS_FILL_320 : HS_FILL) + l.hs}.webp" alt="${hmEsc(name)}"${cls === 'ph' ? '' : ' loading="lazy"'} onerror="${HS_ERR}">`;
            return url
                ? `<a class="${cls}"${st} href="${url}" title="${hmEsc(name)} on HoopsMatic" aria-label="${hmEsc(name)}">${img}</a>`
                : `<span class="${cls}"${st}>${img}</span>`;
        }
        // The players behind a side are in S.cols.
        const $ = id => document.getElementById(id);
        const jsonAttr = o => hmEsc(JSON.stringify(o));

        // ==========================================
        // STATE. One object says what is on the page; go() is the only thing that changes it, and everything
        // (title, address, finding, tables, chart, next comparisons, share) is drawn from it in one pass.
        //   cols: [{ names: [..] }]   w: { type, cols: [params of each column] }   po: playoffs   asof: 'YYYY-MM-DD' or null
        // ==========================================
        const SEASON_TYPES = ['career', 'seasons', 'ages', 'calendar', 'stretch'], GAME_TYPES = ['games', 'last', 'through', 'atage', 'dates', 'team', 'log'];
        const CAREER = { type: 'career', cols: [] };
        let bare = false, bareState = null;   // bare: /compare itself, with a pair of our choosing; the address stays as it is
        let S = null, R = null, seq = 0, slide = null;   // S: what is asked for; R: what is drawn
        const pk = (w, i) => (w.cols && (w.cols[i] || w.cols[0])) || {};
        const isGames = s => GAME_TYPES.includes(s.w.type) || !!(s.asof && s.w.type === 'career');
        const OWN = ['p1', 'p2', 'p3', 'p4', 'mode', 'from', 'to', 'from2', 'to2', 'from3', 'to3', 'from4', 'to4', 'n', 'age', 'days', 'start', 'end', 'start2', 'end2', 'start3', 'end3', 'start4', 'end4', 't1', 't2', 't3', 't4', 'by', 'ph', 'asof', 'at'];

        /** The address of a state. The first parameters and their names are the ones links have always had. */
        function stateQuery(s) {
            const q = new URLSearchParams(), w = s.w, suf = i => (i ? String(i + 1) : ''), same = k => w.cols.every(c => JSON.stringify(c) === JSON.stringify(w.cols[0])) || k;
            s.cols.forEach((c, i) => q.set('p' + (i + 1), c.names.join(',')));
            if (w.type !== 'career' && w.type !== 'log') {
                q.set('mode', w.type);
                const P = i => pk(w, i), each = (a, b) => s.cols.forEach((_, i) => { if (!i || !same()) { q.set(a + suf(i), P(i)[b[0]]); } });
                if (['seasons', 'ages', 'calendar'].includes(w.type)) s.cols.forEach((_, i) => { if (!i || !same()) { q.set('from' + suf(i), P(i).from); q.set('to' + suf(i), P(i).to); } });
                else if (w.type === 'games') q.set('n', w.auto ? 'auto' : P(0).n);
                else if (w.type === 'last') q.set('n', P(0).n);
                else if (w.type === 'through') { q.set('age', P(0).y); if (P(0).d) q.set('days', P(0).d); }
                else if (w.type === 'atage') q.set('age', P(0).y);
                else if (w.type === 'dates') s.cols.forEach((_, i) => { if (!i || !same()) { q.set('start' + suf(i), P(i).from); q.set('end' + suf(i), P(i).to); } });
                else if (w.type === 'team') s.cols.forEach((_, i) => q.set('t' + (i + 1), P(i).code + (P(i).no ? '-' + P(i).no : '')));
                else if (w.type === 'stretch') { q.set('n', P(0).n); q.set('by', P(0).by.toLowerCase()); }
            }
            if (s.po) q.set('ph', 'po');
            if (s.asof) q.set('asof', s.asof);
            return q;
        }
        // Commas between combined players and spaces as the site's own links write them.
        const stateURL = s => '/compare?' + stateQuery(s).toString().replace(/%2C/g, ',').replace(/\+/g, '%20');
        const pageURL = s => location.pathname + '?' + stateURL(s).split('?')[1];   // the same page wherever it is served
        const ISO = /^(19|20)\d\d-\d\d-\d\d$/;

        /** Reads an address. { s } or { err } (a name we don't have) or null (no players in it). */
        function readQuery(q) {
            const cols = [], bad = [];
            ['p1', 'p2', 'p3', 'p4'].forEach(k => {
                const v = (q.get(k) || '').trim(); if (!v) return;
                const names = []; v.split(',').map(x => x.trim()).filter(Boolean).forEach(n => { const f = findPlayerName(n); if (!f) bad.push(n); else if (!names.includes(f)) names.push(f); });
                if (names.length) cols.push({ names });
            });
            if (bad.length) return { err: bad, cols };
            if (!cols.length) return null;
            const int = k => { const n = parseInt(q.get(k), 10); return Number.isFinite(n) ? n : null; }, suf = i => (i ? String(i + 1) : ''), mode = q.get('mode');
            const per = f => cols.map((_, i) => f(suf(i), i) || f('', 0)), all = v => v.every(Boolean) ? v : null;
            let w = null;
            if (['seasons', 'ages', 'calendar'].includes(mode)) w = all(per(x => { const a = int('from' + x), b = int('to' + x); return a !== null && b !== null ? { from: a, to: b } : null; }));
            else if (mode === 'games') { if (q.get('n') === 'auto') return { s: { cols, w: { type: 'games', auto: true, cols: [{ n: 0 }] }, po: q.get('ph') === 'po', asof: ISO.test(q.get('asof')) ? q.get('asof') : null }, at: int('at') }; w = int('n') > 0 ? [{ n: Math.min(int('n'), 2000) }] : null; }
            else if (mode === 'last') w = int('n') > 0 ? [{ n: Math.min(int('n'), 500) }] : null;
            else if (mode === 'through') w = int('age') ? [{ y: int('age'), d: Math.min(Math.max(int('days') || 0, 0), 365) }] : null;
            else if (mode === 'atage') w = int('age') ? [{ y: int('age') }] : null;
            else if (mode === 'dates') w = all(per(x => { const a = q.get('start' + x), b = q.get('end' + x); return ISO.test(a) && ISO.test(b) ? { from: a, to: b } : null; }));
            else if (mode === 'team') w = all(cols.map((_, i) => { const m = /^([A-Z]{2,3})(?:-(\d))?$/.exec((q.get('t' + (i + 1)) || '').toUpperCase()); return m ? { code: m[1], no: m[2] ? +m[2] : 0 } : null; }));
            else if (mode === 'stretch') w = [3, 5].includes(int('n')) ? [{ n: int('n'), by: { reb: 'REB', ast: 'AST' }[q.get('by')] || 'PTS' }] : null;
            return { s: { cols, w: w ? { type: mode, cols: w } : CAREER, po: q.get('ph') === 'po', asof: ISO.test(q.get('asof')) ? q.get('asof') : null }, at: int('at') };
        }

        /** Why a selection can't be compared, in words, or ''. */
        function problem(s) {
            if (s.cols.length < 2) return 'Pick a second player.';
            const group = s.cols.some(c => c.names.length > 1);
            if (group && s.cols.length > 2) return 'Combined players work with two sides. Remove the added column, or the players added to a side.';
            if (group && s.w.type !== 'career') return 'Combined players are compared over whole careers only.';
            const seen = {};
            for (let i = 0; i < s.cols.length; i++) for (const n of s.cols[i].names) {
                if (!(n in seen)) { seen[n] = i; continue; }
                if (group) return n + ' is on both sides.';
                if (JSON.stringify(pk(s.w, i)) === JSON.stringify(pk(s.w, seen[n]))) return `To compare ${n} with himself, give each column a different period.`;
            }
            if (['seasons', 'ages', 'calendar', 'dates'].includes(s.w.type) && s.cols.some((_, i) => pk(s.w, i).from > pk(s.w, i).to)) return 'The start has to come before the end.';
            return '';
        }

        // ---- box scores ----
        const logs = {}, buckets = {}; let searchIndex = null, teamNames = null;
        async function h2hJSON(path) { const r = await cmpFetchJSON(H2H_DATA + path); if (!r.json) throw new Error('HTTP ' + r.status + ' for ' + path); return r.json; }
        async function loadLog(name) {
            if (logs[name]) return logs[name];
            const l = playerLinks[name]; if (!l) return null;   // not in Head to Head: no box scores we can be sure are his
            let id = parseInt(l.hs, 10);
            if (!id) { searchIndex = searchIndex || h2hJSON('search.json').catch(e => { searchIndex = null; throw e; }); const row = (await searchIndex).find(r => r[2] === l.hub); if (!row) return null; id = row[0]; }
            const f = 'players/bucket-' + String(id % 256).padStart(3, '0') + '.json';
            buckets[f] = buckets[f] || h2hJSON(f).catch(e => { delete buckets[f]; throw e; });
            const p = (await buckets[f])[id];
            return (logs[name] = p && p.s === l.hub ? readLog(p) : null);
        }
        async function loadTeams() { if (!teamNames) teamNames = (await h2hJSON('team-names.json').catch(() => ({ teams: {} }))).teams || {}; return teamNames; }
        const teamName = (code, y) => { const t = ((teamNames || {})[code] || []).find(x => y - 1 >= x[0] && y - 1 <= x[1]); return t ? t[2] : code; };   // his team's name that season

        // ==========================================
        // FROM A STATE TO WHAT THE PAGE SAYS
        // ==========================================
        const UNIT = { seasons: 'Seasons', ages: 'Ages' };
        const range = (a, b) => (a === b ? String(a) : a + '–' + b);
        /** The period in words: of the whole comparison, or of one column. */
        function periodText(s, i) {
            const w = s.w, P = pk(w, i || 0), po = s.po ? 'playoff games' : 'games', n = x => x.toLocaleString('en-US');
            const t = { career: s.asof ? 'Careers' : 'Careers', log: 'Careers', seasons: P.from === P.to ? (P.from === 1 ? 'Rookie seasons' : 'Season ' + P.from) : P.from === 1 ? `First ${P.to} seasons` : `Seasons ${range(P.from, P.to)}`, ages: P.from === P.to ? `Season at age ${P.from}` : `Seasons at ages ${range(P.from, P.to)}`,
                calendar: P.from === P.to ? `${seasonLabel(P.from)} season` : `${seasonLabel(P.from)} to ${seasonLabel(P.to)}`, games: `First ${n(P.n || 0)} ${po}`, last: `Last ${n(P.n || 0)} ${po}`, through: `Through age ${P.y}${P.d ? ` and ${plural(P.d, 'day')}` : ''}`, atage: `At age ${P.y}`,
                dates: ISO.test(P.from) ? `${sayDate(P.from)} to ${sayDate(P.to)}` : '', team: P.code ? teamName(P.code, P.y || CURRENT_SEASON) : '', stretch: `Best ${P.n} seasons in a row` }[w.type];
            return t;
        }
        const asym = s => s.w.type === 'team' || (['seasons', 'ages', 'calendar', 'dates'].includes(s.w.type) && s.cols.some((_, i) => JSON.stringify(pk(s.w, i)) !== JSON.stringify(pk(s.w, 0))));
        /** Column names for headers: last names, or the period when the same player is there twice. */
        function colNames(s) {
            const full = s.cols.map(c => c.names.join(' + ')), twice = new Set(full).size < full.length, short = s.cols.map(c => c.names.length > 1 ? c.names.map(lastNameOf).join(' + ') : c.names[0]);
            if (grouped(s)) return s.cols.map((c, i) => c.names.length > 1 ? short[i] : lastNameOf(c.names[0]));
            const l = shortNames(short); return twice ? l.map((n, i) => `${lastNameOf(s.cols[i].names[0])}, ${periodText(s, i).replace(/^(\d{4}-\d\d) to .*/, '$1 on')}`) : l;
        }

        /** The draft combine and signature shoes: one set of facts per player, the same for any part of a career. Not for a player against himself. */
        const fixedCats = (s, full) => (new Set(s.cols.map(c => c.names[0])).size < s.cols.length ? {} : compareSides(full, sec => sec !== 'DRAFT COMBINE' && sec !== 'SIGNATURE SHOES'));

        /** Loads what a state needs and works everything out. Throws on a failed download; problems with the data come back as r.err. */
        async function compute(s) {
            const names = [...new Set(s.cols.flatMap(c => c.names))];
            await ensurePlayers(names);
            const r = { s, notes: [], names: null, err: '' }, full = s.cols.map(c => makeSide(c.names, null)); r.full = full;
            if (isGames(s)) {
                await Promise.all([loadTeams(), ...names.map(loadLog)]);
                const L = s.cols.map(c => logs[c.names[0]]), none = s.cols.find((c, i) => !L[i]);
                if (none) { r.err = `There are no box scores on file for ${none.names[0]} yet.`; return r; }
                if (s.w.type === 'team') s.w.cols.forEach((p, i) => { if (!L[i]) return; const st = stints(L[i]).filter(x => x.code === p.code && (!p.no || x.no === p.no)); if (st.length) { p.y = st[st.length - 1].y2; p.y1 = st[0].y1; } });
                if (s.w.auto) { const c = L.map((l, i) => countable(l, full[i], s.po).rows.filter(x => !s.asof || x.d <= s.asof).length); s.w = { type: 'games', auto: true, cols: [{ n: Math.min(...c) }] }; if (!s.w.cols[0].n) { r.err = 'One of them has not played a ' + (s.po ? 'playoff ' : '') + 'game on file yet.'; return r; } }
                const w = s.w.type === 'career' ? { type: 'log' } : null;
                r.g = s.cols.map((_, i) => windowGames(w || Object.assign({ type: s.w.type }, pk(s.w, i)), L[i], full[i], s.po, s.asof));
                const bad = r.g.filter(x => x.err); if (bad.length) { r.err = bad.map(x => x.err).join(' '); return r; }
                r.g.forEach(x => r.notes.push(...x.note));
                r.totals = r.g.map(x => addGames(x.rows)); r.cats = compareGames(r.totals);
                const pick = ['g-g', 'g-mpg', 'g-ppg', 'g-rpg', 'g-apg', 'g-ts', 'g-win'], flat = Object.values(r.cats).flat();
                r.over = pick.map(id => flat.find(x => x.id === id)).filter(Boolean).map(x => Object.assign({}, x, { group: x.id === 'g-win' ? 'His team' : 'Box score, per game', long: /^g-(ppg|rpg|apg|mpg)$/.test(x.id) ? x.metric + ' per game' : x.metric }));
                r.raw = r.totals.map(t => ({ g: t.g, pts: t.c.PTS.have ? t.c.PTS.n : null }));
                r.spans = r.g.map(x => `${sayDate(x.rows[0].d)} to ${sayDate(x.lastDay)}`);
                // honors, votes, salaries and ratings come by season: the finished seasons that fit whole inside those games
                const ys = r.g.map((x, i) => wholeSeasons(x.rows, L[i], !!s.po, s.w.type === 'team')), by = seasonCats(s.cols.map(c => c.names[0]), ys, !!s.po);
                const fixed = s.po ? {} : fixedCats(s, full);
                if (Object.keys(by).length) {
                    Object.assign(r.cats, by);
                    r.notes.push(`Honors, award votes, salaries, season highs, playoffs and ratings count finished seasons that fit whole inside those games: ${s.cols.map((c, i) => `${c.names[0]}, ${plural(ys[i].size, 'season')} (${spans([...ys[i]].sort((a, b) => a - b))})`).join('; ')}.`);
                } else r.notes.push('Honors, salaries and ratings are for whole seasons, and one of them has no finished season that fits whole inside those games.');
                Object.assign(r.cats, fixed);
            } else {
                let years = s.cols.map(() => null);
                if (s.w.type === 'stretch') {
                    const P = pk(s.w, 0), best = full.map(x => bestStretch(x, P.n, P.by, META.league)), no = s.cols.filter((_, i) => !best[i]);
                    if (no.length) { r.err = `${no.map(c => c.names[0]).join(' and ')} never had ${P.n} seasons in a row that qualify: at least half of the season’s games in each, and no year missing.`; return r; }
                    years = best.map(b => new Set(b.years)); r.best = best;
                    r.notes.push(`Each player’s best ${P.n} league seasons in a row by ${{ PTS: 'points', REB: 'rebounds', AST: 'assists' }[P.by]} per game, with at least half of that season’s games in every one. The season in progress doesn’t count. A best scoring run is not always a player’s best basketball.`);
                } else if (s.w.type !== 'career') {
                    years = s.cols.map((c, i) => computeInRangeYears(c.names[0], pk(s.w, i).from, pk(s.w, i).to, { seasons: 'season', ages: 'age', calendar: 'calendar' }[s.w.type]));
                    if (s.w.type === 'ages') { const nob = s.cols.find(c => !(getBioRecord(c.names[0]) || {}).BIRTHDAY); if (nob) { r.err = `No birth date on file for ${nob.names[0]}.`; return r; } r.notes.push('Age on February 1 of each season.'); }
                }
                const sides = r.sides = s.cols.map((c, i) => makeSide(c.names, years[i]));
                const empty = sides.find(x => !x.rs.length && s.w.type !== 'career'); if (empty) { r.err = `${empty.name} has no seasons in that period.`; return r; }
                const group = sides.some(x => x.group), part = s.w.type !== 'career' || group;
                // combined sides and parts of a career leave out what belongs to one man or one day; groups also leave out averages and highs
                r.cats = compareSides(sides, (sec, src) => (part && (sec === 'DRAFT COMBINE' || sec === 'SIGNATURE SHOES' || src === 'All-Star.csv')) || (group && (sec === 'NBA CAREER AVERAGES' || sec === 'NBA SEASON PEAK')));
                if (s.w.type === 'stretch' && !s.po) Object.assign(r.cats, fixedCats(s, full));
                if (s.po) { const po = {}; Object.keys(r.cats).forEach(k => { const l = r.cats[k].filter(x => x.d.phase === 'po' || x.d.name === 'NBA Champion' || x.d.name === 'Finals MVP' || x.d.name === 'Conference Finals MVP'); if (l.length) po[k] = l; }); r.cats = po; }
                const ph = s.po ? 'po' : 'rs';
                r.over = group ? overviewRows(sides, ph, META.league).filter(x => ['g', 'titles', 'mvp', 'fmvp', 'as'].includes(x.id)).concat() : overviewRows(sides, ph, META.league);
                r.raw = sides.map(x => { const g = sum(x[ph], 'GP'), p = sum(x[ph], 'PTS'); return { g: g.n, pts: p.have && p.have === x[ph].length ? p.n : null }; });
                r.spans = sides.map(x => { const ys = x.played; return ys.length ? `${spans(s.w.type === 'career' ? [ys[0], ys[ys.length - 1]].filter((v, i, a) => a.indexOf(v) === i) : ys).replace(/, (?=\d)/, s.w.type === 'career' ? ' to ' : ', ')}` : 'No NBA seasons'; });
                if (s.w.type === 'career' && !group) r.spans = sides.map(x => { const ys = x.played; return ys.length ? `${seasonLabel(ys[0])}${ys.length > 1 ? ' to ' + seasonLabel(ys[ys.length - 1]) : ''}, ${plural(ys.length, 'season')}` : 'No NBA seasons'; });
                if (group) { r.spans = sides.map(x => x.group ? 'Combined: totals added up' : r.spans[sides.indexOf(x)]); r.notes.push('A combined side adds up its players’ totals, honors and recorded salaries. A title two of them won together counts once. Averages and season highs are left out.'); }
                const cov = sides.map(salaryCoverage); r.cov = cov;
                if (s.cols.length && sides.some(x => x.played.includes(CURRENT_SEASON))) r.notes.push(`${seasonLabel(CURRENT_SEASON)} is in progress.`);
            }
            r.names = colNames(s);
            r.find = s.cols.length === 2 && !s.cols.some(c => c.names.length > 1) ? findingText(Object.assign({ name: r.names[0] }, r.raw[0]), Object.assign({ name: r.names[1] }, r.raw[1])) : '';
            return r;
        }

        // ==========================================
        // GOING SOMEWHERE
        // ==========================================
        const skeleton = '<div class="wait" role="status"><span class="sr">Loading the comparison</span>' + '<i></i>'.repeat(6) + '</div>';
        function titleOf(s) { const n = s.cols.map(c => c.names.join(' + ')), one = new Set(n).size === 1; return one ? n[0] + ', compared with himself' : n.join(' vs. '); }
        /** how: push (a click), replace (the first load, or a detail), none (Back), bare (/compare without players). Everything from the last comparison goes at once. */
        async function go(s, how) {
            const why = problem(s); if (why) { draft(s, why); return false; }
            const me = ++seq; S = s; R = null; bare = how === 'bare';
            if (how === 'push') history.pushState({}, '', pageURL(s)); else if (how === 'replace') history.replaceState({}, '', pageURL(s));
            drawNav([]); $('cmpSSR').innerHTML = ''; $('cmpHome').innerHTML = ''; $('cmpTop').innerHTML = '';
            $('cmpH1').textContent = bare ? 'Compare NBA players' : titleOf(s);
            document.title = bare ? 'Compare NBA players | HoopsMatic' : `${s.cols.map(c => c.names.join(' + ')).join(' vs ')}${s.w.type === 'career' && !s.po && !s.asof ? ': Career Stats Comparison' : ''} | HoopsMatic`;
            $('cmpOut').innerHTML = people({ s }) + skeleton;
            try {
                const r = await compute(s);
                if (me !== seq) return false;
                R = r; if (s.w.auto || s.w.type === 'team') S = s; draw(r); return true;
            } catch (e) {
                console.error('[Compare]', e);
                if (me !== seq) return false;
                $('cmpOut').innerHTML = `${actions(s)}<div class="err" role="alert"><p><b>The numbers didn’t load.</b> The connection failed or the data is being updated.</p><button type="button" data-do="retry">Try again</button></div>`;
                return false;
            }
        }
        const change = patch => go(Object.assign({}, S, patch), 'push');
        const withWindow = (type, cols, extra) => Object.assign({}, S, { w: Object.assign({ type, cols: cols || [] }, extra && extra.auto ? { auto: true } : {}), po: extra && 'po' in extra ? extra.po : S.po, asof: null });

        // ---- pieces ----
        const link = (s, text, cls) => `<a href="${hmEsc(stateURL(s))}"${cls ? ` class="${cls}"` : ''}${relOf(stateURL(s))} data-go>${text}</a>`;
        const SHUF = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>';
        const grouped = s => s.cols.some(c => c.names.length > 1);
        function actions(s) { return `<div class="acts">${s.cols.length === 2 && !grouped(s) ? `<button type="button" class="shuf" data-do="shuffle">${SHUF} Shuffle both</button><button type="button" class="plain" data-do="swap">Swap</button>` : ''}${grouped(s) ? '<button type="button" class="plain" data-do="edit" aria-expanded="false">Edit players</button>' : s.cols.length < 4 ? '<button type="button" class="plain" data-do="add">Add player</button>' : ''}<button type="button" class="plain" data-do="period" aria-expanded="false">Period</button><a class="plain" href="#share" data-jump="share">Share</a></div><div id="panel"></div>`; }
        /** The players at the top. Each name is a box: type another one there and the comparison changes. Combined sides are edited in the form. */
        function people(r) {
            const s = r.s, n = s.cols.length, page = m => { const u = playerPageUrl(m); return u ? ` <a href="${u}">His page</a>` : ''; };
            return `<div class="ppl n${n}" style="--n:${n}">${s.cols.map((c, i) => { const one = c.names.length === 1, nm = c.names[0];
                const sub = `<span class="sub">${asym(s) ? hmEsc(periodText(s, i)) + '<br>' : ''}${hmEsc(r.spans ? r.spans[i] : '')}${one ? page(nm) : ''}</span>`;
                return one ? `<div class="pp s${i}">${hasFace(s) ? playerFace(nm, 'ph', 76) : '<span></span>'}<div class="seatbox"><label class="sr" for="q${i}">Player ${i + 1}: type another name to change him</label><input class="seat" id="q${i}" data-i="${i}" type="text" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="hq" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search" value="${hmEsc(nm)}"></div>${n > 2 ? `<button type="button" class="rnd" data-drop="${i}" aria-label="Remove ${hmEsc(nm)}">×</button>` : `<button type="button" class="rnd" data-rand="${i}" aria-label="Another player instead of ${hmEsc(nm)}" title="Another player instead of ${hmEsc(nm)}">${SHUF}</button>`}${sub}</div>`
                    : `<div class="pp grp s${i}"><span class="sb-faces">${c.names.map(m => playerFace(m, 'fm')).join('')}</span><div><span class="nm">${c.names.map(playerName).join(' + ')}</span>${sub}</div></div>`; }).join('')}</div><ul class="hits" id="hq" role="listbox" aria-label="Players" hidden></ul>`;
        }
        const hasFace = s => s.cols.some(c => c.names.some(n => (playerLinks[n] || {}).hs));
        const playerName = n => { const u = playerPageUrl(n); return u ? `<a href="${u}">${hmEsc(n)}</a>` : hmEsc(n); };

        /** A table: rows of { metric, text, cells, lead, tie, why, sub, group }. Two columns: number, name, number. More: name, numbers. */
        function table(rows, r, label, o) {
            const n = r.s.cols.length, two = n === 2, pins = new Set(prefs().pins); let g = null;
            const head = i => `<th scope="col" class="s${i}"><span class="in">${r.s.cols[i].names.length === 1 && hasFace(r.s) ? playerFace(r.s.cols[i].names[0], 'f') : ''}<span>${hmEsc(r.names[i])}</span></span></th>`;
            const td = (x, i) => { const c = x.cells[i], win = x.lead.includes(i); return `<td class="num s${i}${win ? ' win' : ''}${c.n === null ? ' no' : ''}"><span class="v">${hmEsc(n > 2 && x.d && x.d.kind === 'salary' && c.n >= 1e6 ? `$${(c.n / 1e6).toFixed(1)}M` : x.text[i])}</span>${win ? `<span class="sr">, ${x.lead.length > 1 ? 'joint leader' : 'leads'}</span>` : ''}${c.sub ? `<span class="cs">${hmEsc(c.sub)}</span>` : ''}</td>`; };
            const why = x => x.tie ? '<span class="lvl">Level</span>' : x.why === 'open' ? '<span class="lvl">Too close to call</span>' : x.sub ? `<span class="lvl">${hmEsc(x.sub)}</span>` : '';
            return `<table class="ct ${two ? 'n2' : 'nx'}" style="--n:${n}"><caption class="sr">${hmEsc(label)}</caption><colgroup>${two ? '<col><col class="m"><col>' : '<col class="m">' + '<col>'.repeat(n)}</colgroup><thead><tr>${two ? head(0) + `<th scope="col"><span class="sr">${hmEsc(label)}</span></th>` + head(1) : '<th class="corner" scope="col"><span class="sr">Category</span></th>' + r.s.cols.map((_, i) => head(i)).join('')}</tr></thead><tbody>${rows.map(x => {
                const band = o && o.groups && x.group !== g ? `<tr class="grp"><th colspan="${n + 1}" scope="colgroup">${hmEsc(g = x.group)}</th></tr>` : '';
                const th = `<th scope="row">${hmEsc(x.metric)}${o && o.pins ? ` <button type="button" class="pin" data-pin="${hmEsc(x.id)}" aria-pressed="${pins.has(x.id)}" aria-label="Pin ${hmEsc(x.metric)}" title="Pin">★</button>` : ''}${why(x)}</th>`;
                return band + `<tr data-id="${hmEsc(x.id)}"${x.d && x.d.more ? ` title="${hmEsc(x.d.more)}"` : ''}>${two ? td(x, 0) + th + td(x, 1) : th + x.cells.map((_, i) => td(x, i)).join('')}</tr>`;
            }).join('')}</tbody></table>`;
        }

        // ---- one-tap periods ----
        const active = n => (META.p[n] || [])[1] === CURRENT_SEASON;
        function choices(r) {
            const s = r.s, one = s.cols.every(c => c.names.length === 1), out = [], more = [];
            if (!one) return [[], []];
            const nm = s.cols.map(c => c.names[0]), gp = r.full.map(x => sum(x.rs, 'GP').n), po = r.full.map(x => sum(x.po, 'GP').n), same = new Set(nm).size < nm.length, W = (type, cols, x) => withWindow(type, cols, Object.assign({ po: false }, x)), f = n => n.toLocaleString('en-US');
            if (same) return [[], []];
            out.push(['Careers', W('career')]);
            if (po.every(Boolean)) out.push(['Playoffs', W('career', [], { po: true })]);
            const m = Math.min(...gp), who = nm[gp.indexOf(m)];
            if (m > 9) out.push([active(who) && nm.some(n => !active(n) || n !== who) ? `Through ${lastNameOf(who)}’s first ${f(m)} games` : `First ${f(m)} games`, W('games', [{ n: active(who) ? 0 : m }], active(who) ? { auto: true } : {})]);
            out.push(['Rookie seasons', W('seasons', [{ from: 1, to: 1 }])]);
            const bd = nm.map(n => parseBirthday((getBioRecord(n) || {}).BIRTHDAY)), len = r.full.map(x => x.played.length);
            if (bd.every(Boolean)) { const ages = nm.map((n, i) => ageAsOfFeb1(bd[i], r.full[i].played[len[i] - 1])), a = Math.min(...ages), st = Math.max(...nm.map((n, i) => ageAsOfFeb1(bd[i], r.full[i].played[0]))); if (a >= st) out.push([`Through age ${a}`, W('through', [{ y: a + 1, d: 0 }])]); }
            if (Math.min(...len) >= 5) out.push(['Best five years of scoring', W('stretch', [{ n: 5, by: 'PTS' }])]);
            if (nm.every(active)) out.splice(1, 0, ['This season', W('calendar', [{ from: CURRENT_SEASON, to: CURRENT_SEASON }])]);
            [50, 82, 100, 250, 500, 1000].filter(n => n < m).forEach(n => more.push([`First ${f(n)} games`, W('games', [{ n }])]));
            if (Math.min(...len) >= 3) more.push(['First three seasons', W('seasons', [{ from: 1, to: 3 }])]); if (Math.min(...len) >= 5) more.push(['First five seasons', W('seasons', [{ from: 1, to: 5 }])]);
            if (Math.min(...len) >= 4) more.push(['Best three years of scoring', W('stretch', [{ n: 3, by: 'PTS' }])]);
            if (Math.min(...po) >= 20) more.push([`First ${f(Math.min(...po))} playoff games`, W('games', [{ n: Math.min(...po) }], { po: true })]);
            more.push(['Last 10 games', W('last', [{ n: 10 }])], ['Last 20 games', W('last', [{ n: 20 }])]);
            return [out, more];
        }
        function chipRow(r) {
            const [a, b] = choices(r); if (!a.length) return '';
            const here = stateURL(Object.assign({}, r.s, { asof: null })), on = s => stateURL(s) === here, chip = ([t, s]) => `<a href="${hmEsc(stateURL(s))}"${relOf(stateURL(s))} data-go${on(s) ? ' aria-current="true"' : ''}>${hmEsc(t)}</a>`;
            const lead = a.filter((x, i) => i < 5 || on(x[1])), rest = a.filter(x => !lead.includes(x)).concat(b);
            return `<nav class="chips" aria-label="Compare them over">${lead.map(chip).join('')}${rest.filter(x => on(x[1])).map(chip).join('')}<button type="button" data-do="more" aria-expanded="false">More</button><span class="chips" id="moreChips" hidden style="margin:0">${rest.filter(x => !on(x[1])).map(chip).join('')}<button type="button" data-do="period">Custom</button></span></nav>`;
        }
        /** What to do after the first sentence: the same number of games, or what is left of the gap once it is the same. */
        function nextStep(r) {
            const s = r.s; if (!r.find || s.cols.length !== 2) return '';
            const gp = r.raw.map(x => x.g), m = Math.min(...gp);
            if (s.w.type === 'career' && !s.asof && gp[0] !== gp[1] && m > 9) { const w = s.cols[gp.indexOf(m)].names[0]; return ' ' + link(withWindow('games', [{ n: active(w) ? 0 : m }], active(w) ? { auto: true } : {}), `Compare their first ${m.toLocaleString('en-US')} ${s.po ? 'playoff ' : ''}games`); }
            if (s.w.type === 'games') {
                const c = r.full.map(x => ({ g: sum(x[s.po ? 'po' : 'rs'], 'GP').n, p: sum(x[s.po ? 'po' : 'rs'], 'PTS').n })), now = r.raw[0].pts - r.raw[1].pts, all = c[0].p - c[1].p;
                if (c[0].g !== c[1].g && Math.min(c[0].g, c[1].g) >= 300 && r.raw.every(x => x.pts !== null) && all) return ` Over their full ${s.po ? 'playoff ' : ''}careers ${r.names[all > 0 ? 0 : 1]} ${active(s.cols[all > 0 ? 0 : 1].names[0]) ? 'has' : 'had'} ${Math.abs(all).toLocaleString('en-US')} more points${(all > 0) === (c[0].g > c[1].g) ? ` in ${plural(Math.abs(c[0].g - c[1].g), 'more game')}` : ''}.`;
            }
            return '';
        }

        // ---- what the reader keeps in this browser ----
        function prefs() { try { const p = JSON.parse(localStorage.getItem('hmCompare') || '{}'); return { pins: Array.isArray(p.pins) ? p.pins : [], follow: Array.isArray(p.follow) ? p.follow : [], diff: !!p.diff, votes: Array.isArray(p.votes) ? p.votes : [], synced: !!p.synced }; } catch (e) { return { pins: [], follow: [], diff: false, votes: [], synced: false }; } }
        function keep(patch) { const p = Object.assign(prefs(), patch); try { localStorage.setItem('hmCompare', JSON.stringify(p)); return true; } catch (e) { return false; } }

        // ==========================================
        // DRAWING
        // ==========================================
        const wide = matchMedia('(min-width: 1000px)');
        let view = { q: '', pin: false, open: {} };
        function draw(r) {
            const s = r.s, po = s.po, top = `${people(r.err ? Object.assign({}, r, { spans: s.cols.map((c, i) => periodText(s, i)) }) : r)}${actions(s)}`;
            if (r.err) { $('cmpOut').innerHTML = `${top}<div class="err" role="alert"><p>${hmEsc(r.err)}</p></div>${chipRow(r)}`; return; }
            const games = isGames(s), when = s.w.type === 'career' && !s.asof ? (po ? 'Playoff careers' : 'Regular-season careers') : periodText(s) + (asym(s) ? '' : po && !/playoff/.test(periodText(s)) ? ', playoffs' : games && !po ? ', regular season' : '');
            const secs = Object.keys(r.cats).filter(k => r.cats[k].length), ranks = !(r.g || po || grouped(s));
            drawNav([ranks && ['radar', 'How they rank'], ['score', 'Score'], ...secs.filter(k => !['YEARS RECEIVING VOTES', 'PLAYOFF AVERAGES', 'PLAYOFF TOTALS'].includes(k)).map(k => [slugOf(k), NAV[k] || SECTION_TITLE[k] || k]), ['share', 'Share'], ['more', 'More comparisons']].filter(Boolean));
            $('cmpOut').innerHTML = `${top}
                <p class="find">${hmEsc(r.find)}${nextStep(r)}</p>${s.asof ? `<p class="note">As of ${sayDate(s.asof)}. Later games don’t change this page. ${link(Object.assign({}, s, { asof: null }), 'See it up to date')}</p>` : ''}
                ${chipRow(r)}
                <div class="cols"><section id="overview" aria-labelledby="h-o"><h2 id="h-o">${hmEsc(asym(s) ? (po ? 'Playoffs' : 'Regular season') : when)}</h2>${table(r.over, r, 'Overview', { groups: true })}<p class="note" id="method">${r.notes.map(hmEsc).join(' ')}</p></section>
                <section id="chart" aria-labelledby="h-c" hidden></section></div>
                ${bare ? '<div id="mine"></div><div id="today"></div><section id="vote" aria-labelledby="h-v"></section>' : ''}
                ${r.g || po || grouped(s) ? '' : '<section id="radar" aria-labelledby="h-k"></section>'}
                <section id="next" class="next" aria-labelledby="h-n"></section>
                <section id="score" aria-labelledby="h-sc"></section>
                <section id="all" aria-labelledby="h-a"><h2 id="h-a">Every category</h2><div class="tools"><div class="q"><label class="sr" for="find">Find a category</label><input id="find" type="search" placeholder="Find a category" autocomplete="off"></div><label class="tick"><input type="checkbox" id="diff"${prefs().diff ? ' checked' : ''}> Only differences</label><button type="button" class="plain" data-do="pins" aria-pressed="${view.pin}">${view.pin ? 'Done pinning' : 'Pin stats'}</button><button type="button" class="plain" data-do="expand">Collapse all</button><button type="button" class="plain" data-do="print">Print</button></div><div id="secs"></div></section>
                <div id="splitBox"></div>${bare ? '' : '<section id="vote" aria-labelledby="h-v"></section>'}<section id="share" class="share" aria-labelledby="h-s"></section><section id="more" class="next" aria-labelledby="h-m"></section><div id="slideBox"></div>`;
            drawScore(); drawSections(); drawSplit(); drawExtras(r); drawVoteBox(); if (bare) drawHome();
            navHeight();
        }
        /** The section's row: its name, then the parts of this page, in the page's order. It stays in view. */
        function drawNav(parts) { $('cmpNav').innerHTML = `<nav class="sh" aria-label="Parts of this comparison"><div class="sh-row"><a class="nm" href="/compare">Compare</a>${parts.map(([id, t]) => `<a href="#${id}" data-jump="${id}">${hmEsc(t)}</a>`).join('')}</div></nav>`; }
        /** The bar of a count: each player's share in his color, what is level in grey between them. */
        const shareBar = x => { const lead = x.lead || x.total, all = lead.reduce((a, b) => a + b, 0) + x.level; return all ? `<span class="tb" aria-hidden="true">${[...lead.map((v, i) => [v, 's' + i]), [x.level, 'lv']].sort((a, b) => (a[1] === 'lv' ? .5 : +a[1][1]) - (b[1] === 'lv' ? .5 : +b[1][1])).map(([v, c]) => v ? `<i class="${c}" style="flex:${v}"></i>` : '').join('')}</span>` : ''; };
        /** The score of the whole comparison, before the categories it adds up. */
        function drawScore() {
            const n = R.s.cols.length, t = tally(R.cats, n), best = Math.max(...t.total), on = t.total.filter(v => v === best).length, k = t.rows - t.out;
            if (!k) { $('score').remove(); return; }
            const say = on === n ? `Level at ${best}` : on > 1 ? `${R.names.filter((_, i) => t.total[i] === best).map(hmEsc).join(' and ')} lead with ${best}` : `${hmEsc(R.names[t.total.indexOf(best)])} ${R.s.cols[t.total.indexOf(best)].names.length > 1 ? 'lead' : 'leads'} ${[...t.total].sort((a, b) => b - a).join('–')}`;
            $('score').innerHTML = `<h2 id="h-sc">${say}</h2><div class="tot n${n}" style="--n:${n}">${R.s.cols.map((c, i) => `<div class="s${i}${t.total[i] === best ? ' up1' : ''}">${c.names.length === 1 && hasFace(R.s) ? playerFace(c.names[0], 'f') : ''}<span>${hmEsc(R.names[i])}</span><b class="num">${t.total[i]}</b></div>`).join('')}</div>${shareBar(t)}<p class="note">Categories each one leads, out of ${k} with numbers to compare.${t.level ? ` ${t.level} ${t.level === 1 ? 'is' : 'are'} level.` : ''} Every category counts the same, a title and a steal alike. <a href="#split" data-jump="split">How they split</a></p>`;
        }
        const NAV = { 'NBA SEASON PEAK': 'Highs', 'PLAYOFF SUCCESS': 'Playoffs', SALARIES: 'Salary', 'BEST AWARDS RANKING': 'Voting', 'DRAFT COMBINE': 'Combine', 'SIGNATURE SHOES': 'Shoes' };
        const slugOf = k => 'c-' + k.toLowerCase().replace(/[^a-z]+/g, '-');
        function visibleRows() {
            const q = view.q.trim().toLowerCase(), diff = prefs().diff, out = {};
            Object.keys(R.cats).forEach(k => { const l = R.cats[k].filter(x => (!q || x.metric.toLowerCase().includes(q) || (SECTION_TITLE[k] || k).toLowerCase().includes(q)) && (!diff || x.lead.length)); if (l.length) out[k] = threesLast(l); });
            return out;
        }
        // House rule: 3-pointers go last among the box-score numbers
        function threesLast(items) {
            const is = x => /^Three-point/.test(x.metric), po = x => x.d.phase === 'po', out = []; let run = [];
            const flush = () => { out.push(...run.filter(x => !is(x)), ...run.filter(is)); run = []; };
            items.forEach(x => { if (run.length && po(run[0]) !== po(x)) flush(); run.push(x); }); flush(); return out;
        }
        function drawSections() {
            if (!R || R.err) return;
            const cats = visibleRows(), keys = Object.keys(cats), t = tally(R.cats, R.s.cols.length), pinned = prefs().pins.length ? Object.values(R.cats).flat().filter(x => prefs().pins.includes(x.id)) : [];
            /** The section's score: how many of its rows each one leads. drawScore() has the whole page's. */
            const score = k => {
                const x = t.sections[k], best = Math.max(...x.lead), lv = x.level ? `<small>${x.level} level</small>` : '';
                if (!best) return `<span class="score"><small>${x.level ? `${x.level} level` : 'Nothing to score'}</small></span>`;
                const one = i => `<span class="s${i}${x.lead[i] === best ? ' up1' : ''}"><em>${hmEsc(R.names[i])}</em> <b>${x.lead[i]}</b></span>`;
                return x.lead.length === 2 ? `<span class="score two">${one(0)}<i aria-hidden="true">–</i><span class="s1${x.lead[1] === best ? ' up1' : ''}"><b>${x.lead[1]}</b> <em>${hmEsc(R.names[1])}</em></span>${lv}</span>` : `<span class="score">${x.lead.map((_, i) => one(i)).join('')}${lv}</span>`;
            };
            const html = k => { const open = k in view.open ? view.open[k] : true; return `<details class="sec" id="${slugOf(k)}" data-sec="${hmEsc(k)}"${open ? ' open' : ''}><summary><h2>${hmEsc(SECTION_TITLE[k] || k)}</h2>${score(k)}</summary>${table(cats[k], R, SECTION_TITLE[k] || k, { pins: true })}${after(k)}</details>`; };
            const two = wide.matches && R.s.cols.length === 2, a = [], b = []; let ha = 0, hb = 0;
            keys.forEach(k => { const h = cats[k].length + 3; if (!two || ha <= hb) { a.push(k); ha += h; } else { b.push(k); hb += h; } });
            const el = $('secs'); el.className = view.pin ? 'pinning' : '';
            el.innerHTML = (pinned.length ? `<details class="sec" open><summary><h2>Pinned</h2></summary>${table(pinned, R, 'Pinned', { pins: true })}</details>` : '') + (keys.length ? two ? `<div class="cols"><div>${a.map(html).join('')}</div><div>${b.map(html).join('')}</div></div>` : a.map(html).join('') : '<p class="note">No category matches.</p>');
            el.querySelectorAll('details[data-sec]').forEach(d => d.addEventListener('toggle', () => { view.open[d.dataset.sec] = d.open; }));
        }
        /** Under a section: what the numbers cover. */
        function after(k) {
            if (k === 'SIGNATURE SHOES') return shoeNotes(R.s.cols.map(c => c.names[0]), R.cats[k]).replace('class="shoe-notes"', 'class="note"');
            if (k === 'NBA SEASON PEAK') return `<p class="note">A season needs ${PEAK_MIN.rs} games and a playoff run ${PEAK_MIN.po} to count as a high. Turnover highs are shown for context: nobody leads them.</p>`;
            if (k === 'NBA 2K') return '<p class="note">Launch ratings. A player with ratings for only part of his career is shown but not compared.</p>';
            if (k === 'NBA CAREER TOTALS') return '<p class="note">Fewer turnovers leads, whatever the number of games.</p>';
            if (k === 'ACCOLADES') return '<p class="note">“Not given yet” means the award started after his last season.</p>';
            if (k !== 'SALARIES' || !R.cov) return '';
            return `<p class="note">${R.cov.map((c, i) => c.seasons.length ? `${hmEsc(R.names[i])}: ${plural(c.seasons.length, 'season')} on file, ${spans(c.years)}${c.missing.length ? `. Not on file: ${spans(c.missing)}, so this is not a career total and none of his salary rows are compared` : ''}. ${R.s.cols[i].names.map(n => `<a href="https://hoopsmatic.com/salary-season-finder/player/${h2hSlug(n)}/">His seasons in Salary Finder</a>`).join(', ')}.` : `${hmEsc(R.names[i])}: no salary on file.`).join(' ')} NBA salary only, not endorsements.${R.cov.some(c => c.years.includes(CURRENT_SEASON)) ? ` ${seasonLabel(CURRENT_SEASON)} is the full salary for the season in progress.` : ''}</p>`;
        }
        const h2hSlug = n => (playerLinks[n] || {}).hub || n.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        function drawSplit() {
            const n = R.s.cols.length, t = tally(R.cats, n), head = `<tr><th>Rows</th>${R.names.map((x, i) => `<th class="s${i}">${hmEsc(x)}</th>`).join('')}<th>Level</th><th>Not compared</th></tr>`, line = (k, x, b) => `<tr${b ? ' class="grp"' : ''}><td>${b ? `<b>${k}</b>` : k}${shareBar(x)}</td>${(x.lead || x.total).map((v, i, l) => `<td class="num s${i}${v && v === Math.max(...l) && l.some(y => y !== v) ? ' win' : ''}">${v}</td>`).join('')}<td class="num">${x.level}</td><td class="num">${x.out}</td></tr>`;
            const why = { context: 'shown for context only', partial: 'a number covers only part of a career', sample: 'below the minimum games or attempts', missing: 'no number for one of them, or an award that came after his time', open: 'too close to call' }, seen = {};
            Object.values(R.cats).flat().forEach(x => { if (!x.lead.length && !x.tie) (seen[x.why] = seen[x.why] || []).push(x.metric); });
            $('splitBox').innerHTML = `<details class="keep" id="split"><summary>How the ${t.rows} categories split</summary><div><p class="note" style="margin-top:0">A count of rows, not a verdict. Related rows overlap: a title is also a Finals run and a playoff appearance.${n > 2 ? ' Joint leaders each get the row, so the columns can add up to more than the rows.' : ''}</p><div style="overflow-x:auto;margin-top:10px"><table class="t spl"><thead>${head}</thead><tbody>${Object.entries(t.groups).map(([g, x]) => line(g, x, true) + (x.sections.length > 1 ? x.sections.filter(k => t.sections[k].rows).map(k => line(hmEsc(SECTION_TITLE[k] || k), t.sections[k])).join('') : '')).join('')}${line('All rows', t, true)}</tbody></table></div>${Object.keys(seen).map(k => `<p class="note"><b>Not compared, ${why[k] || 'nothing to compare'} (${seen[k].length}):</b> ${seen[k].map(hmEsc).join(', ')}.</p>`).join('')}</div></details>`;
        }
        // the site's menu stays on screen on wide windows: sticky rows go under it
        function navHeight() { const nav = $('hm-nav'); document.documentElement.style.setProperty('--nav-h', (nav && getComputedStyle(nav).position === 'sticky' ? nav.offsetHeight : 0) + 'px'); }

        // ==========================================
        // CHOOSING PLAYERS: one place, on the page
        // ==========================================
        const ALIAS = { kd: 'Kevin Durant', ad: 'Anthony Davis', sga: 'Shai Gilgeous-Alexander', wemby: 'Victor Wembanyama', 'the greek freak': 'Giannis Antetokounmpo', greek: 'Giannis Antetokounmpo', cp3: 'Chris Paul', melo: 'Carmelo Anthony', mj: 'Michael Jordan', dr: 'Julius Erving', 'dr j': 'Julius Erving', 'dr. j': 'Julius Erving', pg13: 'Paul George', kat: 'Karl-Anthony Towns', shaq: 'Shaquille O\'Neal', magic: 'Magic Johnson', ai: 'Allen Iverson', 'tmac': 'Tracy McGrady', 't-mac': 'Tracy McGrady', 'the big o': 'Oscar Robertson', 'the admiral': 'David Robinson', 'penny': 'Anfernee Hardaway', 'lew alcindor': 'Kareem Abdul-Jabbar', kg: 'Kevin Garnett', ant: 'Anthony Edwards', joker: 'Nikola Jokic', dame: 'Damian Lillard', 'steph curry': 'Stephen Curry', 'bron': 'LeBron James' };
        const plain = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/ł/g, 'l').toLowerCase(), bareName = s => plain(s).replace(/[^a-z0-9]/g, ''), noSuffix = s => bareName(plain(s).replace(/\s*\(\d{4}\)$/, '').replace(/[\s,]+(jr|sr|ii|iii|iv|v)\.?$/, ''));
        let byBare = null;
        function findPlayerName(x) {
            if (players.includes(x)) return x;
            if (!byBare) { byBare = new Map(); players.forEach(p => { if (!byBare.has(bareName(p))) byBare.set(bareName(p), p); }); }
            const hit = byBare.get(bareName(x)); if (hit) return hit;
            const loose = players.filter(p => noSuffix(p) === noSuffix(x)); return loose.length === 1 ? loose[0] : null;   // two men of that name: the reader picks
        }
        function searchPlayers(q) {
            const b = bareName(q); if (b.length < 2) return [];
            const al = ALIAS[plain(q).trim()], words = plain(q).split(/\s+/).map(bareName).filter(Boolean), m = n => META.p[n];
            const hits = players.filter(p => { if (p === al || bareName(p).includes(b)) return true; const w = plain(p).split(/[\s-]+/).map(bareName); return words.length > 1 && words.every(x => w.some(y => y.startsWith(x))); });
            const rank = p => (p === al ? 1e9 : 0) + (bareName(p) === b ? 1e8 : 0) + (plain(p).split(/[\s-]+/).some(w => bareName(w).startsWith(b)) || bareName(p).startsWith(b) ? 1e6 : 0) + (m(p) ? m(p)[6] * 3000 + m(p)[5] : -1);
            return hits.sort((x, y) => rank(y) - rank(x)).slice(0, 8);
        }
        const about = n => { const m = META.p[n]; return m ? [m[2], m[0] === m[1] ? seasonLabel(m[0]) : seasonLabel(m[0]) + ' to ' + seasonLabel(m[1]), plural(m[4], 'game')].filter(Boolean).join(', ') : 'No NBA regular-season games'; };
        let D = null;   // the selection being edited
        function draft(s, msg) {
            if (!S || !R) { $('cmpOut').innerHTML = R ? $('cmpOut').innerHTML : ''; }
            D = { cols: s.cols.map(c => ({ names: c.names.slice() })), w: s.w, po: s.po }; while (D.cols.length < 2) D.cols.push({ names: [] });
            drawPick(msg);
        }
        function pickHTML(msg) {
            const group = D.cols.some(c => c.names.length > 1), n = D.cols.length;
            return `<div class="pick" id="pick"><div class="sides">${D.cols.map((c, i) => `<div class="side s${i}"><label for="p${i}-0">Player ${i + 1}</label>${(c.names.length ? c.names : ['']).concat(c.adding ? [''] : []).map((nm, j) => `<div class="ln"><div class="box"><input id="p${i}-${j}" data-i="${i}" data-j="${j}" type="text" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="h${i}-${j}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search" placeholder="${j ? 'Player to combine' : 'Search for a player'}" value="${hmEsc(nm)}"${j ? ` aria-label="Player ${i + 1}, combined with"` : ''}><ul class="hits" id="h${i}-${j}" role="listbox" hidden></ul></div>${j || n > 2 ? `<button type="button" class="x" data-rm="${i}-${j}" aria-label="Remove ${hmEsc(nm || 'this box')}">×</button>` : ''}</div>`).join('')}${n === 2 && c.names.length && !c.adding ? `<button type="button" class="plain" data-combine="${i}">Combine with another player on this side</button>` : ''}${c.adding || c.names.length > 1 ? '<p class="note">This side adds up totals, honors and recorded salaries. Shared titles count once. Averages are left out.</p>' : ''}</div>`).join('')}</div>
                ${msg ? `<p class="bad" role="alert" style="margin-top:12px">${hmEsc(msg)}</p>` : ''}<div class="pbtm">${n < 4 && !group ? `<button type="button" data-do="col">Add a column</button>` : ''}<button type="button" class="go" data-do="run">Compare</button>${S ? '<button type="button" class="plain" data-do="close">Close</button>' : ''}</div></div>`;
        }
        function drawPick(msg, focus) {
            const at = $('panel') || $('cmpTop'); at.innerHTML = pickHTML(msg);
            const b = document.querySelector('[data-do=edit]'); if (b) b.setAttribute('aria-expanded', 'true');
            if (focus) { const el = $(focus); if (el) { el.focus(); el.select(); } }
        }
        // a header box lists its matches under the players, full width; a box of the form under itself
        const listOf = inp => inp.classList.contains('seat') ? $('hq') : $('h' + inp.dataset.i + '-' + inp.dataset.j);
        function hitsFor(inp) {
            const ul = listOf(inp), list = inp.value.trim() ? searchPlayers(inp.value) : []; ul.dataset.for = inp.id;
            ul.innerHTML = list.map((n, k) => `<li role="option" id="${ul.id}-${k}" data-name="${hmEsc(n)}" aria-selected="false"><span><b>${hmEsc(n)}</b><small>${hmEsc(about(n))}</small></span></li>`).join('') || (bareName(inp.value).length > 1 ? '<li aria-disabled="true">No player by that name</li>' : '');
            ul.hidden = !ul.innerHTML; inp.setAttribute('aria-expanded', String(!ul.hidden)); inp.removeAttribute('aria-activedescendant');
        }
        /** Puts a player in a column and keeps the period when it still works for the two of them. */
        async function sit(i, name) {
            const cols = S.cols.map((c, j) => j === i ? { names: [name] } : c), w = S.w.type === 'team' ? CAREER : S.w, s = { cols, w, po: S.po, asof: null };
            if (S.cols[i].names[0] === name) { shutSeat($('q' + i)); return; }
            if (await go(s, 'push') && R && R.err && s.w.type !== 'career') await go(Object.assign({}, s, { w: CAREER, po: false }), 'replace');
        }
        function shutSeat(inp) { if (!inp || !S) return; const c = S.cols[+inp.dataset.i]; if (c) inp.value = c.names[0]; const ul = $('hq'); if (ul && ul.dataset.for === inp.id) { ul.hidden = true; ul.innerHTML = ''; } inp.setAttribute('aria-expanded', 'false'); }

        // ---- a pair we choose ----
        let pool = null;
        /** The pairs the site lists under "Popular comparisons" (the server writes them into the page), or the short list here. */
        function pairPool() {
            if (pool) return pool; const l = [...document.querySelectorAll('#hm-popular-comparisons a')].map(a => { const q = new URL(a.href, location.href).searchParams; return [q.get('p1'), q.get('p2')]; }), ok = x => x.every(n => players.includes(n));
            return (pool = l.filter(ok).length > 30 ? l.filter(ok) : RIVALS.filter(ok));
        }
        const any = l => l[Math.floor(Math.random() * l.length)], stars = () => ((playerData.allStarsData || {}).allStars1990Plus || []).filter(n => (META.p[n] || [])[4] > 200 && players.includes(n));
        const shown = [];   // the last pairs and players given, so that they don't come back at once
        function randomPair() { const l = pairPool().filter(p => !shown.includes(p.join())), p = any(l.length ? l : pairPool()).slice(); shown.unshift(p.join()); shown.length = Math.min(shown.length, 60); if (Math.random() < .5) p.reverse(); return p; }
        /** Somebody worth putting next to him: his famous comparisons, players like him, or an All-Star. */
        function opponentFor(name, not) {
            const ex = [name, ...not, ...shown.slice(0, 12)], f = l => l.filter(n => !ex.includes(n)), known = f(pairPool().filter(p => p.includes(name)).map(p => p[0] === name ? p[1] : p[0])), like = f(peersOf(name, []).map(x => x.n)), st = f(stars()), from = [known, known, like, st].filter(l => l.length);
            const n = from.length ? any(any(from)) : any(stars().filter(x => x !== name)); shown.unshift(n); return n;
        }
        function choose(inp, name) {
            const i = +inp.dataset.i, j = +inp.dataset.j; D.cols[i].names[j] = name; D.cols[i].names = D.cols[i].names.filter(Boolean); D.cols[i].adding = false;
            const ready = D.cols.every(c => c.names.length) && !problem(stateOfDraft());
            if (ready && D.cols.length === 2 && !S) { go(stateOfDraft(), 'push'); return; }
            const empty = D.cols.findIndex(c => !c.names.length); drawPick('', empty >= 0 ? `p${empty}-0` : null); if (empty < 0) { const b = document.querySelector('#pick [data-do=run]'); if (b) b.focus(); }
        }
        function stateOfDraft() { const g = D.cols.some(c => c.names.length > 1); return { cols: D.cols.map(c => ({ names: c.names.slice() })), w: g || (D.w.type === 'team') ? CAREER : D.w.cols.length > 1 ? Object.assign({}, D.w, { cols: D.cols.map((_, i) => pk(D.w, i)) }) : D.w, po: !!D.po && !g, asof: null }; }
        function runDraft() {
            for (const inp of document.querySelectorAll('#pick input[role=combobox]')) {   // names typed but not picked from the list
                const i = +inp.dataset.i, j = +inp.dataset.j, v = inp.value.trim();
                if (!v) { if (j) D.cols[i].names.splice(j, 1); else D.cols[i].names = D.cols[i].names.slice(1); continue; }
                const f = findPlayerName(v) || (ALIAS[plain(v)] && players.includes(ALIAS[plain(v)]) ? ALIAS[plain(v)] : null);
                if (!f) { drawPick(`“${v}” is not a player we have, or there is more than one. Pick him from the list.`, inp.id); const again = $(inp.id); if (again) { again.value = v; hitsFor(again); } return; }
                D.cols[i].names[j] = f;
            }
            const miss = D.cols.findIndex(c => !c.names.length); if (miss >= 0) { if (miss > 1) { D.cols.splice(miss, 1); return runDraft(); } drawPick('Pick a player here.', `p${miss}-0`); return; }
            D.cols.forEach(c => { c.adding = false; }); const s = stateOfDraft(), why = problem(s); if (why) { drawPick(why); return; }
            go(s, 'push');
        }

        // ---- changing the period ----
        const PERIODS = [['career', 'Whole careers'], ['games', 'First games'], ['through', 'Through an exact age'], ['atage', 'At one age'], ['last', 'Last games'], ['seasons', 'Season number (1 = rookie)'], ['ages', 'Seasons by age'], ['calendar', 'League seasons'], ['stretch', 'Best seasons in a row'], ['dates', 'Dates'], ['team', 'With one team']];
        let F = null;
        function periodHTML(msg) {
            const n = S.cols.length, t = F.type, each = ['seasons', 'ages', 'calendar', 'dates'].includes(t), P = i => F.cols[i] || F.cols[0], num = (k, label, i, min, max) => `<label>${label}<input type="number" inputmode="numeric" min="${min}" max="${max}" data-f="${k}" data-c="${i}" value="${hmEsc(P(i)[k] ?? '')}"></label>`;
            const yrs = i => { const ns = F.split ? [S.cols[i].names[0]] : S.cols.map(c => c.names[0]); return [...new Set(ns.flatMap(x => makeSide([x], null).played))].sort((a, b) => a - b); };
            const sel = (k, label, i, opts) => `<label>${label}<select data-f="${k}" data-c="${i}">${opts.map(([v, x]) => `<option value="${hmEsc(v)}"${String(P(i)[k]) === String(v) ? ' selected' : ''}>${hmEsc(x)}</option>`).join('')}</select></label>`;
            const pair = i => t === 'calendar' ? sel('from', 'From', i, yrs(i).map(y => [y, seasonLabel(y)])) + sel('to', 'To', i, yrs(i).map(y => [y, seasonLabel(y)])) : t === 'dates' ? ['from', 'to'].map((k, x) => `<label>${x ? 'To' : 'From'}<input type="date" data-f="${k}" data-c="${i}" value="${hmEsc(P(i)[k] || '')}"></label>`).join('') : num('from', t === 'ages' ? 'From age' : 'From season', i, 1, 60) + num('to', t === 'ages' ? 'To age' : 'To season', i, 1, 60);
            const cols = f => `<div class="wcols">${S.cols.map((c, i) => `<div class="wcol s${i}"><b>${hmEsc(c.names[0])}</b>${f(i)}</div>`).join('')}</div>`;
            const body = t === 'games' || t === 'last' ? num('n', 'Games', 0, 1, 2000) : t === 'through' ? num('y', 'Years', 0, 17, 50) + num('d', 'Days', 0, 0, 365) : t === 'atage' ? num('y', 'Age', 0, 17, 50) : t === 'stretch' ? sel('n', 'Seasons', 0, [[3, '3'], [5, '5']]) + sel('by', 'Best by', 0, [['PTS', 'Points per game'], ['REB', 'Rebounds per game'], ['AST', 'Assists per game']]) : each && !F.split ? pair(0) : '';
            const help = { through: 'Every game up to and including the day he reaches that age. A February 29 birthday counts as March 1 in other years.', atage: 'From the birthday to the day before the next one.', ages: 'Whole seasons, by his age on February 1.', games: 'Games he played in. Nights he sat out don’t count.', last: 'The latest games he played in, this season or earlier.', stretch: 'League seasons in a row, each with at least half of its games.', team: 'A player who left and came back has each spell apart.' }[t] || '';
            return `<div class="pick" id="period"><div class="fg"><label>Compare<select id="wtype">${PERIODS.map(([v, x]) => `<option value="${v}"${v === t ? ' selected' : ''}>${x}</option>`).join('')}</select></label>${body}${GAME_TYPES.includes(t) ? `<label>Games from<select id="wpo"><option value="">Regular season</option><option value="po"${F.po ? ' selected' : ''}>Playoffs</option></select></label>` : ''}</div>${each ? `<label class="tick"><input type="checkbox" id="wsplit"${F.split ? ' checked' : ''}> A different period for each player</label>${F.split ? cols(pair) : ''}` : ''}${t === 'team' ? (F.stints ? cols(i => `<label style="grid-column:1/-1">Team<select data-f="stint" data-c="${i}">${F.stints[i].map(x => `<option value="${x.v}"${P(i).stint === x.v ? ' selected' : ''}>${hmEsc(x.t)}</option>`).join('')}</select></label>`) : '<p class="note">Loading his teams…</p>') : ''}${help ? `<p class="note">${help}</p>` : ''}${msg ? `<p class="bad" role="alert" style="margin-top:10px">${hmEsc(msg)}</p>` : ''}<div class="pbtm"><button type="button" class="go" data-do="apply">Compare</button><button type="button" class="plain" data-do="close">Close</button></div></div>`;
        }
        function openPeriod() {
            if (S.cols.some(c => c.names.length > 1)) { $('panel').innerHTML = '<div class="pick"><p>Combined players are compared over whole careers only.</p></div>'; return; }
            F = { type: S.w.type === 'log' ? 'career' : S.w.type, cols: S.cols.map((_, i) => Object.assign({}, pk(S.w, i))), split: asym(S), po: S.po }; fillPeriod();
        }
        async function fillPeriod(msg) {
            const t = F.type, ys = S.cols.map(c => makeSide([c.names[0]], null).played), d = { games: { n: 82 }, last: { n: 10 }, through: { y: 25, d: 0 }, atage: { y: 25 }, seasons: { from: 1, to: 5 }, ages: { from: 20, to: 25 }, stretch: { n: 5, by: 'PTS' } }[t];
            F.cols = S.cols.map((_, i) => { const p = F.cols[i] || F.cols[0] || {}; const ok = { games: p.n, last: p.n, through: p.y, atage: p.y, seasons: p.from && p.from < 60, ages: p.from && p.from < 60, calendar: p.from > 1900, dates: ISO.test(p.from), stretch: p.by, team: p.code }[t]; if (ok) return p; if (t === 'calendar') { const a = F.split ? ys[i] : [...new Set(ys.flat())].sort((x, y) => x - y); return { from: a[0], to: a[a.length - 1] }; } if (t === 'dates') return { from: (CURRENT_SEASON - 1) + '-10-01', to: new Date().toISOString().slice(0, 10) }; return Object.assign({}, d || {}); });
            $('panel').innerHTML = periodHTML(msg);
            if (t !== 'team' || F.stints) return;
            try {
                await loadTeams(); const L = await Promise.all(S.cols.map(c => loadLog(c.names[0])));
                F.stints = L.map(l => { const st = l ? stints(l) : []; const one = st.map(x => ({ v: x.code + (x.many ? '-' + x.no : ''), t: `${teamName(x.code, x.y2)}, ${x.y1 === x.y2 ? seasonLabel(x.y1) : seasonLabel(x.y1) + ' to ' + seasonLabel(x.y2)}`, code: x.code, no: x.many ? x.no : 0 })); const both = [...new Set(st.filter(x => x.many).map(x => x.code))].map(c => ({ v: c, t: `${teamName(c, st.filter(x => x.code === c).pop().y2)}, every spell`, code: c, no: 0 })); return one.concat(both); });
                const used = {}; F.cols.forEach((p, i) => { const list = F.stints[i], nm = S.cols[i].names[0]; if (!p.stint) { const o = list.find(x => p.code && x.code === p.code && x.no === (p.no || 0)) || list[used[nm] || 0]; if (o) Object.assign(p, { stint: o.v, code: o.code, no: o.no }); } used[nm] = (used[nm] || 0) + 1; });
                if (F.type === 'team' && $('period')) $('panel').innerHTML = periodHTML();
            } catch (e) { if ($('period')) $('panel').innerHTML = periodHTML('His teams didn’t load. Try again in a moment.'); }
        }
        function applyPeriod() {
            const t = F.type, each = ['seasons', 'ages', 'calendar', 'dates'].includes(t), cols = (each && F.split) || t === 'team' ? F.cols : [F.cols[0]], int = v => parseInt(v, 10), bad = x => !Number.isFinite(x);
            const clean = cols.map(p => t === 'dates' ? { from: p.from, to: p.to } : each ? { from: int(p.from), to: int(p.to) } : t === 'games' || t === 'last' ? { n: int(p.n) } : t === 'through' ? { y: int(p.y), d: int(p.d) || 0 } : t === 'atage' ? { y: int(p.y) } : t === 'stretch' ? { n: int(p.n), by: p.by } : t === 'team' ? { code: p.code, no: p.no || 0 } : {});
            if (clean.some(p => ('n' in p && (bad(p.n) || p.n < 1)) || ('y' in p && bad(p.y)) || ('from' in p && (t === 'dates' ? !ISO.test(p.from) || !ISO.test(p.to) : bad(p.from) || bad(p.to))) || (t === 'team' && !p.code))) { fillPeriod('Fill in every box.'); return; }
            const s = { cols: S.cols, w: t === 'career' ? CAREER : { type: t, cols: clean }, po: GAME_TYPES.includes(t) ? F.po : false, asof: null }, why = problem(s); if (why) { fillPeriod(why); return; }
            used('period'); go(s, 'push');
        }

        // ==========================================
        // EVENTS
        // ==========================================
        document.addEventListener('click', e => {
            const a = e.target.closest('a[data-go]'); if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { const q = readQuery(new URL(a.href, location.href).searchParams); if (q && q.s) { e.preventDefault(); const at = a.closest('.chips, .find') ? 'period' : a.closest('#next, #more') ? 'next' : a.closest('#today') ? 'today' : ''; if (at) used(at); go(q.s, 'push').then(() => scrollTo({ top: 0 })); } return; }
            const j = e.target.closest('[data-jump]'); if (j) { const el = $(j.dataset.jump); if (el) { e.preventDefault(); if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } return; }
            const li = e.target.closest('.hits li[data-name]'); if (li && li.parentNode.id === 'hq') { used('name'); sit(+$(li.parentNode.dataset.for).dataset.i, li.dataset.name); return; } if (li) { choose($(li.parentNode.id.replace('h', 'p')), li.dataset.name); return; }
            const rd = e.target.closest('[data-rand]'); if (rd) { used('player'); const i = +rd.dataset.rand, other = S.cols[1 - i].names[0]; sit(i, opponentFor(other, [S.cols[i].names[0]])); return; }
            const dp = e.target.closest('[data-drop]'); if (dp) { const i = +dp.dataset.drop, keepOne = l => l && l.length > 1 ? l.filter((_, j) => j !== i) : l; change({ cols: S.cols.filter((_, j) => j !== i), w: S.w.cols ? Object.assign({}, S.w, { cols: keepOne(S.w.cols) }) : S.w }); return; }
            const vt = e.target.closest('[data-vote]'); if (vt) { const i = +vt.dataset.vote; castVote(V.flip ? 1 - i : i, { side: i }); return; }
            const wh = e.target.closest('[data-who]'); if (wh) { used('radar'); rankWho = wh.dataset.who; ranksFile.then(f => { drawRadar(R, f); document.querySelector(`[data-who=${rankWho}]`).focus({ preventScroll: true }); }); return; }
            const rm = e.target.closest('[data-rm]'); if (rm) { const [i, k] = rm.dataset.rm.split('-').map(Number); if (k) { D.cols[i].names.splice(k, 1); D.cols[i].adding = false; } else D.cols.splice(i, 1); drawPick(); return; }
            const cb = e.target.closest('[data-combine]'); if (cb) { const i = +cb.dataset.combine; D.cols[i].adding = true; drawPick('', `p${i}-${D.cols[i].names.length}`); return; }
            const pin = e.target.closest('[data-pin]'); if (pin) { const p = prefs().pins, id = pin.dataset.pin; keep({ pins: p.includes(id) ? p.filter(x => x !== id) : p.concat(id) }); drawSections(); return; }
            if (e.target.closest('.soc')) used('social');
            const b = e.target.closest('[data-do]'); if (!b) return;
            const act = {
                edit: () => $('pick') ? closePanel() : draft(S), add: () => { draft(S); D.cols.push({ names: [] }); drawPick('', `p${D.cols.length - 1}-0`); }, col: () => { D.cols.push({ names: [] }); drawPick('', `p${D.cols.length - 1}-0`); }, run: runDraft, close: closePanel,
                shuffle: () => used('shuffle') || go({ cols: randomPair().map(n => ({ names: [n] })), w: CAREER, po: false, asof: null }, 'push'),
                swap: () => change({ cols: S.cols.slice().reverse(), w: S.w.cols && S.w.cols.length > 1 ? Object.assign({}, S.w, { cols: S.w.cols.slice().reverse() }) : S.w }), period: () => { $('period') ? closePanel() : openPeriod(); const p = $('panel'); if (p.firstChild) p.scrollIntoView({ block: 'nearest' }); }, apply: applyPeriod,
                more: () => { const m = $('moreChips'); m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)); b.textContent = m.hidden ? 'More' : 'Fewer'; }, retry: () => S ? go(S, 'none') : start(),
                expand: () => { const d = [...document.querySelectorAll('#secs details')], open = d.some(x => !x.open); d.forEach(x => { x.open = open; }); b.textContent = open ? 'Collapse all' : 'Expand all'; }, pins: () => { view.pin = !view.pin; b.textContent = view.pin ? 'Done pinning' : 'Pin stats'; b.setAttribute('aria-pressed', view.pin); drawSections(); }, print: () => print()
            }[b.dataset.do] || extraActions[b.dataset.do];
            if (act) act(b, e);
        });
        function closePanel() { const p = $('panel'); if (p) p.innerHTML = ''; document.querySelectorAll('.acts [aria-expanded]').forEach(x => x.setAttribute('aria-expanded', 'false')); }
        document.addEventListener('input', e => {
            const t = e.target;
            if (t.matches('#cmp input[role=combobox]')) hitsFor(t); else if (t.id === 'find') { view.q = t.value; drawSections(); } else if (t.id === 'diff') { keep({ diff: t.checked }); drawSections(); } else if (t.id === 'at') moveTo(+t.value); else if (t.id === 'vpr') $('vpo').textContent = t.value;
        });
        document.addEventListener('change', e => {
            const t = e.target;
            if (t.id === 'wtype') { F.type = t.value; fillPeriod(); $('wtype').focus(); } else if (t.id === 'wsplit') { F.split = t.checked; fillPeriod(); } else if (t.id === 'wpo') F.po = !!t.value;
            else if (t.dataset && t.dataset.f) { const c = +t.dataset.c; if (t.dataset.f === 'stint') { const o = F.stints[c].find(x => x.v === t.value); Object.assign(F.cols[c], { stint: o.v, code: o.code, no: o.no }); } else if (F.split || !['seasons', 'ages', 'calendar', 'dates'].includes(F.type)) F.cols[c][t.dataset.f] = t.value; else F.cols = F.cols.map(p => Object.assign({}, p, { [t.dataset.f]: t.value })); }
            else if (t.id === 'at') keepPoint(+t.value); else extraChange(t);
        });
        document.addEventListener('keydown', e => {
            const t = e.target; if (!t.matches || !t.matches('#cmp input[role=combobox]')) { if (e.key === 'Enter' && t.closest && t.closest('#period') && t.tagName === 'INPUT') { t.dispatchEvent(new Event('change', { bubbles: true })); applyPeriod(); } return; }
            const seat = t.classList.contains('seat'), ul = listOf(t), it = [...ul.querySelectorAll('li[data-name]')], at = it.findIndex(x => x.getAttribute('aria-selected') === 'true');
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!it.length) return; e.preventDefault(); const k = (at + (e.key === 'ArrowDown' ? 1 : -1) + it.length + (at < 0 && e.key === 'ArrowUp' ? 1 : 0)) % it.length; it.forEach((x, i) => x.setAttribute('aria-selected', String(i === k))); t.setAttribute('aria-activedescendant', it[k].id); it[k].scrollIntoView({ block: 'nearest' }); }
            else if (e.key === 'Enter') { e.preventDefault(); if (e.isComposing) return; const nm = !ul.hidden && it.length ? it[Math.max(at, 0)].dataset.name : ''; if (seat) { if (nm) { used('name'); sit(+t.dataset.i, nm); } } else if (nm) choose(t, nm); else runDraft(); } else if (e.key === 'Escape') { if (seat) { shutSeat(t); t.select(); return; } ul.hidden = true; t.setAttribute('aria-expanded', 'false'); }
        });
        // a header box: the name is selected on entering, so typing replaces it; leaving without a choice puts it back
        document.addEventListener('focusin', e => { if (e.target.matches('.seat')) e.target.select(); });
        document.addEventListener('focusout', e => { const t = e.target; if (t.matches('.seat')) setTimeout(() => { if (t.isConnected && document.activeElement !== t) shutSeat(t); }, 150); });
        document.addEventListener('mousedown', e => { if (e.target.closest('.hits li')) e.preventDefault(); });
        addEventListener('popstate', () => { stopSlides(); route('none'); });
        addEventListener('beforeprint', () => document.querySelectorAll('#secs details, #split').forEach(d => { d.open = true; }));
        wide.addEventListener('change', () => { navHeight(); drawSections(); }); addEventListener('resize', navHeight);

        // ==========================================
        // START
        // ==========================================
        function route(how) {
            const q = new URLSearchParams(location.search), r = readQuery(q);
            if (!r) { if (how !== 'none' || !bareState) bareState = { cols: randomPair().map(n => ({ names: [n] })), w: CAREER, po: false, asof: null }; atPoint = null; return go(bareState, 'bare'); }
            if (r.err) { S = R = null; seq++; $('cmpOut').innerHTML = ''; $('cmpHome').innerHTML = ''; $('cmpH1').textContent = 'Compare NBA players'; draft({ cols: r.cols, w: CAREER, po: false }, `We don’t have ${r.err.map(x => '“' + x.slice(0, 60) + '”').join(' or ')}. Pick a player from the list.`); return; }
            if (r.s.cols.length < 2) { const n = r.s.cols[0].names[0]; return go({ cols: [r.s.cols[0], { names: [opponentFor(n, r.s.cols[0].names)] }], w: CAREER, po: false, asof: null }, 'none'); }   // one player in the address: he gets an opponent
            atPoint = r.at; return go(r.s, how);
        }
        async function start() {
            navHeight();
            if (!$('cmpSSR').firstChild) $('cmpOut').innerHTML = skeleton;
            try { await loadData(); } catch (e) {
                console.error('[Compare]', e);
                $('cmpOut').innerHTML = `<div class="err" role="alert"><p><b>${$('cmpSSR').firstChild ? 'The full comparison didn’t load.</b> The career numbers above are complete.' : 'The player list didn’t load.</b> The connection failed or the data is being updated.'}</p><button type="button" data-do="retry">Try again</button></div>`; return;
            }
            $('cmpOut').innerHTML = '';
            const first = new URLSearchParams(location.search);
            await route('replace');
            // the site counts which players get compared, as it always has: on opening a link too
            if (S && !bare && first.get('p2') && /(^|\.)hoopsmatic\.com$/.test(location.hostname)) fetch('/api/tracker', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'compare', player1: first.get('p1'), player2: first.get('p2') }) }).catch(() => {});
        }
        addEventListener('DOMContentLoaded', start);
