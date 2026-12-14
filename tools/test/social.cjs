/* Proves the social posting layer without sending a single post anywhere.
 *
 * This file talks to a supplier's API, which makes it the riskiest place on
 * the site for two separate reasons:
 *
 *   1. THE SUPPLIER'S NAME. Every other page is checked by supplier.cjs, but
 *      this is the one file whose job is to speak to them - so it is the one
 *      place where passing an error straight through is the natural, lazy,
 *      almost invisible mistake. Their 401 body says who they are. Forward it
 *      and a client reads the name of the platform Promise is reselling, in a
 *      red box, at the moment they are already annoyed. So every client-facing
 *      string this module can emit is collected and checked by name below.
 *
 *   2. POSTING INTO THE WRONG ACCOUNT. The workspace id decides whose
 *      Instagram a post lands in. A default, a fallback, or a value trusted
 *      from the browser would eventually publish one client's content to
 *      another client's audience. There is no fallback, and the test proves
 *      an id the workspace does not own is refused.
 *
 * Everything that their API would answer with a 422 is checked here first,
 * because a 422 forwarded from a service the client has never heard of tells
 * them nothing they can act on.
 *
 *   node tools/test/social.cjs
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

const DAY = 86400000;
const T0 = Date.now();
const iso = (t) => new Date(t).toISOString();

/* ---------- the harness ---------- */
let calls = [], mails = [], NEXT = null;

function build(sessionClient) {
  const sandbox = {
    Date, Math, JSON, Object, Array, Promise, Set, Map, Number, String, isFinite,
    json: (o, status) => ({ _json: o, status: status || 200 }),
    fail: (status, error) => ({ _json: { error }, status }),
    clean: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200),
    clientFromSession: async () => sessionClient,
    sendEmail: async (env, m) => { mails.push(m); return { sent: true }; },
    fetch: async (u, init) => {
      calls.push({ u, init, headers: (init && init.headers) || {} });
      const r = typeof NEXT === 'function' ? NEXT(u, init) : NEXT;
      if (r instanceof Error) throw r;
      return { ok: r.status < 400, status: r.status, text: async () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) };
    },
  };
  return new Function(...Object.keys(sandbox),
    slice('const TRIAL_DAYS = 3;', 'async function signup(env, req, origin)') +
    slice('const SOCIAL_BASE = "https://services.leadconnectorhq.com";', '/* ---------------- client routes ---------------- */') +
    '\nreturn { socialAccounts, socialPost, socialWhy, socialReady, SOCIAL_CAP, SOCIAL_BASE, SOCIAL_VERSION, needsPlan, planState };'
  )(...Object.values(sandbox));
}

const ENV = { SOCIAL_TOKEN: 'a-token', PORTAL: null };
const req = (body) => ({ json: async () => body, headers: { get: () => '' } });

/* A paying Pro client with a linked workspace. */
const pro = () => ({ id: 'c1', name: 'Dana Whitfield', email: 'dana@example.com', business: 'Whitfield Plumbing',
  plan: 'pro', planEndsAt: iso(T0 + 20 * DAY), trialEndsAt: iso(T0 - 30 * DAY), locationId: 'LOC123abc456' });

const ACCOUNTS = { accounts: [
  { id: 'ig1', platform: 'instagram', name: '@whitfieldplumbing' },
  { id: 'fb1', platform: 'facebook', name: 'Whitfield Plumbing' },
  { id: 'bs1', platform: 'bluesky', name: 'whitfield.bsky.social' },
] };

async function main() {

head('The plan gate');
{
  const over = { ...pro(), plan: null, planEndsAt: null, trialEndsAt: iso(T0 - DAY) };
  let M = build(over);
  NEXT = { status: 200, body: ACCOUNTS };
  const r = await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'hello' }), 'https://x.com');
  ok(r.status === 402, 'a client whose trial has ended cannot post (got ' + r.status + ')');
  ok(/trial has ended/i.test(r._json.error), 'and is told why, in plain words');
  ok(/upgrade/i.test(r._json.error), 'and told what to do about it');

  const starter = { ...pro(), plan: 'starter' };
  M = build(starter);
  const r2 = await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'hello' }), 'https://x.com');
  ok(r2.status === 402, 'a Starter client cannot post either - social is the Pro feature');
  ok(/does not include/i.test(r2._json.error), 'and is told it is a plan limit, not a fault');

  const trial = { ...pro(), plan: null, planEndsAt: null, trialEndsAt: iso(T0 + 2 * DAY) };
  M = build(trial);
  calls = []; NEXT = (u) => (/accounts/.test(u) ? { status: 200, body: ACCOUNTS } : { status: 201, body: { results: { post: { _id: 'p1', status: 'published' } } } });
  const r3 = await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'hello' }), 'https://x.com');
  ok(r3._json.ok === true, 'a client ON THE FREE TRIAL can post - that is what "all features" means');
}

head('The supplier is never named to a client');
{
  /* Collect every client-facing string this module can produce, including the
     mapped version of their own 401 body, which literally says who they are. */
  const strings = [];
  const M = build(pro());
  for (const r of [
    { why: 'not-configured' }, { why: 'unreachable' }, { why: 'not-json' },
    { why: 'rejected', status: 401 }, { why: 'rejected', status: 403 }, { why: 'rejected', status: 404 },
    { why: 'rejected', status: 422 }, { why: 'rejected', status: 429 }, { why: 'rejected', status: 400 },
    { why: 'rejected', status: 500 },
  ]) strings.push(M.socialWhy(r));

  /* And the real refusals, driven through the route. */
  const bad = [
    {}, { accountIds: [] }, { accountIds: ['fb1'] }, { accountIds: ['ig1'], summary: 'x' },
    { accountIds: ['fb1'], summary: 'x', media: [{ url: 'http://a.jpg', type: 'image/jpeg' }] },
    { accountIds: ['fb1'], summary: 'x', media: [{ url: 'https://a.exe', type: 'application/exe' }] },
    { accountIds: ['fb1'], summary: 'x', scheduleDate: 'tomorrow' },
    { accountIds: ['fb1'], summary: 'x', scheduleDate: iso(T0 + 1000) },
    { accountIds: ['nope'], summary: 'x' },
    { accountIds: ['bs1'], summary: 'y'.repeat(400) },
    { accountIds: ['fb1'], summary: 'x', type: 'carousel' },
  ];
  NEXT = (u) => (/accounts/.test(u) ? { status: 200, body: ACCOUNTS } : { status: 422, body: { statusCode: 422, message: ['Unprocessable Entity'] } });
  for (const b of bad) {
    const r = await M.socialPost(ENV, req(b), 'https://x.com');
    if (r._json && r._json.error) strings.push(r._json.error);
  }
  /* Their 401 body, forwarded, would read: "Invalid token: access token is
     invalid" from services.leadconnectorhq.com. Prove none of it escapes. */
  NEXT = { status: 401, body: { statusCode: 401, message: 'Invalid token: access token is invalid', error: 'Unauthorized' } };
  const un = await M.socialAccounts(ENV, req({}));
  strings.push(un._json.error || '');

  const banned = /gohighlevel|highlevel|\bghl\b|leadconnector|lead connector/i;
  const offenders = strings.filter((s) => banned.test(s));
  ok(offenders.length === 0, 'none of the ' + strings.length + ' client-facing messages names the supplier' + (offenders.length ? ': ' + offenders[0] : ''));
  ok(!strings.some((s) => /access token|bearer|invalid token/i.test(s)), 'and none leaks their developer wording either');
  ok(strings.every((s) => s && s.length > 15), 'every message actually says something (none is blank or a bare code)');
  ok(!JSON.stringify(un._json).match(banned), 'the whole 401 response body is clean, not just the message field');
}

head('It cannot post into somebody else\'s accounts');
{
  const M = build(pro());
  NEXT = (u) => (/accounts/.test(u) ? { status: 200, body: ACCOUNTS } : { status: 201, body: { results: { post: { _id: 'p' } } } });
  calls = [];
  const r = await M.socialPost(ENV, req({ accountIds: ['SOMEONE-ELSES-ID'], summary: 'hello' }), 'https://x.com');
  ok(r.status === 400, 'an account id the workspace does not own is refused (got ' + r.status + ')');
  ok(!calls.some((c) => /\/posts$/.test(c.u)), 'and no post was sent at all');

  /* No workspace id, no posting, and no guessing one. */
  const nolink = { ...pro(), locationId: undefined };
  const M2 = build(nolink);
  calls = [];
  const r2 = await M2.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'hi' }), 'https://x.com');
  ok(r2.status === 409, 'a client with no workspace linked is refused, not defaulted');
  ok(calls.length === 0, 'and nothing was sent anywhere');
  for (const junk of ['', 'short', '../../etc', 'LOC 123', 'a'.repeat(50), null, 123, { id: 'x' }]) {
    const Mj = build({ ...pro(), locationId: junk });
    calls = [];
    const rj = await Mj.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'hi' }), 'https://x.com');
    ok(rj.status === 409 && calls.length === 0, 'a junk workspace id (' + JSON.stringify(junk) + ') is refused and sends nothing');
  }
}

head('Everything that would come back as a 422 is caught first');
{
  const M = build(pro());
  NEXT = (u) => (/accounts/.test(u) ? { status: 200, body: ACCOUNTS } : { status: 201, body: { results: { post: { _id: 'p' } } } });

  calls = [];
  const noMedia = await M.socialPost(ENV, req({ accountIds: ['ig1'], summary: 'just words' }), 'https://x.com');
  ok(noMedia.status === 400, 'Instagram with no picture is refused before sending');
  ok(/Instagram/.test(noMedia._json.error), 'and the message names Instagram, so they know which one');
  ok(!calls.some((c) => /\/posts$/.test(c.u)), 'and nothing was sent');

  const cap = await M.socialPost(ENV, req({ accountIds: ['bs1', 'fb1'], summary: 'y'.repeat(350) }), 'https://x.com');
  ok(cap.status === 400, 'a caption over the STRICTEST limit of the chosen platforms is refused');
  ok(/300/.test(cap._json.error) && /350/.test(cap._json.error),
    'and the message gives both numbers, so they know how much to cut (' + cap._json.error + ')');
  const fbOnly = await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'y'.repeat(350) }), 'https://x.com');
  ok(fbOnly._json.ok === true, 'the same caption is fine when Bluesky is not in the list');

  ok((await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: '' }), 'https://x.com')).status === 400, 'an empty post is refused');
  ok((await M.socialPost(ENV, req({ accountIds: [], summary: 'x' }), 'https://x.com')).status === 400, 'no accounts chosen is refused');
  ok((await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x', type: 'carousel' }), 'https://x.com')).status === 400, 'an unknown post type is refused');
  ok((await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x', media: [{ url: 'http://a.jpg', type: 'image/jpeg' }] }), 'https://x.com')).status === 400, 'a plain http media link is refused');
  ok((await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x', media: [{ url: 'https://a.exe', type: 'application/x-msdownload' }] }), 'https://x.com')).status === 400, 'an unsupported file type is refused');
}

head('Scheduling, and the one-minute cliff in their API');
{
  const M = build(pro());
  NEXT = (u) => (/accounts/.test(u) ? { status: 200, body: ACCOUNTS } : { status: 201, body: { results: { post: { _id: 'p', status: 'scheduled' } } } });

  ok((await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x', scheduleDate: iso(T0 - 1000) }), 'https://x.com')).status === 400, 'a time in the past is refused');
  ok((await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x', scheduleDate: 'next tuesday' }), 'https://x.com')).status === 400, 'an unparseable date is refused');
  /* Their API rejects under 60s with a 422. We refuse under 120s, so a client
     who picks "one minute from now" and then spends twenty seconds reading
     the confirmation is not refused by the clock. */
  const tight = await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x', scheduleDate: iso(T0 + 70000) }), 'https://x.com');
  ok(tight.status === 400, 'a time 70 seconds away is refused by us, above their 60-second cliff');
  ok(/two minutes/i.test(tight._json.error), 'and the message says how far ahead to pick');
  ok((await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x', scheduleDate: iso(T0 + 400 * DAY) }), 'https://x.com')).status === 400, 'more than a year away is refused');

  calls = [];
  const good = await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x', scheduleDate: iso(T0 + 3 * DAY) }), 'https://x.com');
  ok(good._json.ok === true, 'a sensible future time is accepted');
  const sent = JSON.parse(calls.find((c) => /\/posts$/.test(c.u)).init.body);
  ok(sent.status === 'scheduled', 'and it is sent with status "scheduled", which their API requires alongside a date');
  ok(/Z$/.test(sent.scheduleDate), 'and the date is sent as ISO in UTC, not a local string');
  ok(Math.abs(Date.parse(sent.scheduleDate) - (T0 + 3 * DAY)) < 2000, 'and it is the time the client actually picked');

  calls = [];
  await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x' }), 'https://x.com');
  const now = JSON.parse(calls.find((c) => /\/posts$/.test(c.u)).init.body);
  ok(now.status === 'published' && !('scheduleDate' in now), 'with no date it posts now, and sends no date at all');
}

head('The request their API actually requires');
{
  const M = build(pro());
  calls = [];
  NEXT = (u) => (/accounts/.test(u) ? { status: 200, body: ACCOUNTS } : { status: 201, body: { results: { post: { _id: 'POST99', status: 'published' } } } });
  const r = await M.socialPost(ENV, req({ accountIds: ['fb1', 'bs1'], summary: 'Fitted a new boiler today.' }), 'https://x.com');
  const c = calls.find((x) => /\/posts$/.test(x.u));
  ok(c.u === M.SOCIAL_BASE + '/social-media-posting/LOC123abc456/posts', 'it posts to the documented path with the client workspace in it');
  ok(c.headers.Version === 'v3', 'the required Version header is sent (missing it is a 401 that reads like a bad key)');
  ok(/^Bearer /.test(c.headers.Authorization), 'the token is sent as a Bearer token');
  ok(c.headers['Content-Type'] === 'application/json', 'and the body is declared as JSON');
  const body = JSON.parse(c.init.body);
  ok(body.type === 'post', '"type" is sent - it is the one field their API marks required');
  ok(Array.isArray(body.accountIds) && body.accountIds.length === 2, 'both chosen accounts go in one request, as their API intends');
  ok(r._json.id === 'POST99', 'the created post id is read from results.post._id');
  ok(r._json.accounts === 2, 'and the client is told how many accounts it went to');
}

head('A broken answer is never reported as "you have no accounts"');
{
  const M = build(pro());
  /* The shape of this response is the unverified part of the whole module -
     its reference page would not load. So a shape we cannot read must say so,
     because [] reads as "nothing connected" and sends the client off to
     reconnect accounts that were fine. */
  for (const body of [{ unexpected: true }, { results: { nope: 1 } }, {}, { accounts: 'not-an-array' }]) {
    NEXT = { status: 200, body };
    const r = await M.socialAccounts(ENV, req({}));
    ok(r.status === 502, 'an unreadable accounts response is an error, not an empty list');
    ok(!/no accounts|none connected/i.test(r._json.error || ''), 'and does not tell them they have nothing connected');
    ok(/our end/i.test(r._json.error || ''), 'and owns the problem rather than blaming their accounts');
  }
  NEXT = { status: 200, body: { accounts: [] } };
  const empty = await M.socialAccounts(ENV, req({}));
  ok(empty.status === 200 && empty._json.accounts.length === 0, 'a genuinely empty list IS reported as empty');

  NEXT = { status: 200, body: ACCOUNTS };
  const fine = await M.socialAccounts(ENV, req({}));
  ok(fine._json.accounts.length === 3, 'a good list is read');
  ok(fine._json.accounts[0].platform === 'instagram', 'with the platform lower-cased');
  ok(!('avatar' in fine._json.accounts[0]) || fine._json.accounts[0].avatar === '', 'and a missing avatar is empty, not undefined');
  NEXT = { status: 200, body: { accounts: [{ id: 'a', platform: 'x', avatar: 'javascript:alert(1)' }] } };
  const eva = await M.socialAccounts(ENV, req({}));
  ok(eva._json.accounts[0].avatar === '', 'an avatar that is not an https url is dropped, not passed to the page');
}

head('Failures are loud to Promise and quiet to the client');
{
  const M = build(pro());
  mails = [];
  NEXT = (u) => (/accounts/.test(u) ? { status: 200, body: ACCOUNTS } : { status: 500, body: { message: 'upstream exploded at leadconnectorhq' } });
  const r = await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x' }), 'https://x.com');
  ok(r.status === 502, 'a server failure at their end is a 502 to us, not a success');
  ok(mails.length === 1, 'Promise is emailed about it');
  ok(/leadconnector/i.test(JSON.stringify(mails[0])), 'his email keeps the real detail, because he cannot debug from the vague version');
  ok(!/leadconnector/i.test(r._json.error), 'and the client never sees it');
  ok(/nothing was posted|could not be sent/i.test(r._json.error), 'the client is told plainly that nothing went out');

  mails = [];
  NEXT = new Error('connect ETIMEDOUT');
  const dead = await M.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x' }), 'https://x.com');
  ok(dead.status === 502, 'a dead connection does not throw out of the route');
  ok(/try again/i.test(dead._json.error), 'and invites a retry rather than blaming the post');

  mails = [];
  const M2 = build(pro());
  NEXT = (u) => (/accounts/.test(u) ? { status: 200, body: ACCOUNTS } : { status: 422, body: { statusCode: 422, message: ['Unprocessable Entity'] } });
  const r422 = await M2.socialPost(ENV, req({ accountIds: ['fb1'], summary: 'x' }), 'https://x.com');
  ok(r422.status === 502, 'a 422 we did not predict still fails safe');
  ok(mails.length === 0, 'but does not email Promise - a rejected post is not an outage');
}

head('No key, no pretending');
{
  const M = build(pro());
  ok(M.socialReady({}) === false, 'with no token configured it reports not ready');
  ok(M.socialReady({ SOCIAL_TOKEN: '   ' }) === false, 'and a whitespace token is not a token');
  ok(M.socialReady({ SOCIAL_TOKEN: 'x' }) === true, 'and a real one is');
  calls = [];
  const r = await M.socialPost({ SOCIAL_TOKEN: '' }, req({ accountIds: ['fb1'], summary: 'x' }), 'https://x.com');
  ok(r.status === 503, 'posting with no key is a 503, not a crash and not a fake success');
  ok(calls.length === 0, 'and nothing is sent');
  ok(/not switched on/i.test(r._json.error), 'and the client is told it is not set up yet, not that they did something wrong');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
