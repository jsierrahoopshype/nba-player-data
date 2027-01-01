        // ==========================================
        // HOW THEY RANK: a radar of category scores and the numbers behind each score
        // Every season is put next to the other players of that same season (players/ranks.json, built by
        // build_ranks() in scripts/build_player_files.py), then his seasons are averaged by games. A 1965
        // season is never ranked against a 2025 one, and a number nobody kept is left out, not guessed.
        // ==========================================
        // id, label, made, divided by, times, first season kept, [attempts needed per game], decimals, unit: as RANK_METRICS there
        const RANK_METRICS = {
            ppg: ['Points per game', 'PTS', 'GP', 1, 0, null, 1, ''], p36: ['Points per 36 minutes', 'PTS', 'MIN', 36, 1952, null, 1, ''],
            ts: ['True shooting', 'PTS', 'TSA', 50, 0, null, 1, '%'], fg: ['Field goal %', 'FGM', 'FGA', 100, 0, null, 1, '%'], ft: ['Free throw %', 'FTM', 'FTA', 100, 0, ['FTA', 1], 1, '%'],
            apg: ['Assists per game', 'AST', 'GP', 1, 0, null, 1, ''], a36: ['Assists per 36 minutes', 'AST', 'MIN', 36, 1952, null, 1, ''], ato: ['Assists per turnover', 'AST', 'TOV', 1, 1978, null, 1, ''],
            rpg: ['Rebounds per game', 'REB', 'GP', 1, 1951, null, 1, ''], r36: ['Rebounds per 36 minutes', 'REB', 'MIN', 36, 1952, null, 1, ''],
            s36: ['Steals per 36 minutes', 'STL', 'MIN', 36, 1974, null, 1, ''], b36: ['Blocks per 36 minutes', 'BLK', 'MIN', 36, 1974, null, 1, ''],
            gp: ['Share of games played', 'GP', 'LG', 100, 0, null, 0, '%'], mpg: ['Minutes per game', 'MIN', 'GP', 1, 1952, null, 1, ''],
            tpm: ['3-pointers per game', '3P', 'GP', 1, 1980, null, 1, ''], tp: ['Three-point %', '3P', '3PA', 100, 1980, ['3PA', 1], 1, '%']
        };
        const RANK_CATS = [['Scoring', ['ppg', 'p36']], ['Shooting', ['ts', 'fg', 'ft']], ['Passing', ['apg', 'a36', 'ato']], ['Rebounding', ['rpg', 'r36']], ['Steals and blocks', ['s36', 'b36']], ['Playing time', ['gp', 'mpg']], ['3-pointers', ['tpm', 'tp']]];
        const RANK_MIN = 20;   // games a season needs, except for the share of games played
        const TIERS = [[90, 'Elite'], [75, 'Great'], [60, 'Good'], [40, 'Average'], [25, 'Below average'], [0, 'Low']];
        const tierOf = v => TIERS.find(t => Math.round(v) >= t[0])[1];
        /** Share of the players in q (steps from the lowest to the highest) below v, 0 to 100. */
        function percentile(q, v) {
            const k = q.length - 1; if (v < q[0]) return 0; if (v > q[k]) return 100;
            const same = q.indexOf(v); if (same >= 0) return (same + q.lastIndexOf(v)) / 2 / k * 100;   // equal values share the middle of their stretch
            let i = 0; while (q[i + 1] < v) i++;
            return (i + (v - q[i]) / (q[i + 1] - q[i])) / k * 100;
        }
        /** One player's ranks over a side's seasons: { metric: { pct, value, n } } and { category: score }. who: 'all' or 'stars'. */
        function ranksOf(side, R0, who) {
            const m = {}, c = {};
            Object.entries(RANK_METRICS).forEach(([id, [, num, den, mult, first, need]]) => {
                let w = 0, p = 0, a = 0, b = 0, n = 0;   // a and b: every season on file, so the number is the one in the tables above
                side.rs.forEach(r => {
                    const e = R0[r.y], q = e && e[who][id]; if (!q || r.y < first || !r.GP) return;
                    const o = Object.assign({ LG: e.lg, TSA: r.FGA !== null && r.FTA !== null ? r.FGA + 0.44 * r.FTA : null }, r);
                    if (o[num] === null || o[num] === undefined || !o[den]) return; a += o[num]; b += o[den];
                    if ((id !== 'gp' && r.GP < RANK_MIN) || (need && !(o[need[0]] >= need[1] * r.GP))) return;
                    p += percentile(q, o[num] / o[den] * mult) * r.GP; w += r.GP; n++;
                });
                m[id] = w ? { pct: p / w, value: a / b * mult, n } : null;
            });
            RANK_CATS.forEach(([name, ids]) => { const v = ids.map(i => m[i]).filter(Boolean); c[name] = v.length ? v.reduce((t, x) => t + x.pct, 0) / v.length : null; });
            return { m, c };
        }

        let ranksFile = null, rankWho = 'all', K = null;   // K: what the radar shows
        function drawRadarBox(r) {
            const el = $('radar'); if (!el) return;
            if (r.g || r.s.po || r.s.cols.some(c => c.names.length > 1)) { el.remove(); return; }
            el.innerHTML = '<h2 id="h-k">How they rank</h2><div style="min-height:420px" class="wait"><span class="sr">Loading the ranks</span></div>';
            const run = () => { ranksFile = ranksFile || cmpTakeJSON(PLAYER_FILES_URL + 'ranks.json').then(x => { if (!x.json) throw new Error('HTTP ' + x.status); return x.json; }).catch(e => { ranksFile = null; throw e; }); ranksFile.then(f => { if (R === r) drawRadar(r, f); }, e => { console.error('[Compare]', e); if (R === r) el.innerHTML = '<h2 id="h-k">How they rank</h2><div class="err"><p>The ranks didn’t load.</p><button type="button" data-do="radar">Try again</button></div>'; }); };
            const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); if (R === r) run(); } }, { rootMargin: '500px' }); io.observe(el);
        }
        function drawRadar(r, file) {
            const el = $('radar'), v = r.sides.map(x => ranksOf(x, file, rankWho)), n = v.length;
            const axes = RANK_CATS.map(c => c[0]).filter(c => v.every(x => x.c[c] !== null)), cats = RANK_CATS.filter(([c]) => v.some(x => x.c[c] !== null)), off = cats.map(c => c[0]).filter(c => !axes.includes(c));
            K = { r, v, axes };
            const btn = (id, t) => `<button type="button" data-who="${id}" aria-pressed="${rankWho === id}">${t}</button>`, sw = `<div class="spans" role="group" aria-label="Ranked against">${btn('all', 'Against the league')}${btn('stars', 'Against the All-Stars')}</div>`;
            if (!cats.length) { el.innerHTML = `<h2 id="h-k">How they rank</h2>${sw}<p class="note">Nothing to rank in this period${rankWho === 'stars' ? ' against All-Stars' : ''}.</p>`; return; }
            const W = 440, H = 330, cx = W / 2, cy = H / 2 + 4, Rr = 112, pt = (i, s) => { const a = -Math.PI / 2 + i / axes.length * 2 * Math.PI; return [cx + Math.cos(a) * Rr * s, cy + Math.sin(a) * Rr * s]; }, poly = f => axes.map((c, i) => pt(i, f(c)).map(x => x.toFixed(1)).join(',')).join(' ');
            const lab = (c, i) => { const [x, y] = pt(i, 1.13), an = Math.abs(x - cx) < 12 ? 'middle' : x > cx ? 'start' : 'end'; return `<text x="${x.toFixed(1)}" y="${(y + (y < cy - Rr ? -2 : y > cy + Rr * .9 ? 12 : 5)).toFixed(1)}" text-anchor="${an}">${c === 'Steals and blocks' ? `<tspan x="${x.toFixed(1)}" dy="-7">Steals</tspan><tspan x="${x.toFixed(1)}" dy="15">and blocks</tspan>` : c}</text>`; };
            const svg = axes.length < 3 ? '' : `<svg class="radar" viewBox="0 0 ${W} ${H}" role="img" aria-label="${hmEsc(r.names.map((x, j) => x + ': ' + axes.map(c => c + ' ' + Math.round(v[j].c[c])).join(', ')).join('. '))}">${[.25, .5, .75, 1].map(s => `<polygon class="ring${s === .5 ? ' mid' : ''}" points="${poly(() => s)}"/>`).join('')}${axes.map((_, i) => { const [x, y] = pt(i, 1); return `<path class="ring" d="M${cx} ${cy}L${x.toFixed(1)} ${y.toFixed(1)}"/>`; }).join('')}${v.map((x, j) => `<polygon class="shape s${j}" points="${poly(c => Math.max(x.c[c], 2) / 100)}"/>`).join('')}${v.map((x, j) => axes.map((c, i) => { const [a, b] = pt(i, Math.max(x.c[c], 2) / 100); return `<circle class="s${j}" cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="3.5"/>`; }).join('')).join('')}${axes.map(lab).join('')}</svg>`;
            const num = (id, x) => x.value.toFixed(RANK_METRICS[id][6]) + RANK_METRICS[id][7], bar = (p, j) => `<span class="bar s${j}"><i style="width:${p.toFixed(0)}%"></i></span>`;
            // two players: his numbers on his side, the name of the row in the middle, one bar each way
            const pair = ([c, ids]) => { const big = j => { const s = v[j].c[c]; return `<span class="s${j}"><b class="num">${s === null ? '–' : Math.round(s)}</b> <small>${s === null ? 'not kept' : tierOf(s)}</small></span>`; }, cellOf = (x, id, j) => x.m[id] ? `<span class="s${j}"><b class="num">${Math.round(x.m[id].pct)}</b> <small class="num">${num(id, x.m[id])}</small></span>` : `<span class="s${j}"><small>no number</small></span>`;
                return `<div class="rk rk2"><div class="rkh">${big(0)}<h3>${c}</h3>${big(1)}</div>${ids.filter(id => v.some(x => x.m[id])).map(id => `<div class="rkm">${cellOf(v[0], id, 0)}<p>${RANK_METRICS[id][0]}</p>${cellOf(v[1], id, 1)}<span class="bars">${v.map((x, j) => bar(x.m[id] ? x.m[id].pct : 0, j)).join('')}</span></div>`).join('')}</div>`; };
            const card = n === 2 ? pair : ([c, ids]) => `<div class="rk"><div class="rkh"><h3>${c}</h3>${v.map((x, j) => `<span class="s${j}"><b class="num">${x.c[c] === null ? '–' : Math.round(x.c[c])}</b></span>`).join('')}</div>${ids.filter(id => v.some(x => x.m[id])).map(id => `<div class="rkm"><p>${RANK_METRICS[id][0]}</p>${v.map((x, j) => x.m[id] ? `<div>${bar(x.m[id].pct, j)}<span class="num">${Math.round(x.m[id].pct)}</span><small class="num">${num(id, x.m[id])}</small></div>` : `<div><span class="bar"></span><span class="num">–</span><small>–</small></div>`).join('')}</div>`).join('')}</div>`;
            const gap = rankWho === 'stars' && r.sides.some(x => x.played.includes(CURRENT_SEASON)) && !Object.keys((file[CURRENT_SEASON] || { stars: {} }).stars).length ? ` ${seasonLabel(CURRENT_SEASON)} isn’t counted here: its All-Stars haven’t been chosen.` : '';
            el.innerHTML = `<h2 id="h-k">How they rank</h2>${sw}<div class="rkw"><div><div class="key">${r.names.map((x, j) => `<span class="s${j}"><i></i>${hmEsc(x)}</span>`).join('')}</div>${svg}<p class="note">80 means better than 80% of ${rankWho === 'all' ? 'the players who had at least half of the games and 15 minutes a night' : 'the All-Stars'} that same season. Each season counts by the games he played.${off.length ? ` Not on the chart, because it wasn’t kept for one of them: ${off.join(', ').toLowerCase()}.` : ''}${gap}</p>${n === 2 && svg ? '<button type="button" data-do="radarimg">Save as an image</button><div class="made" id="radarmade"></div>' : ''}</div><div class="rks">${cats.map(card).join('')}</div></div>`;
        }
        /** The radar as an image, 1080 by 1350, in the style of HoopsMatic's other share cards. */
        async function radarImage() {
            const { r, v, axes } = K, W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), F = await cardFont(), col = ['#60a5fa', '#fb923c'];
            const font = (w, s) => { g.font = `${w} ${s}px ${F}, sans-serif`; }, fit = (t, w, s, max) => { font(w, s); while (g.measureText(t).width > max && s > 16) font(w, --s); };
            cardBack(g, W, H); await cardFaces(g, r, [W * .27, W * .73], 52, 190, col); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
            r.s.cols.forEach((c, i) => { const t = new Set(r.names).size && asym(r.s) ? r.names[i] : c.names[0]; fit(t, 700, 42, 440); g.fillText(t, [W * .27, W * .73][i], 284); });
            g.fillStyle = '#c9c2ea'; const sub = `${periodLine(r)}, ranked against ${rankWho === 'all' ? 'the league' : 'the All-Stars'} each season`; fit(sub, 600, 26, W - 110); g.fillText(sub, W / 2, 336);
            g.fillStyle = '#1e1846'; g.strokeStyle = '#3b3170'; g.lineWidth = 2; g.beginPath(); g.roundRect(52, 372, W - 104, 890, 24); g.fill(); g.stroke();
            const cx = W / 2, cy = 830, Rr = 300, pt = (i, s) => { const a = -Math.PI / 2 + i / axes.length * 2 * Math.PI; return [cx + Math.cos(a) * Rr * s, cy + Math.sin(a) * Rr * s]; }, ring = f => { g.beginPath(); axes.forEach((c, i) => { const [x, y] = pt(i, f(c)); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
            g.strokeStyle = '#4a3f86'; [.25, .5, .75, 1].forEach(s => { ring(() => s); g.stroke(); }); axes.forEach((_, i) => { g.beginPath(); g.moveTo(cx, cy); g.lineTo(...pt(i, 1)); g.stroke(); });
            v.forEach((x, j) => { ring(c => Math.max(x.c[c], 2) / 100); g.fillStyle = col[j] + '40'; g.fill(); g.strokeStyle = col[j]; g.lineWidth = 6; g.stroke(); });
            axes.forEach((c, i) => { const [x, y] = pt(i, 1.2), side = Math.abs(x - cx) < 20 ? 'center' : x > cx ? 'left' : 'right', px = side === 'center' ? x : side === 'left' ? Math.min(x - 10, W - 250) : Math.max(x + 10, 250); g.textAlign = side; g.fillStyle = '#fff'; fit(c, 600, 27, 190); g.fillText(c, px, y - 14); font(700, 32); const [a, b] = v.map(q => String(Math.round(q.c[c]))), wa = g.measureText(a).width, wb = g.measureText(b).width, gp = 18, t = wa + wb + gp, x0 = side === 'center' ? px - t / 2 : side === 'left' ? px : px - t; g.textAlign = 'left'; g.fillStyle = col[0]; g.fillText(a, x0, y + 24); g.fillStyle = col[1]; g.fillText(b, x0 + wa + gp, y + 24); });
            g.textAlign = 'center'; g.fillStyle = '#8f88bd'; font(600, 26); g.fillText('hoopsmatic.com/compare', W / 2, H - 42);
            return new Promise(res => cv.toBlob(res, 'image/png'));
        }
