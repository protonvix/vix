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

const MEASURE = () => {
  const parse = c => {
    const m = (c || '').match(/[\d.]+/g);
    if (!m) return null;
    return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 };
  };
  const over = (fg, bg) => ({            // composite fg (with alpha) onto bg
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1,
  });
  const lum = c => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  /* The painted background behind an element: the first ancestor with a
     non-transparent background-color, with any translucent layers above it
     composited back down in order. */
  const backdrop = el => {
    const stack = [];
    for (let n = el; n; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (!c || c.a === 0) continue;
      stack.push(c);
      if (c.a === 1) break;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base);
    return base;
  };

  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const text = [...el.childNodes]
      .filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim();
    if (!text) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (parseFloat(cs.opacity) < 0.1) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    /* Text revealed on scroll starts at opacity 0; that is motion, not a
       contrast fault, so it is settled before this runs and skipped if the
       element is still mid-reveal. */
    if (el.closest('.rv:not(.in)')) continue;
    /* The tagline lights its words one at a time as they cross a line on
       scroll; a word that has not been reached yet is deliberately muted,
       the same category as a section that has not revealed. The words that
       HAVE activated are measured normally, so a broken reveal still
       fails here. */
    // (word reveals are activated before measuring - see ACTIVATE below)

    const fgRaw = parse(cs.color);
    if (!fgRaw) continue;
    const bg = backdrop(el);
    const fg = fgRaw.a < 1 ? over(fgRaw, bg) : fgRaw;
    const r = ratio(fg, bg);

    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    if (r < need) {
      out.push({
        text: text.slice(0, 44), ratio: +r.toFixed(2), need,
        size: Math.round(size), color: cs.color,
        bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
        where: el.tagName.toLowerCase() +
               (typeof el.className === 'string' && el.className.trim()
                 ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''),
      });
    }
  }
  return out;
};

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
