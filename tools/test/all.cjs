/* Run every test, report once.
 *
 *   node tools/test/all.cjs            every suite
 *   node tools/test/all.cjs fast       skip the browser suites
 *   node tools/test/all.cjs cta i18n   only the named ones
 *
 * There was no way to run the suite. Thirty-odd files, each run by hand, each
 * with its own summary line in its own format - which means "the tests pass"
 * was something a person remembered rather than something anybody measured,
 * and a suite nobody can run in one command is a suite that quietly stops
 * being run. Exit codes are the truth here, not the printed line: a test that
 * crashes before printing anything is a failure, and a summary scraped from
 * stdout would have scored it clean.
 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
/* Browser suites. Separated because they are the slow ones, and because a
   container with no Chromium can still run everything else rather than
   reporting a red suite that is really a missing dependency. */
const BROWSER = new Set([
  'admin', 'contacts-ui', 'contrast', 'funnel', 'i18n-live', 'motion',
  'pay-page', 'portal', 'social',
]);

const all = fs.readdirSync(DIR)
  .filter((f) => f.endsWith('.cjs'))
  /* measure and serve are libraries the suites import, not suites. */
  .filter((f) => !['all.cjs', 'measure.cjs', 'serve.cjs'].includes(f))
  .map((f) => f.replace(/\.cjs$/, ''))
  .sort();

const args = process.argv.slice(2);
const fast = args.includes('fast');
const named = args.filter((a) => a !== 'fast');
let run = named.length ? all.filter((t) => named.includes(t)) : all;
if (fast) run = run.filter((t) => !BROWSER.has(t));

const missing = named.filter((n) => !all.includes(n));
if (missing.length) { console.error('no such suite: ' + missing.join(', ')); process.exit(2); }

console.log('\nvix test suite — ' + run.length + ' of ' + all.length + ' suites' + (fast ? ' (fast: no browser)' : '') + '\n');

const failed = [];
const slow = [];
for (const t of run) {
  const started = Date.now();
  const r = spawnSync('node', [path.join(DIR, t + '.cjs')], { encoding: 'utf8', timeout: 10 * 60 * 1000 });
  const secs = (Date.now() - started) / 1000;
  const out = (r.stdout || '') + (r.stderr || '');
  /* Each suite prints its own shape of summary. Show whichever it used, but
     never let it decide the verdict - r.status does that. */
  const line =
    (out.match(/\d+ passed, \d+ failed/g) || []).pop() ||
    (out.match(/\d+ view\(s\), \d+ problem\(s\)/g) || []).pop() ||
    (out.match(/\d+ below AA[^\n]*/g) || []).pop() ||
    (out.match(/[^\n]*\b(?:ok|pass|clean)\b[^\n]*$/i) || [''])[0].trim().slice(0, 60) ||
    '(no summary printed)';
  const ok = r.status === 0;
  if (!ok) failed.push({ t, out });
  if (secs > 20) slow.push(t + ' ' + secs.toFixed(0) + 's');
  console.log('  ' + (ok ? 'ok  ' : 'FAIL') + '  ' + t.padEnd(16) + line.padEnd(26) + secs.toFixed(1) + 's');
}

if (failed.length) {
  console.log('\n' + '-'.repeat(60));
  for (const f of failed) {
    console.log('\n' + f.t + ':');
    /* Only the failing lines and the tail, so a red suite is readable. */
    const bad = f.out.split('\n').filter((l) => /FAIL|Error|error:/.test(l)).slice(0, 12);
    console.log(bad.length ? bad.map((l) => '  ' + l.trim()).join('\n') : f.out.split('\n').slice(-12).join('\n'));
  }
}

console.log('\n' + (run.length - failed.length) + ' of ' + run.length + ' suites passed'
  + (failed.length ? ', FAILED: ' + failed.map((f) => f.t).join(', ') : '')
  + (slow.length ? '\nslowest: ' + slow.join(', ') : '') + '\n');
process.exit(failed.length ? 1 : 0);
