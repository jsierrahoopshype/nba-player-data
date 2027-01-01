// Puts compare/engine.js, games.js, radar.js and video.js together into nba-comparison-video-extras.js, which
// nba-comparison-video-generator.html loads: the new comparison types and the two extra blocks.
//   node scripts/build_compare_video.mjs           writes it
//   node scripts/build_compare_video.mjs --check   fails if the file is not what compare/ gives
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => readFileSync(join(root, 'compare', f), 'utf8').replace(/\n+$/, '');
const out = `// Built by scripts/build_compare_video.mjs from compare/. Edit there, never here.
(function (pageData, pagePlayers, pageRange) {
        'use strict';
        let playerData = {};   // the two players' rows, filled in by slice()
        const hmEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        let CURRENT_SEASON = 0;   // newest season in the page's data, set by slice()
${['engine.js', 'games.js', 'radar.js', 'video.js'].map(read).join('\n\n')}
})(() => playerData, () => allPlayers, names => { const r = validateRangeInputs(names[0], names[1]); return [getRangeYears(names[0], r.mode, r.from1, r.to1), getRangeYears(names[1], r.mode, r.from2, r.to2)]; });
`, file = join(root, 'nba-comparison-video-extras.js');
if (process.argv.includes('--check')) { if (readFileSync(file, 'utf8') !== out) { console.error('nba-comparison-video-extras.js is out of date: run node scripts/build_compare_video.mjs'); process.exit(1); } console.log('OK'); }
else { writeFileSync(file, out); console.log(`written: ${Math.round(out.length / 1024)} KB`); }
