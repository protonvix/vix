/* What the pay page TELLS A CUSTOMER about who is taking their money.
 *
 *   node tools/test/pay-page.cjs
 *
 * Two sentences on this page are promises about a line the customer will
 * later read on their bank statement, and both were written into the markup
 * as literals:
 *
 *     "Flutterwave, our secure payment partner, processes the payment.
 *      Your bank notification and statement will show Vix Assist
 *      (via Flutterwave)."
 *     "Secured by Flutterwave"
 *
 * Which processor actually runs is decided by which key is in Cloudflare -
 * payProvider() reads FLW_SECRET_KEY, then BACHS_API_KEY, then
 * PAYSTACK_SECRET_KEY - so the page named Flutterwave whoever took the money.
 * Switch the key to Bachs and every customer is told to expect a statement
 * line that will never appear. An unrecognised line on a statement is the
 * single most common cause of a chargeback, and a chargeback costs the money
 * AND a fee. Promise hit the softer version of this for real: his Bachs
 * account was opened as "JoinstreamAlly", so that is what his customers'
 * statements would have said.
 *
 * The third sentence is the currency. It read "You're charged in naira, and
 * your bank converts it to your currency" - true for Flutterwave, and true
 * for the PACKAGE path, which packagePrice() hardcodes to NGN. It is false
 * for the INVOICE path, which defaults to USD (line 1992 of the worker). A
 * customer in Boston reading "charged in naira" at the moment of paying
 * either stops, or pays and cannot reconcile their statement.
 *
 * So the page asks the API, and this measures the rendered text, per
 * provider, on both paths. The build and the HTML cannot see any of it:
 * the sentences no longer exist as literals anywhere.
 */
const { chromium } = require('playwright');
const { serve, ORIGIN } = require('./serve.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };

const INVOICE = {
  id: 'abc123def456', ref: 'VIX-ABC123', usd: 420, transferAt: null,
  name: 'Dana Whitfield', business: 'Whitfield Plumbing', currency: 'USD', total: 420,
  services: [{ type: 'website', title: 'Website rebuild', amount: 420 }], status: 'sent', note: '',
};
const PACKAGE = {
  key: 'starter', name: 'Starter Site', type: 'website', eta: '7 days',
  features: ['Five pages', 'Booking form'], usdList: 500, usd: 420, discount: 16,
  currency: 'NGN', amount: 640000,
};

/* brand is whatever payBrand(env) returns for the key that is set; null is a
   container with no processor configured at all, which must not invent one. */
async function render(what, brand, intl) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  await serve(ctx);
  const errors = [];
  await ctx.route('**/api/**', (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api\//, '');
    let body = {};
    if (p.startsWith('pay/banks')) body = { banks: [], rates: { USD: 1, NGN: 1540, GBP: 0.79, EUR: 0.92 }, intl, brand };
    else if (p.startsWith('pay/package')) body = { package: PACKAGE, ready: true };
    else if (p.startsWith('pay/')) body = { request: INVOICE, billing: null, plan: null, ready: true };
    else body = {};
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  /* A throw inside the render chain surfaces as alert(), which Playwright
     dismisses in silence, leaving every assertion below reading an empty
     panel and passing. */
  page.on('dialog', (d) => { errors.push('alert(): ' + d.message()); d.dismiss().catch(() => {}); });
  const url = what === 'package' ? ORIGIN + '/pay/?p=starter' : ORIGIN + '/pay/?r=abc123def456';
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const seen = await page.evaluate(() => {
    const t = (id) => { const el = document.getElementById(id); return el ? el.textContent.trim() : null; };
    const vis = (id) => { const el = document.getElementById(id); return !!el && !el.hidden && el.offsetParent !== null; };
    return { merchant: vis('merchant') ? (document.getElementById('merchant').innerText || '') : '',
             trust: t('trust-sec'), intlShown: vis('intl-line'), intlText: t('intl-ccy'), who: t('mer-who'), via: t('mer-via') };
  });
  await browser.close();
  return { seen, errors };
}

(async () => {
  console.log('\nInvoice path (worker defaults these to USD), Bachs live:');
  let r = await render('invoice', 'Bachs', true);
  ok(r.errors.length === 0, 'nothing swallowed into a dialog or page error' + (r.errors[0] ? ' — ' + r.errors[0] : ''));
  ok(r.seen.merchant.length > 0, 'the merchant block actually painted');
  ok(/Bachs, our secure payment partner/.test(r.seen.who), 'names Bachs as the processor');
  ok(r.seen.via === '(via Bachs)', 'the statement line promises "(via Bachs)", got ' + JSON.stringify(r.seen.via));
  ok(!/Flutterwave/.test(r.seen.merchant), 'does NOT name Flutterwave anywhere in the block');
  ok(r.seen.trust === 'Secured by Bachs', 'the trust badge reads "Secured by Bachs", got ' + JSON.stringify(r.seen.trust));
  ok(r.seen.intlShown, 'the international line is shown when intl is on');
  ok(/charged in US dollars/.test(r.seen.intlText), 'says US dollars, not naira — got ' + JSON.stringify(r.seen.intlText));
  ok(!/naira/i.test(r.seen.intlText), 'the word naira appears nowhere on a USD invoice');

  console.log('\nPackage path (packagePrice hardcodes NGN), Bachs live:');
  r = await render('package', 'Bachs', true);
  ok(r.errors.length === 0, 'nothing swallowed into a dialog or page error' + (r.errors[0] ? ' — ' + r.errors[0] : ''));
  ok(/charged in naira/.test(r.seen.intlText), 'naira IS correct here — got ' + JSON.stringify(r.seen.intlText));
  ok(r.seen.trust === 'Secured by Bachs', 'still names the live processor');

  console.log('\nFlutterwave live (the key that currently wins in payProvider):');
  r = await render('invoice', 'Flutterwave', true);
  ok(/Flutterwave, our secure payment partner/.test(r.seen.who), 'names Flutterwave when Flutterwave is live');
  ok(r.seen.via === '(via Flutterwave)', 'the statement line follows the live processor');
  ok(!/Bachs/.test(r.seen.merchant), 'does not name Bachs when Flutterwave holds the key');

  console.log('\nNo processor configured — must not invent one:');
  r = await render('invoice', null, false);
  ok(r.errors.length === 0, 'nothing swallowed into a dialog or page error' + (r.errors[0] ? ' — ' + r.errors[0] : ''));
  ok(!/Flutterwave|Bachs|Paystack/.test(r.seen.merchant), 'names no processor at all');
  ok(r.seen.trust === 'Secured payment', 'falls back to a claim that is true, got ' + JSON.stringify(r.seen.trust));
  ok(!r.seen.intlShown, 'the international line stays hidden while intl is off');

  console.log('\nNo processor name survives as a literal in the shipped markup:');
  const fs = require('fs'), path = require('path');
  const root = fs.existsSync(path.join(__dirname, '..', '..', 'dist', 'index.html')) ? 'dist' : '.';
  const html = fs.readFileSync(path.join(__dirname, '..', '..', root, 'pay', 'index.html'), 'utf8');
  const markup = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  ok(!/Flutterwave|Bachs|Paystack/.test(markup),
    'no processor is named in the markup at all — it is served, got ' + JSON.stringify((markup.match(/Flutterwave|Bachs|Paystack/g) || []).join(', ')));

  console.log('\n' + pass + ' passed, ' + fail + ' failed\n');
  process.exit(fail ? 1 : 0);
})();
