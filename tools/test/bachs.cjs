/* Proves the Bachs payment path, without sending a penny anywhere.
 *
 * Two things in this integration fail silently and expensively, and neither
 * shows up in a build, a page or a screenshot:
 *
 *   1. THE AMOUNT. Bachs speaks decimal strings in the main unit ("29.00").
 *      Paystack speaks integer minor units (2900). Everything downstream of
 *      bachsTx() - including the check that refuses a payment whose amount
 *      doesn't match the invoice - is written against minor units. Get the
 *      conversion wrong by a factor of 100 and a $2,000 build is accepted for
 *      $20, with a receipt, a dashboard and a "project started" email.
 *
 *   2. THE WEBHOOK SIGNATURE. Bachs signs with a PER-ENDPOINT secret, not the
 *      API key. Paystack signs with the API key, so reaching for
 *      BACHS_API_KEY here is the natural mistake - and it rejects every
 *      genuine webhook as a forgery. The symptom is "Bachs never called us",
 *      which sends you looking at Bachs rather than at this file.
 *
 * Both are tested against the REAL code, sliced out of the API source rather
 * than copied, so a copy can't keep passing after the original breaks.
 *
 *   node tools/test/bachs.cjs
 */
const fs = require('fs');
const path = require('path');
const { webcrypto: crypto } = require('crypto');

const API = path.join(__dirname, '..', '..', 'functions', 'api', '[[path]].js');
const src = fs.readFileSync(API, 'utf8');

function slice(fromMark, toMark) {
  const a = src.indexOf(fromMark), b = src.indexOf(toMark);
  if (a < 0 || b < 0 || b <= a) { console.error('could not find ' + fromMark + ' .. ' + toMark + ' in the API'); process.exit(1); }
  return src.slice(a, b);
}

const block =
  slice('function safeEqual(a, b) {', 'const get = async (env, key)') +
  slice('const BACHS_LIVE = "https://api.bachs.io";', 'const payPublic = (q) => ({') +
  slice('async function bachsSigOk(env, raw, req) {', 'async function bachsWebhook(');

const sandbox = { crypto, TextEncoder, Date, Math, JSON, Number, String, Array, Uint8Array, isFinite, fetch: () => { throw new Error('no network in this test'); } };
const M = new Function(...Object.keys(sandbox),
  block + '\nreturn { bachsTx, bachsSigOk, bachsHost, payProvider, payReady, BACHS_CURRENCIES };')(...Object.values(sandbox));

let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  PASS  ' + name); } else { fail++; console.error('  FAIL  ' + name + (extra ? '\n          ' + extra : '')); } };

/* ---------- which host, from the key alone ---------- */
console.log('\nenvironment follows the key, not a separate switch');
ok('sk_live_ goes to production', M.bachsHost({ BACHS_API_KEY: 'sk_live_abc' }) === 'https://api.bachs.io');
ok('sk_sandbox_ goes to sandbox', M.bachsHost({ BACHS_API_KEY: 'sk_sandbox_abc' }) === 'https://sandbox-api.bachs.io');
ok('an unrecognised key is treated as sandbox, never live',
   M.bachsHost({ BACHS_API_KEY: 'oops' }) === 'https://sandbox-api.bachs.io',
   'failing safe matters: the wrong guess here takes real money on a test key');

/* ---------- provider selection ---------- */
console.log('\nwhich processor is live');
ok('Bachs wins when both are configured', M.payProvider({ BACHS_API_KEY: 'sk_sandbox_a', PAYSTACK_SECRET_KEY: 'sk_x' }) === 'bachs');
ok('Paystack still works on its own', M.payProvider({ PAYSTACK_SECRET_KEY: 'sk_x' }) === 'paystack');
ok('neither configured is null, not a crash', M.payProvider({}) === null);
ok('payReady is false with no processor', M.payReady({}) === false);
ok('ZAR is not offered: Bachs does not support it', !M.BACHS_CURRENCIES.includes('ZAR'));
ok('USD is offered: it is the only card rail for US/UK/CA/AU', M.BACHS_CURRENCIES.includes('USD'));

/* ---------- the amount ---------- */
console.log('\nthe amount, converted once at the edge');
const t1 = M.bachsTx({ status: 'completed', payment_status: 'succeeded', amount: '29.00', currency: 'usd' });
ok('"29.00" becomes 2900 minor units, not 29', t1 && t1.amount === 2900, t1 && 'got ' + t1.amount);
ok('currency is upper-cased for the invoice comparison', t1 && t1.currency === 'USD');
const t2 = M.bachsTx({ status: 'completed', payment_status: 'succeeded', amount: '2000', currency: 'USD' });
ok('a whole-number string is still minor units', t2 && t2.amount === 200000, t2 && 'got ' + t2.amount);
const t3 = M.bachsTx({ status: 'completed', payment_status: 'succeeded', amount: '0.07', currency: 'USD' });
ok('sub-unit amounts survive the round trip', t3 && t3.amount === 7, t3 && 'got ' + t3.amount);
ok('a session with NO amount returns null, never a zero',
   M.bachsTx({ status: 'completed', payment_status: 'succeeded', currency: 'USD' }) === null,
   'a zero here would be compared against the invoice and refused quietly; null makes the caller stop');
ok('a non-numeric amount returns null', M.bachsTx({ status: 'completed', amount: 'free', currency: 'USD' }) === null);
ok('no session at all returns null', M.bachsTx(null) === null);

/* ---------- three vocabularies for one idea ---------- */
console.log('\nsuccess, in all three spellings Bachs uses');
const succ = (o) => { const t = M.bachsTx(Object.assign({ amount: '10.00', currency: 'USD' }, o)); return t && t.status === 'success'; };
ok('GET session: completed + succeeded', succ({ status: 'completed', payment_status: 'succeeded' }));
ok('checkout.completed webhook: completed + paid', succ({ status: 'completed', payment_status: 'paid' }));
ok('collection.succeeded webhook: SUCCEEDED (upper case)', succ({ status: 'SUCCEEDED' }));
ok('an open session is not success', !succ({ status: 'open' }));
ok('completed with no payment_status is not success',
   !succ({ status: 'completed' }),
   'a free or abandoned checkout can be completed without a payment');
ok('no_payment_required is not success', !succ({ status: 'completed', payment_status: 'no_payment_required' }));
ok('a failed payment is not success', !succ({ status: 'completed', payment_status: 'failed' }));
ok('OVERPAID is deliberately NOT auto-success',
   !succ({ status: 'OVERPAID' }),
   'an overpayment should reach a person, not be fulfilled by a robot');
ok('ACCEPTED is deliberately NOT auto-success', !succ({ status: 'ACCEPTED' }));

/* ---------- the payment method label ---------- */
console.log('\nthe method shown on the receipt');
const m1 = M.bachsTx({ status: 'SUCCEEDED', amount: '1.00', currency: 'USD', payment_method: 'NGN_BANK_TRANSFER' });
ok('NGN_BANK_TRANSFER reads as "ngn bank transfer"', m1 && m1.channel === 'ngn bank transfer', m1 && m1.channel);
const m2 = M.bachsTx({ status: 'SUCCEEDED', amount: '1.00', currency: 'USD', payment_method_details: { type: 'bank_transfer' } });
ok('collection.succeeded has no top-level method, so the nested one is read',
   m2 && m2.channel === 'bank transfer', m2 && m2.channel);

/* ---------- the webhook signature ---------- */
const SECRET = 'whsec_test_not_a_real_secret';
const enc = new TextEncoder();
async function sign(secret, ts, raw) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(ts + '.' + raw));
  return Array.from(new Uint8Array(mac)).map((x) => x.toString(16).padStart(2, '0')).join('');
}
const req = (h) => ({ headers: { get: (k) => h[String(k).toLowerCase()] || null } });

(async () => {
  console.log('\nwebhook signature');
  const body = JSON.stringify({ type: 'collection.succeeded', data: { reference: 'vix_abc_0_x1y2z3', amount: '2000.00', currency: 'USD' } });
  const now = Math.floor(Date.now() / 1000);
  const good = await sign(SECRET, String(now), body);
  const env = { BACHS_WEBHOOK_SECRET: SECRET, BACHS_API_KEY: 'sk_sandbox_a' };

  ok('a correctly signed V2 webhook is accepted',
     await M.bachsSigOk(env, body, req({ 'x-bachs-signature-v2': 't=' + now + ',v1=' + good })));

  ok('the legacy two-header form is accepted',
     await M.bachsSigOk(env, body, req({ 'x-bachs-signature': good, 'x-bachs-timestamp': String(now) })));

  ok('during a secret rotation, the SECOND v1 value is still tried',
     await M.bachsSigOk(env, body, req({ 'x-bachs-signature-v2': 't=' + now + ',v1=' + 'de'.repeat(32) + ',v1=' + good })),
     'checking only the first would break every payment for the 24 hours a rotation overlaps');

  ok('a forged signature is rejected',
     !(await M.bachsSigOk(env, body, req({ 'x-bachs-signature-v2': 't=' + now + ',v1=' + 'ab'.repeat(32) }))));

  ok('signing with the API KEY instead of the webhook secret is rejected',
     !(await M.bachsSigOk(env, body, req({ 'x-bachs-signature-v2': 't=' + now + ',v1=' + (await sign('sk_sandbox_a', String(now), body)) }))),
     'this is the Paystack habit; it must not quietly work');

  ok('a body altered after signing is rejected',
     !(await M.bachsSigOk(env, body.replace('2000.00', '20.00'), req({ 'x-bachs-signature-v2': 't=' + now + ',v1=' + good }))),
     'the whole point: the amount cannot be edited in flight');

  const old = now - 4000;
  ok('a replayed webhook from an hour ago is rejected',
     !(await M.bachsSigOk(env, body, req({ 'x-bachs-signature-v2': 't=' + old + ',v1=' + (await sign(SECRET, String(old), body)) }))),
     'without a replay window a captured "you were paid" is a free project, for ever');

  ok('a signature with no timestamp is rejected',
     !(await M.bachsSigOk(env, body, req({ 'x-bachs-signature-v2': 'v1=' + good }))));

  ok('no signature header at all is rejected',
     !(await M.bachsSigOk(env, body, req({}))));

  ok('with no webhook secret configured, nothing is accepted',
     !(await M.bachsSigOk({ BACHS_API_KEY: 'sk_sandbox_a' }, body, req({ 'x-bachs-signature-v2': 't=' + now + ',v1=' + good }))),
     'an unset secret must fail closed, not open');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
