/* The 404 page, and the reason it has to exist.
 *
 *   node tools/test/notfound.cjs
 *
 * Cloudflare Pages has a behaviour that costs nothing to trigger and is
 * invisible once it has: a deployment with NO 404.html falls back to
 * index.html for every unmatched path and serves it with status 200.
 * vixassist.com/zzz-nope.html answered 200 with 75KB of homepage, which is
 * why contact.html "returned 200" for weeks before the page existed.
 *
 * Nothing about it looks broken, and that is the whole problem. A visitor
 * who mistypes gets the homepage and believes the link worked. A search
 * engine is offered an unlimited number of distinct URLs that all return
 * identical content, indexes them as duplicates of the real page, and
 * splits its ranking between them.
 *
 * Shipping 404.html IS the fix - there is no rule and no setting. Which
 * means the only thing that can undo it is the page quietly not reaching
 * the deployment, and publish.mjs is an ALLOWLIST: a file is private until
 * it is named there. If it ever drops out, the old behaviour comes back
 * with nothing on screen to show for it. That is what this measures.
 *
 * It also checks the page is a page. A bare "not found" with no way out is
 * a dead end, and the one thing somebody who lands here needs is the route
 * they were trying to take.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

const DIST = path.join(__dirname, '..', '..', 'dist');
let pass = 0, fail = 0;
const ok = (c, m, extra) => {
  if (c) { pass++; console.log('  PASS  ' + m); }
  else { fail++; console.log('  FAIL  ' + m + (extra ? '  (' + extra + ')' : '')); }
};

(async () => {
  console.log('\nthe page reaches the deployment');
  const file = path.join(DIST, '404.html');
  const there = fs.existsSync(file);
  ok(there, '404.html is in dist/, which is the entire fix — without it Pages serves the homepage at 200');
  if (!there) { console.log('\n0 passed, 1 failed'); process.exit(1); }
  const html = fs.readFileSync(file, 'utf8');

  console.log('\nand it is a page, not a dead end');
  ok(/<header class="nav"/.test(html), 'it carries the site nav');
  ok(/<footer/.test(html), 'and the footer, so every other page is one click away');
  ok(html.includes('Book my free 15 minutes'), 'the direct call to action is on it');
  ok(html.includes('Get my free leak report'), 'and the transitional one');
  /* Somebody here followed a link that was wrong. Saying so is a sentence;
     making them feel stupid about it loses them. */
  ok(/not here|not found/i.test(html), 'it says plainly that the page is not there');
  const routes = ['pricing.html', 'contact.html', 'about.html', 'portal/'];
  const missing = routes.filter((r) => !html.includes(`href="${r}"`));
  ok(missing.length === 0, 'and offers the places they were probably trying to reach', missing.join(', '));

  console.log('\nit renders');
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await serve(ctx);
  const errs = [];
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(ORIGIN + '/404.html', { waitUntil: 'load' });
  await p.waitForTimeout(1000);
  const seen = await p.evaluate(() => {
    const h1 = document.querySelector('h1');
    const vis = (el) => {
      if (!el) return false;
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0 && r.height > 4;
    };
    return {
      h1: h1 ? h1.textContent.trim() : '',
      h1vis: vis(h1),
      links: [...document.querySelectorAll('main a')].filter(vis).length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  ok(seen.h1vis && seen.h1.length > 5, 'the heading is painted: "' + seen.h1 + '"');
  ok(seen.links >= 6, 'the ways out are painted too', seen.links + ' visible links in main');
  ok(seen.overflow <= 1, 'no sideways scroll', seen.overflow + 'px');
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await b.close();

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
