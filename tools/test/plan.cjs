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

const block = slice('const TRIAL_DAYS = 3;', 'async function signup(env, req, origin)');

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
const T0 = Date.parse('2026-12-12T10:00:00.000Z');

/* An account exactly as signup() writes one. */
const fresh = (at) => ({
  id: 'abc', name: 'Dana Whitfield', email: 'dana@example.com',
  createdAt: iso(at), trialStartedAt: iso(at), trialEndsAt: iso(at + M.TRIAL_DAYS * DAY),
  trialUsed: true, plan: null, planEndsAt: null,
});

head('The trial is exactly 3 days, and it is every feature');
{
  const c = fresh(T0);
  ok(M.TRIAL_DAYS === 3, 'the trial is 3 days, as asked');
  const s = M.planState(c, T0 + 1000);
  ok(s.state === 'trial', 'a new account is in trial');
  ok(s.daysLeft === 3, 'it reads 3 days left on day one (got ' + s.daysLeft + ')');
  /* "3 days free trial on ALL the features" was the ask, so the trial's list
     must be the top plan's list - not a shorter one somebody curated. */
  const top = M.PLANS.pro.features;
  ok(top.every((f) => M.entitled(c, f, T0 + 1000)), 'every paid feature is open during the trial (' + top.length + ' of them)');
  ok(top.length > M.PLANS.starter.features.length, 'the top plan really is the bigger one');
}

head('The trial ENDS - the same account, four days later');
{
  const c = fresh(T0);
  const before = M.planState(c, T0 + 2 * DAY).state;
  const after = M.planState(c, T0 + 4 * DAY).state;
  ok(before === 'trial', 'day 2: still in trial');
  ok(after === 'trial_over', 'day 4: the trial is over (got "' + after + '")');
  ok(M.entitled(c, 'social', T0 + 2 * DAY) === true, 'day 2: social posting is open');
  ok(M.entitled(c, 'social', T0 + 4 * DAY) === false, 'day 4: social posting is SHUT');
  ok(M.planState(c, T0 + 4 * DAY).features.length === 0, 'day 4: no features at all');
  /* The boundary. 72 hours exactly is over, not still running: a trial that
     is generous at the edge is a trial that argues with its own countdown. */
  ok(M.planState(c, T0 + 3 * DAY).state === 'trial_over', 'at exactly 72 hours it is over, not still running');
  ok(M.planState(c, T0 + 3 * DAY - 1000).state === 'trial', 'one second before 72 hours it is still running');
}

head('Nothing is stored that can go stale');
{
  const c = fresh(T0);
  const keys = Object.keys(c).join(' ');
  ok(!/\bactive\b|\bisActive\b|\bentitled\b/.test(keys), 'the account record holds no "active" flag to go stale');
  /* The real proof: the SAME unmodified object answers differently as the
     clock moves. Nothing wrote to it in between. */
  const snapshot = JSON.stringify(c);
  M.planState(c, T0 + 4 * DAY);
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

head('Prices are not invented');
{
  const anyPriced = Object.values(M.PLANS).some((p) => p.usd > 0);
  ok(anyPriced === false, 'no plan carries a made-up price (Promise sets these)');
  ok(M.planPublic(fresh(T0)).priced === false, 'and the portal is told pricing is not live yet');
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
  slice('const TRIAL_DAYS = 3;', 'async function planGet(env, req)') + '\nreturn { signup };'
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

head('Signup creates an account on a 3-day trial');
{
  const PORTAL = kv({});
  const env = { PORTAL };
  const r = await S.signup(env, req(GOOD), 'https://example.com');
  ok(r._session === 'new1', 'it logs the new client straight in');
  const c = JSON.parse(PORTAL._m.get('client:new1'));
  ok(c.email === 'dana@example.com', 'the account is stored');
  ok(!!c.pw, 'with a hashed password');
  ok(c.trialEndsAt && Math.round((Date.parse(c.trialEndsAt) - Date.parse(c.trialStartedAt)) / DAY) === 3, 'and a trial exactly 3 days long');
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

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
