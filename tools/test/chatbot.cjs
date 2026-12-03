/* Regression test for the website chatbot's built-in answers.
   These are what visitors get whenever the AI is off or busy, so they matter.

   Run it (no server needed; serve.cjs fulfils requests from disk):
     node tools/test/chatbot.cjs

   Each case is a question and a word that must appear in a correct answer.
   An empty expectation means the question is out of scope and the assistant
   should admit it and offer a call rather than guess. Add a case whenever a
   real visitor asks something it gets wrong. */
const { chromium, devices } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

// question -> a word that MUST appear in a correct answer ('' = must hit the fallback)
const CASES = [
  ['What do you actually do?',                      'inbox'],
  ['how much',                                      '300'],
  ['Whats the pricing like',                        '300'],
  ['Can my customers book themselves in?',          'book themselves'],
  ['do you take bookings online',                   'book themselves'],
  ['I need an appointment system',                  'book themselves'],
  ['People book then never turn up',                'Reminders'],
  ['how do remindrs work',                          'Reminders'],
  ['Do you do loyalty points?',                     'points'],
  ['can customers earn rewards',                    'points'],
  ['Can you send newsletters',                      'Newsletters'],
  ['do you run campains',                           'Newsletters'],
  ['How do I get more Google reviews?',             'Reviews'],
  ['I keep missing calls when I am on a job',       'one place'],
  ['nobody answers the phone after 5pm',            'one place'],
  ['Do you only work with estate agents?',          'Any business'],
  ['I run a small barber shop, would this work?',   'Any business'],
  ['does it integrate with xero',                   'Zapier'],
  ['will it work with my accountant software',      'Zapier'],
  ['Do I own the account?',                         'own'],
  ['how long does setup take',                      'days'],
  ['can I pay monthly',                             '300'],
  ['I want to speak to a human',                    '15 minute call'],
  ['who is promise',                                ''],
  ['what is the weather in lagos',                  ''],
  ['can you build me a mobile app for ios',         ''],

  /* The three pillars. Added when the site was repositioned around marketing,
     websites and the customer system; before that the bot had no answer at all
     for the first of the three and sent every marketing question to a call. */
  ['do you do marketing',                           'three things'],
  ['can you get me more customers',                 'three things'],
  ['do you do seo',                                 'searches'],
  ['do you run ads',                                'numbers justify'],
  ['can you do tiktok for me',                      'Short video'],
  ['do you build websites',                         'rebuilds'],
  ['can you rebuild my website',                    'rebuilds'],

  /* The four things Promise asked for that the site had never mentioned. */
  ['do you send emails to people who visit my site', 'fill in nothing'],
  ['what about people who leave without buying',     'fill in nothing'],
  ['do you do coupons',                              'first visit'],
  ['what about discount vouchers',                   'first visit'],
  ['do you track what customers buy',                'how often'],
  ['do you share what makes my business better',     'never find out'],

  /* The supplier's name must never appear in an answer, however it is asked.
     Checked by the leak test below, not by a keyword: these only assert that
     the question gets a real answer rather than a shrug. */
  ['do you use gohighlevel',                        'not tied to one platform'],
  ['what platform do you build on',                 'not tied to one platform'],
  ['what software is it built on',                  'not tied to one platform'],
];

/* No answer may ever name the supplier. */
const FORBIDDEN = /gohighlevel|highlevel|\bghl\b/i;

(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ ...devices['iPhone 13'] });
  const { root } = await serve(c);
  console.log('serving ' + root.replace(process.cwd(), '.') + ' (no HTTP server)\n');
  const p = await c.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { try { localStorage.setItem('vx_promo', '1'); localStorage.setItem('vix-picker', '1'); } catch (e) {} });
  await p.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1100);
  await p.click('.vx-chat-btn');
  await p.waitForTimeout(400);

  let pass = 0, fail = 0; const leaks = [];
  for (const [q, want] of CASES) {
    await p.fill('#vx-input', q);
    await p.press('#vx-input', 'Enter');
    await p.waitForTimeout(950);
    const els = await p.$$('.vx-msg.vx-bot');
    const text = (await els[els.length - 1].innerText()).replace(/\n/g, ' ');
    const isFallback = /better answered by Promise himself/.test(text);
    const leaked = FORBIDDEN.test(text);
    if (leaked) leaks.push(q + ' -> ' + text.slice(0, 80));
    const ok = !leaked && (want === '' ? isFallback : (!isFallback && text.toLowerCase().includes(want.toLowerCase())));
    ok ? pass++ : fail++;
    console.log((ok ? 'PASS ' : 'FAIL ') + q.padEnd(46) + '| ' + (isFallback ? '[offers a call]' : text.slice(0, 58)));
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  console.log(leaks.length ? 'SUPPLIER NAME LEAKED in ' + leaks.length + ' answer(s):\n  ' + leaks.join('\n  ')
                           : 'supplier name: never named in any answer');
  console.log('errors: ' + JSON.stringify(errs));
  await b.close();
})();
