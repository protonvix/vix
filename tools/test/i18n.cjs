/* Automatic translation, measured on the rendered page.
 *
 *   node tools/test/i18n.cjs
 *
 * The dictionaries are DATA and will change; this tests the machinery, so it
 * builds its own dictionary from the page it is looking at. That way the test
 * is honest whether the real dictionaries are complete, empty, or halfway.
 *
 * The failures worth catching here are all silent ones:
 *
 *   1. Detection reading the wrong signal. Country is the wrong signal and is
 *      wrong in both directions - a Spanish speaker in Texas, an English
 *      speaker in Lagos. It must read the device.
 *   2. An English speaker being translated anyway. en-GB, en-AU and en-NG
 *      must all stay in English, and so must anyone who has chosen English.
 *   3. A half-translated page. A thin dictionary must leave the page in
 *      English rather than produce a mongrel of two languages, which looks
 *      far worse than not translating at all.
 *   4. A failed dictionary blanking or breaking the page. 404, malformed
 *      JSON, a network error: the page must be exactly as it was.
 *   5. Arabic text in a left-to-right layout. Translating without mirroring
 *      reads as broken rather than as translated.
 *   6. The choice not sticking, or not being reversible back to English.
 */
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}`); };

/* A dictionary built from the page itself, so coverage is whatever we say. */
const DICT = (strings, cover, wrap) => {
  const d = {}, take = Math.floor(strings.length * cover);
  strings.slice(0, take).forEach(s => { d[s] = wrap(s); });
  return d;
};

async function page(browser, { locale, languages, dict, saved, bad }) {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: locale || 'en-US'
  });
  await serve(ctx);
  await ctx.addInitScript(([langs, pick]) => {
    try { localStorage.setItem('vix-picker', '1'); } catch (e) {}
    try { sessionStorage.removeItem('vix-lang-ok'); } catch (e) {}
    if (pick) { try { localStorage.setItem('vix-lang', pick); } catch (e) {} }
    if (langs) Object.defineProperty(navigator, 'languages', { get: () => langs });
  }, [languages || null, saved || null]);

  // Serve whatever dictionary this case wants, for every language code.
  await ctx.route('**/i18n/*.json', route => {
    if (bad === 'missing') return route.fulfill({ status: 404, body: 'nope' });
    if (bad === 'broken') return route.fulfill({ status: 200, contentType: 'application/json', body: '{ not json' });
    if (bad === 'dead') return route.abort();
    const code = route.request().url().match(/\/i18n\/([a-z-]+)\.json/)[1];
    route.fulfill({ status: 200, contentType: 'application/json',
                    body: JSON.stringify(dict ? dict(code) : {}) });
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(ORIGIN + '/', { waitUntil: 'load' });
  await p.waitForTimeout(1200);
  return { ctx, p, errs };
}

const probe = p => p.evaluate(() => ({
  lang: document.documentElement.getAttribute('lang'),
  dir: document.documentElement.getAttribute('dir'),
  h1: (document.querySelector('h1') || {}).textContent || '',
  nav: [...document.querySelectorAll('.nav-links a')].map(a => a.textContent.trim()),
  switcher: !!document.querySelector('.vx-lang select'),
  options: [...document.querySelectorAll('.vx-lang option')].map(o => o.value),
  bodyText: document.body.innerText.slice(0, 4000)
}));

(async () => {
  const browser = await chromium.launch();

  // The real English strings on the page, to build dictionaries from.
  let STRINGS;
  {
    const { ctx, p } = await page(browser, {});
    STRINGS = await p.evaluate(() => {
      const out = new Set(), skip = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1, NOSCRIPT: 1 };
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n; while ((n = w.nextNode())) {
        if (skip[n.parentNode.nodeName]) continue;
        const t = n.nodeValue.trim();
        if (t.length > 1 && /[A-Za-z]{2}/.test(t)) out.add(t);
      }
      return [...out];
    });
    await ctx.close();
  }
  console.log(`\n${STRINGS.length} translatable string(s) on the home page`);

  const FULL = () => DICT(STRINGS, 1, s => '«ES» ' + s);

  // 1 + 2: who gets translated and who does not
  console.log('\ndetection');
  for (const [label, languages, want] of [
    ['a Spanish phone in the US',  ['es-US', 'es'],       'es'],
    ['a French phone',             ['fr-FR', 'fr'],       'es'],   // dict serves all codes
    ['an English phone in the UK', ['en-GB', 'en'],       'en'],
    ['an English phone in Nigeria',['en-NG', 'en'],       'en'],
    ['Australian English',         ['en-AU'],             'en'],
    ['bilingual, English first',   ['en-US', 'es-MX'],    'en'],
    ['bilingual, Spanish first',   ['es-MX', 'en-US'],    'es'],
    ['a language we do not carry', ['sw-KE'],             'en'],
  ]) {
    const { ctx, p, errs } = await page(browser, { languages, dict: FULL });
    const r = await probe(p);
    const translated = r.h1.includes('«ES»');
    ok(want === 'en' ? !translated : translated,
       `${label} -> ${translated ? 'translated' : 'English'} (wanted ${want === 'en' ? 'English' : 'translated'})`);
    if (errs.length) ok(false, `  page errors: ${errs[0]}`);
    await ctx.close();
  }

  // 3: a thin dictionary must not produce a mongrel page
  console.log('\na thin dictionary is refused, not half-applied');
  for (const [cover, shouldApply] of [[0.95, true], [0.85, true], [0.5, false], [0.1, false]]) {
    const { ctx, p } = await page(browser, {
      languages: ['es-ES'], dict: () => DICT(STRINGS, cover, s => '«ES» ' + s)
    });
    const r = await probe(p);
    const applied = r.bodyText.includes('«ES»');
    ok(applied === shouldApply,
       `${Math.round(cover * 100)}% coverage -> ${applied ? 'translated' : 'left in English'}`);
    if (!shouldApply && applied) {
      const mixed = r.bodyText.split('\n').filter(l => l.trim() && !l.includes('«ES»')).length;
      console.log(`        ${mixed} untranslated line(s) would have shown`);
    }
    await ctx.close();
  }

  // 4: a dictionary that does not arrive must change nothing
  console.log('\na dictionary that fails leaves the page alone');
  {
    const { ctx, p } = await page(browser, {});
    const english = await probe(p);
    await ctx.close();
    for (const bad of ['missing', 'broken', 'dead']) {
      const { ctx, p, errs } = await page(browser, { languages: ['es-ES'], bad });
      const r = await probe(p);
      ok(r.h1 === english.h1 && r.lang === 'en' && !r.dir,
         `${bad}: page unchanged and still English`);
      ok(r.bodyText.length > 500, `${bad}: page is not blank (${r.bodyText.length} chars)`);
      ok(errs.length === 0, `${bad}: no page errors${errs.length ? ' — ' + errs[0] : ''}`);
      await ctx.close();
    }
  }

  // 5: Arabic mirrors the document
  console.log('\nright to left');
  {
    const { ctx, p } = await page(browser, {
      languages: ['ar-EG'], dict: () => DICT(STRINGS, 1, s => 'عربي ' + s)
    });
    const r = await probe(p);
    ok(r.lang === 'ar', `lang attribute is ar (got ${r.lang})`);
    ok(r.dir === 'rtl', `document direction is rtl (got ${r.dir || 'none'})`);
    const flows = await p.evaluate(() =>
      getComputedStyle(document.querySelector('.nav-links') || document.body).direction);
    ok(flows === 'rtl', `the nav actually flows right to left (${flows})`);
    await ctx.close();
  }

  // 6: the switcher, and getting back to English
  console.log('\nthe switcher');
  {
    const { ctx, p } = await page(browser, { languages: ['es-ES'], dict: FULL });
    const r = await probe(p);
    ok(r.switcher, 'is on the page');
    ok(r.options.includes('en'), 'always offers English back');
    ok(r.options.length > 1, `offers ${r.options.length} language(s)`);
    await p.selectOption('.vx-lang select', 'en');
    await p.waitForTimeout(1200);
    const back = await probe(p);
    ok(!back.h1.includes('«ES»'), 'choosing English returns the page to English');
    ok(back.lang === 'en' && !back.dir, 'and resets lang and direction');
    const stored = await p.evaluate(() => localStorage.getItem('vix-lang'));
    ok(stored === 'en', `the choice is remembered (${stored})`);
    await ctx.close();
  }

  // the choice outranks the device, in both directions
  console.log('\na saved choice outranks the device');
  {
    const a = await page(browser, { languages: ['en-US'], saved: 'es', dict: FULL });
    const ra = await probe(a.p);
    ok(ra.h1.includes('«ES»'), 'an English device that chose Spanish gets Spanish');
    await a.ctx.close();
    const b = await page(browser, { languages: ['es-ES'], saved: 'en', dict: FULL });
    const rb = await probe(b.p);
    ok(!rb.h1.includes('«ES»'), 'a Spanish device that chose English stays English');
    await b.ctx.close();
  }

  // Before any dictionary exists - which is how this ships - the page must
  // be untouched and carry no dead control.
  console.log('\nwith no dictionaries at all');
  {
    const { ctx, p, errs } = await page(browser, { bad: 'missing' });
    const r = await probe(p);
    ok(!r.switcher, 'no switcher is rendered');
    ok(r.lang === 'en' && !r.dir, 'page stays English, left to right');
    ok(errs.length === 0, `no page errors${errs.length ? ' — ' + errs[0] : ''}`);
    await ctx.close();
    const es = await page(browser, { languages: ['es-ES'], bad: 'missing' });
    const re = await probe(es.p);
    ok(!re.switcher && re.lang === 'en',
       'and a Spanish visitor simply gets the English page, with no dead control');
    await es.ctx.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
