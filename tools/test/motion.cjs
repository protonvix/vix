/* Regression test for the Apple motion layer.

   Run it (no server needed; serve.cjs fulfils requests from disk):
     node tools/test/motion.cjs

   Motion is the one thing that looks finished from a screenshot whether or
   not it exists: a still frame of a page that animates and a still frame of
   a page that does not are the same picture. So this measures the rendered
   page instead.

   1. A row of cards gets INCREASING delays, so it arrives one card at a
      time rather than all at once. That is the whole difference between a
      staggered reveal and a fade.
   2. Every revealed element ENDS VISIBLE. A reveal that starts at opacity 0
      and never gets its class is a blank page, and that failure looks like
      a content bug, not a motion bug - which is why it is worth asserting.
   3. Cards already on screen at load are visible on the first frame. An
      observer that only fires on scroll leaves the hero area empty.
   4. prefers-reduced-motion really does turn all of it off. Saying so in a
      media query is not the same as the computed style agreeing.
   5. The nav gains its blurred surface once the page is scrolled, and not
      before.
*/
const { chromium, devices } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

const PAGES = ['/', '/web-design.html', '/pricing.html', '/about.html',
               '/portfolio.html', '/real-estate.html', '/va-services.html',
               '/reviews.html', '/book.html'];
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}`); };

(async () => {
  const browser = await chromium.launch();

  for (const path of PAGES) {
    console.log(`\n${path}`);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await serve(ctx);
    const p = await ctx.newPage();
    await p.goto(ORIGIN + path, { waitUntil: 'load' });
    await p.waitForTimeout(400);

    // 1 + 2: staggered groups
    const groups = await p.evaluate(() => {
      const out = [];
      // Read the groups the shipping code actually marked, rather than
      // keeping a second copy of its selector list here to drift out of
      // step with it. The first version of this test did keep one, and it
      // matched nothing on any page while reporting a pass.
      document.querySelectorAll('[data-ap-group]')
        .forEach(g => {
          // The delay rides on whatever reveal the child already has, so
          // read the property rather than looking for one class.
          const kids = [...g.children].filter(k =>
            k.classList.contains('ap-up') || k.classList.contains('rv') ||
            k.classList.contains('fade'));
          if (kids.length < 2) return;
          out.push(kids.map(k => ({
            d: parseFloat(getComputedStyle(k).getPropertyValue('--ap-d')) || 0,
            delay: getComputedStyle(k).transitionDelay,
            cls: k.className
          })));
        });
      return out;
    });
    const reveals = await p.evaluate(() => document.querySelectorAll('.rv, .fade, .ap-up').length);
    if (reveals === 0) {
      console.log('  ....  no reveals on this page, nothing to stagger');
    } else {
      ok(groups.length > 0, `${groups.length} staggered group(s) found`);
      const rising = groups.length > 0 && groups.every(g => g.every((k, i) => i === 0 || k.d >= g[i - 1].d));
      const varied = groups.every(g => g[g.length - 1].d > g[0].d);
      ok(rising && varied, 'delays increase across each group');
    }

    // everything revealed ends visible
    await p.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 60));
      }
    });
    await p.waitForTimeout(1800);
    const hidden = await p.evaluate(() =>
      [...document.querySelectorAll('.ap-up, .rv, .fade')].filter(el => {
        const s = getComputedStyle(el), b = el.getBoundingClientRect();
        if (s.display === 'none' || !b.width || !b.height) return false;  // deliberately hidden
        return +s.opacity < 0.9;
      }).map(el => el.className));
    ok(hidden.length === 0, `nothing left invisible${hidden.length ? ': ' + hidden.slice(0, 3).join(' | ') : ''}`);

    // 5: nav surface
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.waitForTimeout(250);
    const hasNav = await p.evaluate(() => !!document.querySelector('.nav'));
    const top = hasNav && await p.evaluate(() => document.querySelector('.nav').classList.contains('ap-stuck'));
    await p.evaluate(() => window.scrollTo(0, 400));
    await p.waitForTimeout(250);
    const down = hasNav ? await p.evaluate(() => {
      const n = document.querySelector('.nav');
      return {
        cls: n.classList.contains('ap-stuck'),
        blur: getComputedStyle(n).backdropFilter,
        floating: getComputedStyle(n).position === 'fixed' &&
                  getComputedStyle(n).borderRadius.indexOf('9999') === 0
      };
    }) : null;
    // Not every page carries the bar, and the portfolio's is a floating pill
    // that is blurred from the first frame by design. What matters either way
    // is that the bar has a surface once there is content behind it - not
    // that it acquires one at a particular moment.
    if (!down) {
      console.log('  ....  no .nav on this page');
    } else if (down.floating) {
      ok(/blur/.test(down.blur), 'floating nav is blurred throughout');
    } else {
      ok(!top && down.cls, 'nav gains its surface on scroll only');
      ok(/blur/.test(down.blur), 'the scrolled nav really is blurred');
    }
    await ctx.close();
  }

  // 3: above-the-fold on the first frame
  console.log('\nfirst frame');
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await serve(ctx);
    const p = await ctx.newPage();
    await p.goto(ORIGIN + '/', { waitUntil: 'load' });
    await p.waitForTimeout(120);
    const blank = await p.evaluate(() =>
      [...document.querySelectorAll('.ap-up')].filter(el => {
        const b = el.getBoundingClientRect();
        if (b.top > innerHeight * 0.9 || !b.width) return false;
        return +getComputedStyle(el).opacity < 0.05;
      }).length);
    ok(blank === 0, `${blank} on-screen element(s) blank at load`);
    await ctx.close();
  }

  // 6: the page crossfade
  //    @view-transition is easy to get wrong and fails silently: a rule the
  //    parser rejects simply is not there, and the pages still navigate, so
  //    nothing looks broken - there is just no crossfade. So check the rule
  //    survived parsing rather than that the file contains the text.
  console.log('\npage crossfade');
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await serve(ctx);
    const p = await ctx.newPage();
    await p.goto(ORIGIN + '/', { waitUntil: 'load' });
    const vt = await p.evaluate(() => {
      const out = [];
      for (const ss of document.styleSheets) {
        let rules; try { rules = ss.cssRules; } catch (e) { continue; }
        (function walk(rs) {
          for (const r of rs) {
            if (/@view-transition/.test(r.cssText || '')) out.push(r.cssText.replace(/\s+/g, ' '));
            if (r.cssRules) walk(r.cssRules);
          }
        })(rules);
      }
      return { out, supported: 'startViewTransition' in document };
    });
    ok(vt.supported, 'the engine supports view transitions');
    ok(vt.out.some(t => /navigation:\s*auto/.test(t)), 'navigation:auto survived parsing');
    ok(vt.out.some(t => /prefers-reduced-motion/.test(t) && /navigation:\s*none/.test(t)),
       'reduced motion turns the crossfade off');
    await ctx.close();
  }

  // 4: reduced motion
  console.log('\nprefers-reduced-motion: reduce');
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce'
    });
    await serve(ctx);
    const p = await ctx.newPage();
    await p.goto(ORIGIN + '/', { waitUntil: 'load' });
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const els = [...document.querySelectorAll('.ap-up, .rv, .fade')];
      return {
        n: els.length,
        moving: els.filter(e => {
          const s = getComputedStyle(e);
          return s.transitionDuration !== '0s' || s.transform !== 'none';
        }).length,
        faded: els.filter(e => +getComputedStyle(e).opacity < 0.9).length
      };
    });
    ok(r.n > 0, `${r.n} motion element(s) present`);
    ok(r.moving === 0, 'none of them animate');
    ok(r.faded === 0, 'none of them start hidden');
    await ctx.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
