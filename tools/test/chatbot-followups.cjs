/* Regression test for following a conversation.

   Visitors ask "how much?", then "what about the cheaper one?", then
   "how does that work?". Those follow-ups carry almost no keywords, so
   this checks the assistant reads them against what it just answered.

   Run it (no server needed; serve.cjs fulfils requests from disk):
     node tools/test/chatbot-followups.cjs

   Each conversation is a list of [message, word the answer must contain].
   Every conversation starts from a fresh chat. */

const { chromium, devices } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

const CONVERSATIONS = [
  [
    ['how much?', '300'],
    ['what about the cheaper one?', 'Front Desk'],
  ],
  [
    ['do you do online booking?', 'book themselves'],
    ['how does that work?', 'opening hours'],
  ],
  [
    ['can you send newsletters', 'Newsletters'],
    ['tell me more', 'segmented'],
  ],
  [
    ['how do I get more reviews', 'Reviews'],
    ['explain', 'private'],
  ],
  [
    ['what do you actually do', 'inbox'],
    ['more', 'front door'],
  ],
  [
    ['do you do loyalty points', 'points'],
    ['how would that work', 'You decide'],
  ],
  [
    // the comparison must also work cold, with nothing before it
    ['which plan is cheapest', 'Front Desk'],
  ],
  [
    // a follow-up must not derail a genuinely new question
    ['do you do newsletters', 'Newsletters'],
    ['what does it cost', '300'],
  ],
];

(async () => {
  const b = await chromium.launch();
  let pass = 0, fail = 0;
  const errs = [];

  for (const convo of CONVERSATIONS) {
    const c = await b.newContext({ ...devices['iPhone 13'] });
    const { root } = await serve(c);
    const p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { try { localStorage.setItem('vx_promo', '1'); localStorage.setItem('vix-picker', '1'); } catch (e) {} });
    await p.goto(ORIGIN + '/index.html', { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(1000);
    await p.click('.vx-chat-btn');
    await p.waitForTimeout(350);

    console.log('');
    for (const [msg, want] of convo) {
      await p.fill('#vx-input', msg);
      await p.press('#vx-input', 'Enter');
      await p.waitForTimeout(900);
      const els = await p.$$('.vx-msg.vx-bot');
      const text = (await els[els.length - 1].innerText()).replace(/\n/g, ' ');
      const ok = text.toLowerCase().includes(want.toLowerCase());
      ok ? pass++ : fail++;
      console.log((ok ? '  PASS ' : '  FAIL ') + '"' + msg + '"');
      if (!ok) console.log('        wanted "' + want + '", got: ' + text.slice(0, 110));
    }
    await c.close();
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  console.log('errors: ' + JSON.stringify(errs));
  process.exit(fail ? 1 : 0);
})();
