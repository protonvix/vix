/* Proves the Flutterwave payment path without moving a penny.
 *
 * Three things in this provider fail silently and expensively. None of them
 * shows up in a build, a page or a screenshot, and two of them look like
 * success while they are losing money.
 *
 *   1. THE STATUS TRAP. The verify response carries TWO fields called status.
 *      The top-level one is "success" and means THE API CALL WORKED. The one
 *      inside data is "successful" and means THE PAYMENT WORKED. One letter
 *      apart, one nesting level apart. Read the top-level one and every
 *      failed, abandoned and cancelled payment reads as paid: the client gets
 *      a receipt, the project starts, the money never arrives, and nothing
 *      anywhere says a word. It is the most expensive single mistake
 *      available in this integration.
 *
 *   2. THE AMOUNT. Flutterwave speaks MAIN units (7500 means seven thousand
 *      five hundred naira). Everything downstream - including the check that
 *      refuses a payment not matching the invoice - works in minor units.
 *      Out by a factor of 100 and a $2,000 build is accepted for $20, with a
 *      receipt and a "project started" email.
 *
 *   3. THE UNSIGNED WEBHOOK. Flutterwave does not sign webhooks. It sends a
 *      STATIC shared secret in a `verif-hash` header which is identical on
 *      every request and does not cover the body at all. So it is a password,
 *      not a signature, and anybody who ever learns it can post "this invoice
 *      is paid" for any invoice at any amount. The only defence is to treat
 *      the body as a rumour and re-verify every transaction against their API
 *      with our own key. These tests prove the code does exactly that.
 *
 * Measured against the REAL code, sliced out of the API source rather than
 * copied, so a copy cannot keep passing after the original breaks.
 *
 *   node tools/test/flutterwave.cjs
 */
const fs = require('fs');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'functions', 'api', '[[path]].js');
const src = fs.readFileSync(API, 'utf8');

function slice(fromMark, toMark) {
  const a = src.indexOf(fromMark), b = src.indexOf(toMark);
  if (a < 0 || b < 0 || b <= a) { console.error('could not find ' + fromMark + ' .. ' + toMark + ' in the API'); process.exit(1); }
  return src.slice(a, b);
}

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS  ' + m); } else { fail++; console.log('  FAIL  ' + m); } };
const head = (t) => console.log('\n' + t);

/* ---------- harness ---------- */
let calls = [], mails = [], fulfilled = [], NEXT = null;

function build(seed) {
  const store = new Map(Object.entries(seed || {}).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  const PORTAL = {
    _m: store,
    get: async (k, t) => { const v = store.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); },
    put: async (k, v) => { store.set(k, typeof v === 'string' ? v : JSON.stringify(v)); },
    delete: async (k) => { store.delete(k); },
  };
  const sandbox = {
    crypto: require('crypto').webcrypto, TextEncoder, Date, Math, JSON, Object, Array, Promise, Set, Map, Number, String, isFinite, encodeURIComponent,
    json: (o, status) => ({ _json: o, status: status || 200 }),
    fail: (status, error) => ({ _json: { error }, status }),
    clean: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200),
    get: async (env, k) => env.PORTAL.get(k, 'json'),
    put: async (env, k, v) => env.PORTAL.put(k, JSON.stringify(v)),
    sendEmail: async (env, m) => { mails.push(m); return { sent: true }; },
    /* planOf is the existing instalment helper; a single full payment is one
       item, which is what every case here uses. */
    planOf: (q) => ({ type: 'full', items: [{ i: 0, amount: q.total, status: q.status === 'paid' ? 'paid' : 'pending' }] }),
    fulfil: async (env, ref, tx) => { fulfilled.push({ ref, tx }); return { q: {}, item: {} }; },
    fetch: async (u, init) => {
      calls.push({ u, init, headers: (init && init.headers) || {} });
      const r = typeof NEXT === 'function' ? NEXT(u, init) : NEXT;
      if (r instanceof Error) throw r;
      return { ok: r.status < 400, status: r.status, text: async () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) };
    },
  };
  const M = new Function(...Object.keys(sandbox),
    slice('function safeEqual(a, b) {', 'const get = async (env, key)') +
    slice('const FLW_BASE = "https://api.flutterwave.com/v3";', '/* ---------------- Bachs payments ---------------- */') +
    '\nreturn { flwTx, flwLookup, flwHashOk, flwWebhook, flwReady, FLW_BASE, FLW_REF_PREFIX };')(...Object.values(sandbox));
  return { M, PORTAL };
}

const HASH = 'the-shared-secret-hash';
const ENV = (PORTAL) => ({ FLW_SECRET_KEY: 'FLWSECK_TEST-x', FLW_WEBHOOK_HASH: HASH, PORTAL });
const REF = 'vix_abc123_0_Zq8x1k';
const hookReq = (body, hash) => ({
  text: async () => JSON.stringify(body),
  headers: { get: (h) => (h.toLowerCase() === 'verif-hash' ? (hash === undefined ? HASH : hash) : '') },
});
/* A real-shaped verify response. Note BOTH status fields. */
const verifyBody = (over) => ({
  status: 'success',                 // the API call worked
  message: 'Transaction fetched successfully',
  data: { id: 77001, tx_ref: REF, status: 'successful', amount: 49, charged_amount: 49, currency: 'USD', payment_type: 'card', ...(over || {}) },
});
const SEED = { ['payref:' + REF]: { id: 'abc123', i: 0 }, 'payreq:abc123': { id: 'abc123', total: 49, currency: 'USD', status: 'pending', name: 'Dana', email: 'd@e.com' } };

async function main() {

head('The status trap: two fields called status, one letter apart');
{
  const { M } = build();
  ok(M.flwTx(verifyBody()).status === 'success', 'data.status "successful" is a real payment');
  /* The whole point. Top-level says success because the API CALL worked. The
     payment did not. */
  for (const bad of ['failed', 'cancelled', 'abandoned', 'pending', 'TIMEOUT', '']) {
    const body = verifyBody({ status: bad });
    ok(body.status === 'success', '  (top-level still says "success" for a ' + (bad || 'blank') + ' payment)');
    ok(M.flwTx(body).status === 'failed', 'data.status "' + bad + '" is NOT a payment, despite the top-level "success"');
  }
  ok(M.flwTx(verifyBody({ status: 'SUCCESSFUL' })).status === 'success', 'and the check is case-insensitive, because their own docs use both cases');
  ok(M.flwTx({ status: 'success' }).status === 'failed', 'a response with no data object at all is not a payment');
  ok(M.flwTx(null).status === 'failed', 'and neither is nothing');
}

head('The amount: main units in, minor units out');
{
  const { M } = build();
  ok(M.flwTx(verifyBody({ amount: 49 })).amount === 4900, '49 becomes 4900 (got ' + M.flwTx(verifyBody({ amount: 49 })).amount + ')');
  ok(M.flwTx(verifyBody({ amount: 470.4 })).amount === 47040, '470.40 becomes 47040 - the 12-month price, which is where rounding would show');
  ok(M.flwTx(verifyBody({ amount: 0.01 })).amount === 1, 'a penny becomes 1, not 0');
  ok(M.flwTx(verifyBody({ amount: 7500 })).amount === 750000, "7500 naira becomes 750000, not 7500");
  /* A missing or junk amount must be unusable, never 0 - a 0 would compare
     equal to a free invoice and sail through. */
  for (const junk of [undefined, null, 'abc', NaN]) ok(M.flwTx(verifyBody({ amount: junk })).amount === -1, 'a junk amount (' + String(junk) + ') is -1, not 0');
}

head('Verify refuses anything that is not this exact invoice');
{
  const { M, PORTAL } = build(SEED);
  const env = ENV(PORTAL);
  const expect = { reference: REF, currency: 'USD', minor: 4900 };

  NEXT = { status: 200, body: verifyBody() };
  ok((await M.flwLookup(env, 77001, expect)).ok === true, 'the right payment for the right invoice is accepted');

  NEXT = { status: 200, body: verifyBody({ tx_ref: 'vix_SOMEONE_ELSE_0_aaa' }) };
  const wrongRef = await M.flwLookup(env, 77001, expect);
  ok(wrongRef.ok === false, "a payment carrying a DIFFERENT invoice's reference is refused");
  ok(/different invoice/i.test(wrongRef.why), 'and says so');

  NEXT = { status: 200, body: verifyBody({ currency: 'NGN' }) };
  ok((await M.flwLookup(env, 77001, expect)).ok === false, 'a payment in the wrong currency is refused - 49 naira is not 49 dollars');

  NEXT = { status: 200, body: verifyBody({ amount: 4.9 }) };
  const short = await M.flwLookup(env, 77001, expect);
  ok(short.ok === false, 'a payment of 4.90 against a 49.00 invoice is refused');
  ok(/amount did not match/i.test(short.why), 'and names the amount as the reason');

  /* Their docs say to accept >= expected. An overpayment is still a payment;
     refusing it leaves a client out of pocket with no project. */
  NEXT = { status: 200, body: verifyBody({ amount: 60 }) };
  ok((await M.flwLookup(env, 77001, expect)).ok === true, 'an OVERpayment is accepted, as their docs direct');

  NEXT = { status: 200, body: verifyBody({ status: 'failed' }) };
  ok((await M.flwLookup(env, 77001, expect)).ok === false, 'a failed payment is refused');

  NEXT = { status: 401, body: { status: 'error', message: 'Authorization required' } };
  const un = await M.flwLookup(env, 77001, expect);
  ok(un.ok === false, 'a bad key is a refusal, not a pass');
  ok(!/authorization|bearer|key/i.test(un.why), 'and the client-facing reason does not leak the key problem: "' + un.why + '"');

  NEXT = new Error('socket hang up');
  ok((await M.flwLookup(env, 77001, expect)).ok === false, 'a dead connection is a refusal, not a pass');

  ok((await M.flwLookup(env, '', expect)).ok === false, 'no transaction id is a refusal');
  /* Their ids are integers, so anything else fails closed rather than being
     scrubbed into something that merely looks harmless today. */
  for (const junk of ['../../admin', 'abc', '1; DROP', '1/../2', ' 77001 x', '-1', '1e9']) {
    calls = [];
    const rj = await M.flwLookup(env, junk, expect);
    ok(rj.ok === false && calls.length === 0, 'a transaction id of ' + JSON.stringify(junk) + ' is refused without any call');
  }
  NEXT = { status: 200, body: verifyBody() };
  calls = [];
  ok((await M.flwLookup(env, ' 77001 ', expect)).ok === true, 'but a real id with stray spaces still works');
}

head('The webhook hash is a PASSWORD, not a signature');
{
  const { M, PORTAL } = build(SEED);
  const env = ENV(PORTAL);
  ok(M.flwHashOk(env, hookReq({}, HASH)) === true, 'the right hash passes');
  ok(M.flwHashOk(env, hookReq({}, 'wrong')) === false, 'a wrong hash fails');
  ok(M.flwHashOk(env, hookReq({}, '')) === false, 'an absent hash fails');
  ok(M.flwHashOk(env, hookReq({}, HASH + 'x')) === false, 'a longer hash fails');
  ok(M.flwHashOk(env, hookReq({}, HASH.slice(0, -1))) === false, 'a truncated hash fails');
  /* With no hash configured, EVERYTHING must fail. Defaulting to open here
     would mean any stranger could post us paid invoices. */
  ok(M.flwHashOk({ FLW_WEBHOOK_HASH: '' }, hookReq({}, '')) === false, 'with no hash configured, nothing is accepted');
  ok(M.flwHashOk({}, hookReq({}, 'anything')) === false, 'and an unconfigured endpoint does not accept "anything"');
  const r = await M.flwWebhook(env, hookReq({ event: 'charge.completed', data: { id: 1, tx_ref: REF } }, 'wrong'), 'https://x.com');
  ok(r.status === 401, 'a webhook with the wrong hash is rejected outright (got ' + r.status + ')');
}

head('A forged webhook cannot pay an invoice, even with the right hash');
{
  /* This is the attack the static hash makes possible. Somebody who learns
     the hash posts us a perfect "paid" event for a real invoice, at the full
     amount. The body is internally consistent and the header checks out. The
     ONLY thing standing in the way is that the code goes and asks
     Flutterwave, with our own key, whether it actually happened. */
  const { M, PORTAL } = build(SEED);
  const env = ENV(PORTAL);
  mails = []; fulfilled = []; calls = [];
  NEXT = { status: 200, body: verifyBody({ status: 'failed' }) };   // the truth
  const forged = { event: 'charge.completed', data: { id: 77001, tx_ref: REF, status: 'successful', amount: 49, currency: 'USD' } };
  const r = await M.flwWebhook(env, hookReq(forged, HASH), 'https://x.com');
  ok(r._json.verified === false, 'the forged webhook does not verify');
  ok(fulfilled.length === 0, 'and NOTHING is credited');
  ok(calls.some((c) => /\/transactions\/77001\/verify/.test(c.u)), 'because the code asked Flutterwave itself rather than believing the body');
  ok(mails.length === 1, 'and Promise is told');
  ok(/hash may have leaked/i.test(mails[0].text), 'and told what it might mean, with what to do about it');

  /* Same again, but the attacker inflates the amount. */
  mails = []; fulfilled = [];
  NEXT = { status: 200, body: verifyBody({ amount: 1 }) };          // they really paid 1
  await M.flwWebhook(env, hookReq({ event: 'charge.completed', data: { id: 77001, tx_ref: REF, status: 'successful', amount: 49 } }, HASH), 'https://x.com');
  ok(fulfilled.length === 0, 'a webhook claiming 49 when 1 was paid credits nothing');

  /* And the honest case still works. */
  mails = []; fulfilled = [];
  NEXT = { status: 200, body: verifyBody() };
  const good = await M.flwWebhook(env, hookReq({ event: 'charge.completed', data: { id: 77001, tx_ref: REF, status: 'successful', amount: 49 } }, HASH), 'https://x.com');
  ok(good._json.verified === true, 'a genuine webhook verifies');
  ok(fulfilled.length === 1, 'and IS credited');
  ok(fulfilled[0].tx.amount === 4900, 'with the amount converted to minor units on the way in');
  ok(mails.length === 0, 'and Promise is not emailed about a payment that simply worked');
}

head('One webhook URL, two websites');
{
  /* A Flutterwave business has a single webhook URL. When the same business
     also serves another site, its events land here too. They must be ignored
     WITH a 200 - a non-200 makes Flutterwave retry three times over an hour
     and then mark the endpoint unhealthy, for an event that was never ours. */
  const { M, PORTAL } = build(SEED);
  const env = ENV(PORTAL);
  calls = []; fulfilled = [];
  const other = await M.flwWebhook(env, hookReq({ event: 'charge.completed', data: { id: 999, tx_ref: 'otherco_order_5512', status: 'successful', amount: 100 } }, HASH), 'https://x.com');
  ok(other.status === 200, "another site's event is answered 200, not an error (got " + other.status + ")");
  ok(other._json.ignored === 'not-ours', 'and is explicitly marked as not ours');
  ok(calls.length === 0, 'and costs nothing - no verify call is even made');
  ok(fulfilled.length === 0, 'and credits nothing');
  ok(M.FLW_REF_PREFIX === 'vix_', 'the prefix that decides this is the one our references carry');
  ok(REF.startsWith(M.FLW_REF_PREFIX), 'and our own reference really does start with it');
}

head('A reference we do not know is shrugged off, not fulfilled');
{
  const { M, PORTAL } = build(SEED);
  const env = ENV(PORTAL);
  calls = []; fulfilled = [];
  const r = await M.flwWebhook(env, hookReq({ event: 'charge.completed', data: { id: 5, tx_ref: 'vix_nosuch_0_aaaaaa', status: 'successful' } }, HASH), 'https://x.com');
  ok(r.status === 200 && r._json.ignored === 'unknown-reference', 'an unknown vix_ reference is ignored with a 200');
  ok(fulfilled.length === 0, 'and credits nothing');
  const noTx = await M.flwWebhook(env, hookReq({ event: 'charge.completed', data: { tx_ref: REF } }, HASH), 'https://x.com');
  ok(noTx._json.ignored === 'no-transaction', 'an event with no transaction id is ignored');
  ok((await M.flwWebhook(env, { text: async () => 'not json', headers: { get: () => HASH } }, 'https://x.com')).status === 400, 'a malformed body is a 400, not a crash');
}

head('A cancelled subscription is acted on, not swallowed');
{
  /* Flutterwave gives up after three consecutive failed renewals. If nothing
     listens, the client keeps full access forever on a dead card. */
  const { M, PORTAL } = build(SEED);
  mails = [];
  const r = await M.flwWebhook(ENV(PORTAL), hookReq({ event: 'subscription.cancelled', data: { plan: 3807, interval: 'monthly', status: 'deactivated', customer: { email: 'd@e.com' } } }, HASH), 'https://x.com');
  ok(r._json.noted === 'subscription.cancelled', 'the event is recognised');
  ok(mails.length === 1, 'and Promise is told');
  ok(/three renewals failed/i.test(mails[0].text), 'with what it usually means');
  ok(/d@e\.com/.test(mails[0].text), 'and who it is about');
}

head('The request their API requires');
{
  const { M, PORTAL } = build(SEED);
  calls = [];
  NEXT = { status: 200, body: verifyBody() };
  await M.flwLookup(ENV(PORTAL), 77001, null);
  const c = calls[0];
  ok(c.u === M.FLW_BASE + '/transactions/77001/verify', 'verify hits the documented v3 path');
  ok(/^Bearer FLWSECK/.test(c.headers.Authorization), 'with the secret key as a Bearer token');
  ok(M.FLW_BASE === 'https://api.flutterwave.com/v3', 'on v3, which is the only version with a hosted checkout');
  ok(M.flwReady({ FLW_SECRET_KEY: 'x' }) === true, 'a key means ready');
  ok(M.flwReady({ FLW_SECRET_KEY: '  ' }) === false, 'whitespace is not a key');
  ok(M.flwReady({}) === false, 'and no key is not ready');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
