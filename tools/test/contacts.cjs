/* Contacts: the first real feature behind the plan gate, and the one
 * everything else will hang off - an appointment needs somebody to belong to,
 * and a reminder needs somewhere to be sent.
 *
 *   node tools/test/contacts.cjs
 *
 * Run against the REAL handlers, sliced out of the API source rather than
 * copied, so a copy cannot keep passing after the original breaks.
 *
 * Three things, in order of what they would cost:
 *
 * 1. ONE CLIENT CAN NEVER SEE ANOTHER'S LIST. This is the whole product's
 *    licence to exist. Every read takes the client from the SESSION and never
 *    from the request, so there is no parameter to tamper with - and the
 *    tests prove it by asking, as client B, for a contact id belonging to
 *    client A and requiring a 404 rather than the record. Bookings are
 *    currently one global list; this does not copy that.
 *
 * 2. A PHONE NUMBER IS RESOLVED, NEVER GUESSED, AND REFUSED ON THE SERVER.
 *    portal/common.js already refuses ambiguous numbers in the browser, but
 *    that is a courtesy: the thing that will actually SEND has to refuse
 *    where the send happens. A leading zero is not Nigerian. Last time
 *    something assumed it was, a UK client's 07723 149573 became a real
 *    stranger's line in Lagos. So this measures the worker's resolver against
 *    the way people in all four markets write their number, and against the
 *    browser's resolver, because two copies that disagree are worse than one
 *    that is wrong.
 *
 * 3. AN IMPORT NEVER SILENTLY DROPS ROWS. Somebody arrives with 300 rows from
 *    a spreadsheet. If 40 are refused and the screen says "imported", they
 *    find out when 40 customers never hear from them. Every refusal comes
 *    back with its line number, and numbers that imported but cannot be
 *    texted are counted SEPARATELY from the ones that were refused - those
 *    are two different problems with two different fixes.
 */
const fs = require('fs');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'functions', 'api', '[[path]].js');
const src = fs.readFileSync(API, 'utf8');
const COMMON = fs.readFileSync(path.join(__dirname, '..', '..', 'portal', 'common.js'), 'utf8');

function slice(a, b) {
  const i = src.indexOf(a), j = src.indexOf(b);
  if (i < 0 || j < 0 || j <= i) { console.error('could not find ' + a + ' .. ' + b); process.exit(1); }
  return src.slice(i, j);
}

let pass = 0, fail = 0;
const ok = (c, m, extra) => {
  if (c) { pass++; console.log('  PASS  ' + m); }
  else { fail++; console.log('  FAIL  ' + m + (extra ? '  (' + extra + ')' : '')); }
};
const head = (t) => console.log('\n' + t);

/* The session is the only way in. Each test says who is calling by setting
   WHO; nothing in the handlers can override it, which is the point. */
let WHO = null;
const sandbox = {
  Date, Math, JSON, Object, Array, Promise, Set, Number, String, isFinite,
  json: (o, status) => ({ _json: o, status: status || 200 }),
  fail: (status, error) => ({ _json: { error }, status }),
  clean: (v, n) => String(v == null ? '' : v).trim().slice(0, n || 200),
  emailOk: (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),
  rid: (() => { let i = 0; return () => 'ct' + (++i); })(),
  now: () => new Date('2026-12-14T10:00:00.000Z').toISOString(),
  get: async (env, k) => env.PORTAL.get(k, 'json'),
  put: async (env, k, v) => env.PORTAL.put(k, JSON.stringify(v)),
  clientFromSession: async () => WHO,
  needsPlan: (c, f) => (c._features || []).includes(f) ? null
    : ({ _json: { error: 'This needs an active plan.', feature: f }, status: 402 }),
};
const C = new Function(...Object.keys(sandbox),
  slice('const PHONE_CODES =', '\nasync function socialAccounts(env, req) {') +
  '\nreturn { phone, contactsList, contactSave, contactDelete, contactsImport, csvRows, contactPublic, CONTACT_LIMIT };'
)(...Object.values(sandbox));

/* The browser's resolver, loaded from the file that actually ships - not a
   copy of it. portal/common.js assigns `window.VX = (function(){...})()`, so
   the only thing needed is a `window` to assign onto; an earlier version of
   this block appended a line reading a bare `VX`, which does not exist in
   that scope, and so set window.VX to null and tested nothing. */
const VX = (() => {
  const win = {};
  new Function('window', COMMON)(win);
  return win.VX;
})();

function kv(seed) {
  const m = new Map(Object.entries(seed || {}).map(([k, v]) => [k, JSON.stringify(v)]));
  return { _m: m,
    get: async (k, t) => { const v = m.get(k); return v == null ? null : (t === 'json' ? JSON.parse(v) : v); },
    put: async (k, v) => { m.set(k, typeof v === 'string' ? v : JSON.stringify(v)); },
    delete: async (k) => { m.delete(k); } };
}
const ALL = ['contacts', 'booking', 'social'];
const client = (id, feats) => ({ id, name: id, _features: feats === undefined ? ALL : feats });
const post = (body) => ({ json: async () => body });
const U = (qs) => new URL('https://x/api/contacts' + (qs || ''));

/* ------------------------------------------------------------------ 1 */
head('one client can never reach another client\'s list');
(async () => {
  const env = { PORTAL: kv({}) };
  const A = client('acme'), B = client('beta');

  WHO = A; await C.contactSave(env, post({ name: 'Dana Okafor', email: 'dana@acme.test', phone: '+1 415 555 0132' }));
  WHO = A; await C.contactSave(env, post({ name: 'Sam Reilly', phone: '+44 7700 900461' }));
  WHO = B; await C.contactSave(env, post({ name: 'Nina Brandt', email: 'nina@beta.test' }));

  WHO = A; const a = await C.contactsList(env, {}, U());
  WHO = B; const b = await C.contactsList(env, {}, U());
  ok(a._json.contacts.length === 2, 'client A sees its own two', a._json.contacts.length + '');
  ok(b._json.contacts.length === 1, 'client B sees its own one', b._json.contacts.length + '');
  const names = b._json.contacts.map((c) => c.name).join();
  ok(!/Dana|Sam/.test(names), 'and nothing of A\'s is in B\'s list', names);

  /* The attack: B knows (or guesses) an id belonging to A. The delete and the
     edit go after DIFFERENT ids on purpose. Pointed at the same one, a broken
     delete removes the record and the edit then gets an honest 404 for the
     wrong reason - the second assertion passes while the guard it is testing
     is gone. Measured: with the ownership check removed, one shared id made
     the edit assertion pass. */
  const stolenA = a._json.contacts[0].id;
  const stolenB = a._json.contacts[1].id;
  ok(stolenA !== stolenB, 'the two attacks are aimed at different records');
  WHO = B; const peek = await C.contactDelete(env, post({ id: stolenA }));
  ok(peek.status === 404, 'B cannot delete A\'s contact by id', 'status ' + peek.status);
  WHO = B; const edit = await C.contactSave(env, post({ id: stolenB, name: 'Hijacked' }));
  ok(edit.status === 404, 'B cannot edit A\'s contact by id either', 'status ' + edit.status);
  WHO = A; const still = await C.contactsList(env, {}, U());
  const left = still._json.contacts.map((c) => c.name).join();
  ok(still._json.contacts.length === 2, 'and both of A\'s records are still there', left);
  ok(!/Hijacked/.test(left), 'neither of them renamed by somebody who is not A', left);
  /* A clientId in the body must change nothing: the session is the authority. */
  WHO = B; await C.contactSave(env, post({ name: 'Smuggled', clientId: 'acme' }));
  WHO = A; const after = await C.contactsList(env, {}, U());
  ok(!after._json.contacts.some((c) => c.name === 'Smuggled'),
    'a clientId in the request body is ignored, not obeyed');

  /* ---------------------------------------------------------------- gate */
  head('the plan gate is shut for an account without the feature');
  WHO = client('nope', []);
  const shut = await C.contactsList(env, {}, U());
  ok(shut.status === 402, 'listing is refused with 402, not 403', 'status ' + shut.status);
  ok(/plan/i.test(shut._json.error), 'and says it needs a plan, so they know what to do');
  const shutW = await C.contactSave(env, post({ name: 'X' }));
  ok(shutW.status === 402, 'and so is writing — a read-only gate is not a gate');
  WHO = null;
  const out = await C.contactsList(env, {}, U());
  ok(out.status === 401, 'logged out is 401, not an empty list', 'status ' + out.status);

  /* ---------------------------------------------------------------- 2 */
  head('a phone number is resolved, never guessed');
  /* How people in the four markets actually write their own number. */
  const NUMBERS = [
    ['+1 415 555 0132', true, 'US, written in full'],
    ['+44 7700 900461', true, 'UK, written in full'],
    ['+61 412 345 678', true, 'Australia, written in full'],
    ['+234 801 234 5678', true, 'Nigeria, written in full'],
    ['00447700900461', true, 'UK with 00 instead of +'],
    /* A bare 10-digit US number names no country: 4155550132 does not
       start with 1, 44, 61 or 234, so there is nothing to resolve it to.
       Refusing it IS the rule - resolve what is unambiguous, refuse the
       rest rather than guess. This expectation started out as `true` and
       the resolver was right and the test was wrong. */
    ['(415) 555-0132', false, 'US local style — 10 digits name no country'],
    ['07723 149573', false, 'UK local — a leading zero is NOT a country'],
    ['0412 345 678', false, 'Australian local — same trap'],
    ['08012345678', false, 'Nigerian local — refused too, not assumed'],
    ['555 0132', false, 'too short to be anything'],
    ['', false, 'empty'],
  ];
  let agree = 0;
  for (const [raw, want, why] of NUMBERS) {
    const got = C.phone(raw).ok;
    ok(got === want, (want ? 'accepts' : 'refuses') + ': ' + (raw || '(blank)') + ' — ' + why);
    if (VX && VX.wa && VX.wa(raw).ok === got) agree++;
  }
  ok(VX && VX.wa, 'the browser resolver loaded from portal/common.js');
  ok(agree === NUMBERS.length,
    'and the worker and the browser agree on every one of them',
    agree + ' of ' + NUMBERS.length);
  /* The one that matters most, stated on its own. */
  ok(C.phone('07723 149573').num !== '2347723149573',
    'a UK 07723 149573 is NEVER turned into a Nigerian number');
  ok(C.phone('07723 149573').why === 'needs a country code',
    'it is refused with the reason, so the client can fix it');

  head('an unreachable number is kept and flagged, not thrown away');
  const env2 = { PORTAL: kv({}) };
  WHO = client('acme');
  const kept = await C.contactSave(env2, post({ name: 'Local Lou', phone: '07723 149573' }));
  ok(kept.status === 201, 'the contact still saves — their number is not our excuse to lose them');
  ok(kept._json.contact.phone === '07723 149573', 'stored exactly as they typed it');
  ok(kept._json.contact.phoneOk === false, 'flagged as not reachable');
  ok(kept._json.contact.phoneE164 === '', 'and nothing to send to, so nothing can send to the wrong person');
  const lst = await C.contactsList(env2, {}, U());
  ok(lst._json.unreachable === 1, 'the list says how many cannot be messaged', String(lst._json.unreachable));

  /* ---------------------------------------------------------------- 3 */
  head('an import never silently drops a row');
  const env3 = { PORTAL: kv({}) };
  WHO = client('acme');
  const csv = [
    'Full Name,Email,Mobile,Tags',
    'Dana Okafor,dana@acme.test,+1 415 555 0132,vip',
    'Sam Reilly,sam@acme.test,+44 7700 900461,',
    'Local Lou,lou@acme.test,07723 149573,',
    ',,,',
    'Bad Email,not-an-email,+1 415 555 0144,',
    'Dana Again,dana@acme.test,+1 415 555 0199,',
  ].join('\n');
  const imp = await C.contactsImport(env3, post({ csv }));
  /* Six data rows: three good, one entirely blank (dropped by the parser,
     never reported as a refusal because an empty line is not a row somebody
     meant to import), one bad email, one duplicate email. */
  ok(imp._json.added === 3, 'three good rows imported', 'added ' + imp._json.added);
  ok(imp._json.skippedTotal === 2, 'two rows refused', 'skipped ' + imp._json.skippedTotal);
  ok(/does not look right/.test(JSON.stringify(imp._json.skipped)),
    'the invalid email is refused with the reason, not imported as a blank');
  ok(imp._json.skipped.every((s) => typeof s.line === 'number'),
    'and every refusal carries its line number, so it can be found in the file');
  /* THE LINE NUMBER IS THE REAL ONE IN THEIR FILE. The blank row sits on
     line 5, so the bad email is on line 6 and the duplicate on line 7. Worked
     back from the row's index after blanks were dropped they came out as 5
     and 6 - one short, every row after the blank. A wrong line number is
     worse than none: it sends somebody to edit a row that was fine, and
     leaves the broken one where it was. A spreadsheet exported from Excel
     very often has a blank line in it. */
  const lines = imp._json.skipped.map((s) => s.line).sort((a, b) => a - b);
  ok(JSON.stringify(lines) === '[6,7]',
    'and it is the line in THEIR file, counted past the blank row, not the index of the row',
    JSON.stringify(lines) + ' - the csv is header + 3 good + blank + bad + duplicate');
  const badLine = imp._json.skipped.find((x) => /does not look right/.test(x.why));
  ok(badLine && badLine.line === 6, 'the bad email is reported on line 6, where it actually is',
    badLine ? String(badLine.line) : 'not found');
  ok(/already in your list/.test(JSON.stringify(imp._json.skipped)),
    'the duplicate email is caught, not imported twice');
  ok(imp._json.needCountryCode === 1,
    'the one number needing a country code is counted SEPARATELY from the refusals',
    String(imp._json.needCountryCode));
  const after3 = await C.contactsList(env3, {}, U());
  ok(after3._json.contacts.length === 3, 'and the list holds exactly what was reported',
    after3._json.contacts.length + ' vs added ' + imp._json.added);

  head('an import reads the spreadsheet people actually have');
  const env4 = { PORTAL: kv({}) };
  WHO = client('acme');
  const headerless = await C.contactsImport(env4, post({ csv: 'Dana Okafor,dana@x.test,+1 415 555 0132' }));
  ok(headerless._json.added === 1, 'a file with no header row is still read, positionally');
  const env5 = { PORTAL: kv({}) };
  const quoted = await C.contactsImport(env5, post({
    csv: 'name,email,phone\n"Okafor, Dana",dana@x.test,"+1 415 555 0132"',
  }));
  ok(quoted._json.added === 1, 'a quoted comma inside a name does not split the row');
  /* A note with a real line break in it, which is what a spreadsheet gives
     you the moment somebody pressed Alt+Enter. The row spans two lines of
     the file, so every line number after it has to account for that. */
  const env5b = { PORTAL: kv({}) };
  const multi = await C.contactsImport(env5b, post({
    csv: 'name,email,note\n'
      + 'Dana Okafor,dana@x.test,"Rang Tuesday.\nWants the upstairs doing too."\n'
      + 'Sam Reilly,sam@x.test,fine\n'
      + 'Bad One,not-an-email,x\n',
  }));
  ok(multi._json.added === 2, 'a note with a line break in it is one row, not two',
    'added ' + multi._json.added);
  ok(multi._json.skippedTotal === 1 && multi._json.skipped[0].line === 5,
    'and the row after it is still reported on its own real line',
    JSON.stringify(multi._json.skipped));
  const env6 = { PORTAL: kv({}) };
  const empty = await C.contactsImport(env6, post({ csv: '' }));
  ok(empty.status === 400, 'an empty file is refused with a reason, not accepted as zero');

  head('search and the basics');
  WHO = client('acme');
  const found = await C.contactsList(env3, {}, U('?q=sam'));
  ok(found._json.contacts.length === 1 && /Sam/.test(found._json.contacts[0].name), 'search finds by name');
  const byTag = await C.contactsList(env3, {}, U('?q=vip'));
  ok(byTag._json.contacts.length === 1, 'and by tag');
  ok(found._json.total === 3, 'while still reporting the real total, not the filtered one',
    String(found._json.total));
  const none = await C.contactSave(env3, post({ note: 'just a note' }));
  ok(none.status === 400, 'a contact with no name, email or phone is refused');
  ok(/name, an email or a phone/.test(none._json.error), 'and told why');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
