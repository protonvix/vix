/* The quiet losses section (#quiet) on the home page.
 *
 *   node tools/test/quiet.cjs
 *
 * Six cards, each carrying TWO versions of the same loss - one for somebody
 * working alone, one for somebody with staff - and a radio group that swaps
 * between them with sibling selectors and no JavaScript.
 *
 * This is measured rather than read because it is the exact shape of bug
 * this repo has already been bitten by twice. A `done` class that collided
 * with a site-wide .done{display:none} silently hid three of the five
 * street-analogy cards, and a stagger that skipped anything already carrying
 * a reveal class staggered nothing on any page. Both read correctly in the
 * source, built without error, and photographed perfectly. The only thing
 * that showed either was measuring the painted page.
 *
 * The failure here would be the same kind: one wrong selector and the page
 * shows BOTH lines (reads as a duplicate, looks sloppy) or NEITHER (a card
 * with a heading, a fix and no problem in between). It would ship.
 *
 * Five things:
 *   1. Exactly one of the two lines is painted on every card, in both
 *      states. Not "the class is there" - painted, with real height.
 *   2. The two states actually differ. A selector that matches nothing
 *      leaves both states identical and every other check still passes.
 *   3. The fix line never disappears: it is the same in both readings and
 *      must survive the swap.
 *   4. It works with JavaScript disabled, which is the whole reason it was
 *      built with radios.
 *   5. The hidden radios cause no sideways scroll. The honeypot that was
 *      parked at left:-9999px was invisible in English and a 9,982-pixel
 *      sideways scroll in Arabic. Checked here at phone width in RTL.
 */
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

let pass = 0, fail = 0;
const ok = (c, m, extra) => {
  if (c) { pass++; console.log('  PASS  ' + m); }
  else { fail++; console.log('  FAIL  ' + m + (extra ? '  (' + extra + ')' : '')); }
};

/* What is actually painted, not what the markup says. */
const snap = (p) => p.evaluate(() => {
  const vis = (el) => {
    if (!el) return false;
    const s = getComputedStyle(el), b = el.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0 && b.height > 4;
  };
  const sec = document.getElementById('quiet');
  if (!sec) return null;
  return {
    cards: [...sec.querySelectorAll('.ql')].map((c) => {
      const solo = c.querySelector('.ql-solo'), team = c.querySelector('.ql-team'), fix = c.querySelector('.ql-fix');
      return {
        head: (c.querySelector('h3') || {}).textContent || '',
        solo: vis(solo), team: vis(team), fix: vis(fix),
        shown: [solo, team].filter(vis).map((e) => e.textContent.trim()).join(' | '),
        fixText: fix ? fix.textContent.trim() : '',
      };
    }),
    labels: [...sec.querySelectorAll('.qloss-pick label')].map((l) => l.textContent.trim()),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});

(async () => {
  const b = await chromium.launch();

  /* ---- with JavaScript, desktop ---- */
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await serve(ctx);
  const errs = [];
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(ORIGIN + '/index.html', { waitUntil: 'load' });
  await p.waitForTimeout(1200);

  console.log('\nthe section is there and the reader is asked which one they are');
  const solo = await snap(p);
  ok(solo !== null, 'the quiet losses section (#quiet) is on the home page');
  ok(solo.cards.length === 6, `all six cards are in the page`, solo.cards.length + ' found');
  /* The question is the visitor speaking, per CLAUDE.md: "I", never "your". */
  ok(solo.labels.length === 2 && solo.labels.every((l) => /\bI\b/.test(l)),
    'both choices are the visitor speaking: ' + solo.labels.join(' / '));

  console.log('\non my own: exactly one version of each loss is painted');
  ok(solo.cards.every((c) => c.solo && !c.team), 'every card shows the working-alone line and hides the other',
    solo.cards.filter((c) => !(c.solo && !c.team)).map((c) => c.head).join('; '));
  ok(solo.cards.every((c) => c.fix), 'and the fix under it');
  ok(solo.cards.every((c) => c.shown.length > 20), 'none of them is left with a heading and no problem');

  console.log('\nwith people: the same six, told the other way');
  await p.click('.qloss-pick label[for="ql-pick-team"]');
  await p.waitForTimeout(400);
  const team = await snap(p);
  ok(team.cards.every((c) => c.team && !c.solo), 'every card swaps to the with-staff line',
    team.cards.filter((c) => !(c.team && !c.solo)).map((c) => c.head).join('; '));
  ok(team.cards.every((c) => c.fix), 'the fix survives the swap, because it is the same fix');
  /* A selector that matches nothing leaves the two states identical and
     every other assertion above still passes. This is the one that catches
     that, and it compares the painted TEXT, not the class list. */
  const differ = solo.cards.filter((c, i) => c.shown !== team.cards[i].shown).length;
  ok(differ === 6, 'and all six actually read differently from the first version', differ + ' of 6 changed');
  ok(solo.cards.every((c, i) => c.fixText === team.cards[i].fixText), 'while every fix line is word for word the same');
  ok(errs.length === 0, 'no page errors', errs.join(' | '));
  await ctx.close();

  /* ---- with JavaScript off: the whole reason it is radios ---- */
  console.log('\nit still works with scripts off');
  const noJs = await b.newContext({ viewport: { width: 1280, height: 900 }, javaScriptEnabled: false });
  await serve(noJs);
  const p2 = await noJs.newPage();
  await p2.goto(ORIGIN + '/index.html', { waitUntil: 'load' });
  await p2.waitForTimeout(300);
  const off = await snap(p2);
  ok(off && off.cards.length === 6 && off.cards.every((c) => c.solo && !c.team && c.fix),
    'all six cards render and the swap still has a default with no JavaScript at all');
  await p2.click('.qloss-pick label[for="ql-pick-team"]');
  await p2.waitForTimeout(200);
  const off2 = await snap(p2);
  ok(off2.cards.every((c) => c.team && !c.solo), 'and the choice still switches them');
  await noJs.close();

  /* ---- mirrored, at phone width ---- */
  console.log('\nnothing hidden pushes the page sideways when it mirrors');
  const rtl = await b.newContext({ viewport: { width: 390, height: 844 } });
  await serve(rtl);
  const p3 = await rtl.newPage();
  await p3.goto(ORIGIN + '/index.html', { waitUntil: 'load' });
  await p3.evaluate(() => { document.documentElement.dir = 'rtl'; });
  await p3.waitForTimeout(600);
  const r = await snap(p3);
  ok(r.overflow <= 1, 'no sideways scroll at 390px in RTL', r.overflow + 'px');
  ok(r.cards.every((c) => c.solo && !c.team && c.fix), 'and the cards still read correctly mirrored');
  await rtl.close();

  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
