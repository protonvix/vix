/* Records the website tour footage against the CURRENT site.

   The tour used to be a recording of a version of the site that no longer
   exists: the old nav, the old sections, real estate throughout. Footage goes
   stale every time the site changes, so this re-records it from dist/ rather
   than anyone editing a video by hand.

   The camera is built to the voice, not the other way round: media/tour/vo/
   timings.json says how long each line runs, and each shot is held for
   exactly that long, so the picture and the words cannot drift apart.

   Run (after media/tour/speak.py):
       node media/tour/record.cjs
   Output: media/tour/raw/<something>.webm, which build.sh muxes.

   Chromium is pointed at the container's HTTPS proxy so the real fonts and
   icons load; without that the recording comes out in fallback fonts with
   every icon missing. */
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('../../tools/test/serve.cjs');
const fs = require('fs'), path = require('path');

const HERE = __dirname;
const TIMINGS = JSON.parse(fs.readFileSync(path.join(HERE, 'vo', 'timings.json'), 'utf8'));
const RAW = path.join(HERE, 'raw');
const W = 1280, H = 720;
const PROXY = process.env.HTTPS_PROXY || process.env.https_proxy || '';

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.rmSync(RAW, { recursive: true, force: true });
  fs.mkdirSync(RAW, { recursive: true });

  const browser = await chromium.launch({
    args: ['--force-device-scale-factor=1', '--hide-scrollbars'],
    proxy: PROXY ? { server: PROXY } : undefined,
    ignoreHTTPSErrors: true
  });
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
    recordVideo: { dir: RAW, size: { width: W, height: H } }
  });
  await serve(ctx);
  // The tour is a tour, not a demo of its own pop-ups.
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('vx_promo', '1');
      localStorage.setItem('vix-picker', '1');
    } catch (e) {}
    /* The floating furniture is injected by JS after load, so it cannot be
       hidden by a selector up front - a stylesheet is what reaches it. A tour
       that films its own "Website tour" button is filming the wrong thing.
       The nav stays: it is part of what is being shown. */
    document.addEventListener('DOMContentLoaded', function () {
      var st = document.createElement('style');
      st.textContent = '.fb-tab,.tour-fab,.vx-fabs,.vxb-pill{display:none!important}';
      document.head.appendChild(st);
    });
  });

  const page = await ctx.newPage();
  /* The recording starts when the page is created, so this is frame zero.
     Every line's offset is MEASURED from here rather than recomputed from
     timings.json: the camera waits for smooth scrolls to land, so the
     picture's clock and the voice's clock are not the same clock, and
     reconstructing the camera's arithmetic in the mux script is exactly how
     audio and picture drift apart. shots.json is what build.sh trusts. */
  const T0 = Date.now();
  const shots = [];
  const mark = id => shots.push({ id: id, at: (Date.now() - T0) / 1000 });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));

  const hold = async id => {
    const t = TIMINGS.find(x => x.id === id);
    mark(id);
    await sleep(Math.round(t.dur * 1000) + 650);
  };
  const go = async sel => {
    await page.evaluate(s => {
      const el = s === 'top' ? null : document.querySelector(s);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    }, sel);
    await sleep(1100); // let the smooth scroll land before the line starts
  };

  // 1. title card
  await page.goto('file://' + path.join(HERE, 'title.html'), { waitUntil: 'load' });
  await sleep(1400);
  await hold('intro');

  // 2. the site itself
  await page.goto(ORIGIN + '/index.html', { waitUntil: 'load' });
  await sleep(2200); // fonts, icons, hero

  for (const t of TIMINGS) {
    if (t.id === 'intro') continue;
    if (t.id === 'hero') { await page.evaluate(() => window.scrollTo(0, 0)); await sleep(500); }
    else await go(t.at);

    // the street analogy earns a moment of its own: show the gap, then the fix
    if (t.id === 'street') {
      mark(t.id);
      await sleep(Math.round(t.dur * 1000 * 0.55));
      await page.click('.fnl-tab[data-fnl="seal"]').catch(() => {});
      await sleep(Math.round(t.dur * 1000 * 0.45) + 650);
      continue;
    }
    /* The calculator is worth seeing used, not just seen. Its fields carry
       name attributes, not ids — the earlier guesses (#lk-leads, #lk-value)
       matched nothing and the shot would have been of an untouched form. */
    if (t.id === 'leak') {
      mark(t.id);
      const ms = Math.round(t.dur * 1000) + 650;
      const typed = [];
      for (const [sel, val] of [
        ['#leak-form input[name=leads]', '140'],
        ['#leak-form input[name=commission]', '650'],
        ['#leak-form input[name=rate]', '1.2']
      ]) {
        const ok = await page.fill(sel, val).then(() => true).catch(() => false);
        typed.push(sel.replace(/.*name=|\]/g, '') + (ok ? ' ok' : ' MISSED'));
        await sleep(520);
      }
      await page.selectOption('#leak-form select[name=speed]', '0.4').catch(() => {});
      await sleep(520);
      await page.selectOption('#leak-form select[name=past]', '0.2').catch(() => {});
      console.log('  leak fields: ' + typed.join(', '));
      await sleep(Math.max(900, ms - 2600));
      continue;
    }
    await hold(t.id);
  }

  // 3. back to the top for the sign-off
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await sleep(1600);

  fs.writeFileSync(path.join(HERE, 'vo', 'shots.json'),
                   JSON.stringify(shots, null, 1));

  await ctx.close();   // flushes the video file
  await browser.close();

  const out = fs.readdirSync(RAW).filter(f => f.endsWith('.webm'));
  console.log('recorded: ' + out.join(', '));
  console.log('page errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  shots.forEach(s2 => console.log('  ' + s2.id.padEnd(10) + s2.at.toFixed(2) + 's'));
})();
