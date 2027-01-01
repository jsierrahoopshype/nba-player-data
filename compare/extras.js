        // ==========================================
        // AROUND THE COMPARISON: chart, next comparisons, following, sharing, slideshow, the daily question
        // ==========================================
        let atPoint = null, C = null;   // atPoint: the game the chart's slider starts at; C: what the chart shows
        const CT = { stat: 'PTS', align: 'game' };
        function drawExtras(r) { C = null; drawNext(r); drawMore(r); drawShare(r); drawSlides(); drawChartBox(r); drawRadarBox(r); }

        // ---- chart ----
        const chartable = r => !r.s.cols.some(c => c.names.length > 1 || !playerLinks[c.names[0]]);
        function drawChartBox(r) {
            const el = $('chart'); if (!chartable(r)) { el.remove(); return; }
            el.hidden = false; el.innerHTML = '<h2 id="h-c">Game by game</h2><div style="height:430px" class="wait"><span class="sr">Loading the chart</span></div>';
            const run = () => loadChart(r).catch(e => { console.error('[Compare]', e); if (R === r) { el.innerHTML = '<h2 id="h-c">Game by game</h2><div class="err"><p>The box scores didn’t load.</p><button type="button" data-do="chart">Try again</button></div>'; } });
            // the box scores are the heaviest files here: fetched when the chart is about to be seen
            if (isGames(r.s) || atPoint) run(); else { const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); if (R === r) run(); } }, { rootMargin: '150px' }); io.observe(el); }
        }
        async function loadChart(r) {
            await Promise.all([loadTeams(), ...r.s.cols.map(c => loadLog(c.names[0]))]);
            if (R !== r) return;
            const L = r.s.cols.map(c => logs[c.names[0]]); if (L.some(l => !l)) { $('chart').remove(); return; }
            const notes = [], rows = L.map((l, i) => {
                if (r.g) return r.g[i].rows;
                const c = countable(l, r.full[i], r.s.po), ys = r.sides[i].years; if (c.gap) notes.push(`${r.s.cols[i].names[0]}’s line stops before ${seasonLabel(c.gap)}: his box scores on file don’t add up to that season’s total.`);
                return ys ? c.rows.filter(x => ys.has(x.y)) : c.rows;
            });
            if (rows.some(x => !x.length)) { $('chart').innerHTML = `<h2 id="h-c">Game by game</h2><p class="note">${hmEsc(notes.join(' ') || 'No box scores on file for this period.')}</p>`; return; }
            C = { r, L, rows, notes }; drawChart();
        }
        function drawChart() {
            const { r, L, rows, notes } = C, n = rows.length, byAge = L.every(l => l.birth); if (CT.align === 'age' && !byAge) CT.align = 'game';
            const ser = rows.map((x, i) => runningSeries(x, CT.stat, CT.align, L[i].birth)), none = ser.some(x => !x.length), rate = CT.stat === 'ppg' || CT.stat === 'ts';
            const opt = (v, t, on) => `<option value="${v}"${v === on ? ' selected' : ''}>${t}</option>`, ctl = `<div class="ctl"><label><span class="sr">Number</span><select id="cstat">${CHART_STATS.map(([v, t]) => opt(v, t, CT.stat)).join('')}</select></label><label><span class="sr">Line up by</span><select id="calign">${opt('game', 'By game number', CT.align)}${opt('season', 'By season number', CT.align)}${byAge ? opt('age', 'By age', CT.align) : ''}</select></label></div>`;
            if (none) { $('chart').innerHTML = `<h2 id="h-c">Game by game</h2>${ctl}<p class="note">${CHART_STATS.find(x => x[0] === CT.stat)[1]} weren’t kept in every game of ${hmEsc(ser.map((x, i) => x.length ? '' : r.names[i]).filter(Boolean).join(' and '))}.</p>`; C.ser = null; return; }
            C.ser = ser; const skip = rate ? 20 : 0, xs = ser.map(x => x[x.length - 1][0]), x0 = CT.align === 'age' ? Math.floor(Math.min(...ser.map(x => x[0][0]))) : 0, x1 = Math.max(...xs), vis = ser.map(x => x.length > skip * 2 ? x.slice(skip) : x), ys = vis.flat().map(p => p[1]), y1 = Math.max(...ys) || 1, y0 = rate ? Math.min(...ys) : 0, W = 1000, H = 300, X = v => (v - x0) / (x1 - x0 || 1) * W, Y = v => H - (v - y0) / (y1 - y0 || 1) * (H - 14);
            const path = p => { const step = Math.max(1, Math.floor(p.length / 400)); return 'M' + p.filter((_, i) => i % step === 0 || i === p.length - 1).map(q => X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('L'); };
            Object.assign(C, { X, x0, x1, W, H }); const byGame = CT.align === 'game', max = Math.max(...ser.map(x => x.length)), both = Math.min(...ser.map(x => x.length));
            let gap = '';
            if (n === 2 && byGame) {   // who is ahead and by how much, in his color above or below the line
                const m = []; for (let i = skip < both ? skip : 0; i < both; i++) m.push(ser[0][i][1] - ser[1][i][1]); const big = Math.max(...m.map(Math.abs)) || 1, off = both - m.length, st = Math.max(1, Math.floor(m.length / 400)), area = sg => 'M' + X(off + 1) + ' 30L' + m.map((v, i) => [i, v]).filter(([i]) => i % st === 0 || i === m.length - 1).map(([i, v]) => X(off + i + 1).toFixed(1) + ' ' + (30 - Math.max(0, v * sg) * sg / big * 28).toFixed(1)).join('L') + `L${X(both)} 30Z`;
                gap = `<p class="ends" style="margin-top:10px"><span>The gap: ${hmEsc(r.names[0])} ahead above the line, ${hmEsc(r.names[1])} below</span></p><svg class="chart gapc" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true"><path class="s0" d="${area(1)}"/><path class="s1" d="${area(-1)}"/><path class="gl" style="opacity:1;fill:none;stroke:var(--line)" d="M0 30H1000"/></svg>`;
            }
            const lc = n === 2 && byGame ? leadChanges(...ser.map(x => x.slice(rate ? 20 : 0))) : null, sh = rate ? 20 : 0, f = v => show(v), marks = []; if (byGame) { const st = max > 1000 ? 200 : max > 400 ? 100 : max > 120 ? 50 : 10; for (let g = st; g < max; g += st) marks.push(g); marks.push(both); if (max !== both) marks.push(max); }
            const tab = byGame ? `<details class="keep"><summary>The chart as a table</summary><div style="overflow-x:auto"><table class="t"><thead><tr><th>After game</th>${r.names.map(x => `<th>${hmEsc(x)}</th>`).join('')}${n === 2 ? '<th>Gap</th>' : ''}</tr></thead><tbody>${[...new Set(marks)].sort((a, b) => a - b).map(g => `<tr><td class="num">${g.toLocaleString('en-US')}</td>${ser.map(x => `<td class="num">${x[g - 1] ? f(x[g - 1][1]) : ''}</td>`).join('')}${n === 2 ? `<td class="num">${ser.every(x => x[g - 1]) ? f(Math.abs(ser[0][g - 1][1] - ser[1][g - 1][1])) : ''}</td>` : ''}</tr>`).join('')}</tbody></table></div></details>` : '';
            const start = byGame ? Math.min(Math.max(1, atPoint || both), max) : 1;
            $('chart').innerHTML = `<h2 id="h-c">Game by game</h2>${ctl}<div class="key">${r.names.map((x, i) => `<span class="s${i}"><i></i>${hmEsc(x)}</span>`).join('')}</div>
                <div class="plotw"><svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${hmEsc(`${CHART_STATS.find(x => x[0] === CT.stat)[1]}, running: ${r.names.map((x, i) => x + ' ' + f(ser[i][ser[i].length - 1][1])).join(', ')}`)}">${[y1, (y1 + y0) / 2].map(v => `<path class="gl" d="M0 ${Y(v)}H${W}"/>`).join('')}${vis.map((p, i) => `<path class="s${i}" d="${path(p)}"/>`).join('')}<path class="cur" id="cur" d=""/></svg>${[y1, (y1 + y0) / 2].map(v => `<span class="yl num" style="top:${(Y(v) / H * 100).toFixed(1)}%">${f(v)}</span>`).join('')}</div>
                <p class="ends"><span class="num">${byGame ? 'Game 1' : CT.align === 'age' ? 'Age ' + x0 : 'Season 1'}</span><span class="num">${byGame ? max.toLocaleString('en-US') : CT.align === 'age' ? 'Age ' + Math.floor(x1) : Math.ceil(x1)}</span></p>${gap}
                ${byGame ? `<label class="sr" for="at">Game number</label><input id="at" type="range" min="1" max="${max}" value="${start}"><p class="say" id="say" aria-live="polite"></p>` : ''}
                ${lc ? `<p class="note">${!lc.length ? `The lead never changed hands${rate ? ' after game 20' : ''}.` : `The lead changed hands ${lc.length === 1 ? 'once' : lc.length + ' times'}${rate ? ' after game 20' : ''}, ${lc.length === 1 ? '' : 'the last time '}at game ${(lc[lc.length - 1].n + sh).toLocaleString('en-US')}, when ${hmEsc(r.names[lc[lc.length - 1].to])} went ahead.`}</p>` : ''}${notes.length ? `<p class="note">${hmEsc(notes.join(' '))}</p>` : ''}${tab}`;
            if (byGame) moveTo(start);
        }
        const show = v => CT.stat === 'ppg' ? v.toFixed(1) : CT.stat === 'ts' ? v.toFixed(1) + '%' : Math.round(v).toLocaleString('en-US');
        function moveTo(g) {
            if (!C || !C.ser || !$('say')) return; const r = C.r, v = C.ser.map(x => x[Math.min(g, x.length) - 1][1]), done = C.ser.map(x => g > x.length), w = { ppg: 'points per game', ts: 'true shooting', PTS: 'points', REB: 'rebounds', AST: 'assists', '3P': '3-pointers' }[CT.stat];
            $('cur').setAttribute('d', `M${C.X(g).toFixed(1)} 0V${C.H}`);
            const d = v.length === 2 && !done.some(Boolean) ? Math.abs(v[0] - v[1]) : null, same = r.s.w.type === 'games' && pk(r.s.w, 0).n === g, can = !done.some(Boolean) && !same && ['career', 'games', 'log'].includes(r.s.w.type);
            $('say').innerHTML = `After game <b class="num">${g.toLocaleString('en-US')}</b>: ${r.names.map((x, i) => `${hmEsc(x)} <b class="num">${done[i] ? 'finished at ' : ''}${show(v[i])}</b>`).join(', ')} ${w}.${d !== null ? d ? ` ${hmEsc(r.names[v[0] > v[1] ? 0 : 1])} is ahead by <b class="num">${show(d)}</b>.` : ' They are level.' : ''}${can ? ' ' + link(Object.assign({}, r.s, { w: { type: 'games', cols: [{ n: g }] }, asof: null }), `Compare their first ${g.toLocaleString('en-US')} games`) : ''}`;
            $('at').setAttribute('aria-valuetext', `Game ${g}`);
        }
        // the slider's place goes in the address, so the link opens on the same game
        function keepPoint(g) { atPoint = g; const u = new URL(bare ? pageURL(S) : location.href, location.href); u.searchParams.set('at', g); history.replaceState({}, '', u); }

        // ---- what next ----
        const RIVALS = [['LeBron James', 'Kareem Abdul-Jabbar'], ['LeBron James', 'Kobe Bryant'], ['LeBron James', 'Stephen Curry'], ['LeBron James', 'Kevin Durant'], ['LeBron James', 'Tim Duncan'], ['Michael Jordan', 'Kobe Bryant'], ['Michael Jordan', 'Magic Johnson'], ['Michael Jordan', 'Clyde Drexler'], ['Michael Jordan', 'Isiah Thomas'], ['Magic Johnson', 'Larry Bird'], ['Wilt Chamberlain', 'Bill Russell'], ['Kareem Abdul-Jabbar', 'Wilt Chamberlain'], ['Hakeem Olajuwon', 'David Robinson'], ['Hakeem Olajuwon', 'Patrick Ewing'], ['Karl Malone', 'Charles Barkley'], ['Tim Duncan', 'Kevin Garnett'], ['Shaquille O\'Neal', 'Tim Duncan'], ['Kobe Bryant', 'Tracy McGrady'], ['Allen Iverson', 'Kobe Bryant'], ['Steve Nash', 'Jason Kidd'], ['Chris Paul', 'Deron Williams'], ['Nikola Jokic', 'Joel Embiid'], ['Giannis Antetokounmpo', 'Nikola Jokic'], ['Luka Doncic', 'Trae Young'], ['Jayson Tatum', 'Luka Doncic'], ['Oscar Robertson', 'Jerry West'], ['Dirk Nowitzki', 'Kevin Garnett']];
        let rankByPts = null;
        const ptsRank = n => { if (!rankByPts) rankByPts = new Map(Object.entries(META.p).sort((a, b) => b[1][5] - a[1][5]).map((x, i) => [x[0], i + 1])); return rankByPts.get(n) || 9999; };
        /** Players worth putting next to him, best first, each with the reason. Same kind of player, and a real sample. */
        function peersOf(name, skip) {
            const me = META.p[name]; if (!me) return [];
            const grp = p => ({ G: 'guards', F: 'forwards', C: 'centers' }[(p || '')[0]] || ''), ppg = m => m[5] / m[4], mine = ptsRank(name), out = [];
            Object.entries(META.p).forEach(([n, m]) => {
                if (n === name || skip.includes(n) || m[4] < (me[4] < 250 ? 40 : 250)) return;
                let pts = isListed(name, n) ? 18 : 0; const why = [], rival = RIVALS.some(x => x.includes(n) && x.includes(name)), rk = ptsRank(n), act = me[1] === CURRENT_SEASON && m[1] === CURRENT_SEASON, overlap = Math.min(me[1], m[1]) - Math.max(me[0], m[0]) + 1;
                if (rival) { pts += 60; if (overlap > 3) why.push(`${overlap} seasons in the league together`); }
                if (mine <= 30 && rk <= 30 && Math.abs(rk - mine) <= 3) { pts += 45; why.push(`No. ${Math.min(rk, mine)} and No. ${Math.max(rk, mine)} in career points`); }
                if (me[3] && me[3] === m[3]) { pts += 24; why.push(`both from the ${me[3]} draft`); } else if (me[3] && m[3] && Math.abs(me[3] - m[3]) <= 2) pts += 8;
                if (grp(me[2]) && grp(me[2]) === grp(m[2])) { pts += 14; why.push(`both ${grp(me[2])}`); } else if (!rival && !(me[2] || '').includes((m[2] || '-')[0])) pts -= 20;
                if (act && me[1] - me[0] <= 4 && m[1] - m[0] <= 4) { pts += 22; why.push(`both in their first ${Math.max(me[1] - me[0], m[1] - m[0]) + 1} seasons`); }
                pts -= Math.abs(ppg(me) - ppg(m)) * 2.2 + Math.abs(me[6] - m[6]) * 1.6 + Math.abs(Math.log(me[4] / m[4])) * 12;
                if (Math.abs(ppg(me) - ppg(m)) < 1.5) why.push(`${ppg(me).toFixed(1)} and ${ppg(m).toFixed(1)} points per game`);
                if (rival ? why.length : why.length > (why.length === 1 && /^both (guards|forwards|centers)$/.test(why[0]) ? 1 : 0)) out.push({ n, pts, why: why.slice(0, 2).join(', ') });
            });
            return out.sort((a, b) => b.pts - a.pts).slice(0, 8);
        }
        /** Is this pair in the server's list, either the popular ones or the ones people search for? */
        let listedPairs = null;
        function isListed(a, b) {
            if (!listedPairs) { const k = l => l.slice().sort().join('|'); listedPairs = new Set([...pairPool(), ...[...document.querySelectorAll('#hm-more-comparisons a[href]')].map(x => { const q = new URL(x.href, location.href).searchParams; return [q.get('p1') || '', q.get('p2') || '']; })].map(k)); }
            return listedPairs.has([a, b].sort().join('|'));
        }
        /** Google reads one address per listed pair: links to any other comparison, or to a period, say so. */
        const relOf = href => { const q = new URL(href, location.href).searchParams, k = [q.get('p1'), q.get('p2')]; return [...q.keys()].length === 2 && isListed(k[0], k[1]) ? '' : ' rel="nofollow"'; };
        const li = (names, href, title, why, go) => `<li><span class="two-f">${names.map(n => playerFace(n, 'f')).join('')}</span><span class="who"><a class="nm" href="${hmEsc(href)}"${go ? relOf(href) + ' data-go' : ''}>${hmEsc(title)}</a><span class="sub">${hmEsc(why)}</span></span><span></span></li>`;
        function drawNext(r) {
            const s = r.s, el = $('next'); if (s.cols.some(c => c.names.length > 1) || s.cols.length > 2) { el.innerHTML = `<h2 id="h-n">Following</h2>${followHTML(r)}`; el.querySelector('.fol') || el.remove(); return; }
            const nm = s.cols.map(c => c.names[0]), same = nm[0] === nm[1], lens = [], n2 = nm.filter((x, i) => nm.indexOf(x) === i);
            if (!same) {
                const gp = r.full.map(x => sum(x.rs, 'GP').n), po = r.full.map(x => sum(x.po, 'GP').n), m = Math.min(...gp), mp = Math.min(...po), who = nm[gp.indexOf(m)], [n0, n1] = shortNames(nm), add = (w, t, why) => { if (stateURL(w) !== stateURL(Object.assign({}, s, { asof: null })) && stateURL(w) !== stateURL(s)) lens.push([w, t, why]); };
                if (gp[0] !== gp[1] && m > 9) add(withWindow('games', [{ n: active(who) ? 0 : m }], { po: false, auto: active(who) }), `${n0} and ${n1} through ${m.toLocaleString('en-US')} games`, `The same number of games for both: ${lastNameOf(who)} has played ${m.toLocaleString('en-US')}`);
                if (mp >= 20) add(withWindow('games', [{ n: mp }], { po: true }), `Their first ${mp} playoff games`, `All of ${lastNameOf(nm[po.indexOf(mp)])}’s, and the same number for the other`);
                if (r.full.every(x => x.played.length >= 5)) add(withWindow('stretch', [{ n: 5, by: 'PTS' }], { po: false }), 'Their best five years of scoring', 'Each player’s own best run of five seasons');
                add(Object.assign({}, s, { w: CAREER, po: false, asof: null }), 'Their whole careers', 'Every category, honors and salaries included');
            }
            const data = []; const common = logs[nm[0]] && logs[nm[1]] && !same ? (() => { const b = new Map(logs[nm[1]].rows.map(x => [x.gid, x.team])); return logs[nm[0]].rows.filter(x => b.has(x.gid) && b.get(x.gid) !== x.team).length; })() : 0;
            if (common) data.push([nm, `https://hoopsmatic.com/head-to-head/${nm.map(h2hSlug).sort().join('-vs-')}/`, `${shortNames(nm).join(' and ')} against each other`, `${plural(common, 'game')} on opposite sides, in Head to Head`]);
            n2.forEach((n, i) => { if (!r.cov || !r.cov[i] || r.cov[i].seasons.length) data.push([[n], `https://hoopsmatic.com/salary-season-finder/player/${h2hSlug(n)}/`, `${n}’s salary, season by season`, 'Salary Season Finder']); });
            if (!same) data.push([[], 'https://hoopsmatic.com/awards/', 'MVP and award races', 'Real awards and who the numbers would have picked']);
            const two = [lens.slice(0, 4).map(([w, t, why]) => li(nm, stateURL(w), t, why, true)).join(''), data.slice(0, 3).map(([f, u, t, why]) => li(f, u, t, why)).join('')].filter(Boolean);
            el.innerHTML = `<h2 id="h-n">${same ? 'More numbers' : 'Look at them another way'}</h2>${followHTML(r)}<div class="cols">${two.map(x => `<ol class="r">${x}</ol>`).join('')}</div>`;
        }
        /** The end of the page: the same players against somebody else, then their own pages on HoopsMatic. Never a dead end. */
        function drawMore(r) {
            const s = r.s, all = [...new Set(s.cols.flatMap(c => c.names))], el = $('more'), pair = (a, b) => ({ cols: [{ names: [a] }, { names: [b] }], w: CAREER, po: false, asof: null });
            let lists;
            if (s.cols.length > 2 || grouped(s)) {
                const two = all.flatMap((a, i) => all.slice(i + 1).map(b => [a, b])).slice(0, 6).map(([a, b]) => li([a, b], stateURL(pair(a, b)), `${a} and ${b}`, 'Only the two of them, whole careers', true));
                lists = [two.slice(0, Math.ceil(two.length / 2)), two.slice(Math.ceil(two.length / 2))].map(l => ['', l.join('')]);
            } else {
                const used = all.slice();
                lists = all.map(a => { const p = peersOf(a, used).slice(0, all.length > 1 ? 3 : 6); used.push(...p.map(x => x.n)); return [a, p.map(x => li([x.n], stateURL(a === all[0] ? pair(a, x.n) : pair(x.n, a)), x.n, x.why, true)).join('')]; });
            }
            // his pages in Milestones, Teammates Score and Matchups, where the server says there is one (#hmCmpLinks in the page)
            let own = {}; try { own = JSON.parse(($('hmCmpLinks') || {}).textContent || '{}'); } catch (e) { /* none */ }
            const pages = all.slice(0, 4).map(a => { const hub = playerPageUrl(a), l = [hub ? `<a href="${hub}">Head to Head</a>` : '', ...(own[a] || []).map((u, i) => /^\/[a-z0-9/._-]+$/.test(u) ? `<a href="${u}">${['Milestones', 'Teammates', 'Matchups'][i]}</a>` : '')].filter(Boolean); return l.length ? `<p>${hmEsc(a)}: ${l.join(', ')}</p>` : ''; }).join('');
            lists = lists.filter(x => x[1]);
            el.innerHTML = `<h2 id="h-m">Who should be next?</h2><div class="cols">${lists.map(([a, l]) => `<div>${a ? `<h3>${hmEsc(a)} against</h3>` : ''}<ol class="r">${l}</ol></div>`).join('')}</div><div class="own">${pages}<p><a href="/compare#hm-popular-comparisons">All popular comparisons</a></p></div>`;
        }

        // ---- following ----
        const canFollow = s => s.cols.length === 2 && !s.asof && s.cols.every(c => c.names.length === 1 && playerLinks[c.names[0]]) && s.cols.some(c => active(c.names[0])) && (s.w.type === 'career' || (s.w.type === 'games' && s.w.auto));
        const fkey = s => stateQuery(s).toString();
        function followHTML(r) { const s = r.s; if (!canFollow(s)) return ''; const on = prefs().follow.some(f => f.k === fkey(s)); return `<p class="fol" style="margin-top:10px"><button type="button" data-do="follow" aria-pressed="${on}">${on ? 'Following' : 'Follow this comparison'}</button> <span class="dim" id="fsay">${on ? 'It’s on your Compare front page.' : 'See what changed after each game. Kept in this browser, and in your HoopsMatic profile if you have one.'}</span></p>`; }
        /** Where a followed comparison stands, from the box scores: points of both, games of both, the last day counted. */
        async function standing(s) {
            await ensurePlayers(s.cols.map(c => c.names[0])); await Promise.all(s.cols.map(c => loadLog(c.names[0])));
            const L = s.cols.map(c => logs[c.names[0]]); if (L.some(l => !l)) return null;
            const full = s.cols.map(c => makeSide(c.names, null)), all = L.map((l, i) => countable(l, full[i], s.po)), n = s.w.type === 'games' ? Math.min(...all.map(c => c.rows.length)) : Infinity; if (all.some(c => c.gap) && n === Infinity) return null;
            const rows = all.map(c => c.rows.slice(0, n)); return { rows, v: rows.map(x => x.reduce((a, q) => a + (q.PTS || 0), 0)), g: rows.map(x => x.length), day: rows.map(x => x[x.length - 1].d) };
        }
        /** What moved between two looks at it, in words. Nothing when no game was added. */
        function changeText(s, was, now) {
            const nm = shortNames(s.cols.map(c => c.names[0])), gap = v => Math.abs(v[0] - v[1]), lead = v => v[0] === v[1] ? -1 : v[0] > v[1] ? 0 : 1, add = now.rows.map((x, i) => x.slice(was.g[i])), f = n => n.toLocaleString('en-US');
            if (!add.some(x => x.length)) return now.v.some((x, i) => x !== was.v[i]) ? `A past box score was corrected: ${nm.map((n, i) => `${n} ${f(was.v[i])} to ${f(now.v[i])}`).join(', ')}.` : '';
            const a = gap(was.v), b = gap(now.v), flip = lead(was.v) !== lead(now.v) && lead(now.v) >= 0, head = flip ? `${nm[lead(now.v)]} went ahead: ${f(a)} points behind then, ${f(b)} ahead now.` : a === b ? `The gap is still ${f(b)} points.` : `The gap ${b < a ? 'fell' : 'grew'} from ${f(a)} points to ${f(b)}.`;
            return head + ' ' + add.map((x, i) => {
                if (!x.length) return ''; const pts = x.reduce((t, q) => t + (q.PTS || 0), 0), q = x[x.length - 1];
                if (!active(s.cols[i].names[0]) || (s.w.type === 'games' && add[1 - i].length && active(s.cols[1 - i].names[0]) && now.g[i] < (logs[s.cols[i].names[0]].rows.filter(z => z.po === s.po).length))) return `${nm[i]}’s mark moves to his first ${f(now.g[i])} games, which adds ${f(pts)} points from ${x.length === 1 ? `his game of ${sayDate(q.d)}` : `games ${f(was.g[i] + 1)} to ${f(now.g[i])}`}.`;
                return `${nm[i]} scored ${f(pts)} ${x.length === 1 ? `${q.home ? 'vs.' : 'at'} ${q.opp} on ${sayDate(q.d, false)}` : `in ${x.length} games since`}.`;
            }).filter(Boolean).join(' ');
        }
        // With a HoopsMatic profile on the device the list is kept there too (hoopsmatic-accounts, src/compare.js), so it is the
        // same on every device. Without one nothing is sent. What changed since the last visit stays in this browser.
        const onSite = () => /(^|\.)hoopsmatic\.com$/.test(location.hostname), FOLLOW_API = '/profile/api/compare';
        let hasProfile = false;
        async function pushFollows() { if (!onSite()) return; const q = await fetch(FOLLOW_API, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: prefs().follow.map(f => f.k) }) }).catch(() => null); hasProfile = !!q && q.status === 200; if (hasProfile) keep({ synced: true }); }
        /** The profile's list and this browser's: joined the first time, after that the profile's is the list. */
        async function pullFollows() {
            if (!onSite()) return; const q = await fetch(FOLLOW_API, { credentials: 'same-origin' }).catch(() => null); if (!q || q.status !== 200) { if (q && q.status === 204) keep({ synced: false }); return; }
            const there = (await q.json().catch(() => ({}))).items; hasProfile = true; const P = prefs(), mine = P.follow.map(f => f.k);
            if (P.synced && Array.isArray(there)) { keep({ follow: there.map(k => P.follow.find(f => f.k === k) || { k, hist: [] }) }); return; }
            const all = [...new Set((there || []).concat(mine))].slice(0, 12); if (!all.length) return; keep({ follow: all.map(k => P.follow.find(f => f.k === k) || { k, hist: [] }) }); await pushFollows();
        }
        async function drawFollows() {
            await pullFollows(); const box = $('mine'); if (!box) return; const list = prefs().follow; if (!list.length) { box.innerHTML = ''; return; }
            box.innerHTML = `<section aria-labelledby="h-m"><h2 id="h-m">Your comparisons</h2><ol class="r">${list.map((f, i) => { const q = readQuery(new URLSearchParams(f.k)); if (!q || !q.s) return ''; const nm = q.s.cols.map(c => c.names[0]); return `<li class="fo"><span class="two-f" id="ff${i}"></span><span class="who"><a class="nm" href="${hmEsc(stateURL(q.s))}" data-go>${hmEsc(nm.join(' and '))}</a><span class="sub">${q.s.w.type === 'games' ? 'Same number of games' : 'Careers'}${q.s.po ? ', playoffs' : ''}, points</span><span class="sub" id="fc${i}">Checking…</span>${f.hist && f.hist.length ? `<details style="position:relative"><summary class="sub">Earlier changes</summary>${f.hist.slice(0, 5).map(h => `<span class="sub">${sayDate(h.day)}: ${hmEsc(h.t)}</span>`).join('')}</details>` : ''}</span><span class="v" style="position:relative"><span class="num" id="fv${i}"></span><button type="button" class="plain" data-do="unfollow" data-k="${hmEsc(f.k)}" aria-label="Remove ${hmEsc(nm.join(' and '))}">Remove</button></span></li>`; }).join('')}</ol><p><button type="button" class="plain" data-do="clear">Remove all</button></p></section>`;
            for (let i = 0; i < list.length; i++) {
                const f = list[i], q = readQuery(new URLSearchParams(f.k)); if (!q || !q.s) continue;
                try {
                    const now = await standing(q.s); if (!$('fc' + i)) return; if (!now) { $('fc' + i).textContent = 'His box scores can’t be counted right now.'; continue; }
                    $('ff' + i).innerHTML = q.s.cols.map(c => playerFace(c.names[0], 'f')).join('');
                    const t = f.snap ? changeText(q.s, f.snap, now) : '', d = f.snap ? Math.abs(now.v[0] - now.v[1]) - Math.abs(f.snap.v[0] - f.snap.v[1]) : 0, last = now.day.slice().sort().pop();
                    $('fc' + i).textContent = t ? `Since ${sayDate(f.snap.at, false)}: ${t}` : `Nothing new since you last checked. Games through ${sayDate(last)}.`; $('fv' + i).textContent = now.v.map(x => x.toLocaleString('en-US')).join(' | ');
                    const P = prefs(), me = P.follow.find(x => x.k === f.k); if (me) { if (t) me.hist = [{ day: last, t }].concat(me.hist || []).slice(0, 10); if (t || !me.snap) me.snap = { v: now.v, g: now.g, at: new Date().toLocaleDateString('en-CA') }; keep({ follow: P.follow }); }
                } catch (e) { console.error('[Compare]', e); if ($('fc' + i)) $('fc' + i).textContent = 'The latest games didn’t load.'; }
            }
        }

        // ---- sharing ----
        let card = null;
        /** A link that won't move: the same games as today, whatever is played next. Null where the page can't hold it still. */
        function frozen(r) { const s = r.s; if (s.cols.some(c => c.names.length > 1 || !playerLinks[c.names[0]])) return null; if (s.w.type === 'games') return s.w.auto ? Object.assign({}, s, { w: { type: 'games', cols: [{ n: pk(s.w, 0).n }] } }) : null; if (!['career', 'log'].includes(s.w.type) || s.asof || !s.cols.some(c => active(c.names[0]))) return null; const d = s.cols.map(c => logs[c.names[0]]).filter(Boolean).map(l => l.rows[l.rows.length - 1].d).sort().pop(); return d ? Object.assign({}, s, { w: CAREER, asof: d }) : null; }
        const siteURL = s => 'https://hoopsmatic.com' + stateURL(s);
        const periodLine = r => `${asym(r.s) ? r.s.cols.map((_, i) => periodText(r.s, i)).join(' / ') : r.s.w.type === 'career' ? (r.s.po ? 'Playoff careers' : 'Regular-season careers') : periodText(r.s)}${r.s.w.type !== 'career' && isGames(r.s) ? (r.s.po ? /playoff/.test(periodText(r.s)) ? '' : ', playoffs' : ', regular season') : ''}`;
        const cutoff = r => r.s.asof || (r.g ? r.g.map(x => x.lastDay).sort().pop() : null);
        function shareText(r) { const c = r.s.cols.map(x => x.names.join(' + ')); let t = r.find; if (t) { const sn = r.names; sn.forEach((x, i) => { if (!/,/.test(x)) t = t.replace(x, c[i]); }); } return t ? `${periodLine(r)}: ${t}` : `${c.join(' vs. ')}: ${periodLine(r).toLowerCase()} compared`; }
        function drawShare(r) {
            const t = encodeURIComponent(shareText(r)), u = encodeURIComponent(siteURL(r.s)), live = r.s.cols.some(c => active(c.names[0])) && !r.s.asof && (r.s.w.type === 'career' || r.s.w.auto);
            const rows = r.over.concat(Object.values(r.cats).flat()).filter((x, i, a) => a.findIndex(y => (y.long || y.metric) === (x.long || x.metric) && y.text.join() === x.text.join()) === i); card = { rows, on: r.over.filter(x => x.cells.every(c => c.n !== null)).slice(0, 6).map(x => x.id), chart: false };
            $('share').innerHTML = `<h2 id="h-s">Share</h2><div class="link"><button type="button" class="go" data-do="copy">Copy link</button><button type="button" data-do="copystat">Copy the stat</button>${live && !r.s.cols.some(c => c.names.length > 1) ? '<button type="button" data-do="copydated">Copy a dated link</button>' : ''}</div><p class="note" id="ssay" role="status">${live ? 'The link keeps up with new games. A dated link stays as it is today.' : ''}</p>
                <div class="socs"><a class="soc x0" href="https://twitter.com/intent/tweet?text=${t}&url=${u}" target="_blank" rel="noopener">X</a><a class="soc bsky" href="https://bsky.app/intent/compose?text=${t}%20${u}" target="_blank" rel="noopener">Bluesky</a><a class="soc fb" href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener">Facebook</a><a class="soc wa" href="https://wa.me/?text=${t}%20${u}" target="_blank" rel="noopener">WhatsApp</a><a class="soc reddit" href="https://www.reddit.com/submit?url=${u}&title=${t}" target="_blank" rel="noopener">Reddit</a><a class="soc telegram" href="https://t.me/share/url?url=${u}&text=${t}" target="_blank" rel="noopener">Telegram</a></div>
                ${r.s.cols.length === 2 ? '<details class="keep" id="maker"><summary>Make an image</summary><div><p class="note" style="margin-top:0">Pick 3 to 8 rows. The arrows change the order.</p><div id="rowsel"></div><div class="link"><button type="button" class="go" data-do="img" data-size="1200x630">Landscape</button><button type="button" class="go" data-do="img" data-size="1080x1350">Vertical</button><button type="button" class="go" data-do="img" data-size="1080x1080">Square</button></div><div class="made" id="made"></div></div></details>' : ''}`;
            drawRowPick();
        }
        function drawRowPick() {
            const el = $('rowsel'); if (!el) return; const on = card.on.map(id => card.rows.find(x => x.id === id)), off = card.rows.filter(x => !card.on.includes(x.id) && x.cells.every(c => c.n !== null));
            el.innerHTML = `<ul class="rowpick">${on.map((x, i) => `<li><label class="tick"><input type="checkbox" data-row="${hmEsc(x.id)}" checked> ${hmEsc(x.long || x.metric)}</label><button type="button" data-do="up" data-id="${hmEsc(x.id)}"${i ? '' : ' disabled'} aria-label="Move ${hmEsc(x.metric)} up">↑</button><button type="button" data-do="down" data-id="${hmEsc(x.id)}"${i < on.length - 1 ? '' : ' disabled'} aria-label="Move ${hmEsc(x.metric)} down">↓</button></li>`).join('')}</ul><div class="ctl"><label><span class="sr">Add a row</span><select id="addrow"${on.length >= 8 ? ' disabled' : ''}><option value="">Add a row</option>${off.map(x => `<option value="${hmEsc(x.id)}">${hmEsc(x.metric)}</option>`).join('')}</select></label><label class="tick"><input type="checkbox" id="withchart"${card.chart ? ' checked' : ''}> Add the chart</label></div>`;
        }
        async function copy(text, say) { let ok = true; try { await navigator.clipboard.writeText(text); } catch (e) { ok = false; } $('ssay').textContent = ok ? say : text; }
        // what the share images have in common: the typeface, the background, the two faces
        async function cardFont() { const base = H2H_DATA.replace(/data\/$/, 'assets/fonts/'); try { await Promise.all([600, 700].map(async w => { const f = new FontFace('Poppins', `url(${base}poppins-${w}.woff2)`, { weight: String(w) }); document.fonts.add(await f.load()); })); return 'Poppins'; } catch (e) { return '"DM Sans"'; } }
        function cardBack(g, W, H) { const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#171338'); bg.addColorStop(.55, '#120f2c'); bg.addColorStop(1, '#1c1140'); g.fillStyle = bg; g.fillRect(0, 0, W, H); const ac = g.createLinearGradient(0, 0, W, 0); ac.addColorStop(0, '#a78bfa'); ac.addColorStop(1, '#ec4899'); g.fillStyle = ac; g.fillRect(0, 0, W, 8); }
        async function cardFaces(g, r, cx, top, face, col) {
            const imgs = await Promise.all(r.s.cols.map(c => new Promise(res => { const l = playerLinks[c.names[0]]; if (c.names.length > 1 || !l || !l.hs) return res(null); const m = new Image(); m.crossOrigin = 'anonymous'; m.onload = () => res(m); m.onerror = () => res(null); m.src = HS_FILL_320 + l.hs + '.webp'; })));
            [0, 1].forEach(i => { if (!imgs[i]) return; g.save(); g.beginPath(); g.arc(cx[i], top + face / 2, face / 2, 0, 7); g.fillStyle = '#f0f0f2'; g.fill(); g.clip(); g.drawImage(imgs[i], cx[i] - face / 2, top, face, face); g.restore(); g.beginPath(); g.arc(cx[i], top + face / 2, face / 2, 0, 7); g.lineWidth = 5; g.strokeStyle = col[i]; g.stroke(); });
        }
        /** The branded image, in the style of HoopsMatic's other share cards: dark indigo, purple to pink, rounded panels, Poppins. */
        async function makeImage(r, size) {
            const [W, H] = size.split('x').map(Number), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
            const F = await cardFont();
            const font = (w, s) => { g.font = `${w} ${s}px ${F}, sans-serif`; }, fit = (t, w, s, max, min) => { font(w, s); while (g.measureText(t).width > max && s > min) font(w, --s); return s; };
            cardBack(g, W, H);
            const rows = card.on.map(id => card.rows.find(x => x.id === id)).filter(Boolean), land = W > H * 1.3, pad = land ? 44 : 52, face = land ? 92 : H > W ? 190 : 120, top = 8 + (land ? 22 : 40), chart = card.chart && C && C.ser;
            const col = ['#60a5fa', '#fb923c'], cx = land ? [pad + face / 2, W - pad - face / 2] : [W * .27, W * .73];
            await cardFaces(g, r, cx, top, face, col);
            g.textBaseline = 'middle'; g.fillStyle = '#fff'; const nm = r.s.cols.map((c, i) => asym(r.s) && new Set(r.s.cols.map(x => x.names[0])).size === 1 ? r.names[i] : c.names.join(' + ')); let y;
            if (land) { const room = W / 2 - pad - face - 30; [0, 1].forEach(i => { g.textAlign = i ? 'right' : 'left'; fit(nm[i], 700, 34, room, 18); g.fillText(nm[i], i ? W - pad - face - 18 : pad + face + 18, top + face / 2); }); y = top + face + 16; }
            else { g.textAlign = 'center'; [0, 1].forEach(i => { fit(nm[i], 700, 40, W / 2 - pad - 10, 20); g.fillText(nm[i], cx[i], top + face + 36); }); y = top + face + 72; }
            const day = cutoff(r), when = `${periodLine(r)}${day ? '. Games through ' + sayDate(day) : ' through ' + seasonLabel(Math.max(...r.sides.map(x => x.played[x.played.length - 1])))}`; g.textAlign = 'center'; g.fillStyle = '#c9c2ea'; fit(when, 600, land ? 22 : 26, W - pad * 2, 14); g.fillText(when, W / 2, y + 10); y += land ? 32 : 44;
            const foot = land ? 46 : 70; let ch = chart ? (land ? 120 : H > W ? 250 : 190) : 0; const box = H - y - foot - (ch ? ch + 14 : 0), rh = Math.min(box / rows.length, land ? 60 : H > W ? 124 : 92); if (ch) ch = H - foot - y - rh * rows.length - 14; g.fillStyle = '#1e1846'; g.strokeStyle = '#3b3170'; g.lineWidth = 2; g.beginPath(); g.roundRect(pad, y, W - pad * 2, rh * rows.length, 20); g.fill(); g.stroke();
            rows.forEach((x, k) => { const m = y + rh * (k + .5), fs = Math.min(land ? 30 : 42, rh * .56); if (k) { g.fillStyle = '#3b3170'; g.fillRect(pad + 16, y + rh * k, W - pad * 2 - 32, 1); } x.text.forEach((t, i) => { const win = x.lead.includes(i), px = i ? W - pad - (W * .15) : pad + W * .15; fit(t, 700, fs, W * .26, 14); if (win) { const w = g.measureText(t).width + 30; g.fillStyle = col[i] + '33'; g.beginPath(); g.roundRect(px - w / 2, m - rh * .38, w, rh * .76, 12); g.fill(); } g.fillStyle = win ? col[i] : '#fff'; g.textAlign = 'center'; g.fillText(t, px, m + 2); }); g.fillStyle = '#c9c2ea'; const lab = x.long || x.metric; fit(lab, 600, Math.min(land ? 21 : 27, rh * .4), W * .36, 12); g.fillText(lab, W / 2, m + 1); });
            if (ch) { const Y0 = y + rh * rows.length + 14 + ch - 26, ser = C.ser, mx = Math.max(...ser.flat().map(p => p[1])), x1 = C.x1, h = ch - 34; ser.forEach((p, i) => { g.beginPath(); p.forEach((q, j) => { const X = pad + (q[0] - C.x0) / (x1 - C.x0 || 1) * (W - pad * 2), Y = Y0 - q[1] / mx * h; if (j) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.lineWidth = 4; g.strokeStyle = col[i]; g.stroke(); }); g.fillStyle = '#8f88bd'; font(600, 17); g.textAlign = 'center'; g.fillText(`${CHART_STATS.find(x => x[0] === CT.stat)[1]}, running, by ${{ game: 'game', age: 'age', season: 'season' }[CT.align]}`, W / 2, Y0 + 16); }
            g.textAlign = 'center'; g.fillStyle = '#8f88bd'; font(600, land ? 21 : 26); g.fillText('hoopsmatic.com/compare', W / 2, H - foot / 2 + 2);
            return new Promise(res => cv.toBlob(res, 'image/png'));
        }

        // ---- slideshow: random pairs only here, and never by itself ----
        function drawSlides() {
            const el = $('slideBox'); if (!el) return;
            if (slide) { el.innerHTML = ''; runBar(); return; }
            const n = R.s.cols.map(c => c.names[0]); el.innerHTML = `<details class="keep" id="slides"><summary>Slideshow</summary><div><p class="note" style="margin-top:0">Random All-Star pairs, one after another, scrolling by itself. For a screen in a room or a stream.</p><div class="ctl"><label><span class="sr">Players</span><select id="skeep"><option value="">Both change</option><option value="0">Keep ${hmEsc(n[0])}</option><option value="1">Keep ${hmEsc(n[1] || '')}</option></select></label><label><span class="sr">Time for each</span><select id="stime"><option value="15">15 seconds each</option><option value="30" selected>30 seconds each</option><option value="45">45 seconds each</option></select></label><button type="button" class="go" data-do="slides">Start the slideshow</button></div></div></details>`;
        }
        function runBar() { const at = document.querySelector('.ppl'); if (!at || $('run')) return; at.insertAdjacentHTML('beforebegin', `<div class="run" id="run"><span>${slide.paused ? 'Slideshow paused' : 'Slideshow'}</span><button type="button" data-do="pause">${slide.paused ? 'Play' : 'Pause'}</button><button type="button" data-do="nextslide">Next</button><button type="button" data-do="stop">Stop</button></div>`); }
        async function nextSlide() {
            if (!slide) return; clearTimeout(slide.t); cancelAnimationFrame(slide.f); const my = slide, all = ((playerData.allStarsData || {}).allStars1990Plus || []).filter(n => players.includes(n) && (META.p[n] || [])[4] > 200), rnd = ex => { const l = all.filter(n => !ex.includes(n) && !my.used.has(n)), from = l.length ? l : (my.used.clear(), all.filter(n => !ex.includes(n))), n = from[Math.floor(Math.random() * from.length)]; my.used.add(n); return n; };
            let p = S.cols.map(c => c.names[0]).slice(0, 2); if (my.keep === '') { p[0] = rnd([]); p[1] = rnd([p[0]]); } else p[1 - my.keep] = rnd([p[my.keep]]);
            await go({ cols: p.map(n => ({ names: [n] })), w: CAREER, po: false, asof: null }, 'push'); if (slide !== my) return; scrollTo(0, 0); roll(my, 0);
        }
        /** Scrolls to the end in the chosen time, then the next pair. With reduced motion: no scrolling, the same time. */
        function roll(my, from) {
            if (slide !== my || my.paused) return; const ms = my.sec * 1000;
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) { my.t = setTimeout(nextSlide, ms); return; }
            const t0 = performance.now() - from * ms, step = t => { if (slide !== my || my.paused) return; my.at = Math.min((t - t0) / ms, 1); scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * Math.max(0, my.at * 1.08 - .08)); if (my.at < 1) my.f = requestAnimationFrame(step); else my.t = setTimeout(nextSlide, 1500); }; my.f = requestAnimationFrame(step);
        }
        function stopSlides() { if (!slide) return; clearTimeout(slide.t); cancelAnimationFrame(slide.f); slide = null; const b = $('run'); if (b) b.remove(); if (R && !R.err) drawSlides(); }

        // ---- what /compare itself adds to the pair it opens on: the reader's own comparisons and today's ----
        let daily;
        async function drawHome() {
            const me = seq; drawFollows();
            if (daily === undefined) daily = await cmpTakeJSON(DATA_BASE_URL + 'compare-daily.json').then(q => q.json).catch(() => null);
            const d = daily; if (me !== seq || !$('today')) return;
            if (d && d.lead && (Date.now() - Date.parse(d.day + 'T12:00:00Z')) < 3 * DAY) {
                const all = [d.lead, ...d.more]; await ensurePlayers(all.flatMap(q => q.players)).catch(() => {}); if (me !== seq || !$('today')) return;
                $('today').innerHTML = `<section aria-labelledby="h-t"><h2 id="h-t">Today’s comparisons</h2><ol class="r">${all.map(q => li(q.players, q.href, q.q, `${q.line} ${q.why}`, true)).join('')}</ol><p class="note">New every day, from finished games. Through ${sayDate(d.through)}.</p></section>`;
            }
        }

        // ---- buttons of this part ----
        const extraActions = {
            chart: () => drawChartBox(R), radar: () => drawRadarBox(R), votenext: () => { nextQuestion(V.f); $('vote').scrollIntoView({ block: 'nearest' }); $('vq') && $('vq').focus({ preventScroll: true }); }, voteprice: () => { const n = +$('vpr').value; castVote(n, { price: n }); },
            radarimg: async () => { used('image'); const r = R, at = $('radarmade'), blob = await radarImage().catch(e => { console.error('[Compare]', e); return null; }); if (R !== r || !at.isConnected) return; if (!blob) { at.innerHTML = '<p class="bad">The image couldn’t be made in this browser.</p>'; return; } const u = URL.createObjectURL(blob); at.innerHTML = `<img src="${u}" alt="${hmEsc(`Radar of ${r.names.join(' and ')}`)}"><a href="${u}" download="hoopsmatic-${r.s.cols.map(c => h2hSlug(c.names[0])).join('-vs-')}-ranks.png">Save the image</a>`; },
            follow: async b => { used('follow'); const k = fkey(S), P = prefs(), has = P.follow.some(f => f.k === k); let list; if (has) list = P.follow.filter(f => f.k !== k); else { if (P.follow.length >= 12) { $('fsay').textContent = 'You follow 12 already. Remove one on the Compare front page first.'; return; } list = [{ k, hist: [] }].concat(P.follow); } if (!keep({ follow: list })) { $('fsay').textContent = 'This browser doesn’t let the page keep anything.'; return; } pushFollows(); b.setAttribute('aria-pressed', String(!has)); b.textContent = has ? 'Follow this comparison' : 'Following'; $('fsay').textContent = has ? 'Removed.' : 'It’s on your Compare front page.'; if (!has) { const s = S, now = await standing(s).catch(() => null), Q = prefs(), me = Q.follow.find(f => f.k === k); if (now && me) { me.snap = { v: now.v, g: now.g, at: new Date().toLocaleDateString('en-CA') }; keep({ follow: Q.follow }); } } },
            unfollow: async b => { keep({ follow: prefs().follow.filter(f => f.k !== b.dataset.k) }); await pushFollows(); drawFollows(); }, clear: async () => { keep({ follow: [] }); await pushFollows(); drawFollows(); },
            copy: () => used('link') || copy(siteURL(S), 'Link copied.'), copystat: () => copy(`${shareText(R)} ${siteURL(S)}`, 'Copied, with the link.'),
            copydated: async () => { try { await Promise.all(S.cols.map(c => loadLog(c.names[0]))); } catch (e) { $('ssay').textContent = 'The box scores didn’t load. Try again in a moment.'; return; } const f = frozen(R); if (f) copy(siteURL(f), 'Dated link copied. It will keep showing these games.'); else $('ssay').textContent = 'This comparison already stays as it is.'; },
            up: b => shift(b.dataset.id, -1), down: b => shift(b.dataset.id, 1),
            img: async b => { used('image'); const at = $('made'); if (card.on.length < 3) { at.innerHTML = '<p class="bad">Pick at least 3 rows.</p>'; return; } if (card.chart && !(C && C.ser)) { try { if (!C) await loadChart(R); } catch (e) { /* the image goes out without it */ } } const r = R, blob = await makeImage(r, b.dataset.size).catch(e => { console.error('[Compare]', e); return null; }); if (R !== r) return; if (!blob) { at.innerHTML = '<p class="bad">The image couldn’t be made in this browser.</p>'; return; } const u = URL.createObjectURL(blob); at.innerHTML = `<img src="${u}" alt="${hmEsc('Image: ' + shareText(r))}"><a href="${u}" download="hoopsmatic-${r.s.cols.map(c => h2hSlug(c.names[0])).join('-vs-')}-${b.dataset.size}.png">Save the image</a>`; },
            slides: () => { slide = { keep: $('skeep').value === '' ? '' : +$('skeep').value, sec: +$('stime').value, used: new Set(), paused: false, at: 0 }; nextSlide(); }, nextslide: () => { slide.paused = false; nextSlide(); }, stop: stopSlides,
            pause: b => { slide.paused = !slide.paused; clearTimeout(slide.t); cancelAnimationFrame(slide.f); b.textContent = slide.paused ? 'Play' : 'Pause'; b.parentNode.firstChild.textContent = slide.paused ? 'Slideshow paused' : 'Slideshow'; if (!slide.paused) roll(slide, slide.at || 0); }
        };
        function shift(id, by) { const i = card.on.indexOf(id); card.on.splice(i, 1); card.on.splice(i + by, 0, id); drawRowPick(); }
        function extraChange(t) {
            if (t.id === 'cstat') { CT.stat = t.value; drawChart(); $('cstat').focus(); } else if (t.id === 'calign') { CT.align = t.value; drawChart(); $('calign').focus(); }
            else if (t.id === 'withchart') card.chart = t.checked; else if (t.id === 'addrow' && t.value) { if (card.on.length < 8) card.on.push(t.value); drawRowPick(); } else if (t.dataset && t.dataset.row) { card.on = card.on.filter(x => x !== t.dataset.row); drawRowPick(); }
        }
