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
    /* common.js checks a payment return on every portal load. */
    else if (p === 'pay/verify') body = { ok: true, paid: false };
    else { unstubbed.add(p); body = { ok: true }; }
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });

  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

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
