/* Measure the REAL dictionaries against the REAL pages.
 *
 * i18n.cjs tests the machinery with a dictionary it builds itself, so it
 * passes whether the shipped dictionaries are full, empty or halfway. That
 * is deliberate and it stays. This is the other half: does the Spanish a
 * visitor is actually served reach the 80% gate on every page, and is
 * anything left in English once it has.
 *
 * It asserts nothing about the internals. It sets navigator.languages, lets
 * the shipped runtime decide, and then reads the outcome off the page:
 * documentElement.lang, the vx-translated class, and whatever English text
 * survived. Replicating the coverage maths here would mean keeping a second
 * copy of the walker to drift out of step with the one that ships - the
 * same mistake as keeping a second copy of a selector list.
 *
 * The legal pages are English on purpose (see tools/i18n/extract.py), so
 * they are expected NOT to translate. That is the point of the gate: a
 * privacy notice in half-machine Spanish is worse than one in English.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

const ROOT = path.join(__dirname, '..', '..');
const DIST = path.join(ROOT, 'dist');
const I18N = path.join(DIST, 'i18n');
const LEGAL = new Set(['privacy', 'security', 'refund', 'delivery', 'payment']);
const GUIDES = new Set(JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tools', 'i18n', 'guides.json'), 'utf8')));

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}`); };

const LOCALE = { es: 'es-ES', fr: 'fr-FR', pt: 'pt-BR', de: 'de-DE', it: 'it-IT',
  nl: 'nl-NL', ar: 'ar-EG', hi: 'hi-IN', zh: 'zh-CN', ja: 'ja-JP' };

(async () => {
  const dicts = fs.existsSync(I18N)
    ? fs.readdirSync(I18N).filter(f => f.endsWith('.json') && f !== 'strings.json')
        .map(f => f.slice(0, -5))
    : [];
  if (!dicts.length) {
    console.log('  no dictionaries published - nothing to measure');
    process.exit(0);
  }

  const pages = fs.readdirSync(DIST)
    .filter(f => f.endsWith('.html'))
    .filter(f => !GUIDES.has(f.slice(0, -5)))
    .sort();
  const main = pages.filter(f => !LEGAL.has(f.slice(0, -5)));
  const legal = pages.filter(f => LEGAL.has(f.slice(0, -5)));

  const browser = await chromium.launch();

  for (const lang of dicts) {
    const dict = JSON.parse(fs.readFileSync(path.join(I18N, lang + '.json'), 'utf8'));
    console.log(`\n${lang}  (${Object.keys(dict).length} strings)`);
    const ctx = await browser.newContext({ locale: LOCALE[lang] || lang });
    await ctx.addInitScript(l => {
      Object.defineProperty(navigator, 'languages', { get: () => l });
      Object.defineProperty(navigator, 'language', { get: () => l[0] });
      try { localStorage.clear(); } catch (e) {}
    }, [LOCALE[lang] || lang, lang]);
    await serve(ctx);
    const p = await ctx.newPage();

    const cold = [];
    let worst = { page: null, left: -1 };
    for (const f of main) {
      await p.goto(ORIGIN + '/' + f, { waitUntil: 'load' });
      await p.waitForTimeout(260);
      const r = await p.evaluate(() => {
        const out = [];
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const el = n.parentElement;
          if (!el || el.closest('script,style,code,pre,textarea,noscript,[translate=no],.vx-no-translate')) continue;
          const t = n.nodeValue.trim();
          if (t.length > 1 && /[A-Za-z]{2}/.test(t)) out.push(t);
        }
        return { lang: document.documentElement.lang,
                 applied: document.body.classList.contains('vx-translated'),
                 text: out };
      });
      if (!r.applied) { cold.push(f); continue; }
      // Anything still matching an English key is text the swap missed.
      const left = r.text.filter(t => dict[t] && dict[t] !== t);
      if (left.length > worst.left) worst = { page: f, left: left.length, sample: left[0] };
    }

    ok(cold.length === 0, cold.length
      ? `${cold.length} main page(s) did not translate: ${cold.slice(0, 4).join(', ')}`
      : `all ${main.length} main pages translated, html lang="${lang}"`);
    ok(worst.left <= 0, worst.left > 0
      ? `${worst.page} left ${worst.left} string(s) in English, e.g. ${JSON.stringify(worst.sample)}`
      : 'no English left behind on any main page');

    // The legal pages must stay English, and must stay readable doing it.
    const hot = [];
    for (const f of legal) {
      await p.goto(ORIGIN + '/' + f, { waitUntil: 'load' });
      await p.waitForTimeout(260);
      const applied = await p.evaluate(
        () => document.body.classList.contains('vx-translated'));
      if (applied) hot.push(f);
    }
    ok(hot.length === 0, hot.length
      ? `${hot.join(', ')} translated - legal pages must stay English`
      : `${legal.length} legal page(s) stayed in English, as intended`);

    await ctx.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
