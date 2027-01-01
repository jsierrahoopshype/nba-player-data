        // ==========================================
        // WHAT IS AN HONOR WORTH? Careers and seasons without names, so many of one honor against so many of another, and
        // a price with the MVP at 100. The questions are compare-votes.json (scripts/build_compare_votes.mjs); the votes go
        // to hoopsmatic.com, which keeps one number per answer and nothing about the reader. This browser remembers which
        // questions it answered, so that none comes twice.
        // ==========================================
        let V = null, votesFile = null;   // V: the question on the page { kind, q, flip, done }
        const skipped = new Set(), voted = () => prefs().votes, rate = (x, one, many) => `${x} ${x === 1 ? one : many}`;
        function drawVoteBox() {
            const el = $('vote'); if (!el) return; const r = R;
            const io = new IntersectionObserver(es => { if (!es.some(x => x.isIntersecting)) return; io.disconnect(); votesFile = votesFile || cmpTakeJSON(DATA_BASE_URL + 'compare-votes.json').then(x => { if (!x.json) throw new Error('HTTP ' + x.status); return x.json; }).catch(e => { votesFile = null; throw e; }); votesFile.then(f => { if (R === r) { nextQuestion(f); drawWorth(); } }, () => { if (R === r) el.remove(); }); }, { rootMargin: '400px' }); io.observe(el);
        }
        /** The next question this browser hasn't answered. Careers, seasons, trades and prices take turns. */
        function nextQuestion(f) {
            const no = new Set(voted().concat([...skipped])), turn = ['careers', 'trades', 'seasons', 'trades', 'careers', 'prices'], left = k => f[k].filter(q => !no.has(q.id || q)), n = no.size;
            let k = turn[n % turn.length]; if (!left(k).length) k = ['careers', 'seasons', 'trades', 'prices'].find(x => left(x).length); if (!k) { V = { f, kind: null }; drawVote(); return; }
            V = { f, kind: k, q: any(left(k)), flip: Math.random() < .5, done: null }; drawVote();
        }
        function drawVote(focus) {
            const el = $('vote'); if (!el || !V) return; const { f, kind, q, flip, done } = V, H = f.honors, two = l => (flip ? l.slice().reverse() : l), head = '<h2 id="h-v">What is an honor worth?</h2>', P = done && done.pct ? two(done.pct) : null;
            const ends = name => `<p class="ends"><span>${name(0)}</span><span>${name(1)}</span></p>`, next = '<button type="button" class="go" data-do="votenext">Next question</button>', split = name => !done ? '' : done.failed ? '<p class="bad">Your vote didn’t go through. Here is the answer anyway.</p>' : P ? `<div class="vsplit" role="img" aria-label="${P[0]}% and ${P[1]}%"><span class="s0" style="flex:${Math.max(P[0], 8)}"><b class="num">${P[0]}%</b></span><span class="s1" style="flex:${Math.max(P[1], 8)}"><b class="num">${P[1]}%</b></span></div>${ends(name)}<p class="sum">${P[done.side] === 50 ? 'Fans are split down the middle.' : `${P[done.side]}% of fans took ${name(done.side)} too.`}</p>` : '<p class="sum">You are one of the first to answer this one. The split shows once more fans have.</p>';
            let body;
            if (!kind) body = '<p class="sum">You have answered every question. Thank you.</p>';
            else if (kind === 'careers' || kind === 'seasons') {
                const p = two(q.p), n = H.length, word = kind === 'careers' ? 'career' : 'season', who = i => done ? hmEsc(p[i].n + (p[i].y ? ', ' + seasonLabel(p[i].y) : '')) : `${word[0].toUpperCase() + word.slice(1)} ${'AB'[i]}`;
                const line = (label, a, b, t) => `<tr><td class="num s0${a > b ? ' win' : ''}"><span class="v">${t(a)}</span></td><th scope="row">${label}</th><td class="num s1${b > a ? ' win' : ''}"><span class="v">${t(b)}</span></td></tr>`, yes = v => (v ? 'Yes' : 'No');
                const rows = [line(kind === 'careers' ? 'Seasons' : 'Games', p[0].s || p[0].g, p[1].s || p[1].g, v => v)].concat(H.map((h, i) => p[0].x[i] || p[1].x[i] ? line(hmEsc(kind === 'careers' ? h[2][0].toUpperCase() + h[2].slice(1) : h[1][0].toUpperCase() + h[1].slice(1)), p[0].x[i], p[1].x[i], kind === 'careers' ? v => v : yes) : ''), f.stats.map((s, i) => line(s + (i < 3 ? ' per game' : ''), p[0].x[n + i], p[1].x[n + i], v => v.toFixed(1) + (i < 3 ? '' : '%'))));
                const sorted = done && q.p.map(x => x.n), full = done && { cols: sorted.map(x => ({ names: [x] })), w: kind === 'seasons' ? { type: 'calendar', cols: q.p.map(x => ({ from: x.y, to: x.y })) } : CAREER, po: false, asof: null };
                body = `<p class="sum" id="vq" tabindex="-1">Which ${word} would you take?${done ? '' : ' You get the names once you choose.'}</p>${split(i => who(i).replace(/, \d{4}-\d\d$/, ''))}<table class="ct n2 vt"><caption class="sr">Two ${word}s</caption><colgroup><col><col class="m"><col></colgroup><thead><tr>${[0, 1].map(i => `<th scope="col" class="s${i}"><span class="in">${who(i)}</span></th>`).join('<th scope="col"><span class="sr">Category</span></th>')}</tr></thead><tbody>${rows.join('')}</tbody></table><div class="vb">${done ? `${next}${link(full, 'Compare them in full', 'plain')}` : [0, 1].map(i => `<button type="button" class="s${i}" data-vote="${i}">Take ${word} ${'AB'[i]}</button>`).join('')}</div>`;
            } else if (kind === 'trades') {
                const t = two([q.a, q.b]).map(([k, n]) => { const h = H.find(x => x[0] === k); return hmEsc(rate(n, h[1], h[2])); });
                body = `<p class="sum" id="vq" tabindex="-1">Same player, same numbers. Which would you rather have on his career?</p>${split(i => t[i])}<div class="vb big">${done ? '' : t.map((x, i) => `<button type="button" class="s${i}" data-vote="${i}">${x}</button>`).join('')}${done ? next : ''}</div>`;
            } else {
                const h = H.find(x => 'p-' + x[0] === q);
                body = `<p class="sum" id="vq" tabindex="-1">An MVP is worth 100. How much is ${/^[AEIOU]/.test(h[1]) ? 'an' : 'a'} ${hmEsc(h[1])} worth?</p>${done ? `<p class="sum">You said <b class="num">${done.price}</b>. ${done.failed ? 'Your vote didn’t go through.' : done.median !== undefined ? `The middle answer of all fans is <b class="num">${done.median}</b>.` : 'The fans’ answer shows once more of them have voted.'}</p><div class="vb">${next}</div>` : `<div class="vp"><output class="num" id="vpo" for="vpr">50</output><input type="range" id="vpr" min="0" max="${f.priceMax}" step="${f.priceStep}" value="50" aria-label="Worth, with an MVP at 100"><p class="ends"><span class="num">0</span><span class="num">MVP 100</span><span class="num">${f.priceMax}</span></p></div><div class="vb"><button type="button" class="go" data-do="voteprice">That’s my price</button></div>`}`;
            }
            el.innerHTML = `${head}<div class="vcols"><div class="vbox">${body}</div><div id="worth"></div></div>`; drawWorth(); if (focus) $('vq').focus({ preventScroll: true });
        }
        async function castVote(pick, extra) {
            const me = V, id = me.q.id || me.q; if (me.done || me.sending) return; me.sending = true;
            const r = await fetch('/api/compare-vote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, pick }) }).then(x => x.ok ? x.json() : null).catch(() => null);
            if (r) keep({ votes: voted().concat(id) }); else skipped.add(id);
            me.done = Object.assign({ failed: !r }, r, extra); if (V === me) drawVote(true);
        }
        /** What the votes say so far: the worth that best explains every choice, and the price fans named. */
        let worthFile = null;
        function drawWorth() {
            const el = $('worth'); if (!el) return;
            worthFile = worthFile || fetch('/api/compare-values').then(x => x.ok ? x.json() : null).catch(() => null);
            worthFile.then(w => {
                if (!el.isConnected || !w) return; const l = w.honors.filter(h => h.worth !== null).sort((a, b) => b.worth - a.worth), max = Math.max(100, ...l.map(h => h.worth));
                el.innerHTML = w.ready && l.length > 2 ? `<h3>What fans’ choices say</h3><ol class="vw">${l.map(h => `<li><span>${hmEsc(h.name[0].toUpperCase() + h.name.slice(1))}</span><i><b style="width:${(h.worth / max * 100).toFixed(0)}%"></b></i><span class="num">${h.worth}</span></li>`).join('')}</ol><p class="note">An MVP is 100. Worked out from the choices fans make here, with each side’s averages taken into account.</p>` : '<p class="note">Your answers set a value for every honor. The list goes up here once enough fans have voted. We count the answers, not who gave them.</p>';
            });
        }

        // ---- counts of use: which part was used, nothing else (the privacy page says so) ----
        function used(event) { if (!/(^|\.)hoopsmatic\.com$/.test(location.hostname)) return; try { navigator.sendBeacon('/api/compare-count', JSON.stringify({ event })); } catch (e) { /* only a count */ } }
