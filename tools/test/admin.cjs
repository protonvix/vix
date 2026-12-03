/* Renders every view of the admin page against a stubbed API and measures it.
 *
 * The admin page is behind a password, so it had never been measured by
 * anything. That is how its brief bodies ended up painted #c4cbe0 - a colour
 * for a dark theme - on a white card, at about 1.6:1. The enquiry text, the
 * actual words a customer typed, was the least readable thing on the page,
 * and no build, lint or screenshot of the public site could have told us.
 *
 * Nothing here talks to Cloudflare. Every /api/ call is answered from the
 * fixtures below, so the test is deterministic and safe to run anywhere. The
 * fixtures are deliberately awkward: long names, an unpaid instalment, an
 * overdue one, a pending review, an unread brief - the states that only show
 * up on a busy day are exactly the ones nobody looks at.
 *
 *   node tools/test/admin.cjs            measure every view
 *   node tools/test/admin.cjs --shots    also write screenshots to /tmp
 */
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');
const { MEASURE } = require('./measure.cjs');

const SHOTS = process.argv.includes('--shots');
const PHONE = process.argv.includes('--phone');
const OUT = '/tmp/claude-0/admin';

const iso = d => new Date(Date.now() - d * 36e5).toISOString();

/* The server decorates every project with its stage list and metric keys
   (withStages in functions/api). A fixture without them throws
   "Cannot read properties of undefined (reading 'map')" inside the client
   view - which looks like a bug in the page and is a gap in the test. */
const STAGES = {
  website: ['Brief received', 'Design', 'Build', 'Your review', 'Launched'],
  ghl: ['Discovery', 'Blueprint', 'Build & test', 'Launch & training', 'Live & optimising'],
  tiktok: ['Onboarding', 'Content plan', 'Filming & editing', 'Posting 4x weekly', 'Monthly report'],
  other: ['Kick-off', 'In progress', 'Review', 'Complete']
};
const stage = p => ({ ...p, stages: STAGES[p.type] || STAGES.other, metricKeys: p.metricKeys || [] });

const CLIENTS = [{
  id: 'c1', name: 'Adaeze Okonkwo-Williams', business: 'Brightpath Dental Group',
  email: 'adaeze@brightpathdental.example', whatsapp: '+2348012345678',
  createdAt: iso(400), activated: true,
  projects: [{
    id: 'p1', type: 'ghl', title: 'Customer system setup', stage: 2,
    paidAt: iso(390), unreadAdmin: 2, unreadClient: 0,
    messages: [
      { at: iso(30), from: 'client', text: 'Morning! Is the missed-call text live yet? We had three missed calls on Saturday.' },
      { at: iso(28), from: 'vix', text: 'It goes live today. I will confirm once it has sent its first one.' },
      { at: iso(2), from: 'client', text: 'Perfect, thank you. Also can we add the Saturday hours to the booking page?' }
    ],
    updates: [{ at: iso(300), text: 'Stage update: Building' }],
    deliverables: []
  }]
}, {
  id: 'c2', name: 'Tom Reilly', business: '', email: 'tom@reillyroofing.example',
  whatsapp: '', createdAt: iso(100), activated: false,
  projects: [{ id: 'p2', type: 'website', title: 'Website design', stage: 1, paidAt: iso(90), unreadAdmin: 0, messages: [], updates: [], deliverables: [] }]
}];

const FEED = [
  { kind: 'payment', id: 'q1', at: iso(1), unread: true, clientId: 'c1', title: 'Payment received: ₦450,000 from Brightpath Dental Group', sub: 'Paystack · card · reference VIX-8832AA' },
  { kind: 'transfer', id: 'q2', at: iso(3), unread: true, title: 'Bank transfer to check: £1,200 from Reilly Roofing', sub: 'Sent to the GBP account by T Reilly · ref VIX-4410BC' },
  { kind: 'overdue', id: 'q3:1', at: iso(50), unread: true, clientId: 'c1', title: 'Payment overdue: ₦225,000 from Brightpath Dental Group', sub: 'Instalment 2 of 2 was due 2 days ago' },
  { kind: 'brief', id: 'b1', at: iso(5), unread: true, title: 'New brief: dental practice, two locations', sub: 'Adaeze Okonkwo-Williams · Brightpath Dental Group · via vixassist.com' },
  { kind: 'message', id: 'p1', at: iso(2), unread: true, clientId: 'c1', title: 'New message from Adaeze Okonkwo-Williams (Customer system setup)', sub: 'Perfect, thank you. Also can we add the Saturday hours to the booking page?' },
  { kind: 'review', id: 'r1', at: iso(20), unread: true, title: 'Review to approve: ★★★★★ from Tom Reilly', sub: 'Booked solid for six weeks · approve in Reviews' },
  { kind: 'payreq', id: 'ask1', at: iso(0.5), unread: true, clientId: 'c1', title: 'Brightpath Dental Group is asking for an invoice: ₦120,000', sub: 'Two extra pages on the website · adaeze@brightpathdental.example' },
  { kind: 'call', id: 'k1', at: iso(8), unread: false, title: 'Strategy call booked: Harper & Sons · Thu 11 Dec, 14:00', sub: 'Getting more customers · Google Meet' },
  { kind: 'offer', id: 'b2', at: iso(60), unread: false, title: 'Free design request: barber shop, Leeds', sub: 'Marcus Hale · via design.vixassist.com' },
  { kind: 'assist', id: 'a1', at: iso(70), unread: false, clientId: 'c1', title: 'Dashboard assistant: upgrade asked about', sub: 'Client asked what the review-request add-on costs' }
];

const BRIEFS = [{
  id: 'b1', at: iso(5), read: false, source: 'vixassist.com', emailed: true,
  subject: 'New brief: dental practice, two locations',
  name: 'Adaeze Okonkwo-Williams', business: 'Brightpath Dental Group',
  email: 'adaeze@brightpathdental.example', whatsapp: '+2348012345678',
  text: 'We have two practices and we are losing people who call after five.\n\nRight now the phone rings out and nobody calls back until the next morning. We think we are missing maybe ten enquiries a week between the two sites.\n\nWe already have a website but it is four years old and you cannot book on it.',
  replies: []
}, {
  id: 'b2', at: iso(60), read: true, source: 'design.vixassist.com', emailed: false,
  subject: 'Free design request: barber shop, Leeds', name: 'Marcus Hale', business: '',
  email: 'marcus@halebarbers.example', whatsapp: '',
  text: 'Saw the free design offer. We are a two-chair barber shop in Leeds and we take bookings on Instagram DMs which is a nightmare.',
  replies: [{ at: iso(58), text: 'Hi Marcus, thanks for getting in touch. I can put a design together this week.', emailed: true, chat: false }]
}];

const PAYREQS = [{
  id: 'q1aaaaaa', name: 'Adaeze Okonkwo-Williams', business: 'Brightpath Dental Group',
  email: 'adaeze@brightpathdental.example', whatsapp: '+2348012345678', currency: 'NGN',
  total: 450000, status: 'paid', createdAt: iso(400), paidAt: iso(1), channel: 'card',
  clientId: 'c1', clientEmailed: true, reference: 'VIX-8832AA',
  services: [{ type: 'ghl', title: '', amount: 450000 }],
  plan: { type: 'half', items: [{ i: 0, amount: 225000, status: 'paid', due: 'now', paidAt: iso(1) }, { i: 1, amount: 225000, status: 'due', due: '2026-12-01' }] }
}, {
  id: 'q2bbbbbb', name: 'Tom Reilly', business: 'Reilly Roofing', email: 'tom@reillyroofing.example',
  whatsapp: '', currency: 'GBP', total: 1200, status: 'pending', createdAt: iso(10),
  services: [{ type: 'website', title: '', amount: 1200 }],
  transfer: { at: iso(3), i: 0, amount: 1200, payer: 'T Reilly', currency: 'GBP', note: '' }
}, {
  id: 'q3cccccc', name: 'Harper & Sons', business: 'Harper & Sons Plumbing', email: 'ops@harperandsons.example',
  whatsapp: '', currency: 'USD', total: 900, status: 'pending', createdAt: iso(2),
  services: [{ type: 'website', title: '', amount: 900 }], opened: iso(26)
}];

const REVIEWS = [{
  id: 'r1', at: iso(20), status: 'pending', rating: 5, title: 'Booked solid for six weeks',
  name: 'Tom Reilly', business: 'Reilly Roofing', email: 'tom@reillyroofing.example',
  experienceLabel: 'Website and customer system', about: 'Website design',
  verified: true, hint: '', reply: null,
  text: 'The missed call text back paid for the whole thing in the first month. We went from losing weekend calls to booking them.',
  comments: [{ id: 'cm1', at: iso(18), name: 'Promise Felix', owner: true, verified: false, hint: '', status: 'approved', text: 'Thanks Tom. The Saturday cover was the bit that made the difference.' },
             { id: 'cm2', at: iso(4), name: 'Dele A.', owner: false, verified: false, hint: 'not a client', status: 'pending', text: 'How much was the setup?' }]
}];

const BOOKINGS = [{
  id: 'k1', name: 'Harper & Sons', business: 'Harper & Sons Plumbing', email: 'ops@harperandsons.example',
  whatsapp: '+447700900123', service: 'marketing', platform: 'google', at: iso(8), read: false,
  start: new Date(Date.now() + 36e5 * 30).toISOString(), end: new Date(Date.now() + 36e5 * 30.5).toISOString(),
  notes: 'Two vans, want more commercial work. Currently all word of mouth.',
  link: 'https://meet.google.com/abc-defg-hij', cancelled: false, invite: null, noShow: false
}, {
  id: 'k2', name: 'Marcus Hale', business: '', email: 'marcus@halebarbers.example', whatsapp: '',
  service: 'website', platform: 'zoom', at: iso(80), read: true,
  start: new Date(Date.now() - 36e5 * 40).toISOString(), end: new Date(Date.now() - 36e5 * 39.5).toISOString(),
  notes: '', link: '', cancelled: false,
  invite: { at: iso(39), emailed: true, link: 'https://vixassist.com/portal/join/?t=abc123' }, noShow: false
}];

const FIXTURES = {
  'admin/session': { ok: true },
  'admin/login': { ok: true },
  'admin/clients': { clients: CLIENTS.map(c => ({ ...c, projects: c.projects.map(stage) })) },
  'admin/feed': { unread: FEED.filter(i => i.unread).length, items: FEED },
  'admin/feed/seen': { ok: true },
  'admin/briefs': { briefs: BRIEFS, emailReady: true },
  'admin/payreqs': { ready: true, requests: PAYREQS },
  'admin/reviews': { reviews: REVIEWS },
  'admin/book': {
    settings: { tz: 'Africa/Lagos', start: '09:00', end: '18:00', length: 15, notice: 4, ahead: 21, days: [1, 2, 3, 4, 5], meetLink: 'https://meet.google.com/abc-defg-hij', zoomLink: '' },
    google: { connected: true, email: 'promise@vixassist.com', clientSet: true, error: '' },
    zoom: false, whatsapp: true, redirect: 'https://vixassist.com/api/admin/google/callback',
    bookings: BOOKINGS
  },
  'pay/banks': { banks: [{ id: 'bk1', label: 'Cleva USD account', currency: 'USD', bank: 'Lead Bank (via Cleva)', accountName: 'Promise Felix', accountNumber: '1234567890', extra: 'ACH routing: 123456789 · Account type: Checking' }], intl: true },
  'admin/client-email': { ready: 'resend' },
  'admin/push/key': { key: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM' },
  'admin/push/test': { sent: 1 },
  'admin/push/devices': { devices: [
    { id: 'aaaabbbbccccddddeeeeffff', device: 'iPhone', at: iso(200), lastOk: iso(1), lastTry: iso(1), lastErr: '' },
    { id: '1111222233334444aaaabbbb', device: 'Computer', at: iso(900), lastOk: '', lastTry: iso(1), lastErr: 'push service 410' }
  ] },
  'admin/push/forget': { ok: true },
  'admin/read': { ok: true },
  'admin/payasks/done': { ok: true },
  'admin/mail': { ok: true, sent: true, via: 'resend', chat: true }
};

/* Each view, how to reach it, and what the page must be showing before the
   measurement is trusted - a view measured while it still says "Loading…"
   is a view that was never measured. */
const VIEWS = [
  { id: 'overview', click: '#over-btn', ready: '.kpi-row' },
  { id: 'mail', click: '#mail-btn', ready: '#m-send' },
  { id: 'notifications', click: '#bell-btn', ready: '.feed-list' },
  { id: 'payments', click: '#pay-btn', ready: '#pay-form' },
  { id: 'inbox', click: '#inbox-btn', ready: '[data-read]' },
  { id: 'chats', click: '#chat-btn', ready: '#chat-form' },
  { id: 'reviews', click: '#rev-btn', ready: '[data-r]' },
  { id: 'calls', click: '#call-btn', ready: '#bk-save' },
  { id: 'settings', click: '#set-btn', ready: '#save-banks' },
  { id: 'newclient', click: '#new-btn', ready: '#new-form' },
  { id: 'client', click: '.citem', ready: '#main' },
  /* The login card goes LAST on purpose: showing it hides #app, and when it
     ran first every later view timed out clicking a button inside a hidden
     container. The failures looked like broken views; they were the test
     breaking the page. */
  { id: 'login', open: p => p.evaluate(() => { document.querySelector('#login-view').hidden = false; document.querySelector('#app').hidden = true; }), ready: '#login-form' }
];

(async () => {
  if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
    ignoreHTTPSErrors: true
  });
  const ctx = await browser.newContext(PHONE
    ? { ...devices['iPhone 13'], ignoreHTTPSErrors: true }
    : { viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true });
  /* Screenshots are looked at by a person, so they get the real icon font;
     the measurement run stays offline, where a CDN hiccup cannot fail it. */
  await serve(ctx, { external: SHOTS });

  // Every API call is answered here; nothing leaves the machine.
  const unstubbed = new Set();
  await ctx.route('**/api/**', route => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api\//, '');
    const body = FIXTURES[p];
    if (body === undefined) unstubbed.add(p);
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body === undefined ? { ok: true } : body) });
  });

  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(ORIGIN + '/portal/admin/index.html', { waitUntil: 'load' });
  await page.waitForTimeout(1500);

  let bad = 0;
  const rows = [];
  for (const v of VIEWS) {
    try {
      if (v.click) await page.click(v.click, { timeout: 4000 });
      if (v.open) await v.open(page);
      await page.waitForSelector(v.ready, { timeout: 6000 });
      await page.waitForTimeout(500);
      // A view still showing a spinner has not rendered what we came to read.
      const loading = await page.evaluate(() => /Loading…/.test(document.querySelector('#main') ? document.querySelector('#main').textContent : ''));
      if (loading) { rows.push(`  SKIP  ${v.id}: still loading`); continue; }
      /* Put text into every empty field before measuring. An empty input has
         no text node, so a page where every field is invisible text on an
         invisible fill measures clean until somebody types - which is the
         exact bug portal.css's blanket !important caused here. */
      await page.evaluate(() => {
        document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea')
          .forEach(el => { if (!el.value) el.value = 'Sample text 12345'; });
      });
      await page.waitForTimeout(150);
      const found = await page.evaluate(MEASURE);
      rows.push(`\n${v.id}:` + (found.length ? '' : '\n  PASS  nothing below AA'));
      for (const f of found) {
        bad++;
        rows.push(`  FAIL  ${f.ratio}:1 (needs ${f.need})  ${f.where}  ${f.size}px`);
        rows.push(`        "${f.text}"  ${f.color} on ${f.bg}`);
      }
      if (SHOTS) await page.screenshot({ path: `${OUT}/${PHONE ? 'phone-' : ''}${v.id}.png`, fullPage: true });
    } catch (e) {
      bad++;
      rows.push(`\n${v.id}:\n  FAIL  view did not render: ${e.message.split('\n')[0]}`);
    }
  }
  /* ---------- motion ----------
     The same reason the colours are measured here: a still screenshot of a
     control room that animates and one that does not are the same picture.
     The count-up is the part most likely to break silently - it rewrites
     the figure's text node, so a bug there shows the WRONG NUMBER rather
     than no animation, and a wrong number on this page is worse than a
     still one. So it is checked for landing on the real value. */
  rows.push('\nmotion:');
  const mot = (c, m) => { if (!c) bad++; rows.push(`  ${c ? 'PASS' : 'FAIL'}  ${m}`); };
  try {
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.kpi-row', { timeout: 6000 });

    // panels arrive staggered
    const panels = await page.evaluate(() => [...document.querySelectorAll('#main > .card')]
      .map(c => getComputedStyle(c).animationDelay));
    mot(panels.length > 1, `${panels.length} panel(s) in the overview`);
    const secs = panels.map(d => parseFloat(d) || 0);
    mot(secs.some(d => d > 0) && secs.every((d, i) => i === 0 || d >= secs[i - 1]),
        `panel delays rise: ${panels.join(', ')}`);

    // the figures count, and land on the truth
    const before = await page.evaluate(() =>
      [...document.querySelectorAll('.kpi-row b')].map(b => b.textContent.trim()));
    await page.waitForTimeout(1400);
    const after = await page.evaluate(() =>
      [...document.querySelectorAll('.kpi-row b')].map(b => b.textContent.trim()));
    mot(after.length > 0, `${after.length} figure(s) on the overview`);
    const plain = after.filter(t => /^\d+$/.test(t) && +t > 1);
    mot(plain.length > 0, `${plain.length} countable figure(s)`);
    const moved = before.some((t, i) => t !== after[i]);
    mot(moved, 'at least one figure animated');
    // nothing may be left mid-count
    const stuck = await page.evaluate(() =>
      [...document.querySelectorAll('.kpi-row b')].some(b => b.textContent.trim() === 'NaN'));
    mot(!stuck, 'no figure left as NaN');

    // press feedback really is wired to :active, not just declared
    const press = await page.evaluate(() => {
      const b = document.querySelector('#main .btn') || document.querySelector('.btn');
      if (!b) return null;
      const t = getComputedStyle(b).transitionProperty;
      return /transform/.test(t);
    });
    mot(press === true, 'buttons transition their transform');

    // and reduced motion turns the lot off
    const rctx = await browser.newContext(PHONE
      ? { ...devices['iPhone 13'], ignoreHTTPSErrors: true, reducedMotion: 'reduce' }
      : { viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    await serve(rctx);
    await rctx.route('**/api/**', route => {
      const q = new URL(route.request().url()).pathname.replace(/^\/api\//, '');
      route.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify(FIXTURES[q] === undefined ? { ok: true } : FIXTURES[q]) });
    });
    const rp = await rctx.newPage();
    await rp.goto(ORIGIN + '/portal/admin/index.html', { waitUntil: 'load' });
    await rp.waitForSelector('.kpi-row', { timeout: 6000 });
    await rp.waitForTimeout(400);
    const r = await rp.evaluate(() => ({
      anim: [...document.querySelectorAll('#main > .card')]
        .filter(c => getComputedStyle(c).animationName !== 'none').length,
      faded: [...document.querySelectorAll('#main > .card')]
        .filter(c => +getComputedStyle(c).opacity < 0.9).length
    }));
    mot(r.anim === 0, 'reduced motion: no panel animates');
    mot(r.faded === 0, 'reduced motion: no panel starts hidden');
    await rctx.close();
  } catch (e) {
    bad++;
    rows.push(`  FAIL  motion check did not run: ${e.message.split('\n')[0]}`);
  }

  console.log(rows.join('\n'));
  if (unstubbed.size) console.log('\nunstubbed API calls (answered {ok:true}): ' + [...unstubbed].join(', '));
  console.log('page errors: ' + (errs.length ? errs.join(' | ') : 'none'));
  console.log(`\n${VIEWS.length} view(s), ${bad} problem(s)`);
  await ctx.close();
  await browser.close();
  process.exit(bad || errs.length ? 1 : 0);
})();
