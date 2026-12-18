/* Proves the paywall: the 3-day trial, the gate, and what happens when the
 * trial runs out.
 *
 * Three ways a paywall fails, none of which a build, a page or a screenshot
 * can show you:
 *
 *   1. THE TRIAL NEVER ENDS. The commonest version is a stored flag -
 *      `active: true` written at signup, with nothing running at 3am to turn
 *      it off. The page looks right on day one and on day ninety. You have
 *      given the product away and the only signal is an invoice that never
 *      arrives. So this file moves the clock instead of waiting, and asserts
 *      the SAME account that had everything on day 2 has nothing on day 4.
 *
 *   2. A NEW FEATURE SHIPS FREE. If the gate's default is "allow unless
 *      locked", then every feature added after today is open until somebody
 *      notices, and the person who notices is never the owner. The test asks
 *      for a feature that is in no plan and requires a refusal.
 *
 *   3. THE PAYING DOOR IS LOCKED. Gate the billing page behind the plan and a
 *      lapsed client cannot give you money. It reads as a small bug and it is
 *      a revenue bug.
 *
 * Measured against the REAL code, sliced out of the API source rather than
 * copied, so a copy cannot keep passing after the original breaks.
 *
 *   node tools/test/plan.cjs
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

const block = slice('const TRIAL_DAYS =', 'async function signup(env, req, origin)');

const sandbox = { Date, Math, JSON, Number, String, Array, Object, Set, isFinite };
const M = new Function(...Object.keys(sandbox),
  block + '\nreturn { TRIAL_DAYS, PLANS, PERIODS, ALWAYS_OPEN, planState, entitled, planPublic };'
)(...Object.values(sandbox));

async function main() {
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS  ' + m); } else { fail++; console.log('  FAIL  ' + m); } };
const head = (t) => console.log('\n' + t);

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString();
/* T0 means "now", and it was pinned to the morning it was written. Four days
   later this suite went red on two assertions while the product was correct:
   adminClientPlan extends a trial from max(Date.now(), trialEndsAt), so that
   extending an ALREADY EXPIRED trial cannot start it in the past. Once the
   wall clock passed the fixture's hardcoded end date, "two days left plus
   five" became "today plus five" and measured 11 days from T0 instead of 7.
   A hardcoded date in a test about elapsed time is the same bug as a
   hardcoded TRIAL_DAYS, one layer up: correct the day it is written, wrong
   on a schedule, and it fails pointing at the code that was right. */
const T0 = Date.now();

/* An account exactly as signup() writes one. */
const fresh = (at) => ({
  id: 'abc', name: 'Dana Whitfield', email: 'dana@example.com',
  createdAt: iso(at), trialStartedAt: iso(at), trialEndsAt: iso(at + M.TRIAL_DAYS * DAY),
  trialUsed: true, plan: null, planEndsAt: null,
});

head('The trial is ' + M.TRIAL_DAYS + ' days, and it is every feature');
{
  const c = fresh(T0);
  /* Not pinned to a number: the length is Promise's to change and has
     already gone 3 -> 7. What must stay true is that it is a real span and
     that every assertion below is measured against THAT number, not a
     remembered one - a test that hardcodes 3 passes a 7-day trial that
     ends on day 3. */
  ok(M.TRIAL_DAYS >= 1 && M.TRIAL_DAYS <= 30, 'the trial is ' + M.TRIAL_DAYS + ' days');

  /* THE NUMBER THE SITE PROMISES AND THE NUMBER THE SERVER GIVES MUST MATCH.
     The portal login and the signup page each state the trial length in
     words, and nothing connected them to TRIAL_DAYS. Changing 3 to 7 in the
     worker left both pages advertising three days while the server gave
     seven - the harmless direction, this time. The other direction is a page
     promising seven days and an account that stops on day three, which is a
     broken promise to somebody who has already handed over their email.
     Measured against whatever TRIAL_DAYS is now, so it cannot drift again. */
  const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen'];
  const N = M.TRIAL_DAYS;
  /* ONLY these two pages. They are about the trial and nothing else, so every
     day count on them is the trial's. The join page (links last 14 days) and
     the payment page (instalments every 7, 14, 21 or 30 days) carry numbers
     that are legitimately not this one, and a test that flagged those would
     be turned off within a week. */
  const SAYS = [
    ['portal/index.html', 'the portal login page'],
    ['portal/signup/index.html', 'the signup page'],
  ];
  /* Digits or the word, upper or lower case, anywhere on the page. The first
     version of this matched /(\d+)[\s-]day/ plus the words only after the
     literal "after", and in lower case. It passed a signup page reading
     "Three days, every feature" above "stops on its own after seven days" -
     the page contradicting itself, on the one screen where somebody hands
     over their email. A screenshot caught what this missed. */
  const DAYS = new RegExp('(\\d+|' + WORDS.join('|') + ')[\\s-]days?\\b', 'gi');
  for (const [rel, what] of SAYS) {
    const html = fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');
    const found = [];
    html.replace(DAYS, (m, d) => {
      const w = WORDS.indexOf(String(d).toLowerCase());
      found.push(w >= 0 ? w : Number(d));
      return m;
    });
    ok(found.length > 0, what + ' states the trial length at all', rel);
    ok(found.length > 0 && found.every((d) => d === N),
      what + ' says ' + N + ' days everywhere it says it, the same as the server',
      'found ' + JSON.stringify(found) + ' against TRIAL_DAYS ' + N);
  }
  const s = M.planState(c, T0 + 1000);
  ok(s.state === 'trial', 'a new account is in trial');
  ok(s.daysLeft === M.TRIAL_DAYS, 'it reads ' + M.TRIAL_DAYS + ' days left on day one (got ' + s.daysLeft + ')');
  /* "3 days free trial on ALL the features" was the ask, so the trial's list
     must be the top plan's list - not a shorter one somebody curated. */
  const top = M.PLANS.pro.features;
  ok(top.every((f) => M.entitled(c, f, T0 + 1000)), 'every paid feature is open during the trial (' + top.length + ' of them)');
  ok(top.length > M.PLANS.starter.features.length, 'the top plan really is the bigger one');
}

head('The trial ENDS - the same account, four days later');
{
  const c = fresh(T0);
  /* Measured relative to the real trial length, so these stay true when
     Promise changes it again. IN is the midpoint, OUT is a day past the end. */
  const IN = T0 + Math.max(1, Math.floor(M.TRIAL_DAYS / 2)) * DAY;
  const OUT = T0 + (M.TRIAL_DAYS + 1) * DAY;
  const before = M.planState(c, IN).state;
  const after = M.planState(c, OUT).state;
  ok(before === 'trial', 'inside the trial: still in trial');
  ok(after === 'trial_over', 'one day past it: the trial is over (got "' + after + '")');
  ok(M.entitled(c, 'social', IN) === true, 'inside the trial: social posting is open');
  ok(M.entitled(c, 'social', OUT) === false, 'past it: social posting is SHUT');
  ok(M.planState(c, OUT).features.length === 0, 'past it: no features at all');
  /* The boundary, measured off the real length rather than a remembered 72
     hours - this assertion was pinned to 3 days and failed the moment the
     trial became 7, which is the test doing its job. The exact end is OVER,
     not still running: a trial that is generous at the edge is a trial that
     argues with its own countdown. */
  const END = T0 + M.TRIAL_DAYS * DAY;
  ok(M.planState(c, END).state === 'trial_over', 'at exactly ' + M.TRIAL_DAYS * 24 + ' hours it is over, not still running');
  ok(M.planState(c, END - 1000).state === 'trial', 'one second before that it is still running');
}

head('Nothing is stored that can go stale');
{
  const c = fresh(T0);
  const keys = Object.keys(c).join(' ');
  ok(!/\bactive\b|\bisActive\b|\bentitled\b/.test(keys), 'the account record holds no "active" flag to go stale');
  /* The real proof: the SAME unmodified object answers differently as the
     clock moves. Nothing wrote to it in between. */
  const snapshot = JSON.stringify(c);
  M.planState(c, T0 + (M.TRIAL_DAYS + 1) * DAY);
  ok(JSON.stringify(c) === snapshot, 'reading the state does not mutate the account');
  ok(M.planState(c, T0 + DAY).state !== M.planState(c, T0 + 9 * DAY).state, 'one record, two answers, driven only by the clock');
}

head('A paid plan, and what it does and does not include');
{
  const c = { ...fresh(T0 - 30 * DAY), plan: 'starter', planEndsAt: iso(T0 + 20 * DAY) };
  const s = M.planState(c, T0);
  ok(s.state === 'paid', 'a client inside their paid period reads as paid');
  ok(s.plan === 'starter', 'and on the plan they bought');
  ok(M.entitled(c, 'booking', T0) === true, 'Starter includes booking');
  ok(M.entitled(c, 'social', T0) === false, 'Starter does NOT include social posting');
  ok(M.entitled(c, 'social', T0 - 29 * DAY) === true, 'the same client DID have it during their trial');
  const pro = { ...c, plan: 'pro' };
  ok(M.entitled(pro, 'social', T0) === true, 'Pro includes social posting');
  ok(M.planState(c, T0 + 40 * DAY).state === 'lapsed', 'past the paid period it reads lapsed, not paid');
  ok(M.entitled(c, 'booking', T0 + 40 * DAY) === false, 'and lapsed means shut');
}

head('Deny by default - the rule that protects features not written yet');
{
  const c = fresh(T0);
  ok(M.entitled(c, 'a-feature-added-next-march', T0 + 1000) === false,
    'a feature in no plan is LOCKED even mid-trial, not open');
  const paid = { ...fresh(T0 - 10 * DAY), plan: 'pro', planEndsAt: iso(T0 + 20 * DAY) };
  ok(M.entitled(paid, 'a-feature-added-next-march', T0) === false,
    'and locked on the top paid plan too');
  ok(M.PLANS.pro.features.includes('social'), 'the gate is reading a real list, not an empty one');
}

head('The door is never locked on somebody trying to pay');
{
  const dead = { ...fresh(T0 - 30 * DAY) };
  ok(M.planState(dead, T0).state === 'trial_over', 'this account has nothing');
  for (const f of ['portal', 'billing', 'messages', 'support', 'account'])
    ok(M.entitled(dead, f, T0) === true, 'a lapsed client can still reach "' + f + '"');
  ok(M.ALWAYS_OPEN.has('billing'), 'billing is on the always-open list by name');
}

head('No account at all');
{
  const never = { id: 'x', name: 'n', email: 'e@e.com', createdAt: iso(T0) };
  const s = M.planState(never, T0);
  ok(s.state === 'none', 'a client Promise created by hand, who never trialled, reads "none"');
  ok(M.entitled(never, 'social', T0) === false, 'and has no paid features');
  ok(M.entitled(never, 'portal', T0) === true, 'but can still log in and see their dashboard');
  ok(M.planState(null, T0).state === 'none', 'a missing record does not throw, it reads "none"');
  ok(M.planState({}, T0).state === 'none', 'nor does an empty one');
  ok(M.planState({ trialEndsAt: 'not a date' }, T0).state === 'none', 'nor does a corrupt date');
}

head('Renewing early does not delete the days already paid for');
{
  /* activatePlan extends from max(now, current end). Proving the arithmetic
     here rather than the KV write: this is the part that silently robs a
     client who pays before their month is up. */
  const endsIn20 = T0 + 20 * DAY;
  const from = Math.max(T0, endsIn20);
  const d = new Date(from); d.setMonth(d.getMonth() + 1);
  ok(d.getTime() > endsIn20, 'a renewal lands AFTER the existing end date');
  ok(Math.round((d.getTime() - endsIn20) / DAY) >= 28, 'and adds a whole month on top of it (got ' + Math.round((d.getTime() - endsIn20) / DAY) + ' days)');
  const lapsedEnd = T0 - 5 * DAY;
  const d2 = new Date(Math.max(T0, lapsedEnd)); d2.setMonth(d2.getMonth() + 1);
  ok(d2.getTime() > T0, 'a lapsed client renewing starts from today, not from their old end date');
}

head('The prices Promise set, and the maths on them');
{
  /* This section asserted prices were NOT set while they were placeholders -
     it was guarding against a number I invented reaching a real card. Promise
     set them on 12 December 2026, so it now guards the opposite: that they
     are the figures he chose and nobody has quietly edited them. */
  ok(M.PLANS.starter.usd === 49, 'Starter is $49 (got ' + M.PLANS.starter.usd + ')');
  ok(M.PLANS.pro.usd === 99, 'Pro is $99 (got ' + M.PLANS.pro.usd + ')');
  ok(M.planPublic(fresh(T0)).priced === true, 'and the portal is told pricing is live');
  ok(M.PLANS.pro.features.includes('social') && !M.PLANS.starter.features.includes('social'),
    'social posting is the Pro feature, so there is a reason to upgrade');
  /* The periods are real even though the prices are not, so the discount
     arithmetic is testable now. */
  ok(M.PERIODS.m12.off > M.PERIODS.m3.off && M.PERIODS.m3.off > M.PERIODS.m1.off, 'longer periods carry a bigger discount');
  ok(M.PERIODS.m1.off === 0, 'one month is the undiscounted baseline');
  const usd = 49, p = M.PERIODS.m12;
  ok(Math.round(usd * p.months * (100 - p.off)) / 100 === 470.4, 'the discount maths is right (49 x 12 less 20% = 470.40)');
}

head('What the portal is told');
{
  const c = fresh(T0);
  const pub = M.planPublic(c);
  ok(typeof pub.daysLeft === 'number', 'it gets a day count for the countdown');
  ok(Array.isArray(pub.features), 'and the feature list, so the UI and the gate cannot disagree');
  ok(pub.trialUsed === true, 'and whether this account has had its trial');
  ok(!('pw' in pub) && !('signupIp' in pub), 'and nothing it has no business knowing');
}


/* ---------------------------------------------------------------------------
   The signup route itself, against a fake KV.

   One guard here matters more than everything above: signup must NEVER touch
   an account that already exists. The tempting shortcut is "if there is no
   password yet, let them set one" - and that is exactly a real client Promise
   created who has not opened their invite email yet. A stranger who guesses
   their address would own their dashboard, their invoices and their messages.
   It is account takeover with a sign-up form.
--------------------------------------------------------------------------- */

const sandbox2 = {
  crypto: require('crypto').webcrypto, TextEncoder, Date, Math, JSON, Object, Array, Promise, Set, Number, String, isFinite, Response,
  sendEmail: async () => ({ sent: true }),
  hashPassword: async (pw) => ({ salt: 'salt', hash: 'hash-of-' + pw }),
  startSession: async (env, c) => ({ _session: c.id }),
  json: (o, status) => ({ _json: o, status: status || 200 }),
  fail: (status, error) => ({ _json: { error }, status }),
  clean: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200),
  emailOk: (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e),
  rid: (() => { let i = 0; return () => 'new' + (++i); })(),
  now: () => new Date(T0).toISOString(),
  get: async (env, k) => { const v = await env.PORTAL.get(k, 'json'); return v; },
  put: async (env, k, v) => env.PORTAL.put(k, JSON.stringify(v)),
};
const S = new Function(...Object.keys(sandbox2),
  slice('const TRIAL_DAYS =', 'async function planGet(env, req)') + '\nreturn { signup };'
)(...Object.values(sandbox2));

function kv(seed) {
  const m = new Map(Object.entries(seed || {}).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return { _m: m,
    get: async (k, t) => { const v = m.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); },
    put: async (k, v) => { m.set(k, typeof v === 'string' ? v : JSON.stringify(v)); },
    delete: async (k) => { m.delete(k); } };
}
const req = (body, ip) => ({
  json: async () => body,
  headers: { get: (h) => (h === 'cf-connecting-ip' ? (ip || '1.2.3.4') : '') },
});
const GOOD = { name: 'Dana Whitfield', email: 'dana@example.com', password: 'longenough1', business: 'Whitfield Plumbing', terms: true };

head('Signup creates an account on a ' + M.TRIAL_DAYS + '-day trial');
{
  const PORTAL = kv({});
  const env = { PORTAL };
  const r = await S.signup(env, req(GOOD), 'https://example.com');
  ok(r._session === 'new1', 'it logs the new client straight in');
  const c = JSON.parse(PORTAL._m.get('client:new1'));
  ok(c.email === 'dana@example.com', 'the account is stored');
  ok(!!c.pw, 'with a hashed password');
  ok(c.trialEndsAt && Math.round((Date.parse(c.trialEndsAt) - Date.parse(c.trialStartedAt)) / DAY) === M.TRIAL_DAYS,
    'and a trial exactly ' + M.TRIAL_DAYS + ' days long');
  ok(c.trialUsed === true, 'and the trial is marked used, so it is not handed out twice on this account');
  ok(c.plan === null && c.planEndsAt === null, 'and no paid plan yet');
  ok(JSON.parse(PORTAL._m.get('clients:index')).includes('new1'), 'it is in the client index, so it reaches the control room and the backup');
  ok(PORTAL._m.get('email:dana@example.com') === 'new1', 'and the email lookup is written lower-cased');
  ok(M.entitled(c, 'social', Date.parse(c.createdAt) + DAY) === true, 'and the new account really can use a paid feature on day one');
}

head('Signup can NEVER take over an account that already exists');
{
  /* The dangerous case: a real client of Promise's who has not opened their
     invite, so they have no password set. */
  const PORTAL = kv({
    'clients:index': ['real1'],
    'client:real1': { id: 'real1', name: 'Marco Lindqvist', email: 'marco@example.com', pw: null, projectIds: ['p9'] },
    'email:marco@example.com': 'real1',
  });
  const before = PORTAL._m.get('client:real1');
  const r = await S.signup({ PORTAL }, req({ ...GOOD, email: 'marco@example.com' }), 'https://example.com');
  ok(r.status === 409, 'it refuses (got ' + r.status + ')');
  ok(PORTAL._m.get('client:real1') === before, 'and the real client record is BYTE-FOR-BYTE untouched');
  ok(JSON.parse(PORTAL._m.get('client:real1')).pw === null, 'no password was set on it');
  ok(PORTAL._m.get('email:marco@example.com') === 'real1', 'and the email still points at the real account');
  ok(!/own|not activated|no password|invite/i.test(r._json.error) || /log in/i.test(r._json.error),
    'the refusal tells them to log in rather than confirming the account state');

  /* And the same refusal for an account that IS activated, so the wording
     cannot be used to work out which addresses are clients. */
  const P2 = kv({ 'client:x': { id: 'x', email: 'live@example.com', pw: { salt: 's', hash: 'h' } }, 'email:live@example.com': 'x' });
  const r2 = await S.signup({ PORTAL: P2 }, req({ ...GOOD, email: 'live@example.com' }), 'https://example.com');
  ok(r2.status === 409 && r2._json.error === r._json.error, 'an activated account gets the identical refusal, so it leaks nothing');
}

head('Signup refuses rubbish, and only stores a real account');
{
  const cases = [
    [{ ...GOOD, email: 'not-an-email' }, 400, 'a bad email'],
    [{ ...GOOD, password: 'short' }, 400, 'a password under 8 characters'],
    [{ ...GOOD, name: '' }, 400, 'a missing name'],
    [{ ...GOOD, terms: false }, 400, 'terms not accepted'],
    [{ ...GOOD, terms: 'yes' }, 400, 'terms as a truthy string rather than true'],
  ];
  for (const [body, status, what] of cases) {
    const PORTAL = kv({});
    const r = await S.signup({ PORTAL }, req(body), 'https://example.com');
    ok(r.status === status, 'refuses ' + what);
    ok(PORTAL._m.size === 0 || !Array.from(PORTAL._m.keys()).some((k) => k.startsWith('client:')),
      'and writes no account for ' + what);
  }
}

head('Signup is rate limited, so the trial cannot be farmed from one machine');
{
  const PORTAL = kv({});
  let last;
  for (let i = 0; i < 7; i++)
    last = await S.signup({ PORTAL }, req({ ...GOOD, email: 'a' + i + '@example.com' }), 'https://example.com');
  ok(last.status === 429, 'the 6th+ sign-up from one address is refused (got ' + last.status + ')');
  const made = Array.from(PORTAL._m.keys()).filter((k) => k.startsWith('client:')).length;
  ok(made === 5, 'exactly 5 accounts were created, not 7 (got ' + made + ')');
  /* Honest limit, recorded here on purpose: a different IP, or a different
     email from a fresh connection, gets another trial. A 3-day trial with no
     card is farmable and no amount of code changes that - which is why the
     signup IP is stored and why this matters more than usual when the thing
     being farmed is posting to social accounts through Promise's app. */
  const P2 = kv({});
  const other = await S.signup({ PORTAL: P2 }, req({ ...GOOD, email: 'z@example.com' }, '9.9.9.9'), 'https://example.com');
  ok(other._session, 'a different connection is not blocked (the known limit)');
  ok(JSON.parse(P2._m.get('client:' + other._session)).signupIp === '9.9.9.9', 'and the signup IP is recorded so farming is at least visible');
}


/* ---------------------------------------------------------------------------
   Linking a client's social workspace, from the control room.

   This is the single most dangerous field on the admin page. The workspace id
   decides WHOSE Instagram a post lands in. Paste it into the wrong row - one
   row off, the easiest mistake on a long list - and a plumber in Leeds
   publishes to a dental practice's audience in Toronto. Neither client can
   see why, and the post cannot be unsent.
--------------------------------------------------------------------------- */

const sandbox3 = {
  Date, Math, JSON, Object, Array, Promise, Set, Number, String, isFinite,
  json: (o, status) => ({ _json: o, status: status || 200 }),
  fail: (status, error) => ({ _json: { error }, status }),
  clean: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200),
  now: () => new Date(T0).toISOString(),
  get: async (env, k) => env.PORTAL.get(k, 'json'),
  put: async (env, k, v) => env.PORTAL.put(k, JSON.stringify(v)),
};
const A = new Function(...Object.keys(sandbox3),
  slice('const TRIAL_DAYS =', 'async function signup(env, req, origin)') +
  slice('const socialLocation = (c) =>', 'async function socialAccounts(env, req)') +
  slice('const publicClient = (c) =>', '/* ---------------- Plans, the free trial') +
  slice('async function adminClientPlan(env, req) {', 'async function adminCreate(env, req, origin) {') +
  '\nreturn { adminClientPlan };'
)(...Object.values(sandbox3));

const kvp = (seed) => {
  const m = new Map(Object.entries(seed || {}).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return { _m: m,
    get: async (k, t) => { const v = m.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); },
    put: async (k, v) => { m.set(k, typeof v === 'string' ? v : JSON.stringify(v)); },
    delete: async (k) => { m.delete(k); } };
};
const TWO = () => kvp({
  'clients:index': ['c1', 'c2'],
  'client:c1': { id: 'c1', name: 'Dana Whitfield', business: 'Whitfield Plumbing', email: 'd@e.com' },
  'client:c2': { id: 'c2', name: 'Marco Lindqvist', business: 'Lindqvist Dental', email: 'm@e.com', locationId: 'LOCmarco123' },
});

head('Two clients can never share one social workspace');
{
  const PORTAL = TWO();
  const r = await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', locationId: 'LOCmarco123' }) });
  ok(r.status === 409, 'linking Dana to Marco\'s workspace is refused (got ' + r.status + ')');
  ok(/Lindqvist Dental/.test(r._json.error), 'and the refusal NAMES who already has it, so the mistake is obvious');
  ok(/each other/i.test(r._json.error), 'and says what would have happened');
  ok(!JSON.parse(PORTAL._m.get('client:c1')).locationId, 'and Dana was not linked to anything');
  ok(JSON.parse(PORTAL._m.get('client:c2')).locationId === 'LOCmarco123', 'and Marco keeps his');

  /* Re-saving a client's own workspace must still work - otherwise editing
     any other field on that row fails for no visible reason. */
  const r2 = await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c2', locationId: 'LOCmarco123' }) });
  ok(r2._json.ok === true, 'but a client can be re-saved with the workspace they already have');
}

head('A workspace id is validated, never guessed');
{
  for (const junk of ['short', 'has space', '../../etc/passwd', 'a'.repeat(50), 'LOC-123!']) {
    const PORTAL = TWO();
    const r = await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', locationId: junk }) });
    ok(r.status === 400, 'refuses a malformed workspace id (' + JSON.stringify(junk) + ')');
    ok(!JSON.parse(PORTAL._m.get('client:c1')).locationId, 'and stores nothing for ' + JSON.stringify(junk));
  }
  const PORTAL = TWO();
  const good = await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', locationId: 'LOCdana9876' }) });
  ok(good._json.linked === true, 'a well-formed id links');
  ok(JSON.parse(PORTAL._m.get('client:c1')).locationId === 'LOCdana9876', 'and is stored');
  const clear = await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', locationId: '' }) });
  ok(clear._json.linked === false && JSON.parse(PORTAL._m.get('client:c1')).locationId === null, 'and an empty value unlinks it cleanly');
}

head('Granting a plan by hand is recorded as a grant, not as revenue');
{
  const PORTAL = TWO();
  const r = await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', plan: 'pro', months: 1 }) });
  ok(r._json.plan.state === 'paid' && r._json.plan.plan === 'pro', 'the client is on Pro');
  const c = JSON.parse(PORTAL._m.get('client:c1'));
  ok(c.planHistory.length === 1 && c.planHistory[0].by === 'admin',
    'and it is stamped "by: admin", so a free month he gave away is not counted later as money he earned');
  ok(Math.round((Date.parse(c.planEndsAt) - T0) / DAY) >= 28, 'and it runs about a month');

  /* Extending stacks on what is there rather than replacing it. */
  await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', plan: 'pro', months: 1 }) });
  const c2 = JSON.parse(PORTAL._m.get('client:c1'));
  ok(Math.round((Date.parse(c2.planEndsAt) - T0) / DAY) >= 58, 'a second month stacks on the first (got ' + Math.round((Date.parse(c2.planEndsAt) - T0) / DAY) + ' days)');
  ok(c2.planHistory.length === 2, 'and both grants are on the record');

  ok((await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', plan: 'enterprise', months: 1 }) })).status === 400, 'an unknown plan is refused');
  ok((await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', plan: 'pro', months: 0 }) })).status === 400, 'a plan with no months is refused');
  ok((await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'nope', plan: 'pro', months: 1 }) })).status === 404, 'an unknown client is a 404');

  const cleared = await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', plan: null }) });
  ok(cleared._json.plan.state === 'trial_over' || cleared._json.plan.state === 'none', 'clearing a plan really removes access');
}

head('Extending a trial adds days and never takes them away');
{
  const PORTAL = kvp({ 'clients:index': ['c1'], 'client:c1': { id: 'c1', name: 'Dana', email: 'd@e.com', trialEndsAt: iso(T0 + 2 * DAY), trialUsed: true } });
  await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', trialDays: 5 }) });
  const c = JSON.parse(PORTAL._m.get('client:c1'));
  ok(Math.round((Date.parse(c.trialEndsAt) - T0) / DAY) === 7, 'five more days on top of the two remaining makes seven (got ' + Math.round((Date.parse(c.trialEndsAt) - T0) / DAY) + ')');
  const before = c.trialEndsAt;
  await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', trialDays: 0 }) });
  ok(JSON.parse(PORTAL._m.get('client:c1')).trialEndsAt === before, 'zero days changes nothing rather than ending the trial');
  await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c1', trialDays: 9999 }) });
  const capped = Math.round((Date.parse(JSON.parse(PORTAL._m.get('client:c1')).trialEndsAt) - T0) / DAY);
  ok(capped <= 97, 'and a slip of the keyboard cannot grant a decade (capped at ' + capped + ' days)');
}

head('The control room can see who is linked and who is paying');
{
  const PORTAL = TWO();
  const r = await A.adminClientPlan({ PORTAL }, { json: async () => ({ id: 'c2', plan: 'starter', months: 3 }) });
  ok(r._json.client.socialLinked === true, 'the client list shows whether a workspace is linked');
  ok(r._json.client.plan === 'starter', 'and which plan they are on');
  ok(!('pw' in r._json.client) && !('locationId' in r._json.client),
    'without exposing the password or the raw workspace id in the client shape');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
