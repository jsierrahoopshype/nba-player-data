// Puts compare/ together into nba-player-comparison-tool.html, the one file the hoopsmatic.com Worker serves at /compare.
//   node scripts/build_compare_page.mjs           writes it
//   node scripts/build_compare_page.mjs --check   fails if the file is not what compare/ gives (run by the tests)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => readFileSync(join(root, 'compare', f), 'utf8');
export const build = () => read('page.html').replace(/^\/\*@file ([\w.]+)\*\/$/gm, (m, f) => read(f).replace(/\n+$/, ''));
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = build(), file = join(root, 'nba-player-comparison-tool.html');
  // the Worker puts its menu and tags at the first <head>, </head>, <body and </body> it finds
  const script = out.slice(out.lastIndexOf('<script>') + 8, out.lastIndexOf('</script>'));
  if (/<\/?(head|body)|<\/?style|<!--/i.test(script)) { console.error('compare/*.js must not contain head, body, style or comment tags as text'); process.exit(1); }
  if (process.argv.includes('--check')) { if (readFileSync(file, 'utf8') !== out) { console.error('nba-player-comparison-tool.html is out of date: run node scripts/build_compare_page.mjs'); process.exit(1); } console.log('OK: the page is what compare/ gives'); }
  else { writeFileSync(file, out); console.log(`written: ${Math.round(out.length / 1024)} KB`); }
}
