/* Harvest the strings that only exist once the page is running.
 *
 * extract.py reads the BUILT html, which is already one step closer to the
 * truth than the Python source. It is still not the whole truth: the
 * booking page's timezone list, its "Calendar unavailable" state and its
 * "UTC (yours)" label are written by book.js at runtime, so they are in no
 * html file anywhere. They were 24% of that page's text, which held it
 * under the 80% coverage gate - the booking page, the one page on the site
 * that exists to take money, was the one page that would not translate.
 *
 * This loads each page in a browser and reads it the way i18n.js does:
 * text nodes outside .split, plus the pre-split source of every headline,
 * plus the translatable attributes. Whatever the translator will be handed
 * at runtime is what gets collected, because it is the same walk.
 *
 * New strings are APPENDED to strings.json and nothing is reordered, so
 * dictionaries already written stay valid and the indices used to merge
 * them keep pointing at the same strings.
 *
 *   node tools/i18n/extract_live.cjs
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('../test/serve.cjs');

const ROOT = path.join(__dirname, '..', '..');
const DIST = path.join(ROOT, 'dist');
const SRC = path.join(ROOT, 'i18n', 'strings.json');
const LEGAL = new Set(['privacy', 'security', 'refund', 'delivery', 'payment']);
const GUIDES = new Set(JSON.parse(
  fs.readFileSync(path.join(__dirname, 'guides.json'), 'utf8')));

(async () => {
  const have = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  const seen = new Set(have);
  const pages = fs.readdirSync(DIST).filter(f => f.endsWith('.html'))
    .filter(f => !GUIDES.has(f.slice(0, -5)) && !LEGAL.has(f.slice(0, -5)))
    .sort();

  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  // No dictionaries: the page must stay English while it is being read.
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
  });
  await serve(ctx);
  const p = await ctx.newPage();

  const found = [];
  for (const f of pages) {
    await p.goto(ORIGIN + '/' + f, { waitUntil: 'load' });
    await p.waitForTimeout(400);
    const strings = await p.evaluate(() => {
      const out = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          const el = n.parentElement;
          if (!el) return NodeFilter.FILTER_REJECT;
          if (el.closest('script,style,code,pre,textarea,noscript,[translate=no],.vx-no-translate,.split'))
            return NodeFilter.FILTER_REJECT;
          return n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
      });
      for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n.nodeValue.trim());
      const S = window.__vxSplit;
      if (S) S.sources().forEach(t => out.push(t));
      ['placeholder', 'aria-label', 'title', 'alt'].forEach(a => {
        document.querySelectorAll('[' + a + ']').forEach(el => {
          const v = (el.getAttribute(a) || '').trim();
          if (v) out.push(v);
        });
      });
      return out.filter(t => t.length > 1 && /[A-Za-z]{2}/.test(t));
    });
    let n = 0;
    for (const t of strings) if (!seen.has(t)) { seen.add(t); found.push(t); n++; }
    if (n) console.log(`  ${f}: +${n}`);
  }

  await browser.close();

  // The supplier's name must never reach a public dictionary. The legal
  // pages are excluded above, but a runtime string is a new door and this
  // is the only place to shut it before the words are paid for.
  const bad = found.filter(t => /gohighlevel|high ?level/i.test(t));
  if (bad.length) {
    console.error('REFUSED: supplier named in ' + bad.length + ' runtime string(s)');
    bad.forEach(t => console.error('  ' + JSON.stringify(t)));
    process.exit(1);
  }

  if (!found.length) { console.log('nothing new'); return; }
  fs.writeFileSync(SRC, JSON.stringify(have.concat(found), null, 1) + '\n');
  const words = found.reduce((a, t) => a + t.split(/\s+/).length, 0);
  console.log(`\n+${found.length} runtime string(s), ${words} words`);
  console.log(`strings.json: ${have.length} -> ${have.length + found.length}`);
})();
