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
];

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

  let pass = 0, fail = 0;
  for (const [q, want] of CASES) {
    await p.fill('#vx-input', q);
    await p.press('#vx-input', 'Enter');
    await p.waitForTimeout(950);
    const els = await p.$$('.vx-msg.vx-bot');
    const text = (await els[els.length - 1].innerText()).replace(/\n/g, ' ');
    const isFallback = /better answered by Promise himself/.test(text);
    const ok = want === '' ? isFallback : (!isFallback && text.toLowerCase().includes(want.toLowerCase()));
    ok ? pass++ : fail++;
    console.log((ok ? 'PASS ' : 'FAIL ') + q.padEnd(46) + '| ' + (isFallback ? '[offers a call]' : text.slice(0, 58)));
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  console.log('errors: ' + JSON.stringify(errs));
  await b.close();
})();
