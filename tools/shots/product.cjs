/* Photographs of the actual product, for the public site.
 *
 *   node tools/shots/product.cjs
 *
 * The home page had no picture of the software on it at all - the only
 * images were a photograph of Promise and the logo - so a visitor had no way
 * to see there was a product. Everything here is the REAL portal, rendered
 * from the real dist/ build against a stubbed API, not a mock-up drawn in a
 * design tool. If the portal changes, these change with it; if a screenshot
 * here shows something the portal does not do, the screenshot is wrong and
 * re-running this is the fix.
 *
 * The data is invented and says so on the page that uses it. It is an
 * example account for a plumbing business, which is what every product
 * screenshot on every software website is - the rule against fake reviews
 * and fake case-study numbers is about claims made ABOUT CLIENTS, and
 * nothing here claims anybody. No real customer's name, number or message
 * ever goes in this file.
 *
 * external: true matters. serve.cjs aborts outside requests so the test
 * suites do not depend on a CDN, and a screenshot taken without it has no
 * icons and no Geist - which does not look obviously broken, it just looks
 * cheap.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('../test/serve.cjs');

const OUT = path.join(__dirname, '..', '..', 'brand', 'product');
const DAY = 86400000;
const iso = (ms) => new Date(Date.now() + ms).toISOString();

const CLIENT = { id: 'c1', name: 'Dana Whitfield', email: 'dana@example.com', business: 'Whitfield Plumbing', currency: 'USD', createdAt: iso(-40 * DAY), activated: true };
const FEATS = ['contacts', 'pipeline', 'booking', 'reviews', 'forms', 'social', 'campaigns', 'funnels', 'workflows', 'ai'];
const PLAN = { state: 'paid', plan: 'pro', planName: 'Pro', until: iso(22 * DAY), daysLeft: 22, features: FEATS, trialUsed: true, trialDays: 7, priced: true, trialing: false, trialUntil: null };
const CATALOGUE = {
  plans: [
    { id: 'starter', name: 'Starter', usd: 49, features: ['contacts', 'pipeline', 'booking', 'reviews', 'forms'] },
    { id: 'pro', name: 'Pro', usd: 99, features: FEATS },
  ],
  periods: { m1: { months: 1, label: '1 month', off: 0 }, m3: { months: 3, label: '3 months', off: 10 }, m12: { months: 12, label: '12 months', off: 20 } },
};

/* Numbers written the way people in all four markets write them, because
   that is what the resolver is built for and what a client's spreadsheet
   actually holds. Every one of these is a documentation/example range or a
   plainly invented local number, never a line anybody can ring. */
const CONTACTS = [
  { id: 'k1', name: 'Marcus Hale',    phone: '+1 415 555 0132',   email: 'marcus@example.com', tag: 'Boiler service', note: 'Annual service due March', phoneOk: true,  phoneE164: '14155550132' },
  { id: 'k2', name: 'Priya Raman',    phone: '+44 7700 900412',   email: 'priya@example.com',  tag: 'Quote sent',     note: 'Bathroom refit, quoted Tuesday', phoneOk: true, phoneE164: '447700900412' },
  { id: 'k3', name: 'Tom Ferreira',   phone: '+61 491 570 156',   email: 'tom@example.com',    tag: 'Booked',         note: 'Thursday 10:30', phoneOk: true,  phoneE164: '61491570156' },
  { id: 'k4', name: 'Aisha Bello',    phone: '+1 604 555 0188',   email: 'aisha@example.com',  tag: 'Repeat',         note: 'Third job this year', phoneOk: true, phoneE164: '16045550188' },
  { id: 'k5', name: 'Niamh Doherty',  phone: '0412 345 678',      email: 'niamh@example.com',  tag: 'New enquiry',    note: 'Came in overnight', phoneOk: false, phoneWhy: 'needs a country code' },
];

const SHOTS = [
  { file: 'contacts',  url: '/portal/', sel: '#contacts',  label: 'the customer list' },
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 1300 }, deviceScaleFactor: 2 });
  await serve(ctx, { external: true });
  await ctx.route('**/api/**', (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api\//, '');
    let body;
    if (p === 'me') body = { client: CLIENT, projects: [], plan: PLAN };
    else if (p === 'plan') body = { plan: PLAN, plans: CATALOGUE.plans, periods: CATALOGUE.periods };
    else if (p === 'contacts') body = { contacts: CONTACTS, total: CONTACTS.length, limit: 5000, unreachable: 1 };
    else if (p === 'social/accounts') body = { accounts: [], mediaTypes: [] };
    else if (p === 'pay/verify') body = { ok: true, paid: false };
    else body = { ok: true };
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });

  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message)));
  /* A throw inside render() arrives as alert(), which Playwright dismisses
     in silence, so a blank panel would photograph as a blank panel. */
  page.on('dialog', (d) => { errs.push('alert(): ' + d.message()); d.dismiss().catch(() => {}); });

  for (const s of SHOTS) {
    await page.goto(ORIGIN + s.url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    const target = s.sel ? await page.$(s.sel) : null;
    if (s.sel && !target) { errs.push('missing ' + s.sel + ' on ' + s.url); continue; }
    const box = target ? await target.boundingBox() : null;
    if (target && (!box || box.height < 80)) { errs.push(s.sel + ' painted nothing (h=' + (box && box.height) + ')'); continue; }
    const file = path.join(OUT, s.file + '.png');
    if (target) await target.screenshot({ path: file });
    else await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 1180, height: s.h || 900 } });
    console.log(`  ${s.file}.png  ${s.label}${box ? `  ${Math.round(box.width)}x${Math.round(box.height)}` : ''}`);
  }

  await browser.close();
  if (errs.length) { console.log('\nERRORS:'); errs.forEach((e) => console.log('  ' + e)); process.exit(1); }
  console.log('\nno page errors, nothing swallowed into a dialog');
})();
