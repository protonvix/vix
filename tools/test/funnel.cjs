/* Regression test for the street analogy on the home page (#funnel).

   Run it (no server needed; serve.cjs fulfils requests from disk):
     node tools/test/funnel.cjs

   It checks the things that broke while it was being built:

   1. All five stage cards are visible. An earlier version marked a completed
      stage with a bare "done" class, which collided with the site-wide
      .done{display:none} form-success utility and silently hid three of the
      five cards in "with one" mode. Nothing in the build or the HTML showed
      it; only measuring the rendered page did.
   2. The customer dot moves, and stays inside the track. It is positioned
      from measured card positions, so a layout change can throw it off the
      block entirely.
   3. The two modes show their own copy and hide the other's.
   4. In "with one" nobody is ever marked lost, and the customer reaches the
      end. That is the whole claim the section makes; if it stops being true
      on screen the section argues against itself.
*/
const { chromium, devices } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

function read(p) {
  return p.evaluate(() => {
    const f = document.getElementById('funnel');
    if (!f) return null;
    const d = f.querySelector('.fnl-dot');
    const tr = f.querySelector('.fnl-track').getBoundingClientRect();
    const r = d.getBoundingClientRect();
    const cards = [...f.querySelectorAll('.fnl-st')];
    return {
      mode: f.getAttribute('data-mode'),
      cards: cards.length,
      shown: cards.filter(c => {
        const s = getComputedStyle(c), b = c.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && b.width > 20 && b.height > 20;
      }).length,
      at: cards.findIndex(c => c.classList.contains('fnl-at')),
      lost: cards.findIndex(c => c.classList.contains('fnl-gap')),
      won: d.classList.contains('fnl-won'),
      x: Math.round(r.left - tr.left), y: Math.round(r.top - tr.top),
      inTrack: r.left >= tr.left - 40 && r.right <= tr.right + 40 &&
               r.top >= tr.top - 40 && r.bottom <= tr.bottom + 80,
      leak: getComputedStyle(f.querySelector('.fnl-leak')).display !== 'none',
      seal: getComputedStyle(f.querySelector('.fnl-seal')).display !== 'none'
    };
  });
}

(async () => {
  const b = await chromium.launch();
  let pass = 0, fail = 0;
  const ok = (name, good, detail) => {
    good ? pass++ : fail++;
    console.log((good ? '  PASS ' : '  FAIL ') + name.padEnd(44) + (detail || ''));
  };

  for (const dev of ['desktop', 'phone']) {
    console.log('\n' + dev);
    const c = await b.newContext(dev === 'phone' ? { ...devices['iPhone 13'] }
                                                 : { viewport: { width: 1280, height: 900 } });
    await serve(c);
    const p = await c.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => {
      try { localStorage.setItem('vx_promo', '1'); localStorage.setItem('vix-picker', '1'); } catch (e) {}
    });
    await p.goto(ORIGIN + '/index.html', { waitUntil: 'load' });
    await p.evaluate(() => document.getElementById('funnel').scrollIntoView({ block: 'center' }));
    await p.waitForTimeout(1200);

    let s = await read(p);
    if (!s) { ok('the block is on the page', false, '** #funnel missing **'); continue; }

    ok('five stages, all of them visible', s.cards === 5 && s.shown === 5,
       s.shown + ' of ' + s.cards + ' visible');
    ok('gap copy shown, fix copy hidden', s.leak && !s.seal, 'leak=' + s.leak + ' seal=' + s.seal);

    const pos = new Set(); let escaped = false; const visited = new Set();
    for (let i = 0; i < 14; i++) {
      s = await read(p);
      pos.add(s.x + ',' + s.y);
      if (s.at >= 0) visited.add(s.at);
      if (!s.inTrack) escaped = true;
      await p.waitForTimeout(550);
    }
    ok('the customer moves', pos.size > 2, pos.size + ' distinct positions');
    ok('the customer stays in the block', !escaped);
    ok('more than one stage is reached', visited.size > 1, 'stages ' + [...visited].sort().join(','));

    await p.click('.fnl-tab[data-fnl="seal"]');
    await p.waitForTimeout(800);
    s = await read(p);
    ok('tab switches the mode', s.mode === 'seal', s.mode);
    ok('five stages still visible in "with one"', s.shown === 5, s.shown + ' of 5');
    ok('fix copy shown, gap copy hidden', s.seal && !s.leak, 'leak=' + s.leak + ' seal=' + s.seal);

    let won = false, lost = false;
    for (let i = 0; i < 14; i++) {
      s = await read(p);
      if (s.won) won = true;
      if (s.lost >= 0) lost = true;
      if (!s.inTrack) escaped = true;
      await p.waitForTimeout(550);
    }
    ok('the customer reaches the end', won);
    ok('nobody is lost in "with one"', !lost);
    ok('no page errors', errs.length === 0, errs.join(' | '));
    await c.close();
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await b.close();
  process.exit(fail ? 1 : 0);
})();
