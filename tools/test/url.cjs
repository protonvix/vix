/* The address bar is part of the design.
 *
 *   node tools/test/url.cjs
 *
 * Every section link on this site is an anchor, so ordinary browsing used to
 * leave vixassist.com/#audit in the bar. That reads as an unfinished page.
 * The links now scroll without writing to the URL - but the three things that
 * normally break when someone does that are exactly what this measures:
 *
 *   1. The bar stays clean when a visitor clicks around.
 *   2. The link still WORKS - the page actually moves to the section. A
 *      preventDefault with a broken scroll is a silent dead link, and it
 *      looks identical to a clean URL from the outside.
 *   3. Focus moves with the scroll. Scrolling the page without moving focus
 *      strands a keyboard or screen-reader user at the top: the next Tab
 *      carries them back to the nav. The skip link exists for precisely
 *      these people, so getting this wrong breaks the one control that was
 *      there to help them.
 *   4. A deep link from outside still lands on the right section.
 */
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}`); };

/* Wait for a smooth scroll to finish rather than guessing at a delay. The
   first version of this test used a flat 700ms and reported the two longest
   journeys on the page as broken links - they were simply still travelling. */
const settle = async (page, ms = 4000) => {
  await page.evaluate(limit => new Promise(res => {
    let last = -1, still = 0, t0 = Date.now();
    const tick = () => {
      if (Math.round(scrollY) === last) still++; else { still = 0; last = Math.round(scrollY); }
      if (still > 4 || Date.now() - t0 > limit) return res();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), ms);
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await serve(ctx);
  // A returning visitor; the first-visit picker would sit over the links.
  await ctx.addInitScript(() => { try { localStorage.setItem('vix-picker', '1'); } catch (e) {} });
  const page = await ctx.newPage();

  await page.goto(ORIGIN + '/', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const links = await page.evaluate(() =>
    [...new Set([...document.querySelectorAll('a[href^="#"]')]
      .map(a => a.getAttribute('href')))].filter(h => h.length > 1));
  console.log(`\n${links.length} in-page link(s) on the home page`);

  for (const href of links) {
    await page.goto(ORIGIN + '/', { waitUntil: 'load' });
    await page.waitForTimeout(500);
    const el = await page.$(`a[href="${href}"]`);
    if (!el) continue;
    const before = await page.evaluate(() => scrollY);
    /* The skip link sits off-screen until it is focused, so a mouse click
       cannot reach it - and a mouse user never would. Activating it from
       the keyboard is both the only way to test it and the only way it is
       ever really used. */
    const offscreen = await el.evaluate(e => {
      const b = e.getBoundingClientRect();
      return b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth;
    });
    if (offscreen) { await el.evaluate(e => e.focus()); await page.keyboard.press('Enter'); }
    else await el.click({ force: true }).catch(() => {});
    await settle(page);

    const url = page.url();
    ok(!url.includes('#'), `${href} leaves the URL clean (${url.replace(ORIGIN, '') || '/'})`);

    const moved = await page.evaluate(sel => {
      const id = sel.slice(1);
      const t = document.getElementById(id);
      if (!t) return { ok: false, why: 'no such section' };
      const top = t.getBoundingClientRect().top;
      return { ok: Math.abs(top) < 160, why: `section is ${Math.round(top)}px from the top`,
               focused: document.activeElement === t || t.contains(document.activeElement) };
    }, href);
    ok(moved.ok, `${href} actually scrolls there (${moved.why})`);
    ok(moved.focused === true, `${href} moves focus with it`);
    if (before === 0 && !moved.ok) console.log('        (page never moved)');
  }

  // A link someone was sent still lands, and tidies up after itself.
  // A section well down the page, not the #main wrapper.
  const deep = links.find(h => h !== '#main') || links[0];
  if (deep) {
    /* Twice over, because these are different code paths and only one of
       them used to work. Arriving cold reloads the page and fires load.
       Following the same link while already on the page does NOT reload -
       the browser just jumps to the fragment - so a tidy-up hung off load
       alone never runs, and the hash sits in the bar. That is the common
       case: a back button, a second click, an inbound link to a section of
       a page you are already reading. */
    console.log(`\ndeep link ${deep} (cold load)`);
    await page.goto(ORIGIN + '/about.html', { waitUntil: 'load' });
    await page.goto(ORIGIN + '/' + deep, { waitUntil: 'load' });
    await settle(page);
    await page.waitForFunction(() => !location.hash, null, { timeout: 3000 }).catch(() => {});
    const cold = await page.evaluate(id => {
      const t = document.getElementById(id);
      return { top: t ? Math.round(t.getBoundingClientRect().top) : null, url: location.href };
    }, deep.slice(1));
    ok(cold.top !== null && Math.abs(cold.top) < 160, `lands on the section (${cold.top}px from the top)`);
    ok(!cold.url.includes('#'), 'and tidies the fragment away afterwards');

    console.log(`\ndeep link ${deep} (already on the page)`);
    await page.goto(ORIGIN + '/' + deep, { waitUntil: 'load' });
    await settle(page);
    /* The tidy-up runs just after the load handler, so read the bar once it
       has settled rather than racing it. An earlier version of this test
       read too early and reported a working page as broken. */
    await page.waitForFunction(() => !location.hash, null, { timeout: 3000 }).catch(() => {});
    const r = await page.evaluate(id => {
      const t = document.getElementById(id);
      return { top: t ? Math.round(t.getBoundingClientRect().top) : null, url: location.href };
    }, deep.slice(1));
    ok(r.top !== null && Math.abs(r.top) < 160, `lands on the section (${r.top}px from the top)`);
    ok(!r.url.includes('#'), 'and tidies the fragment away afterwards');
  }

  await ctx.close();
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
