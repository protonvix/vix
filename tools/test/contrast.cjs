/* Measures the contrast of every piece of visible text, as rendered.
 *
 * Written after the footer went light and its call to action did not: the
 * buttons there were built for a dark footer, so "See how it works" became
 * white on near-white and disappeared. Nothing about that is invalid CSS,
 * the build was clean, and the page looked fine in a screenshot of a
 * different section. Only measuring the painted colours finds it.
 *
 * The important part is the BACKGROUND. An earlier contrast check in this
 * repo read the element's own background-color, which is transparent on
 * almost every text element, treated that as white, and so reported AA on
 * text that could not be seen. This walks up until it finds a real painted
 * colour, composites any translucency onto what is behind it, and only then
 * compares.
 *
 *   node tools/test/contrast.cjs [page ...]      default: index.html
 */
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

const PAGES = process.argv.slice(2).filter(a => !a.startsWith('-'));
const pages = PAGES.length ? PAGES : ['index.html'];

const { MEASURE } = require('./measure.cjs');

(async () => {
  const browser = await chromium.launch({
    proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
    ignoreHTTPSErrors: true,
  });
  let bad = 0, seen = 0;
  for (const page of pages) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
    await serve(ctx);
    await ctx.addInitScript(() => {
      try { localStorage.setItem('vx_promo', '1'); localStorage.setItem('vix-picker', '1'); } catch (e) {}
    });
    const p = await ctx.newPage();
    await p.goto(ORIGIN + '/' + page, { waitUntil: 'load' });
    await p.waitForTimeout(1500);
    // Scroll the whole page so every reveal has fired and settled.
    await p.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y); await new Promise(r => setTimeout(r, 90));
      }
      window.scrollTo(0, 0);
    });
    await p.waitForTimeout(2000);

    /* Put every scroll-activated word into its final state first. The muted
       start colour is motion, not contrast; the colour it lands on is what a
       reader has to be able to see. */
    await p.evaluate(() => document.querySelectorAll('.w').forEach(w => w.classList.add('on')));
    await p.waitForTimeout(600);

    const found = await p.evaluate(MEASURE);
    seen++;
    console.log('\n' + page + ':');
    if (!found.length) console.log('  PASS  nothing below AA');
    for (const f of found) {
      bad++;
      console.log(`  FAIL  ${f.ratio}:1 (needs ${f.need})  ${f.where}  ${f.size}px`);
      console.log(`        "${f.text}"  ${f.color} on ${f.bg}`);
    }
    await ctx.close();
  }
  await browser.close();
  console.log(`\n${seen} page(s), ${bad} below AA`);
  process.exit(bad ? 1 : 0);
})();
