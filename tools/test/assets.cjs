/* One file, one version, everywhere it is loaded.
 *
 *   node tools/test/assets.cjs
 *
 * `?v=` is how a returning visitor is given the new file instead of the one
 * in their cache. It only works if every page that loads a file asks for the
 * SAME version of it, and nothing was checking that.
 *
 * It had already drifted, silently, in two different ways:
 *
 *   portal/common.js  had no ?v= at all for most of its life, so a change to
 *   a helper shared by five pages never reached anybody who had already
 *   visited. That was fixed, but the version then lived in five separate
 *   HTML files and immediately started drifting again.
 *
 *   portal/portal.css was on v=13 in the client dashboard, v=12 in the admin
 *   page, the signup page and the join page, and v=6 in both payment pages.
 *   A returning admin kept a stylesheet five versions old. The payment pages
 *   had been stale for long enough that nobody could say what v=6 contained.
 *
 * This is the same shape as the `book.html` bug in CLAUDE.md: a hand-written
 * page does not get a version bump from the generator, so it keeps the old
 * file while every generated page gets the new one. The build looks right,
 * the HTML looks right, and the only symptom is one person seeing a layout
 * nobody else can reproduce.
 *
 * Measured against dist/, because dist/ is the website. Three things:
 *
 *   1. Every page that loads a given file asks for the same version of it.
 *   2. The file it is asking for actually exists in dist/ - a ?v= on a path
 *      that was never published is a 404 with a version number on it.
 *   3. Every local stylesheet and script carries a version at all. A file
 *      with no ?v= is a file that never updates for a returning visitor,
 *      which is exactly how common.js spent its first year.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const DIST = path.join(ROOT, 'dist');

let pass = 0, fail = 0;
const ok = (c, m, extra) => {
  if (c) { pass++; console.log('  PASS  ' + m); }
  else { fail++; console.log('  FAIL  ' + m + (extra ? '\n          ' + extra : '')); }
};

if (!fs.existsSync(DIST)) {
  console.error('dist/ is not built. Run: node tools/publish.mjs');
  process.exit(1);
}

/* Every .html in dist/, at any depth. */
const pages = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (e.name.endsWith('.html')) pages.push(full);
  }
})(DIST);

/* asset path -> Map<version, [pages]> */
const seen = new Map();
/* Local stylesheets and scripts loaded with no ?v= at all. */
const bare = [];
const missing = [];

const REF = /(?:href|src)="(\/[^"#?]+\.(?:css|js))(\?v=([^"]*))?"/g;

for (const file of pages) {
  const rel = path.relative(DIST, file);
  const html = fs.readFileSync(file, 'utf8');
  let m;
  while ((m = REF.exec(html))) {
    const [, asset, , ver] = m;
    /* The service worker is fetched by the browser on its own terms and is
       deliberately unversioned; a ?v= on it would register a second worker. */
    if (/^\/sw\.js$/.test(asset)) continue;
    if (!fs.existsSync(path.join(DIST, asset.slice(1)))) missing.push(rel + ' -> ' + asset);
    if (ver === undefined) { bare.push(rel + ' -> ' + asset); continue; }
    if (!seen.has(asset)) seen.set(asset, new Map());
    const byVer = seen.get(asset);
    if (!byVer.has(ver)) byVer.set(ver, []);
    byVer.get(ver).push(rel);
  }
}

console.log('\n' + pages.length + ' page(s), ' + seen.size + ' versioned asset(s)\n');

console.log('one file, one version');
const split = [];
for (const [asset, byVer] of [...seen].sort()) {
  if (byVer.size === 1) continue;
  split.push(asset + '\n          '
    + [...byVer].map(([v, ps]) => '?v=' + v + '  <- ' + ps.join(', ')).join('\n          '));
}
ok(split.length === 0,
  'no asset is loaded at two different versions',
  split.join('\n        '));

/* Named one by one so a failure says which file, not just "something". */
for (const [asset, byVer] of [...seen].sort()) {
  const n = [...byVer.values()].reduce((a, b) => a + b.length, 0);
  if (n < 2) continue;
  ok(byVer.size === 1,
    asset + ' is the same version on all ' + n + ' pages that load it'
      + (byVer.size === 1 ? ' (?v=' + [...byVer.keys()][0] + ')' : ''),
    byVer.size === 1 ? '' : [...byVer].map(([v, ps]) => '?v=' + v + '  <- ' + ps.join(', ')).join('\n          '));
}

console.log('\nand it points at a file that is actually published');
ok(missing.length === 0,
  'every versioned asset exists in dist/ - a ?v= on an unpublished path is a 404 with a version on it',
  missing.join('\n          '));

console.log('\nand nothing is left unversioned');
ok(bare.length === 0,
  'every local stylesheet and script carries a ?v=, so a change reaches a returning visitor',
  bare.join('\n          '));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
