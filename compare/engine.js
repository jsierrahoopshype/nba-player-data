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
