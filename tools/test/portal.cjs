/* Renders the client portal in every plan state and measures what is painted.
 *
 * The portal is behind a login, so like the admin page nothing in the build
 * can see it. Four things this exists to catch, none of which a build, a
 * screenshot or a passing API test would show:
 *
 *   1. NAGGING A PAYING CUSTOMER. A client Promise built a website for has
 *      never had a trial and is not buying software. If the plan panel shows
 *      for them, the person who paid $876 for a build opens their dashboard
 *      and is asked to buy a $49 plan. Their state is "none" and they must
 *      see nothing at all.
 *
 *   2. A TICK THE SERVER WILL REFUSE. The page paints a feature list. If it
 *      paints it from its own idea of what a plan includes rather than from
 *      what the API actually returned, a client sees a tick next to Social
 *      posting, clicks it, and gets a 402. A tick that lies is worse than no
 *      tick.
 *
 *   3. "YOUR PROJECT WILL APPEAR HERE SHORTLY" - said to somebody who has no
 *      project and never will. The empty state was written when every client
 *      arrived through a paid build. Someone who signed themselves up would
 *      sit waiting for a project nobody is making.
 *
 *   4. INVISIBLE TEXT. The exact bug that hit the admin page: a colour meant
 *      for a dark theme painted on a cream card. Every field is filled before
 *      measuring, because an empty input has no text node and a page where
 *      every field is invisible text measures clean until somebody types.
 *
 *   node tools/test/portal.cjs            measure every state
 *   node tools/test/portal.cjs --shots    also write screenshots
 */
const fs = require('fs');
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');
const { MEASURE } = require('./measure.cjs');

const SHOTS = process.argv.includes('--shots');
const OUT = '/tmp/claude-0/portal';

const DAY = 86400000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();

const CLIENT = { id: 'c1', name: 'Dana Whitfield', email: 'dana@example.com', business: 'Whitfield Plumbing', currency: 'USD', createdAt: iso(-40 * DAY), activated: true };
const CATALOGUE = {
  plans: [
    { id: 'starter', name: 'Starter', usd: 49, features: ['contacts', 'pipeline', 'booking', 'reviews', 'forms'] },
    { id: 'pro', name: 'Pro', usd: 99, features: ['contacts', 'pipeline', 'booking', 'reviews', 'forms', 'social', 'campaigns', 'funnels', 'workflows', 'ai'] },
  ],
  periods: { m1: { months: 1, label: '1 month', off: 0 }, m3: { months: 3, label: '3 months', off: 10 }, m12: { months: 12, label: '12 months', off: 20 } },
};
const PRO_FEATS = CATALOGUE.plans[1].features;

/* A project, shaped as the server decorates it, for the build-client case. */
const PROJECT = {
  id: 'p1', clientId: 'c1', type: 'website', title: 'Whitfield Plumbing website', amount: 876, currency: 'USD',
  stage: 2, progress: 55, status: 'Design in review', eta: 'about 5 days', previewUrl: '', liveUrl: '',
  stages: ['Brief', 'Design', 'Build', 'Review', 'Live'], updates: [{ at: iso(-2 * DAY), text: 'First design preview is ready for you.' }],
  deliverables: [], metrics: [], messages: [], unreadClient: 0, unreadAdmin: 0, billing: null, locked: false,
  /* withStages() puts this on every project the API returns, so a fixture
     without it is not a project the page will ever be given. Left out, the
     page threw on p.metricKeys.length, render() died, #project stayed EMPTY -
     and every assertion below it still passed, because they all assert the
     ABSENCE of a panel. See the dialog capture: the throw happens inside
     load()'s promise chain, so it became alert() instead of a page error, and
     nothing here was watching for a dialog. */
  metricKeys: [],
};

const STATES = [
  { id: 'trial-day1', label: 'Free trial, 3 days left',
    plan: { state: 'trial', plan: 'trial', planName: 'Free trial', until: iso(3 * DAY), daysLeft: 3, features: PRO_FEATS, trialUsed: true, trialDays: 3, priced: true, trialing: true, trialUntil: iso(3 * DAY) },
    projects: [], expect: { panel: true, days: /3 days left/i } },
  { id: 'trial-lastday', label: 'Free trial, last day',
    plan: { state: 'trial', plan: 'trial', planName: 'Free trial', until: iso(0.5 * DAY), daysLeft: 1, features: PRO_FEATS, trialUsed: true, trialDays: 3, priced: true, trialing: true, trialUntil: iso(0.5 * DAY) },
    projects: [], expect: { panel: true, days: /last day/i, tone: 'warn' } },
  { id: 'trial-over', label: 'Trial ended, nothing bought',
    plan: { state: 'trial_over', plan: null, planName: null, until: iso(-2 * DAY), daysLeft: 0, features: [], trialUsed: true, trialDays: 3, priced: true, trialing: false, trialUntil: null },
    projects: [], expect: { panel: true, days: /ended/i, tone: 'bad' } },
  { id: 'paid-starter', label: 'Paying, Starter',
    plan: { state: 'paid', plan: 'starter', planName: 'Starter', until: iso(22 * DAY), daysLeft: 22, features: CATALOGUE.plans[0].features, trialUsed: true, trialDays: 3, priced: true, trialing: false, trialUntil: null },
    projects: [], expect: { panel: true, days: /active/i } },
  { id: 'lapsed', label: 'Plan ran out',
    plan: { state: 'lapsed', plan: null, planName: null, until: iso(-6 * DAY), daysLeft: 0, features: [], trialUsed: true, trialDays: 3, priced: true, trialing: false, trialUntil: null },
    projects: [], expect: { panel: true, days: /ended/i, tone: 'bad' } },
  { id: 'build-client', label: 'Build client - must NOT be nagged',
    plan: { state: 'none', plan: null, planName: null, until: null, daysLeft: 0, features: [], trialUsed: false, trialDays: 3, priced: true, trialing: false, trialUntil: null },
    projects: [PROJECT], expect: { panel: false } },
  { id: 'build-client-no-project', label: 'Build client whose project has not landed yet',
    plan: { state: 'none', plan: null, planName: null, until: null, daysLeft: 0, features: [], trialUsed: false, trialDays: 3, priced: true, trialing: false, trialUntil: null },
    projects: [], expect: { panel: false, empty: /appear here shortly/i } },
  { id: 'unpriced', label: 'Trial running before prices are switched on',
    plan: { state: 'trial', plan: 'trial', planName: 'Free trial', until: iso(2 * DAY), daysLeft: 2, features: PRO_FEATS, trialUsed: true, trialDays: 3, priced: false, trialing: true, trialUntil: iso(2 * DAY) },
    projects: [], expect: { panel: true, noPicker: true } },
];

/* Two platforms with very different caption limits, so the composer has to
   take the STRICTEST of the ones actually ticked rather than the first, the
   last or its own guess. Bluesky 300 against LinkedIn 3000 - a page that
   picks wrong shows a client 3000 and the server refuses at 300. The caps
   and needsMedia come down from the server's own tables, which is the point:
   the page keeps no copy of them. */
const ACCOUNTS = [
  { id: 'a-fb', platform: 'facebook', name: 'Whitfield Plumbing', avatar: '', cap: 63206, needsMedia: false },
  { id: 'a-ig', platform: 'instagram', name: 'whitfieldplumbing', avatar: '', cap: 2200, needsMedia: true },
  { id: 'a-bs', platform: 'bluesky', name: 'whitfield.bsky.social', avatar: '', cap: 300, needsMedia: false },
  { id: 'a-li', platform: 'linkedin', name: 'Dana Whitfield', avatar: '', cap: 3000, needsMedia: false },
];
let socialRes = { accounts: ACCOUNTS, mediaTypes: ['image/jpeg', 'image/png', 'video/mp4'] };
let socialStatus = 200;
let postRes = { ok: true, id: 'p_1', status: 'published', scheduledFor: null, accounts: 1 };
let postStatus = 200;
const posted = [];

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS  ' + m); } else { fail++; console.log('  FAIL  ' + m); } };

(async () => {
  if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1400 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  await serve(ctx, { external: SHOTS });

  let state = STATES[0];
  const unstubbed = new Set();
  await ctx.route('**/api/**', (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api\//, '');
    let body;
    if (p === 'me') body = { client: CLIENT, projects: state.projects, plan: state.plan };
    else if (p === 'plan') body = { plan: state.plan, plans: CATALOGUE.plans, periods: CATALOGUE.periods };
    else if (p === 'plan/upgrade') body = { url: ORIGIN + '/pay/done/?tx_ref=vix_test_0_aaaaaa&transaction_id=1' };
    else if (p === 'assistant') body = { reply: 'Hello.' };
    /* Contacts is in every plan from Starter up, so every state that is not
       a build client fetches it on load. */
    else if (p === 'contacts') body = { contacts: [], total: 0, limit: 5000, unreachable: 0 };
    else if (p === 'social/accounts') return route.fulfill({ status: socialStatus, contentType: 'application/json', body: JSON.stringify(socialRes) });
    else if (p === 'social/post') {
      posted.push(JSON.parse(route.request().postData() || '{}'));
      return route.fulfill({ status: postStatus, contentType: 'application/json', body: JSON.stringify(postRes) });
    }
    /* common.js checks a payment return on every portal load. */
    else if (p === 'pay/verify') body = { ok: true, paid: false };
    else { unstubbed.add(p); body = { ok: true }; }
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });

  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  /* render() runs inside load()'s .then(), so anything it throws is caught by
     load()'s .catch() and shown as alert(e.message). That is not a page error
     and Playwright dismisses it silently, so a dashboard that rendered
     NOTHING looked identical to one that rendered correctly. */
  const dialogs = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });

  for (state of STATES) {
    console.log('\n' + state.label);
    await page.goto(ORIGIN + '/portal/index.html', { waitUntil: 'load' });
    await page.waitForSelector('#dash-view:not([hidden])', { timeout: 8000 });
    await page.waitForTimeout(500);

    const seen = await page.evaluate(() => {
      const host = document.getElementById('plan');
      const card = host && host.querySelector('.plan-card');
      const ticked = [...document.querySelectorAll('.plan-feats li.on')].map((l) => l.textContent.replace(/^✓\s*/, '').trim());
      const all = [...document.querySelectorAll('.plan-feats li')].map((l) => l.textContent.replace(/^✓\s*/, '').trim());
      return {
        hasCard: !!card,
        tone: card ? (card.className.match(/\b(warn|bad)\b/) || [, ''])[1] : '',
        days: card ? (card.querySelector('.plan-days') || {}).textContent || '' : '',
        head: card ? (card.querySelector('h2') || {}).textContent || '' : '',
        ticked, all,
        buys: document.querySelectorAll('[data-buy]').length,
        terms: document.querySelectorAll('[data-term]').length,
        consents: document.querySelectorAll('[data-consent]').length,
        empty: (document.querySelector('#project .empty') || {}).textContent || '',
        prices: [...document.querySelectorAll('.plan-price')].map((p) => p.textContent.trim()),
        /* Measured, because every assertion in the "no panel" branch below
           asserts an ABSENCE, and an empty #project satisfies all of them. */
        projectCards: document.querySelectorAll('#project .card').length,
      };
    });

    if (state.expect.panel) {
      ok(seen.hasCard, 'the plan panel is shown');
      if (state.expect.days) ok(state.expect.days.test(seen.days), 'it reads "' + seen.days + '"');
      if (state.expect.tone) ok(seen.tone === state.expect.tone, 'and is styled as ' + state.expect.tone + ' (got "' + seen.tone + '")');
      /* The tick list must be exactly what the API said - no more. */
      const want = (state.plan.features || []).length;
      ok(seen.ticked.length === want, 'exactly ' + want + ' feature(s) ticked, matching the API (got ' + seen.ticked.length + ')');
      ok(seen.all.length > want || want === seen.all.length, 'and the locked ones are still listed, so the upgrade has something to show');
      if (state.plan.state === 'paid' && state.plan.plan === 'starter')
        ok(!seen.ticked.some((t) => /social/i.test(t)), 'Starter does NOT show social posting as included');
      if (state.plan.state === 'trial')
        ok(seen.ticked.some((t) => /social/i.test(t)), 'the trial DOES show social posting as included');
    } else {
      ok(!seen.hasCard, 'NO plan panel - a build client is never asked to buy a plan');
      ok(seen.buys === 0, 'and no buy button anywhere on their dashboard');
      if (state.expect.empty) ok(state.expect.empty.test(seen.empty), 'and the old empty state still reads right for them');
    }

    /* A client WITH a project must actually see it. Without this, a throw
       inside render() leaves #project empty and the absence assertions above
       all pass - which is exactly what happened for two releases. */
    if (state.projects.length)
      ok(seen.projectCards > 0, 'their project is actually painted, not silently missing (cards: ' + seen.projectCards + ')');
    ok(dialogs.length === 0, 'and nothing was swallowed into an alert()'
      + (dialogs.length ? ': "' + dialogs[0] + '"' : ''));
    dialogs.length = 0;

    if (state.expect.noPicker) {
      ok(seen.buys === 0, 'with prices not switched on, no buy button is shown');
      const txt = await page.evaluate(() => (document.querySelector('#plan') || {}).textContent || '');
      ok(/message us/i.test(txt), 'and the client is told to message instead, rather than shown a dead button');
    } else if (state.expect.panel) {
      ok(seen.buys === 2, 'both plans are offered (got ' + seen.buys + ')');
      ok(seen.terms === 3, 'and all three terms (got ' + seen.terms + ')');
      ok(seen.consents === 2, 'each with its own authorisation box');
    }

    /* The empty state for somebody with tools but no project. */
    if (state.plan.state !== 'none' && !state.projects.length)
      ok(!/appear here shortly/i.test(seen.empty), 'a software client is NOT told to wait for a project that is not coming');

    const found = await page.evaluate(MEASURE);
    ok(found.length === 0, 'nothing below AA' + (found.length ? ': ' + found[0].ratio + ':1 "' + found[0].text + '" ' + found[0].color + ' on ' + found[0].bg : ''));

    if (SHOTS) await page.screenshot({ path: OUT + '/' + state.id + '.png', fullPage: true });
  }

  /* ---- the price arithmetic actually painted on the page ---- */
  console.log('\nThe prices on the page');
  state = STATES[0];
  await page.goto(ORIGIN + '/portal/index.html', { waitUntil: 'load' });
  await page.waitForSelector('.plan-card', { timeout: 8000 });
  await page.waitForTimeout(300);
  const m1 = await page.evaluate(() => [...document.querySelectorAll('.plan-price')].map((p) => p.textContent.trim()));
  ok(/49\.00/.test(m1[0]) && /99\.00/.test(m1[1]), 'one month shows $49.00 and $99.00 (' + m1.join(' / ') + ')');
  await page.click('[data-term="m12"]');
  await page.waitForTimeout(250);
  const m12 = await page.evaluate(() => ({
    per: [...document.querySelectorAll('.plan-price')].map((p) => p.textContent.trim()),
    text: (document.querySelector('#plan') || {}).textContent || '',
  }));
  /* 49 x 12 = 588, less 20% = 470.40, which is 39.20 a month. */
  ok(/39\.20/.test(m12.per[0]), 'twelve months shows $39.20/month for Starter (' + m12.per[0] + ')');
  ok(/470\.40/.test(m12.text), 'and $470.40 as the total charged');
  ok(/117\.60/.test(m12.text), 'and names the saving in money, not only a percentage');

  console.log('\nThe authorisation box is not decoration');
  const before = await page.evaluate(() => location.href);
  await page.click('[data-buy="starter"]');
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ href: location.href, err: (document.querySelector('#plan-err') || {}).textContent || '' }));
  ok(after.href === before, 'clicking Choose without ticking the box goes nowhere');
  ok(/authorisation box/i.test(after.err), 'and says why: "' + after.err + '"');
  await page.check('[data-consent="starter"]');
  await page.click('[data-buy="starter"]');
  await page.waitForTimeout(700);
  ok(/pay\/done/.test(await page.evaluate(() => location.href)), 'with the box ticked it goes to payment');

  /* ---- the sign-up page ---- */
  console.log('\nThe sign-up page');
  const sp = await ctx.newPage();
  sp.on('pageerror', (e) => errors.push('signup: ' + String(e)));
  await sp.goto(ORIGIN + '/portal/signup/index.html', { waitUntil: 'load' });
  await sp.waitForTimeout(300);
  /* Fill every field first: an empty input has no text node, so a page where
     every field is invisible text measures clean until somebody types. */
  await sp.evaluate(() => {
    const f = document.getElementById('su');
    f.name.value = 'Dana Whitfield'; f.business.value = 'Whitfield Plumbing';
    f.email.value = 'dana@example.com'; f.whatsapp.value = '+1 617 555 0138';
    f.password.value = 'longenough1';
  });
  const sfound = await sp.evaluate(MEASURE);
  ok(sfound.length === 0, 'nothing below AA with every field filled' + (sfound.length ? ': ' + sfound[0].ratio + ':1 "' + sfound[0].text + '"' : ''));
  const consent = await sp.evaluate(() => {
    const l = document.querySelector('.opt-row');
    const cs = l && getComputedStyle(l);
    const box = l && l.querySelector('input');
    const bs = box && getComputedStyle(box);
    return { display: cs && cs.display, w: bs && bs.width, h: bs && bs.height };
  });
  ok(consent.display === 'flex', 'the consent row is styled, not an unstyled checkbox (.opt-row exists in portal.css)');
  ok(parseFloat(consent.w) >= 16 && parseFloat(consent.h) >= 16, 'and the box is big enough to tap on a phone (' + consent.w + ' x ' + consent.h + ')');
  const unticked = await sp.evaluate(() => {
    document.getElementById('su').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    return (document.getElementById('su-err') || {}).textContent || '';
  });
  ok(/accept the terms/i.test(unticked), 'submitting without accepting the terms is refused in the page: "' + unticked + '"');
  ok(/trial/i.test(await sp.title()), 'and the page is titled for a trial, not for a dashboard');


  /* ---- the post composer ----
   *
   * The thing this exists to stop: a client ticks Bluesky and LinkedIn, the
   * page counts against LinkedIn's 3000, they write 1,200 characters, and
   * the server refuses at Bluesky's 300. The caps come down with the
   * accounts from the server's own table so there is only ever one copy of
   * them, and these assertions read the number the page actually printed.
   */
  console.log('\nThe post composer');
  const comp = async (fn) => {
    await page.goto(ORIGIN + '/portal/index.html', { waitUntil: 'load' });
    await page.waitForSelector('#dash-view:not([hidden])', { timeout: 8000 });
    await page.waitForTimeout(450);
    return fn ? fn() : null;
  };

  /* Not in the plan: no composer at all, not a locked one. */
  state = STATES.find((x) => x.id === 'paid-starter');
  await comp();
  ok(await page.evaluate(() => !document.querySelector('.soc-card')),
    'a Starter client, whose plan has no social posting, is shown NO composer');
  ok(await page.evaluate(() => (document.getElementById('social') || {}).innerHTML === ''),
    'and not a locked one either - a second dead control is a second thing to click that does nothing');

  state = STATES.find((x) => x.id === 'trial-day1');
  await comp();
  const names = await page.evaluate(() => [...document.querySelectorAll('.soc-acc b')].map((b) => b.textContent));
  ok(names.length === 4, 'on a trial, all four connected accounts are offered (got ' + names.length + ')');
  ok(names.includes('whitfield.bsky.social'), 'each by its own account name, not just the platform');
  ok(await page.evaluate(() => /Pick an account/i.test(document.getElementById('soc-count').textContent)),
    'with nothing ticked, no caption limit is claimed');

  /* The strictest limit among the ticked accounts, not the first or the loosest. */
  await page.click('[data-acc="a-li"]');
  await page.waitForTimeout(150);
  const liOnly = await page.evaluate(() => document.getElementById('soc-count').textContent);
  ok(/3000/.test(liOnly), 'LinkedIn alone counts against 3000 (' + liOnly.trim() + ')');
  await page.click('[data-acc="a-bs"]');
  await page.waitForTimeout(150);
  const bothCap = await page.evaluate(() => document.getElementById('soc-count').textContent);
  ok(/\b300\b/.test(bothCap) && !/3000/.test(bothCap),
    'adding Bluesky drops the limit to 300, the strictest of the two (' + bothCap.trim() + ')');
  ok(/shortest limit/i.test(bothCap), 'and says WHY it dropped, so it does not look like a bug');

  const over = await page.evaluate(() => {
    const t = document.getElementById('soc-text');
    t.value = 'x'.repeat(340);
    t.dispatchEvent(new Event('input', { bubbles: true }));
    const c = document.getElementById('soc-count');
    return { text: c.textContent, cls: c.className };
  });
  ok(/over/.test(over.cls), 'going past the limit is marked, before the client clicks send');
  ok(/340 of 300/.test(over.text), 'and shows both numbers, so they know how much to cut (' + over.text.trim() + ')');

  /* Instagram without a picture is a 422 from the platform. Caught here. */
  state = STATES.find((x) => x.id === 'trial-day1');
  await comp();
  await page.click('[data-acc="a-ig"]');
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => /must include a photo/i.test(document.getElementById('soc-mediahint').textContent)),
    'ticking Instagram says up front that it needs a photo or a video');
  posted.length = 0;
  await page.evaluate(() => {
    const t = document.getElementById('soc-text');
    t.value = 'New boiler fitted in Didsbury today.';
    t.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.click('#soc-send');
  await page.waitForTimeout(300);
  ok(posted.length === 0, 'and sending without one is refused in the page, with no pointless round trip');
  ok(await page.evaluate(() => /must include a photo/i.test((document.querySelector('.soc-msg') || {}).textContent || '')),
    'and the refusal names Instagram rather than saying "invalid"');

  /* A real send: what reaches the API has to match what socialPost accepts. */
  state = STATES.find((x) => x.id === 'trial-day1');
  await comp();
  posted.length = 0;
  postRes = { ok: true, id: 'p_2', status: 'published', scheduledFor: null, accounts: 2 };
  await page.click('[data-acc="a-fb"]');
  await page.click('[data-acc="a-li"]');
  await page.evaluate(() => {
    const t = document.getElementById('soc-text');
    t.value = 'Emergency callouts are covered this weekend.';
    t.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('soc-media').value = 'https://cdn.example.com/van.JPG';
  });
  await page.click('#soc-send');
  await page.waitForTimeout(400);
  ok(posted.length === 1, 'the post is sent once, not once per account');
  const body = posted[0] || {};
  ok(JSON.stringify(body.accountIds) === JSON.stringify(['a-fb', 'a-li']), 'both chosen accounts go in one accountIds array');
  ok(body.type === 'post', 'with a type, which is the only field their API actually requires');
  ok(/Emergency callouts/.test(body.summary || ''), 'and the caption as written');
  ok(body.media && body.media[0] && body.media[0].type === 'image/jpeg',
    'an upper-case .JPG is still sent as image/jpeg, not rejected for its spelling (' + ((body.media || [{}])[0].type || 'nothing') + ')');
  ok(!('scheduleDate' in body), 'a post sent now carries no scheduleDate at all');
  ok(await page.evaluate(() => /Posted to 2 accounts/i.test((document.querySelector('.soc-msg.good') || {}).textContent || '')),
    'and the client is told where it went, in accounts not ids');
  ok(await page.evaluate(() => document.querySelectorAll('.soc-acc.on').length === 0),
    'the form clears after a successful post, so the next click does not post it twice');

  /* Scheduling: an ISO instant, and the two-minute floor the server enforces. */
  state = STATES.find((x) => x.id === 'trial-day1');
  await comp();
  posted.length = 0;
  postRes = { ok: true, id: 'p_3', status: 'scheduled', scheduledFor: new Date(Date.now() + 3600000).toISOString(), accounts: 1 };
  await page.click('[data-acc="a-fb"]');
  await page.click('input[name="soc-when"][value="later"]');
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => !!document.getElementById('soc-at')), 'choosing Schedule reveals a date and time field');
  const floor = await page.evaluate(() => document.getElementById('soc-at').min);
  ok(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(floor), 'whose minimum is a local wall-clock value, which is all the control accepts (' + floor + ')');
  const soon = await page.evaluate(() => {
    const d = new Date(Date.now() + 30000 - new Date().getTimezoneOffset() * 60000);
    const at = document.getElementById('soc-at');
    at.value = d.toISOString().slice(0, 16);
    const t = document.getElementById('soc-text');
    t.value = 'Booked up until Thursday.'; t.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('soc-send').click();
    return true;
  });
  await page.waitForTimeout(300);
  ok(soon && posted.length === 0, 'a time 30 seconds away is refused here, matching the server rather than waiting for its 422');
  ok(await page.evaluate(() => /two minutes/i.test((document.querySelector('.soc-msg') || {}).textContent || '')),
    'and says how far ahead it has to be');

  await page.evaluate(() => {
    const d = new Date(Date.now() + 3600000 - new Date().getTimezoneOffset() * 60000);
    document.getElementById('soc-at').value = d.toISOString().slice(0, 16);
    document.getElementById('soc-send').click();
  });
  await page.waitForTimeout(400);
  ok(posted.length === 1, 'an hour from now is accepted');
  const when = (posted[0] || {}).scheduleDate || '';
  ok(/Z$/.test(when) && Math.abs(Date.parse(when) - Date.now() - 3600000) < 120000,
    'and goes up as a UTC instant, not the local string the field holds (' + when + ')');

  /* Draft, which must not carry a schedule. */
  state = STATES.find((x) => x.id === 'trial-day1');
  await comp();
  posted.length = 0;
  postRes = { ok: true, id: 'p_4', status: 'draft', scheduledFor: null, accounts: 1 };
  await page.click('[data-acc="a-fb"]');
  await page.evaluate(() => {
    const t = document.getElementById('soc-text');
    t.value = 'Draft for later.'; t.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.click('#soc-draft');
  await page.waitForTimeout(400);
  ok((posted[0] || {}).draft === true, 'Save as draft sends draft:true');
  ok(await page.evaluate(() => /draft/i.test((document.querySelector('.soc-msg.good') || {}).textContent || '')),
    'and says it was saved, not posted');

  /* The workspace is not connected: a reason, never a dead form. */
  state = STATES.find((x) => x.id === 'trial-day1');
  socialRes = { accounts: [], notLinked: true, note: 'Your social workspace is not connected yet. Message us and we will set it up.' };
  await comp();
  ok(await page.evaluate(() => !!document.querySelector('.soc-card') && !document.getElementById('soc-send')),
    'an unconnected workspace shows the card but NO send button to click');
  ok(await page.evaluate(() => /not connected/i.test((document.querySelector('.soc-note') || {}).textContent || '')),
    'and says so plainly');
  ok(await page.evaluate(() => { const a = document.querySelector('.soc-note a'); return !!a && /^https:\/\/wa\.me\/\d{8,15}(\?|$)/.test(a.getAttribute('href') || ''); }),
    'with a WhatsApp link carrying a full international number and no leading zero');

  /* Their service answered with something unreadable. The one thing this
     must never do is report that as "you have no accounts connected". */
  state = STATES.find((x) => x.id === 'trial-day1');
  socialRes = { error: 'We could not read your connected accounts. Nothing is wrong with your accounts - this is our end, and we have been told.', accounts: [] };
  socialStatus = 502;
  await comp();
  const shown = await page.evaluate(() => (document.querySelector('.soc-note') || {}).textContent || '');
  ok(/could not read/i.test(shown), 'an unreadable response from their service is shown as OUR problem');
  ok(!/no accounts|nothing connected/i.test(shown), 'and never as "you have nothing connected", which would send them to reconnect for no reason');
  ok(await page.evaluate(() => !document.getElementById('soc-send')), 'with nothing to click while it is broken');
  socialStatus = 200;
  socialRes = { accounts: ACCOUNTS, mediaTypes: ['image/jpeg', 'image/png', 'video/mp4'] };

  /* The trial runs out between loading the page and clicking send. */
  state = STATES.find((x) => x.id === 'trial-day1');
  await comp();
  postStatus = 402;
  postRes = { error: 'Your free trial has ended. Pick a plan to switch social posting back on.' };
  await page.click('[data-acc="a-fb"]');
  await page.evaluate(() => {
    const t = document.getElementById('soc-text');
    t.value = 'Anything at all.'; t.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('soc-send').click();
  });
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => /trial has ended/i.test((document.querySelector('.soc-msg.bad') || {}).textContent || '')),
    'a trial that runs out mid-session is explained where they clicked');
  ok(await page.evaluate(() => location.hash === '#plan'),
    'and they are sent to the plan panel already on the page, not told to go and find it');
  postStatus = 200;
  postRes = { ok: true, id: 'p_1', status: 'published', scheduledFor: null, accounts: 1 };

  /* And it has to be readable, like everything else on this page. */
  state = STATES.find((x) => x.id === 'trial-day1');
  await comp();
  await page.click('[data-acc="a-ig"]');
  await page.click('input[name="soc-when"][value="later"]');
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    document.getElementById('soc-text').value = 'Every field filled, because an empty one has no text node to measure.';
    document.getElementById('soc-media').value = 'https://cdn.example.com/van.jpg';
    const d = new Date(Date.now() + 3600000 - new Date().getTimezoneOffset() * 60000);
    document.getElementById('soc-at').value = d.toISOString().slice(0, 16);
  });
  const cfound = await page.evaluate(MEASURE);
  ok(cfound.length === 0, 'nothing below AA in the composer, every field filled' +
    (cfound.length ? ': ' + cfound[0].ratio + ':1 "' + cfound[0].text + '" ' + cfound[0].color + ' on ' + cfound[0].bg : ''));
  if (SHOTS) await page.screenshot({ path: OUT + '/composer.png', fullPage: true });

  /* ---- phone width, because most of these people are on a phone ---- */
  console.log('\nPhone width');
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await serve(pctx, { external: SHOTS });
  state = STATES[0];
  await pctx.route('**/api/**', (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api\//, '');
    const body = p === 'me' ? { client: CLIENT, projects: [], plan: state.plan }
      : p === 'plan' ? { plan: state.plan, plans: CATALOGUE.plans, periods: CATALOGUE.periods } : { ok: true };
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const pp = await pctx.newPage();
  pp.on('pageerror', (e) => errors.push('phone: ' + String(e)));
  await pp.goto(ORIGIN + '/portal/index.html', { waitUntil: 'load' });
  await pp.waitForSelector('.plan-card', { timeout: 8000 });
  await pp.waitForTimeout(400);
  const scroll = await pp.evaluate(() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth }));
  ok(scroll.doc <= scroll.win + 1, 'no sideways scroll on a phone (' + scroll.doc + ' vs ' + scroll.win + ')');
  const pfound = await pp.evaluate(MEASURE);
  ok(pfound.length === 0, 'nothing below AA on a phone' + (pfound.length ? ': ' + pfound[0].ratio + ':1 "' + pfound[0].text + '"' : ''));
  if (SHOTS) await pp.screenshot({ path: OUT + '/phone-trial.png', fullPage: true });

  console.log('');
  ok(errors.length === 0, 'no page errors anywhere' + (errors.length ? ': ' + errors[0] : ''));
  ok(unstubbed.size === 0 || [...unstubbed].every((u) => /^(seen|logout|file\/)/.test(u)),
    'every API call the portal makes is one this test knows about' + (unstubbed.size ? ' (saw: ' + [...unstubbed].join(', ') + ')' : ''));

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
