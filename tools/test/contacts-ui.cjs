/* Renders the customer list in the real browser and measures what shipped.
 *
 * tools/test/contacts.cjs proves the WORKER refuses a number it cannot
 * resolve. This proves the PAGE does not quietly undo that, and four other
 * things no build, screenshot or API test can see:
 *
 *   1. THE HREF THAT ACTUALLY SHIPPED. Not the resolver, not the helper - the
 *      anchor in the rendered row. The bug this exists for shipped once
 *      already: four buttons did .replace(/^0/, "234"), so a UK client's
 *      customer on 07723 149573 got a link to a real stranger in Lagos.
 *      wa.me answers 200 for any digits at all, so nothing looked wrong.
 *      Every number here is written the way people in the four markets
 *      actually write theirs, and the test reads the href off the page.
 *
 *   2. A REFUSAL IS SHOWN, NOT A MISSING BUTTON. A client who sees no button
 *      assumes we lost the number. They have to see the number and the
 *      reason, or they cannot fix it.
 *
 *   3. SEARCHING MUST NOT WIPE A HALF-WRITTEN FORM. The list repaints on its
 *      own for exactly this reason. A single repaint of the whole card on
 *      each keystroke would clear the add form above it, and it would look
 *      like the page "lost" what they typed.
 *
 *   4. INVISIBLE TEXT. The admin page painted near-white on cream in every
 *      field and measured clean until somebody typed, because an empty input
 *      has no text node. Every field is filled here before measuring.
 *
 * The phone fixtures are resolved by the SHIPPING resolver, sliced out of the
 * worker, so the stub cannot disagree with the server about which numbers are
 * reachable. A second hand-written copy of that table is the thing that goes
 * stale.
 *
 *   node tools/test/contacts-ui.cjs            measure
 *   node tools/test/contacts-ui.cjs --shots    also write screenshots
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');
const { MEASURE } = require('./measure.cjs');

const SHOTS = process.argv.includes('--shots');
const OUT = '/tmp/claude-0/contacts-ui';
const DAY = 86400000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();

/* ---- the shipping resolver, not a copy of it ---- */
const API_SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'functions', 'api', '[[path]].js'), 'utf8');
const resolver = (() => {
  const i = API_SRC.indexOf('const PHONE_CODES =');
  const j = API_SRC.indexOf('\nconst CONTACT_LIMIT');
  if (i < 0 || j <= i) { console.error('could not slice the phone resolver out of the worker'); process.exit(1); }
  return new Function(API_SRC.slice(i, j) + '\nreturn phone;')();
})();

let pass = 0, fail = 0;
const ok = (c, m, extra) => {
  if (c) { pass++; console.log('  PASS  ' + m); }
  else { fail++; console.log('  FAIL  ' + m + (extra ? '  (' + extra + ')' : '')); }
};
const head = (t) => console.log('\n' + t);

/* ---- the fixtures ----
   Written the way a plumber in Boston, a sparky in Perth, a builder in
   Birmingham and a shop in Lagos each really write a number down. */
const RAW = [
  { id: 'c-dana', name: 'Dana Okafor', email: 'dana@example.com', phone: '+1 415 555 0132', tags: ['vip', 'repeat'], note: 'Second bathroom in the spring.' },
  { id: 'c-sam', name: 'Sam Reilly', email: 'sam@example.com', phone: '+44 7700 900461', tags: ['quoted'], note: '' },
  { id: 'c-lou', name: 'Lou Bennett', email: 'lou@example.com', phone: '07723 149573', tags: [], note: 'Wrote their number down the way they say it.' },
  { id: 'c-kyle', name: 'Kyle Mathers', email: '', phone: '0412 345 678', tags: ['perth'], note: '' },
  { id: 'c-ada', name: 'Ada Nwosu', email: 'ada@example.com', phone: '+234 801 234 5678', tags: [], note: '' },
  { id: 'c-nophone', name: 'Pat Doyle', email: 'pat@example.com', phone: '', tags: ['email only'], note: '' },
];
const pub = (c) => {
  const p = resolver(c.phone);
  return {
    id: c.id, name: c.name, email: c.email, phone: c.phone,
    phoneOk: p.ok, phoneWhy: p.ok ? '' : p.why, phoneE164: p.ok ? p.num : '',
    tags: c.tags, note: c.note, source: 'manual',
    createdAt: iso(-9 * DAY), updatedAt: iso(-1 * DAY),
  };
};
let CONTACTS = RAW.map(pub);
const UNREACHABLE = () => CONTACTS.filter((c) => c.phone && !c.phoneOk).length;

const CLIENT = { id: 'c1', name: 'Dana Whitfield', email: 'dana@example.com', business: 'Whitfield Plumbing', currency: 'USD', createdAt: iso(-40 * DAY), activated: true };
const PRO = ['contacts', 'pipeline', 'booking', 'reviews', 'forms', 'social', 'campaigns', 'funnels', 'workflows', 'ai'];
const TRIAL = { state: 'trial', plan: 'trial', planName: 'Free trial', until: iso(5 * DAY), daysLeft: 5, features: PRO, trialUsed: true, trialDays: 7, priced: true, trialing: true, trialUntil: iso(5 * DAY) };
const BUILD = { state: 'none', plan: null, planName: null, until: null, daysLeft: 0, features: [], trialUsed: false, trialDays: 7, priced: true, trialing: false, trialUntil: null };

/* A client can have both: a website Promise built AND a software plan. With
   two projects the dashboard paints tabs, and clicking one re-runs render(),
   which repaints the whole contacts card. */
const PROJ = (id, title) => ({
  id: id, clientId: 'c1', type: 'website', title: title, amount: 876, currency: 'USD',
  stage: 2, progress: 55, status: 'Design in review', eta: 'about 5 days',
  stages: ['Brief', 'Design', 'Build', 'Review', 'Live'], updates: [],
  deliverables: [], metrics: [], messages: [], unreadClient: 0, unreadAdmin: 0, billing: null, locked: false,
  /* withStages() puts this on every project the API returns. Left out, the
     page throws on p.metricKeys.length - and the throw lands in load()'s
     .catch(), which turns it into alert(), not a page error. That is how the
     same gap hid two AA failures in portal.cjs for as long as it existed. */
  metricKeys: [],
});
let PROJECTS = [];
let PLAN = TRIAL;
let importRes = null;
let saveFails = '';
const calls = [];

(async () => {
  if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1500 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  await serve(ctx, { external: SHOTS });

  await ctx.route('**/api/**', (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api\//, '');
    const post = () => { try { return JSON.parse(route.request().postData() || '{}'); } catch (e) { return {}; } };
    calls.push(p);
    let body;
    if (p === 'me') body = { client: CLIENT, projects: PROJECTS, plan: PLAN };
    else if (p === 'plan') body = { plan: PLAN, plans: [], periods: {} };
    else if (p === 'contacts') {
      if (route.request().method() === 'POST') {
        const b = post();
        if (saveFails) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: saveFails }) });
        const made = pub({ id: b.id || 'c-new', name: b.name || '', email: b.email || '', phone: b.phone || '',
          tags: (Array.isArray(b.tags) ? b.tags : String(b.tags || '').split(',')).map((t) => String(t).trim()).filter(Boolean), note: b.note || '' });
        if (b.id) CONTACTS = CONTACTS.map((c) => (c.id === b.id ? made : c));
        else CONTACTS = CONTACTS.concat(made);
        return route.fulfill({ status: b.id ? 200 : 201, contentType: 'application/json', body: JSON.stringify({ contact: made }) });
      }
      body = { contacts: CONTACTS, total: CONTACTS.length, limit: 5000, unreachable: UNREACHABLE() };
    } else if (p === 'contacts/delete') {
      const b = post();
      CONTACTS = CONTACTS.filter((c) => c.id !== b.id);
      body = { ok: true, id: b.id };
    } else if (p === 'contacts/import') {
      body = importRes || { added: 0, skipped: [], skippedTotal: 0, needCountryCode: 0, total: CONTACTS.length };
    } else if (p === 'social/accounts') body = { accounts: [], mediaTypes: [] };
    else if (p === 'pay/verify') body = { ok: true, paid: false };
    else if (p === 'assistant') body = { reply: 'Hello.' };
    else body = { ok: true };
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });

  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  /* An alert() here is a crash this page swallowed: render() runs inside
     load()'s promise chain, so anything it throws is caught and shown as a
     dialog, which Playwright dismisses in silence. */
  page.on('dialog', (d) => { errors.push('alert(): ' + d.message()); d.dismiss().catch(() => {}); });
  const open = async () => {
    await page.goto(ORIGIN + '/portal/index.html', { waitUntil: 'load' });
    await page.waitForSelector('#dash-view:not([hidden])', { timeout: 8000 });
    await page.waitForTimeout(400);
  };

  /* ------------------------------------------------------------------ 1 */
  head('the card is painted from the API\'s features, never from its own idea');
  PLAN = BUILD; CONTACTS = [];
  await open();
  const forBuild = await page.evaluate(() => (document.getElementById('contacts') || {}).innerHTML || '');
  ok(forBuild.trim() === '', 'a build client with no software plan sees nothing at all, not a locked teaser');
  ok(!calls.includes('contacts'), 'and the list is never even fetched for them', calls.join(','));

  PLAN = TRIAL; CONTACTS = RAW.map(pub);
  await open();
  await page.waitForSelector('.ct-list', { timeout: 8000 });
  ok(true, 'a trial client sees the card');

  /* ------------------------------------------------------------------ 2 */
  head('every WhatsApp link is the one that shipped, read off the page');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.ct')].map((li) => {
    const a = li.querySelector('a.btn-wa');
    const badge = li.querySelector('.wa-bad');
    return {
      name: (li.querySelector('.ct-who b') || {}).textContent || '',
      href: a ? a.getAttribute('href') : '',
      /* Both the row's own refusal line and the helper's badge, because a
         client has to be able to SEE why there is no button. */
      phoneText: (li.querySelector('.ct-ph') || {}).textContent || '',
      badge: badge ? badge.textContent : '',
    };
  }));
  ok(rows.length === RAW.length, 'every contact is rendered', rows.length + ' of ' + RAW.length);

  const by = {}; rows.forEach((r) => { by[r.name] = r; });
  ok(by['Dana Okafor'].href === 'https://wa.me/14155550132?text=Hi%20Dana%2C',
    'a US number written in full links to wa.me/14155550132', by['Dana Okafor'].href);
  ok(by['Sam Reilly'].href === 'https://wa.me/447700900461?text=Hi%20Sam%2C',
    'a UK number written in full links to wa.me/447700900461', by['Sam Reilly'].href);
  ok(by['Ada Nwosu'].href === 'https://wa.me/2348012345678?text=Hi%20Ada%2C',
    'a Nigerian number written in full links to wa.me/2348012345678', by['Ada Nwosu'].href);

  /* The whole reason this file exists. */
  const lou = by['Lou Bennett'], kyle = by['Kyle Mathers'];
  ok(!lou.href, 'a UK local 07723 149573 produces NO wa.me link at all', lou.href);
  ok(!/2347723149573/.test(JSON.stringify(rows)),
    'and 2347723149573 - a real stranger in Lagos - appears nowhere on the page');
  ok(!kyle.href, 'an Australian local 0412 345 678 produces no link either', kyle.href);
  ok(!/234412345678/.test(JSON.stringify(rows)), 'and is not turned into a Nigerian number either');
  ok(/07723 149573/.test(lou.phoneText) && /needs a country code/.test(lou.phoneText),
    'Lou\'s row shows the number AND the reason, so the client can fix it', lou.phoneText.trim());
  ok(/0412 345 678/.test(kyle.phoneText) && /needs a country code/.test(kyle.phoneText),
    'and so does Kyle\'s', kyle.phoneText.trim());
  ok(by['Pat Doyle'].phoneText.indexOf('No number') >= 0,
    'somebody with no number says so, rather than showing a broken control', by['Pat Doyle'].phoneText.trim());

  const banner = await page.evaluate(() => (document.querySelector('.ct-warn') || {}).textContent || '');
  ok(/2 numbers cannot be messaged/.test(banner),
    'the card counts them at the top, so they can be fixed in one sitting', banner.trim().slice(0, 70));

  /* ------------------------------------------------------------------ 3 */
  head('searching the list cannot wipe a half-written form');
  await page.click('#ct-add');
  await page.fill('#ct-form [name="name"]', 'Half Written');
  await page.fill('#ct-form [name="phone"]', '+1 415 555 0177');
  const before = calls.length;
  await page.fill('#ct-q', 'dana');
  await page.waitForTimeout(200);
  const afterSearch = await page.evaluate(() => ({
    name: (document.querySelector('#ct-form [name="name"]') || {}).value,
    phone: (document.querySelector('#ct-form [name="phone"]') || {}).value,
    shown: document.querySelectorAll('.ct').length,
  }));
  ok(afterSearch.name === 'Half Written', 'the name they typed is still in the box', String(afterSearch.name));
  ok(afterSearch.phone === '+1 415 555 0177', 'and so is the number');
  ok(afterSearch.shown === 1, 'while the list itself has filtered down to one', String(afterSearch.shown));
  ok(calls.length === before, 'and nothing was refetched to do it', (calls.length - before) + ' extra calls');

  await page.fill('#ct-q', 'zzzz');
  await page.waitForTimeout(150);
  const noHit = await page.evaluate(() => (document.querySelector('.ct-empty') || {}).textContent || '');
  ok(/Nothing matched/.test(noHit) && /zzzz/.test(noHit),
    'a search with no hits says so, and says what it searched for', noHit.trim());
  ok(!/No customers in here yet/.test(noHit),
    'and is NOT the same message as an empty list - two different problems');

  await page.fill('#ct-q', '');
  await page.waitForTimeout(150);

  /* Searching repaints only the list, which is why the form survived above.
     The whole card DOES repaint on a refused save - and that is the moment it
     matters most. Somebody fills in five boxes, the server refuses one of
     them, and if the repaint comes back blank they have to type it all again
     to find out what was wrong. Every box has to come back as they left it,
     with the reason on top. */
  await page.fill('#ct-form [name="email"]', 'not-an-email');
  await page.fill('#ct-form [name="tags"]', 'roof, quoted');
  await page.fill('#ct-form [name="note"]', 'Typed, never submitted.');
  saveFails = 'That email address does not look right.';
  await page.click('#ct-form button[type="submit"]');
  await page.waitForTimeout(400);
  saveFails = '';
  const refused = await page.evaluate(() => ({
    name: (document.querySelector('#ct-form [name="name"]') || {}).value,
    email: (document.querySelector('#ct-form [name="email"]') || {}).value,
    phone: (document.querySelector('#ct-form [name="phone"]') || {}).value,
    tags: (document.querySelector('#ct-form [name="tags"]') || {}).value,
    note: (document.querySelector('#ct-form [name="note"]') || {}).value,
    msg: (document.querySelector('.ct-msg') || {}).textContent || '',
  }));
  ok(/does not look right/.test(refused.msg),
    'a refused save says what was wrong with it', refused.msg.trim());
  ok(refused.name === 'Half Written' && refused.phone === '+1 415 555 0177'
    && refused.email === 'not-an-email' && refused.note === 'Typed, never submitted.'
    && refused.tags === 'roof, quoted',
    'and every box comes back exactly as they left it, including the bad one',
    JSON.stringify(refused));

  await page.click('[data-ct-cancel]');
  await page.waitForTimeout(150);

  /* ------------------------------------------------------------------ 4 */
  head('saving tells the truth about an unreachable number');
  await page.click('#ct-add');
  await page.fill('#ct-form [name="name"]', 'Local Len');
  await page.fill('#ct-form [name="phone"]', '07700 900123');
  await page.click('#ct-form button[type="submit"]');
  await page.waitForTimeout(400);
  const saved = await page.evaluate(() => ({
    msg: (document.querySelector('.ct-msg') || {}).textContent || '',
    tone: (document.querySelector('.ct-msg') || {}).className || '',
    rows: document.querySelectorAll('.ct').length,
  }));
  ok(saved.rows === RAW.length + 1, 'the contact is saved - a local number is not a reason to lose them', String(saved.rows));
  ok(/cannot be messaged/.test(saved.msg) && /needs a country code/.test(saved.msg),
    'and the message says so there and then', saved.msg.trim());

  /* ------------------------------------------------------------------ 5 */
  head('deleting takes two taps, and the second one names who');
  const callsBefore = calls.filter((c) => c === 'contacts/delete').length;
  await page.click('[data-ct-ask="c-dana"]');
  await page.waitForTimeout(150);
  const asking = await page.evaluate(() => ({
    kill: (document.querySelector('.ct-kill') || {}).textContent || '',
    keep: !!document.querySelector('[data-ct-keep]'),
  }));
  ok(/Delete Dana\?/.test(asking.kill), 'the confirm names the person, in their own row', asking.kill.trim());
  ok(asking.keep, 'and there is a way out of it');
  ok(calls.filter((c) => c === 'contacts/delete').length === callsBefore,
    'the first tap deletes nothing');
  await page.click('[data-ct-keep]');
  await page.waitForTimeout(120);
  ok(!(await page.$('.ct-kill')), 'backing out puts the row back as it was');
  ok(calls.filter((c) => c === 'contacts/delete').length === callsBefore, 'and still deletes nothing');

  await page.click('[data-ct-ask="c-dana"]');
  await page.click('.ct-kill');
  await page.waitForTimeout(400);
  ok(calls.filter((c) => c === 'contacts/delete').length === callsBefore + 1,
    'the second tap deletes, exactly once - not twice from a stacked listener');
  ok(!(await page.$('[data-ct-ask="c-dana"]')), 'and the row is gone');

  /* ------------------------------------------------------------------ 6 */
  head('an import never reports a number the client cannot act on');
  importRes = {
    added: 240,
    skipped: [
      { line: 14, why: 'That email address does not look right.', name: 'Jo Marsh' },
      { line: 51, why: 'already in your list', name: 'dana@example.com' },
      { line: 88, why: 'A contact needs at least a name, an email or a phone number.', name: '' },
    ],
    skippedTotal: 17,
    needCountryCode: 12,
    total: 246,
  };
  await page.click('#ct-imp-open');
  await page.fill('#ct-csv', 'Name,Email,Phone\nJo Marsh,jo@example.com,+1 415 555 0188');
  await page.click('#ct-imp-go');
  await page.waitForTimeout(500);
  const res = await page.evaluate(() => ({
    all: (document.querySelector('.ct-res') || {}).textContent || '',
    lines: [...document.querySelectorAll('.ct-skips li')].map((l) => l.textContent.trim()),
    warn: (document.querySelector('.ct-res-warn') || {}).textContent || '',
  }));
  ok(/240 customers added/.test(res.all), 'it says how many went in', res.all.trim().slice(0, 50));
  ok(/17 rows were/.test(res.all), 'and how many did NOT - the number that loses customers quietly');
  ok(res.lines.length === 3 && /Line 14/.test(res.lines[0]) && /Line 51/.test(res.lines[1]),
    'each refusal carries its line number, so it can be found in the file', res.lines.join(' | '));
  ok(/Jo Marsh/.test(res.lines[0]), 'and who it was, so they know which customer is missing');
  ok(/12 numbers are/.test(res.warn) && /country code/.test(res.warn),
    'numbers that imported but cannot be texted are counted SEPARATELY', res.warn.trim().slice(0, 60));
  ok(!/17 numbers/.test(res.warn), 'the two counts are never conflated - they are two different fixes');
  await page.click('[data-ct-impx]');
  await page.waitForTimeout(150);

  /* ------------------------------------------------------------------ 7 */
  head('the empty state does not promise anything nobody is doing');
  CONTACTS = [];
  await open();
  await page.waitForSelector('.ct-first', { timeout: 8000 });
  const empty = await page.evaluate(() => (document.querySelector('.ct-first') || {}).textContent || '');
  ok(/No customers in here yet/.test(empty), 'it says the list is empty', empty.trim().slice(0, 40));
  ok(/booking, reminders, review requests/.test(empty),
    'and says what the list is FOR, which is why they should fill it');
  ok(!/shortly|coming soon|will appear/i.test(empty),
    'and promises nothing that nobody is building for them');

  /* ------------------------------------------------------------------ 8 */
  head('nothing on this card is invisible, in either direction');
  CONTACTS = RAW.map(pub);
  await open();
  await page.waitForSelector('.ct-list', { timeout: 8000 });
  await page.click('#ct-add');
  await page.click('#ct-imp-open');
  /* The import panel replaces the form, so measure each with its fields
     filled. An empty input has no text node: the admin page painted
     near-white on cream in every field and measured clean until somebody
     typed, and one textarea with content in a fixture is the only reason it
     was ever found. */
  await page.evaluate(() => {
    document.querySelectorAll('#contacts input, #contacts textarea').forEach((el) => {
      if (el.type === 'file' || el.type === 'checkbox' || el.type === 'radio') return;
      if (!el.value) el.value = 'Measured text 0132';
    });
  });
  const impFound = await page.evaluate(MEASURE);
  ok(impFound.length === 0, 'the import panel, every field filled, is readable',
    impFound.slice(0, 3).map((f) => f.where + ' ' + f.ratio + ':1 "' + f.text + '"').join(' | '));

  await page.click('[data-ct-impx]');
  await page.click('#ct-add');
  await page.evaluate(() => {
    document.querySelectorAll('#contacts input, #contacts textarea').forEach((el) => {
      if (el.type === 'file') return;
      if (!el.value) el.value = 'Measured text 0132';
    });
  });
  const formFound = await page.evaluate(MEASURE);
  ok(formFound.length === 0, 'and so is the add form, every field filled',
    formFound.slice(0, 3).map((f) => f.where + ' ' + f.ratio + ':1 "' + f.text + '"').join(' | '));
  if (SHOTS) await page.screenshot({ path: OUT + '/contacts.png', fullPage: true });

  /* ------------------------------------------------------------------ 9 */
  head('it survives a narrow phone and a mirrored document');
  const sp = await ctx.newPage();
  sp.on('pageerror', (e) => errors.push(String(e)));
  await sp.setViewportSize({ width: 390, height: 900 });
  await sp.goto(ORIGIN + '/portal/index.html', { waitUntil: 'load' });
  await sp.waitForSelector('.ct-list', { timeout: 8000 });
  await sp.waitForTimeout(300);
  const narrow = await sp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(narrow <= 1, 'no sideways scroll at 390px', narrow + 'px over');
  const sFound = await sp.evaluate(MEASURE);
  ok(sFound.length === 0, 'and it is readable there too',
    sFound.slice(0, 3).map((f) => f.where + ' ' + f.ratio + ':1').join(' | '));

  /* The honeypot bug all over again if anything here is positioned with a
     one-sided offset: invisible in English, a four-figure sideways scroll in
     Arabic, because off the end edge the browser extends the document. */
  await sp.evaluate(() => { document.documentElement.dir = 'rtl'; });
  await sp.waitForTimeout(250);
  const rtlNarrow = await sp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(rtlNarrow <= 1, 'and none when the document is mirrored', rtlNarrow + 'px over');
  const searchIcon = await sp.evaluate(() => {
    const i = document.querySelector('.ct-search i'), inp = document.querySelector('.ct-search input');
    if (!i || !inp) return null;
    const a = i.getBoundingClientRect(), b = inp.getBoundingClientRect();
    return { inside: a.left >= b.left - 1 && a.right <= b.right + 1 };
  });
  ok(searchIcon && searchIcon.inside,
    'and the search icon is still inside its own field, not off the far edge',
    JSON.stringify(searchIcon));
  if (SHOTS) await sp.screenshot({ path: OUT + '/contacts-rtl.png', fullPage: true });
  await sp.evaluate(() => { document.documentElement.dir = 'ltr'; });

  /* ----------------------------------------------------------------- 10 */
  head('switching project tabs does not throw away a half-written contact');
  PROJECTS = [PROJ('p1', 'Whitfield Plumbing website'), PROJ('p2', 'Whitfield Plumbing funnel')];
  CONTACTS = RAW.map(pub);
  await open();
  await page.waitForSelector('.ct-list', { timeout: 8000 });
  ok((await page.$$('#tabs .tab')).length === 2, 'the client has two projects, so the dashboard paints tabs');
  await page.click('#ct-add');
  await page.fill('#ct-form [name="name"]', 'Mid Typing');
  await page.fill('#ct-form [name="phone"]', '+44 7700 900999');
  await page.fill('#ct-form [name="note"]', 'Came in while I was on the other job.');
  /* render() repaints plan, contacts and social, not just #project. */
  await page.click('#tabs .tab:nth-child(2)');
  await page.waitForTimeout(300);
  const acrossTabs = await page.evaluate(() => ({
    open: !!document.querySelector('#ct-form'),
    name: (document.querySelector('#ct-form [name="name"]') || {}).value,
    phone: (document.querySelector('#ct-form [name="phone"]') || {}).value,
    note: (document.querySelector('#ct-form [name="note"]') || {}).value,
  }));
  ok(acrossTabs.open, 'the add form is still open after the tab switch');
  ok(acrossTabs.name === 'Mid Typing' && acrossTabs.phone === '+44 7700 900999'
    && acrossTabs.note === 'Came in while I was on the other job.',
    'and every box still holds what they had typed', JSON.stringify(acrossTabs));
  PROJECTS = [];

  head('and it does it without throwing');
  ok(errors.length === 0, 'no page errors', errors.slice(0, 2).join(' | '));

  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  if (SHOTS) console.log('screenshots in ' + OUT);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
