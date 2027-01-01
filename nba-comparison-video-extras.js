// Built by scripts/build_compare_video.mjs from compare/. Edit there, never here.
(function (pageData, pagePlayers, pageRange) {
        'use strict';
        let playerData = {};   // the two players' rows, filled in by slice()
        const hmEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        let CURRENT_SEASON = 0;   // newest season in the page's data, set by slice()
        // ===== SIGNATURE SHOES (this block is the same in nba-player-comparison-tool.html and
        // nba-comparison-video-generator.html; scripts/test_signature_shoes.mjs checks that) =====
        // sneakers.json holds Signature Sneakers' own counts: confirmed lead models only. COULD_BE is the highest
        // his count could still reach, DONE whether his history is complete. A row is settled only when no shoe
        // we have not confirmed could change who leads it.
        var SHOE_LABELS = { 'Number of Shoes': 'Signature models' };
        function shoeSpan(row) {
            return row && row.FIRST_YEAR && row.LAST_YEAR ? row.LAST_YEAR - row.FIRST_YEAR : null;
        }
        // The lowest and the highest his number can be. Not in the file: 0 shoes, for good.
        function shoeRange(row, metric) {
            if (!row) return { low: 0, high: 0, done: true };
            var low = metric === 'Number of Shoes' ? row.NUMBER_OF_SHOES || 0 : shoeSpan(row);
            var done = row.DONE === true && low !== null;   // a complete history without a season on file has no known years
            low = low || 0;
            return { low: low, high: done ? low : (metric === 'Number of Shoes' ? Math.max(low, row.COULD_BE || 0) : Infinity), done: done };
        }
        // rows: one per player, undefined when he is not in the file.
        // lead: who gets the point (nobody when all are level); wait: whose number keeps the row from being settled.
        function shoeVerdict(rows, metric) {
            var r = rows.map(function(row) { return shoeRange(row, metric); }), top = [];
            // in the running: everyone nobody else is certain to beat
            r.forEach(function(a, i) { if (!r.some(function(b, j) { return j !== i && b.low > a.high; })) top.push(i); });
            var wait = top.length > 1 ? top.filter(function(i) { return !r[i].done; }) : [];
            return { lead: wait.length || top.length === rows.length ? [] : top, wait: wait };
        }
        // ===== end of SIGNATURE SHOES =====

        function sneakerRow(playerName) {
            return playerData.sneakers.find(row => row.PLAYER === playerName);
        }
        const SHOE_UNKNOWN = '–';
        function getSneakerStat(playerName, metric) {
            const playerRow = sneakerRow(playerName);
            if (!playerRow) return null;
            
            if (metric === 'Number of Shoes') {
                // no confirmed model, but one could still be: not a 0
                return playerRow.NUMBER_OF_SHOES || (playerRow.DONE ? 0 : SHOE_UNKNOWN);
            } else if (metric === 'Years from first to last') {
                return shoeSpan(playerRow);
            }
            
            return null;
        }
        // The text under the section: what is counted, who also has secondary models, and which rows are too close to call.
        // items: the section's rows on the page, each with .metric and .wait (names).
        function shoeNotes(names, items) {
            const SHOES = 'https://hoopsmatic.com/signature-sneakers/', and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
            const out = [`Confirmed lead models only. Retros, colorways, low versions and secondary lines are not counted. <a href="${SHOES}method/">How we count</a>`];
            names.forEach(n => {
                const row = sneakerRow(n), k = row ? row.SECONDARY || 0 : 0;
                if (!k) return;
                const who = /^[a-z0-9-]+$/.test(row.SLUG) ? `<a href="${SHOES}player/${row.SLUG}/">${hmEsc(n)}</a>` : hmEsc(n);
                out.push(`${who} also has ${Number(k)} secondary model${k === 1 ? '' : 's'}.`);
            });
            const open = {};   // the same players can keep both rows open: said once
            items.forEach(it => { if (it.wait && it.wait.length) (open[it.wait.join('|')] = open[it.wait.join('|')] || { wait: it.wait, rows: [] }).rows.push(it.metric); });
            Object.keys(open).forEach(k => {
                const o = open[k], more = o.wait.filter(n => !sneakerRow(n).DONE), undated = o.wait.filter(n => sneakerRow(n).DONE), why = [];
                if (more.length) why.push(`${and(more.map(hmEsc))} may have more shoes than the ones we have confirmed`);
                if (undated.length) why.push(`we don’t know the release seasons for ${and(undated.map(hmEsc))} yet`);
                out.push(`Nobody gets the point for ${and(o.rows.map(m => '“' + hmEsc(m) + '”'))}: ${why.join(', and ')}.`);
            });
            return `<div class="shoe-notes">${out.map(t => `<p>${t}</p>`).join('')}</div>`;
        }
        const NOT_SETTLED = '<span class="not-settled">Too close to call</span>';

        // ==========================================
        // METRICS AND THE COMPARISON ENGINE
        // One registry, one engine: every row on the page (2, 3 or 4 columns, combined sides, any
        // range, the same player twice), the copied text and the images read the same cells.
        // comparisons.json gives the rows and their order; metricDef() says what each one is.
        // Needs only the global playerData, so scripts/test_compare_engine.mjs runs it in Node.
        // ==========================================

        // First season (end year) each box-score number was kept league-wide.
        const TRACKED = { STL: 1974, BLK: 1974, TOV: 1978, '3P': 1980, '3PA': 1980, MIN: 1952, REB: 1951 };
        // First season each award was given, as awards.json has them (the test compares the two).
        const AWARD_FIRST = {
            'NBA Champion': 1947, 'Finals MVP': 1969, 'Most Valuable Player': 1956, 'EC Finals MVP': 2022, 'WC Finals MVP': 2022, 'Bubble MVP': 2020,
            'All-NBA First Team': 1947, 'All-NBA Second Team': 1947, 'All-NBA Third Team': 1989, 'All-Star': 1951, 'All-Star MVP': 1951,
            'Defensive Player of the Year': 1983, 'All-Defensive First Team': 1969, 'All-Defensive Second Team': 1969, 'Rookie of the Year': 1953,
            'All-Rookie First Team': 1963, 'All-Rookie Second Team': 1989, 'NBA Cup Champion': 2024, 'NBA Cup MVP': 2024, 'All-Tournament Cup Team': 2024,
            'Sixth Man of the Year': 1983, 'Most Improved Player': 1986, 'Clutch Player of the Year': 2023, 'Hustle Award': 2017,
            'Player of the Week': 1980, 'Player of the Month': 1980, 'Rookie of the Month': 1982, 'Defensive Player of the Month': 2025,
            'Scoring Leader': 1947, 'Rebounding Leader': 1951, 'Assists Leader': 1947, 'Blocks Leader': 1974, 'Steals Leader': 1974,
            'Dunk Contest': 1984, 'Three-Point Contest': 1986, 'Skills Challenge': 2003
        };
        const VOTE_FIRST = { MVP: 1956, DPOY: 1983, ROY: 1964, 'Sixth Man': 1984, MIP: 1986, Clutch: 2023, Hustle: 2017 };
        // Rows that add up several awards, and rows a whole team wins (two teammates on one side count them once).
        const AWARD_SETS = {
            'All-NBA Selections': ['All-NBA First Team', 'All-NBA Second Team', 'All-NBA Third Team'],
            'All-Defensive Team Selections': ['All-Defensive First Team', 'All-Defensive Second Team'],
            'Olympic Medals': ['Olympic Gold', 'Olympic Silver', 'Olympic Bronze'],
            'World Cup Medals': ['World Cup Gold', 'World Cup Silver', 'World Cup Bronze'],
            'Conference Finals MVP': ['EC Finals MVP', 'WC Finals MVP']
        };
        const TEAM_AWARD = /^(NBA Champion|NBA Cup Champion|Olympic (Gold|Silver|Bronze)|World Cup (Gold|Silver|Bronze))$/;
        const SECTION_GROUP = { SALARIES: 'Money', 'DRAFT COMBINE': 'Measurements', 'SIGNATURE SHOES': 'Culture', 'NBA 2K': 'Culture' };   // the rest: Basketball
        const SECTION_TITLE = {
            'PLAYOFF AVERAGES': 'Playoff averages', 'PLAYOFF TOTALS': 'Playoff totals', ACCOLADES: 'Honors', 'NBA CAREER AVERAGES': 'Averages', 'NBA CAREER TOTALS': 'Totals', 'NBA SEASON PEAK': 'Season highs', 'PLAYOFF SUCCESS': 'Playoff success',
            SALARIES: 'NBA salary', 'DRAFT COMBINE': 'Measurements', 'BEST AWARDS RANKING': 'Best finish in award voting', 'YEARS RECEIVING VOTES': 'Years with award votes',
            'SIGNATURE SHOES': 'Signature shoes', 'NBA 2K': 'NBA 2K'
        };
        const PEAK_MIN = { rs: 20, po: 4 };
        const RATING_MIN_SHARE = 0.8;   // NBA 2K: editions on file for at least this share of his seasons

        const STAT = { Points: 'PTS', Rebounds: 'REB', Assists: 'AST', Steals: 'STL', Blocks: 'BLK', Turnovers: 'TOV', Games: 'GP' };
        const PCT = { 'Field Goal %': ['FGM', 'FGA', 200, 50], 'Three Point %': ['3P', '3PA', 50, 15], 'Free Throw %': ['FTM', 'FTA', 50, 15] };
        const PO_LABEL = { 'First Round': 'Playoff appearances', 'Conference Semis': 'Reached conference semifinals', 'Conference Finals': 'Reached conference finals', Finalist: 'Reached the Finals', Champion: 'Won the title' };
        const PO_RANK = { 'First Round': 0, 'Conf Semis': 1, 'Conf Finalist': 2, Finalist: 3, Champion: 4 };
        const SALARY_LABEL = { 'Career earnings': 'Recorded NBA salary', 'Average salary': 'Average recorded salary', 'Highest salary': 'Highest recorded salary', 'Lowest salary': 'Lowest recorded salary' };
        const RATING_LABEL = { 'Average career rating': 'Average rating', 'Highest rating': 'Highest rating', 'Lowest rating': 'Lowest rating' };
        const COMBINE_COL = {
            'Body fat': ['BODY FAT %', 'pct'], 'Hand size': ['HAND SIZE', 'area'],   // the file has length times width: 8 by 8.25 inches is 66
            'Height without shoes': ['HEIGHT W/O SHOES', 'len'], 'Standing reach': ['STANDING REACH', 'len'],
            Weight: ['WEIGHT (LBS)', 'lbs'], Wingspan: ['WINGSPAN', 'len'], 'Lane agility time': ['LANE AGILITY', 'sec'], 'Shuttle run': ['SHUTTLE RUN', 'sec'],
            'Three quarter sprint': ['3/4 SPRINT', 'sec'], 'Standing vertical leap': ['STANDING VERT', 'in'], 'Max vertical leap': ['MAX VERT', 'in'], 'Max bench press': ['MAX BENCH', 'int']
        };
        const AWARD_LABEL = { 'NBA Champion': 'NBA titles', 'Finals MVP': 'Finals MVPs', 'Most Valuable Player': 'MVPs', 'All-Star': 'All-Star selections', 'All-NBA Selections': 'All-NBA selections' };

        const metricCache = new Map();
        /** What a row of comparisons.json is: id, family, label, direction, format, unit, minimum sample, source, how it is added up. null: not shown. */
        function metricDef(section, name, how, src) {
            const key = section + '|' + name;
            if (metricCache.has(key)) return metricCache.get(key);
            const po = / PO\b/.test(name), base = name.replace(/ PO\b/, '').replace(/ peak$/, ''), peak = / peak$/.test(name);
            const d = { id: key.toLowerCase().replace(/[^a-z0-9]+/g, '-'), section, family: SECTION_GROUP[section] || 'Basketball', name, label: name, src, phase: po ? 'po' : 'rs', dir: how === 'Least' ? 'low' : 'high', dec: 0, unit: '', agg: 'sum' };
            const tail = po ? ', playoffs' : '';
            if (src === 'RS-Stats.csv' || src === 'PO-Stats.csv') {
                if (PCT[base]) {
                    const [made, att, rsMin, poMin] = PCT[base];
                    Object.assign(d, { kind: peak ? 'peakpct' : 'pct', made, att, min: po ? poMin : rsMin, dec: 1, unit: '%', agg: 'makes divided by attempts' });
                    d.label = base.replace('Field Goal %', 'Field goal %').replace('Three Point %', 'Three-point %').replace('Free Throw %', 'Free throw %') + (peak ? (po ? ', best playoff run' : ', best season') : tail);
                } else if (/ per game$/.test(base)) {
                    d.col = STAT[base.replace(/ per game$/, '')];
                    Object.assign(d, { kind: peak ? 'peak' : 'avg', dec: 1, agg: 'total divided by games' });
                    d.label = base + (peak ? (po ? ', best playoff run' : ', best season') : tail);
                    // his highest turnover average is a high, not an achievement: shown, nobody leads it
                    if (peak && d.col === 'TOV') { d.dir = 'none'; d.label = base + (po ? ', highest playoff run' : ', highest season'); }
                } else if (STAT[base]) Object.assign(d, { kind: 'total', col: STAT[base], label: base + tail });
                else d.kind = null;
            } else if (src === 'Awards.csv') Object.assign(d, { kind: 'award', awards: AWARD_SETS[name] || [name], label: AWARD_LABEL[name] || name });
            else if (src === 'All-Star.csv') Object.assign(d, { kind: 'contest', label: name + ' wins' });
            else if (src === 'PO-series.csv') Object.assign(d, { kind: 'round', phase: 'po', rank: { 'First Round': 0, 'Conference Semis': 1, 'Conference Finals': 2, Finalist: 3, Champion: 4 }[name], label: PO_LABEL[name] || name });
            else if (src === 'Salaries.csv') Object.assign(d, { kind: 'salary', label: SALARY_LABEL[name] || name, unit: '$', agg: 'seasons on file' });
            else if (src === 'Combine.csv') {
                const c = COMBINE_COL[name];
                // "Standing reach (inches)" is the same measurement a second time
                Object.assign(d, c ? { kind: 'combine', col: c[0], fmt: c[1], agg: 'one measurement' } : { kind: null });
                if (name === 'Hand size') d.label = 'Hand size (length x width)';
                if (name === 'Weight' || name === 'Body fat') d.dir = 'none';   // heavier or lighter is not better
            } else if (src === 'Award-Votes.csv') {
                const years = /^Years with (.+?)(?: Player| Award)? votes$/.exec(name);
                const rank = { 'Most Valuable Player': 'MVP', 'Defensive Player of the Year': 'DPOY', 'Rookie of the Year': 'ROY', 'Sixth Man of the Year': 'Sixth Man', 'Most Improved Player': 'MIP', 'Clutch Player of the Year': 'Clutch', 'Hustle Award': 'Hustle' }[name];
                Object.assign(d, years ? { kind: 'voteyears', award: years[1] } : rank ? { kind: 'voterank', award: rank, agg: 'best finish' } : { kind: null });
            } else if (src === 'Sneakers.csv') Object.assign(d, { kind: 'shoes', label: SHOE_LABELS[name] || name });
            else if (src === 'NBA2K.csv') Object.assign(d, { kind: 'rating', label: RATING_LABEL[name] || name, dec: /Average/.test(name) ? 1 : 0, agg: 'launch ratings on file' });
            else d.kind = null;
            d.more = d.dir === 'none' ? 'Shown for context. Nobody leads this row.' : d.kind === 'peak' ? `At least ${PEAK_MIN[d.phase]} games.` : d.kind === 'peakpct' ? `At least ${d.min} attempts and ${PEAK_MIN[d.phase]} games.` : '';
            const out = d.kind ? d : null;
            metricCache.set(key, out);
            return out;
        }

        const seasonLabel = y => (y - 1) + '-' + String(y).slice(-2);
        const numOr = v => { const n = parseFloat(String(v ?? '').replace(/[$,%]/g, '')); return Number.isFinite(n) ? n : null; };
        const spans = ys => {   // [1985,1986,1988] -> "1984-85 to 1985-86, 1987-88"
            const out = []; let a = null, b = null;
            ys.forEach(y => { if (a !== null && y === b + 1) { b = y; return; } if (a !== null) out.push([a, b]); a = b = y; });
            if (a !== null) out.push([a, b]);
            return out.map(([x, z]) => x === z ? seasonLabel(x) : seasonLabel(x) + ' to ' + seasonLabel(z)).join(', ');
        };

        /**
         * One column of a comparison: a player, or several combined, over all seasons or a set of them.
         * names: who; years: Set of season end years, or null for the whole career.
         */
        function makeSide(names, years) {
            const keep = y => !years || years.has(parseInt(y, 10)), side = { names, name: names.join(' + '), years: years || null, group: names.length > 1, rs: [], po: [] };
            const cols = ['GP', 'MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'FGM', 'FGA', '3P', '3PA', 'FTM', 'FTA'];
            [['rs', 'rsStats'], ['po', 'poStats']].forEach(([k, set]) => names.forEach(nm => {
                const by = new Map();
                (playerData[set] || []).forEach(r => { if (r.PLAYER === nm && keep(r.YEAR)) { const y = parseInt(r.YEAR, 10); if (!by.has(y)) by.set(y, []); by.get(y).push(r); } });
                [...by.keys()].sort((a, b) => a - b).forEach(y => {
                    let rows = by.get(y); const tot = rows.filter(r => r.TEAM === 'TOT');
                    if (tot.length) rows = tot.slice(0, 1);   // a total row stands for its team rows
                    rows = rows.filter((r, i) => rows.findIndex(q => JSON.stringify(q) === JSON.stringify(r)) === i);
                    const o = { y, who: nm, teams: rows.map(r => r.TEAM), result: rows.map(r => r.RESULT).find(Boolean) || '' };
                    cols.forEach(c => { const v = TRACKED[c] && y < TRACKED[c] ? [] : rows.map(r => numOr(r[c])).filter(n => n !== null); o[c] = v.length ? v.reduce((a, b) => a + b, 0) : null; });
                    side[k].push(o);
                });
            }));
            side.played = [...new Set(side.rs.map(r => r.y))].sort((a, b) => a - b);
            const grab = (set, f) => (playerData[set] || []).filter(r => names.includes(r[f]) && (r.YEAR === undefined || keep(r.YEAR)));
            side.awards = grab('awards', 'PLAYER / COACH'); side.votes = grab('awardVotes', 'PLAYER'); side.salaries = grab('salaries', 'PLAYER'); side.contests = grab('allStar', 'NAME');
            return side;
        }

        const sum = (rows, c) => { const v = rows.filter(r => r[c] !== null); return { n: v.reduce((a, r) => a + r[c], 0), have: v.length, gp: v.reduce((a, r) => a + (r.GP || 0), 0), from: v.length ? Math.min(...v.map(r => r.y)) : null }; };
        // A cell: n (raw number, null without one), st (ok | none | untracked | unavailable | ineligible | small), part (covers only some of it), sub (the line under the number)
        const cell = (n, o) => Object.assign({ n, st: n === null ? 'unavailable' : 'ok', part: false, sub: '' }, o);
        const plural = (n, w) => n.toLocaleString('en-US') + ' ' + w + (n === 1 ? '' : 's');

        function cellFor(d, side) {
            const rows = side[d.phase], lastPlayed = side.played[side.played.length - 1];
            if (d.kind === 'avg' || d.kind === 'total' || d.kind === 'pct') {
                if (!rows.length) return cell(null, { st: 'none', zero: d.kind === 'total' || undefined });
                const s = sum(rows, d.kind === 'pct' ? d.att : d.col);
                if (!s.have) return cell(null, { st: 'untracked' });
                const part = s.have < rows.length, sub = part ? 'kept since ' + seasonLabel(Math.max(TRACKED[d.kind === 'pct' ? d.att : d.col] || 0, s.from)) : '';
                if (d.kind === 'total') return cell(s.n, { part, sub, floor: part });
                if (d.kind === 'avg') return s.gp ? cell(s.n / s.gp, { part, sub }) : cell(null);
                const made = sum(rows, d.made);
                return s.n ? cell(made.n / s.n * 100, { part, sub }) : cell(null, { st: 'none' });
            }
            if (d.kind === 'peak' || d.kind === 'peakpct') {
                if (!rows.length) return cell(null, { st: 'none' });
                const min = PEAK_MIN[d.phase], all = rows.filter(r => r.GP && (d.kind === 'peak' ? r[d.col] !== null : r[d.att])).map(r => ({ r, v: d.kind === 'peak' ? r[d.col] / r.GP : r[d.made] / r[d.att] * 100, ok: r.GP >= min && (d.kind === 'peak' || r[d.att] >= d.min) }));
                if (!all.length) return cell(null, { st: 'untracked' });
                const top = list => list.reduce((a, b) => (b.v > a.v ? b : a)), good = all.filter(x => x.ok), x = good.length ? top(good) : top(all);
                const sample = plural(x.r.GP, 'game') + (d.kind === 'peakpct' ? ', ' + plural(x.r[d.att], 'attempt') : '');
                return cell(x.v, { st: good.length ? 'ok' : 'small', sub: seasonLabel(x.r.y) + ', ' + sample + (good.length ? '' : ', under the minimum') });
            }
            if (d.kind === 'award') {
                const list = side.awards.filter(r => d.awards.includes(r.AWARD));
                const n = side.group && TEAM_AWARD.test(d.awards[0]) ? new Set(list.map(r => r.AWARD + r.YEAR + r.TEAM)).size : list.length;
                const first = Math.min(...d.awards.map(a => AWARD_FIRST[a] || 0));
                if (!n && lastPlayed && lastPlayed < first) return cell(null, { st: 'ineligible', sub: 'first given ' + seasonLabel(first) });
                return n ? cell(n) : cell(0, { st: 'zero' });
            }
            if (d.kind === 'contest') {
                const n = side.contests.filter(r => r.CONTEST === d.name && r['WINNER?'] === 'WINNER').length, first = AWARD_FIRST[d.name];
                if (!n && lastPlayed && lastPlayed < first) return cell(null, { st: 'ineligible', sub: 'first held ' + seasonLabel(first) });
                return n ? cell(n) : cell(0, { st: 'zero' });
            }
            if (d.kind === 'round') {
                const hit = rows.filter(r => r.result in PO_RANK && PO_RANK[r.result] >= d.rank), blank = rows.filter(r => !(r.result in PO_RANK)).length;
                const n = side.group ? new Set(hit.map(r => r.y + r.teams.join())).size : hit.length;
                return n ? cell(n, { part: blank > 0, floor: blank > 0, sub: blank ? plural(blank, 'run') + ' without a result on file' : '' }) : cell(0, { st: blank ? 'unavailable' : 'zero', part: blank > 0 });
            }
            if (d.kind === 'salary') {
                const s = salaryCoverage(side);
                if (!s.seasons.length) return cell(null);
                const v = s.seasons.map(x => x.n), n = { 'Career earnings': v.reduce((a, b) => a + b, 0), 'Average salary': v.reduce((a, b) => a + b, 0) / v.length, 'Highest salary': Math.max(...v), 'Lowest salary': Math.min(...v) }[d.name];
                return cell(n, { part: s.partial, sub: d.name === 'Career earnings' ? plural(s.seasons.length, 'season') + (s.partial ? ', partial' : '') : '' });
            }
            if (d.kind === 'combine') {
                const r = (playerData.combine || []).find(x => side.names[0] === x.PLAYER), raw = r ? String(r[d.col] || '').trim() : '';
                return raw ? cell(d.fmt === 'len' ? inches(raw) : numOr(raw)) : cell(null);
            }
            if (d.kind === 'voteyears' || d.kind === 'voterank') {
                const v = side.votes.filter(r => r.AWARD === d.award), first = VOTE_FIRST[d.award];
                if (!v.length && lastPlayed && lastPlayed < first) return cell(null, { st: 'ineligible', sub: 'voting on file from ' + seasonLabel(first) });
                if (d.kind === 'voteyears') return v.length ? cell(v.length) : cell(0, { st: 'zero' });
                const ranks = v.map(r => parseInt(r.RNK, 10)).filter(n => !isNaN(n));
                return ranks.length ? cell(Math.min(...ranks)) : cell(null, { st: 'none', worst: true, sub: 'no votes' });
            }
            if (d.kind === 'rating') {
                const v = [], eds = new Set();
                side.names.forEach(nm => { const r = (playerData.nba2k || []).find(x => x['Full Name'] === nm || x['First Name'] + ' ' + x['Last Name'] === nm); if (r) Object.keys(r).forEach(k => { const m = /^2k(\d\d)$/i.exec(k), n = parseInt(r[k], 10), y = m && 2000 + +m[1]; if (m && !isNaN(n) && (!side.years || side.years.has(y))) { v.push(n); eds.add(y); } }); });
                if (!v.length) return cell(null);
                const n = { 'Average career rating': v.reduce((a, b) => a + b, 0) / v.length, 'Highest rating': Math.max(...v), 'Lowest rating': Math.min(...v) }[d.name];
                const have = side.played.filter(y => eds.has(y)).length, part = have < side.played.length * RATING_MIN_SHARE;
                return cell(n, { part, sub: part ? `${have} of ${plural(side.played.length, 'season')}` : '' });
            }
            return cell(null);
        }

        /** Seasons with a salary on file against the seasons he played. partial: at least one he played is missing. */
        function salaryCoverage(side) {
            const by = new Map();
            side.salaries.forEach(r => { const y = parseInt(r.YEAR, 10), n = numOr(r.SALARY), k = r.PLAYER + y; if (n > 0) { const o = by.get(k) || { y, n: 0 }; o.n += n; by.set(k, o); } });
            const seasons = [...by.values()].sort((a, b) => a.y - b.y), have = new Set(side.salaries.filter(r => numOr(r.SALARY) > 0).map(r => r.PLAYER + parseInt(r.YEAR, 10)));
            const missing = [...new Set(side.rs.filter(r => !have.has(r.who + r.y)).map(r => r.y))].sort((a, b) => a - b);
            return { seasons, years: [...new Set(seasons.map(s => s.y))], missing, partial: missing.length > 0 };
        }
        function inches(raw) { const m = /(\d+)'\s*([\d.]+)?/.exec(raw); return m ? +m[1] * 12 + (parseFloat(m[2]) || 0) : numOr(raw); }

        // Ties the eye can't see: a difference the usual decimals would hide gets more of them (up to two more).
        function decimalsFor(d, cells) {
            const ns = cells.filter(c => c.n !== null).map(c => c.n);
            let dec = d.dec;
            if (d.dec && ns.length > 1) while (dec < d.dec + 2 && ns.some((a, i) => ns.some((b, j) => j > i && a !== b && a.toFixed(dec) === b.toFixed(dec)))) dec++;
            return dec;
        }
        function formatCell(d, c, dec) {
            if (c.n === null) return { none: d.kind === 'voterank' ? 'None' : d.zero ? '0' : '–', untracked: 'Not kept', unavailable: '–', ineligible: 'Not given yet' }[c.st] || '–';
            if (d.kind === 'shoes') return String(c.n);
            if (d.kind === 'salary') return '$' + Math.round(c.n).toLocaleString('en-US');
            if (d.kind === 'combine') return d.fmt === 'len' ? (c.n >= 24 ? `${Math.floor(c.n / 12)}' ${+(c.n % 12).toFixed(2)}"` : +c.n.toFixed(2) + '"') : d.fmt === 'area' ? +c.n.toFixed(2) + ' sq in' : d.fmt === 'pct' ? c.n.toFixed(1) + '%' : d.fmt === 'lbs' ? c.n + ' lb' : d.fmt === 'sec' ? c.n.toFixed(2) + ' s' : d.fmt === 'in' ? c.n + '"' : String(c.n);
            if (d.dec) return c.n.toFixed(dec ?? d.dec) + (d.unit === '%' ? '%' : '');
            return Math.round(c.n).toLocaleString('en-US');
        }

        /**
         * Who leads a row. lead: the indexes of the best (two or more: joint leaders). tie: everyone compared is level.
         * why: what kept the row from being settled. Nobody leads because the other number is missing, partial,
         * under the minimum sample or from before the thing existed.
         */
        function rowLeaders(d, cells) {
            const none = why => ({ lead: [], tie: false, why });
            if (d.dir === 'none') return none('context');
            const val = c => c.n !== null ? c.n : c.worst ? Infinity : null;
            const can = cells.map((c, i) => ({ i, c, v: val(c) })).filter(x => x.v !== null && (x.c.st === 'ok' || x.c.st === 'zero' || x.c.worst) && (!x.c.part || x.c.floor));
            if (can.length < 2) return none(cells.some(c => c.part) ? 'partial' : cells.some(c => c.st === 'small') ? 'sample' : 'missing');
            const best = d.dir === 'low' ? Math.min(...can.map(x => x.v)) : Math.max(...can.map(x => x.v)), top = can.filter(x => x.v === best);
            if (can.some(x => x.c.floor && x.v !== best) || (top.length > 1 && top.some(x => x.c.floor))) return none('partial');   // his real total is higher than this
            if (top.length === can.length) return { lead: [], tie: true, why: 'tie' };
            return { lead: top.map(x => x.i), tie: false, why: '' };
        }

        /** { SECTION: [{ id, d, metric, cells, vals, text, lead, tie, why, wait }] } for the given columns, in comparisons.json order. skip: sections left out. */
        function compareSides(sides, skip) {
            const cats = {}; let sec = null;
            (playerData.comparisons || []).forEach(c => {
                const name = c['Comparison points'], how = c['Who wins?'], src = c['Wheres the data?'];
                if (!how && !src) { sec = name; if (!(skip && skip(sec))) cats[sec] = []; return; }
                if (!sec || !name || !cats[sec] || (skip && skip(sec, src))) return;
                const d = metricDef(sec, name, how, src);
                if (!d) return;
                if (d.kind === 'shoes') {
                    const vals = sides.map(s => getSneakerStat(s.names[0], name));
                    if (vals.every(v => v === null)) return;
                    const v = shoeVerdict(sides.map(s => sneakerRow(s.names[0])), name);
                    cats[sec].push({ id: d.id, d, metric: d.label, cells: vals.map(x => cell(typeof x === 'number' ? x : null)), vals, text: vals.map(x => x === null ? '–' : String(x)), lead: v.lead, tie: !v.lead.length && !v.wait.length, why: v.wait.length ? 'open' : '', wait: v.wait.map(i => sides[i].name) });
                    return;
                }
                const cells = sides.map(s => cellFor(d, s));
                if (cells.every(x => x.n === null || (x.st === 'zero' && d.kind !== 'total'))) return;   // nobody has anything here
                const dec = decimalsFor(d, cells), L = rowLeaders(d, cells);
                cats[sec].push({ id: d.id, d, metric: d.label, cells, vals: cells.map(x => x.n === null || x.st === 'zero' ? null : formatCell(d, x, dec)), text: cells.map(x => formatCell(d, x, dec)), lead: L.lead, tie: L.tie, why: L.why });
            });
            return cats;
        }
        // (the signature-shoe and award-voting tests call these two by name)
        function multiCategories(cmp) { return compareSides(cmp.specs.map(s => makeSide([s.name], s.years || null))); }
        function performComparison(a, b) {
            const cats = multiCategories({ specs: [{ name: a }, { name: b }], mode: null }), t = tally(cats, 2), out = { player1: a, player2: b, player1Score: t.total[0], player2Score: t.total[1], categories: {}, sectionScores: {} };
            Object.keys(cats).forEach(s => {
                out.categories[s] = cats[s].map(r => ({ metric: r.metric, player1Value: r.vals[0], player2Value: r.vals[1], winner: r.wait && r.wait.length ? 'unsettled' : r.lead.length === 1 ? 'player' + (r.lead[0] + 1) : 'tie', ...(r.wait ? { wait: r.wait } : {}) }));
                out.sectionScores[s] = { player1: t.sections[s].lead[0], player2: t.sections[s].lead[1] };
            });
            return out;
        }

        /** How the rows split: per section, the rows each column leads (alone or jointly), level rows, and rows not counted with the reason. */
        function tally(cats, n) {
            const t = { sections: {}, groups: {}, total: Array(n).fill(0), joint: 0, level: 0, out: 0, rows: 0 };
            Object.keys(cats).forEach(s => {
                const x = t.sections[s] = { lead: Array(n).fill(0), joint: 0, level: 0, out: 0, rows: cats[s].length }, g = SECTION_GROUP[s] || 'Basketball', G = t.groups[g] = t.groups[g] || { lead: Array(n).fill(0), joint: 0, level: 0, out: 0, rows: 0, sections: [] };
                cats[s].forEach(r => { if (r.lead.length) { r.lead.forEach(i => x.lead[i]++); if (r.lead.length > 1) x.joint++; } else if (r.tie) x.level++; else x.out++; });
                G.sections.push(s);
                [G, t].forEach(o => { x.lead.forEach((v, i) => { (o.lead || o.total)[i] += v; }); o.joint += x.joint; o.level += x.level; o.out += x.out; o.rows += x.rows; });
            });
            return t;
        }

        // ---- the overview at the top ----
        const OVERVIEW = [
            ['g', 'Games', 'total', 'GP', 0], ['mpg', 'Minutes', 'avg', 'MIN', 1], ['ppg', 'Points', 'avg', 'PTS', 1], ['rpg', 'Rebounds', 'avg', 'REB', 1], ['apg', 'Assists', 'avg', 'AST', 1],
            ['ts', 'True shooting', 'ts', '', 1], ['rts', 'True shooting vs. league', 'rts', '', 1]
        ];
        /** Rows of the overview for a phase ('rs' | 'po'): box score, then what teams won, then what he was voted. league: meta.json's season totals. */
        function overviewRows(sides, phase, league) {
            const row = (id, label, kind, dec, cells, group, unit, sub) => { const d = { id, label, kind, dec, dir: 'high', unit: unit || '', phase }, k = decimalsFor(d, cells), L = rowLeaders(d, cells); return { id, d, metric: label, long: sub === 'per game' ? label + ' per game' : label, group, sub: sub === 'per game' ? '' : sub || '', cells, text: cells.map(c => kind === 'rts' && c.n !== null ? (c.n > 0 ? '+' : c.n < 0 ? '−' : '') + Math.abs(c.n).toFixed(k) : formatCell(d, c, k)), lead: L.lead, tie: L.tie, why: L.why }; };
            const out = OVERVIEW.map(([id, label, kind, col, dec]) => row(id, label, kind, dec, sides.map(s => {
                const rows = s[phase];
                if (kind === 'total' || kind === 'avg') return cellFor({ kind, col, phase }, s);
                const use = rows.filter(r => r.FGA && r.FTA !== null), a = use.reduce((t, r) => t + 2 * (r.FGA + 0.44 * r.FTA), 0);
                if (!a) return cell(null, { st: rows.length ? 'unavailable' : 'none' });
                const ts = use.reduce((t, r) => t + r.PTS, 0) / a * 100;
                if (kind === 'ts') return cell(ts);
                if (!league || use.some(r => !league[r.y])) return cell(null);
                // the league's true shooting in his seasons, weighted by his own attempts in each
                const lg = use.reduce((t, r) => { const [p, fga, fta] = league[r.y]; return t + p / (2 * (fga + 0.44 * fta)) * 100 * 2 * (r.FGA + 0.44 * r.FTA); }, 0) / a;
                return cell(ts - lg);
            }), 'Box score, per game', /ts/.test(kind) ? '%' : '', { mpg: 'per game', ppg: 'per game', rpg: 'per game', apg: 'per game', rts: 'above or below average' }[id])).filter(r => r.cells.some(c => c.n !== null));
            const aw = (id, label, names, group) => { const d = metricDef('ACCOLADES', names, 'Most', 'Awards.csv'), cells = sides.map(s => cellFor(d, s)); if (cells.some(c => c.n)) out.push(Object.assign(row(id, label, 'award', 0, cells, group))); };
            aw('titles', 'NBA titles', 'NBA Champion', 'Won with a team');
            if (phase === 'rs') { aw('mvp', 'MVPs', 'Most Valuable Player', 'Individual honors'); }
            aw('fmvp', 'Finals MVPs', 'Finals MVP', 'Individual honors');
            if (phase === 'rs') aw('as', 'All-Star selections', 'All-Star', 'Individual honors');
            return out;
        }

        // ---- the first sentence ----
        function lastNameOf(n) { const w = String(n).replace(/\s*\(\d{4}\)$/, '').split(/\s+/); let i = w.length - 1; if (i > 1 && /^(Jr\.?|Sr\.?|II|III|IV|V)$/i.test(w[i])) i--; if (i < 1) return n; return /^(Van|Von|De|Del|Da|Di|La|Le|St\.?|Abdul|Mbah|World)$/i.test(w[i - 1]) && i > 1 ? w.slice(i - 1, i + 1).join(' ') : w[i]; }
        function shortNames(names) { const l = names.map(lastNameOf); return names.map((n, i) => l.filter(x => x === l[i]).length > 1 ? n : l[i]); }
        /** a, b: { name, g, pts } raw totals of two columns. Every number is worked out here, never typed in. */
        function findingText(a, b) {
            if (!a.g || !b.g || a.pts === null || b.pts === null) return '';
            const d = a.pts / a.g - b.pts / b.g, [hi, lo] = d >= 0 ? [a, b] : [b, a], gap = Math.abs(d), f = n => Math.abs(n).toLocaleString('en-US');
            const avg = gap < 0.005 ? `${a.name} and ${b.name} averaged the same number of points per game.` : `${hi.name} averaged ${gap.toFixed(gap < 0.05 ? 2 : 1)} more points per game.`;
            const dg = a.g - b.g, dp = a.pts - b.pts;
            if (!dp) return `${avg} They scored the same number of points${dg ? `, ${f(a.pts)}, and ${(dg > 0 ? a : b).name} needed ${plural(Math.abs(dg), 'more game')}` : ''}.`;
            const [T, U] = dp > 0 ? [a, b] : [b, a], tg = T.g - U.g;
            if (!tg) return gap < 0.005 ? avg : `${avg} That came to ${f(dp)} more points over the same ${f(a.g)} games.`;
            const pts = plural(Math.abs(dp), 'more point');
            return tg > 0 ? `${avg} ${T.name} played ${plural(tg, 'more game')} and scored ${pts}.` : `${avg} ${T === hi ? 'He' : T.name} scored ${pts} in ${plural(-tg, 'fewer game')}.`;
        }

        // --- Bio / age helpers ---
        function getBioRecord(playerName) {
            if (!playerData.bio) return null;
            return playerData.bio.find(r => r.PLAYER === playerName) || null;
        }

        function parseBirthday(str) {
            if (!str) return null;
            const parts = String(str).split('/');
            if (parts.length !== 3) return null;
            const month = parseInt(parts[0], 10);
            const day = parseInt(parts[1], 10);
            const year = parseInt(parts[2], 10);
            if (isNaN(month) || isNaN(day) || isNaN(year)) return null;
            return { month, day, year };
        }

        function ageAsOfFeb1(bd, seasonYear) {
            // Age on February 1 of the season's ending year.
            let age = seasonYear - bd.year;
            if (bd.month > 2 || (bd.month === 2 && bd.day > 1)) age -= 1;
            return age;
        }

        // Returns a Set of calendar years (ints) covered by the chosen
        // season/age range for this player, derived from their RS seasons.
        function computeInRangeYears(playerName, fromVal, toVal, mode) {
            const inRange = new Set();

            // Calendar Range: the year itself is the filter — return every year
            // from..to inclusive (no season-number or age math, player-independent).
            if (mode === 'calendar') {
                for (let y = fromVal; y <= toVal; y++) inRange.add(y);
                return inRange;
            }

            const rawRows = playerData.rsStats.filter(r => r.PLAYER === playerName);
            if (rawRows.length === 0) return inRange;

            const years = [...new Set(rawRows.map(r => parseInt(r.YEAR, 10)).filter(y => !isNaN(y)))]
                .sort((a, b) => a - b);

            if (mode === 'age') {
                const bioRec = getBioRecord(playerName);
                const bd = parseBirthday(bioRec && bioRec.BIRTHDAY);
                if (!bd) return inRange;
                years.forEach(y => {
                    const age = ageAsOfFeb1(bd, y);
                    if (age >= fromVal && age <= toVal) inRange.add(y);
                });
            } else {
                years.forEach((y, idx) => {
                    const seasonNum = idx + 1; // Season 1 = earliest year
                    if (seasonNum >= fromVal && seasonNum <= toVal) inRange.add(y);
                });
            }
            return inRange;
        }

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
})(() => playerData, () => allPlayers, names => { const r = validateRangeInputs(names[0], names[1]); return [getRangeYears(names[0], r.mode, r.from1, r.to1), getRangeYears(names[1], r.mode, r.from2, r.to2)]; });
