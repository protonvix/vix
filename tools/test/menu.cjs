/* The menu on a page only offers what that page is about.
 *
 *   node tools/test/menu.cjs
 *
 * Two things, and the second is the one that breaks silently.
 *
 *   1. EVERY SAME-PAGE ANCHOR IN A MENU EXISTS ON THAT PAGE. The real
 *      estate menu points at #lost, #journey, #build and #re-pricing, which
 *      are section ids set in tools/build_site.py beside the copy. Renaming
 *      a section is a one-word edit; the menu item above it keeps rendering,
 *      keeps looking right in a screenshot, and does nothing when clicked.
 *      Nothing in the build, the HTML or a picture of the page shows that.
 *   2. NOTHING LEAVES THE SITE WHEN IT LEAVES THE MENU. Real estate is not
 *      in either menu on purpose - it is a side door, not a main service -
 *      and the generic site sections are not in the menu ON the real estate
 *      page, for the same reason in reverse. Both are only defensible
 *      because the footer ships on all 16 pages and carries every one of
 *      them. The day something drops out of the footer too, it is gone from
 *      the site, and the only visible symptom is a page nobody visits.
 */
const fs = require('fs');
const path = require('path');
const DIST = path.join(__dirname, '..', '..', 'dist');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS  ' + m); } else { fail++; console.log('  FAIL  ' + m); } };

const GUIDE = /^(gohighlevel|speed-to-lead|database-reactivation|a2p-|real-estate-lead|best-crm|zillow-|past-client)/;
const pages = fs.readdirSync(DIST).filter((f) => f.endsWith('.html') && !GUIDE.test(f)).sort();

const menus = (html) => {
  const out = [];
  for (const re of [/<nav class="nav-links"[\s\S]*?<\/nav>/, /<div class="mpanel"[\s\S]*?<\/div>/]) {
    const m = html.match(re);
    if (m) out.push(m[0]);
  }
  return out.join('\n');
};

/* ---- 1. no menu item points at a section that is not there ---- */
console.log(`\nevery menu anchor lands on something (${pages.length} pages)`);
const dead = [];
for (const f of pages) {
  const html = fs.readFileSync(path.join(DIST, f), 'utf8');
  const menu = menus(html);
  for (const m of menu.matchAll(/href="#([^"]+)"/g)) {
    if (!new RegExp(`id="${m[1]}"`).test(html)) dead.push(`${f}: menu -> #${m[1]}, no such section on the page`);
  }
}
ok(dead.length === 0, dead.length ? dead.join('\n        ') : 'no menu item points at a section that is not on its page');

/* ---- 2. the real estate menu is about real estate ---- */
console.log('\nthe real estate page keeps its own menu');
const re = fs.readFileSync(path.join(DIST, 'real-estate.html'), 'utf8');
const reMenu = menus(re);
const GENERIC = ['/#marketing', '/#websites', '/#system', '/#work', '/#leak'];
const strayed = GENERIC.filter((h) => reMenu.includes(`href="${h}"`));
ok(strayed.length === 0, strayed.length
  ? `generic site sections still in the real estate menu: ${strayed.join(', ')}`
  : 'none of the five generic site sections are in its menu');
ok(/href="#journey"/.test(reMenu) && /href="#build"/.test(reMenu), 'and its own sections are');

/* ---- 3. nothing dropped from a menu is missing from the footer ---- */
console.log('\nwhat is not in the menu is still in the footer, on every page');
const footerOf = (html) => (html.match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
const NEEDED = [...GENERIC, 'real-estate.html', 'pricing.html', 'about.html', 'tiktok.html', 'va-services.html'];
const holes = [];
for (const f of pages) {
  /* Two deliberate exemptions. portfolio.html is standalone by design and
     loads neither stylesheet. book.html is hand-written and carries no
     footer on purpose: it is the one page whose whole job is a single
     action, so it is given no exits. Both are checked for, not assumed. */
  if (f === 'portfolio.html' || f === 'book.html') continue;
  const foot = footerOf(fs.readFileSync(path.join(DIST, f), 'utf8'));
  if (!foot) { holes.push(`${f}: no footer at all`); continue; }
  for (const h of NEEDED) if (!foot.includes(`href="${h}"`)) holes.push(`${f}: footer has no link to ${h}`);
}
ok(holes.length === 0, holes.length
  ? `${holes.length} gap(s):\n        ` + holes.slice(0, 8).join('\n        ')
  : `all ${NEEDED.length} reachable from the footer of every page`);

ok(!/<footer/.test(fs.readFileSync(path.join(DIST, 'book.html'), 'utf8')),
  'book.html still has no footer, deliberately: one action, no exits');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
