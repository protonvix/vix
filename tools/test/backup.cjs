/* Proves the backup is real, restorable, and noisy when it fails.
 *
 * "We have backups" is the most commonly believed untrue statement in small
 * business software, and it fails in three ways, in order of how often:
 *
 *   1. The backup quietly stopped weeks ago and nobody looked. This is why
 *      backup:last is written even when the backup FAILED - the record is not
 *      the backup, it is the evidence, and without it a silent stop is
 *      indistinguishable from success.
 *   2. The file was never restorable. A backup nobody has ever restored is a
 *      belief. So this test does a full round trip: snapshot a populated
 *      database, wipe it, restore, and compare.
 *   3. The backup was missing something nobody noticed. An earlier draft of
 *      this code read a settings key called "settings:all" that does not
 *      exist - the bank accounts and the booking setup would have been
 *      missing from every backup, which would have reported success.
 *
 * Runs against a fake KV, so nothing is sent and no real data is touched.
 *
 *   node tools/test/backup.cjs
 */
const fs = require('fs');
const path = require('path');

const API = path.join(__dirname, '..', '..', 'functions', 'api', '[[path]].js');
const src = fs.readFileSync(API, 'utf8');
function slice(a, b) {
  const i = src.indexOf(a), j = src.indexOf(b);
  if (i < 0 || j <= i) { console.error('could not slice ' + a.slice(0, 40)); process.exit(1); }
  return src.slice(i, j);
}
/* Helpers (json/fail/now/get/put) and the backup block itself, taken from the
   real file rather than copied, so a copy cannot keep passing after the
   original breaks. */
const block = slice('const json = (data, status = 200, headers = {}) =>', 'async function tooMany(env, key) {')
            + slice('/* ---------------- backup ----------------', 'async function brief(env, req, h) {');

let sent = [], pushed = [];
const sandbox = {
  crypto: require('crypto').webcrypto, TextEncoder, btoa, atob, Date, Math, JSON, Object, Array, Promise, Set, Number, String, isFinite,
  NOTIFY_EMAIL: 'owner@example.com',
  unescape, encodeURIComponent, Response,
  fetch: async (u, init) => { sent.push({ u, body: JSON.parse(init.body) }); return { ok: true, text: async () => '' }; },
  pushAdmin: async (env, m) => { pushed.push(m); return { sent: 1 }; },
  sendEmail: async (env, m) => { sent.push({ u: 'sendEmail', body: m }); return { sent: true }; },
};
const M = new Function(...Object.keys(sandbox),
  block + '\nreturn { snapshot, runBackup, backupStatus, maybeBackup, adminRestore, BACKUP_STALE_H };')(...Object.values(sandbox));

/* ---------- a fake KV that behaves like the real one ---------- */
function kv(seed = {}) {
  const m = new Map(Object.entries(seed).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    _m: m,
    get: async (k, type) => { const v = m.get(k); return v == null ? null : (type === 'json' ? JSON.parse(v) : v); },
    put: async (k, v) => { m.set(k, typeof v === 'string' ? v : JSON.stringify(v)); },
    delete: async (k) => { m.delete(k); },
  };
}
const SEED = {
  'clients:index': ['c1', 'c2'],
  'client:c1': { id: 'c1', name: 'Dana Whitlock', email: 'Dana@Example.com', projectIds: ['p1'], pw: { salt: 's', hash: 'h' } },
  'client:c2': { id: 'c2', name: 'Marco Lindqvist', email: 'marco@example.com', projectIds: ['p2'] },
  'project:p1': { id: 'p1', type: 'web', title: 'Site rebuild' },
  /* Deliberately the OLD key: this fixture is a snapshot of the STORE,
     and records written before the rename still hold it. If a backup of
     a real account ever stops round-tripping this, the alias in the API
     has been dropped and every such project loses its stages. */
  'project:p2': { id: 'p2', type: 'ghl', title: 'Customer system' },
  'payreqs:index': ['q1'], 'payreq:q1': { id: 'q1', total: 2000, currency: 'USD', status: 'paid' },
  'bookings:index': ['b1'], 'booking:b1': { id: 'b1', end: '2026-12-01T10:00:00Z' },
  'reviews:index': ['r1'], 'review:r1': { id: 'r1', rating: 5, status: 'approved' },
  'briefs:index': ['f1'], 'brief:f1': { id: 'f1', name: 'Enquiry' },
  'payasks:index': [], 'assist:index': [],
  'settings:banks': [{ bank: 'Example Bank', accountNumber: '123' }],
  'settings:book': { tz: 'Europe/London' },
  'settings:pay': { intl: true },
  'google:oauth': { refresh_token: 'SECRET-REFRESH-TOKEN' },
  'push:vapid': { privateKey: 'SECRET-VAPID-KEY' },
  'sess:abc': { clientId: 'c1' },
  'fail:admin': '3',
};

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  PASS  ' + n); } else { fail++; console.error('  FAIL  ' + n + (x ? '\n          ' + x : '')); } };

(async () => {
  /* ---------- the snapshot holds everything that matters ---------- */
  console.log('\nthe snapshot holds the business, and nothing it should not');
  let env = { PORTAL: kv(SEED), RESEND_API_KEY: 're_test', NOTIFY_EMAIL: 'owner@example.com' };
  const snap = await M.snapshot(env);

  ok('both clients are in it', Object.keys(snap.clients).length === 2);
  ok('projects are found via their clients, which have no index of their own',
     Object.keys(snap.projects).length === 2, JSON.stringify(Object.keys(snap.projects)));
  ok('invoices are in it', Object.keys(snap.payreqs).length === 1);
  ok('bookings are in it', Object.keys(snap.bookings).length === 1);
  ok('reviews are in it', Object.keys(snap.reviews).length === 1);
  ok('enquiries are in it', Object.keys(snap.briefs).length === 1);
  ok('the bank accounts are in it', snap.settings.banks && snap.settings.banks.length === 1,
     'an earlier draft read a settings key that does not exist, and would have lost these silently');
  ok('the booking setup is in it', !!snap.settings.book);
  ok('the payment settings are in it', !!snap.settings.pay);
  ok('the counts match the contents', snap.counts.clients === 2 && snap.counts.projects === 2);

  const text = JSON.stringify(snap);
  ok('the Google refresh token is NOT in the backup', !text.includes('SECRET-REFRESH-TOKEN'),
     'this file travels by email; a working credential in an old inbox is a way in');
  ok('the push signing key is NOT in the backup', !text.includes('SECRET-VAPID-KEY'));
  ok('sessions are not backed up', !text.includes('"sess:'));
  ok('what was left out is stated in the file itself', Array.isArray(snap.excluded) && snap.excluded.length > 0);

  /* ---------- it goes somewhere that is not this database ---------- */
  console.log('\nthe copy leaves the thing it is backing up');
  sent = []; pushed = [];
  env = { PORTAL: kv(SEED), RESEND_API_KEY: 're_test', NOTIFY_EMAIL: 'owner@example.com' };
  let rec = await M.runBackup(env, { force: true });
  ok('it was emailed', rec.where === 'email', JSON.stringify(rec));
  ok('with the data attached as a file', !!(sent[0] && sent[0].body.attachments && sent[0].body.attachments[0].filename));
  const attached = JSON.parse(Buffer.from(sent[0].body.attachments[0].content, 'base64').toString('utf8'));
  ok('the attachment really is the data, not an empty shell', Object.keys(attached.clients).length === 2);
  ok('nothing was written back into the database it is backing up',
     !rec.name || !(await env.PORTAL.get('backup:' + rec.name)),
     'a copy stored in the same KV is the one option that is no use at all');

  console.log('\nR2 is preferred when a bucket is bound');
  let r2 = [];
  env = { PORTAL: kv(SEED), RESEND_API_KEY: 're_test', BACKUPS: { put: async (n, b) => r2.push(n) } };
  rec = await M.runBackup(env, { force: true });
  ok('it went to R2, not to email', rec.where === 'R2' && r2.length === 1);

  /* ---------- a failure is recorded, never silent ---------- */
  console.log('\na failed backup is loud, not silent');
  env = { PORTAL: kv(SEED) };   // no R2, no email key
  sent = []; pushed = [];
  rec = await M.runBackup(env, { force: true });
  ok('it reports failure rather than success', !rec.where && !!rec.error, JSON.stringify(rec));
  ok('the failure is still written to backup:last',
     !!(await env.PORTAL.get('backup:last', 'json')),
     'the record is not the backup, it is the evidence that one happened');
  ok("Promise's phone is alerted", pushed.some((p) => /Backup failed/i.test(p.title)));
  let st = await M.backupStatus(env);
  ok('the status reads stale straight away after a failure', st.stale === true);
  ok('the status says there is nowhere to put it', /not configured/.test(st.destination));

  /* ---------- the monitor ---------- */
  console.log('\nthe monitor notices a backup that quietly stopped');
  const old = new Date(Date.now() - 80 * 3600e3).toISOString();
  env = { PORTAL: kv({ ...SEED, 'backup:last': { at: old, where: 'email', counts: {} } }) };
  st = await M.backupStatus(env);
  ok('a backup from 80 hours ago is stale', st.stale === true, JSON.stringify(st.ageHours));
  ok('the age is reported in hours, so it can be shown', st.ageHours > 79 && st.ageHours < 81);
  const fresh = new Date(Date.now() - 2 * 3600e3).toISOString();
  env = { PORTAL: kv({ ...SEED, 'backup:last': { at: fresh, where: 'email', counts: {} } }) };
  st = await M.backupStatus(env);
  ok('a backup from 2 hours ago is not stale', st.stale === false);

  console.log('\nit does not run more than once a day on its own');
  env = { PORTAL: kv({ ...SEED, 'backup:last': { at: fresh, where: 'email', counts: {} } }), RESEND_API_KEY: 're_test' };
  sent = [];
  const skipped = await M.runBackup(env);
  ok('a second run within the day is skipped', skipped.skipped === true && sent.length === 0);
  const forced = await M.runBackup(env, { force: true });
  ok('but Promise can still force one from the control room', forced.where === 'email');

  /* ---------- the round trip: the whole point ---------- */
  console.log('\nthe round trip: wipe everything, restore, compare');
  const live = kv(SEED);
  env = { PORTAL: live, RESEND_API_KEY: 're_test' };
  const good = await M.snapshot(env);

  const wiped = kv({});                       // the disaster
  env = { PORTAL: wiped, RESEND_API_KEY: 're_test' };
  const before = await M.snapshot(env);
  ok('the wiped database really is empty', before.counts.clients === 0);

  const dry = await (await M.adminRestore(env, { json: async () => ({ data: good }) })).json();
  ok('a restore without confirmation is a DRY RUN', dry.dryRun === true);
  ok('the dry run says what it would do', dry.plan.clients.wouldAdd === 2 && dry.plan.clients.wouldOverwrite === 0);
  ok('and it changed absolutely nothing', (await M.snapshot(env)).counts.clients === 0,
     'the answer to "is this the right file" has to come before anything is touched');

  const nope = await (await M.adminRestore(env, { json: async () => ({ data: good, apply: true }) })).json();
  ok('apply:true alone is still not enough without confirm:"RESTORE"', nope.dryRun === true);
  ok('still nothing changed', (await M.snapshot(env)).counts.clients === 0);

  const done = await (await M.adminRestore(env, { json: async () => ({ data: good, apply: true, confirm: 'RESTORE' }) })).json();
  ok('with both, the restore runs', done.ok === true && done.restored > 0);

  const after = await M.snapshot(env);
  ok('every client is back', after.counts.clients === 2);
  ok('every project is back', after.counts.projects === 2);
  ok('the invoice is back', after.counts.payreqs === 1);
  ok('the bank accounts are back', after.settings.banks && after.settings.banks.length === 1);
  ok('the restored data is identical, field for field',
     JSON.stringify(after.clients) === JSON.stringify(good.clients));
  ok('the email lookup is rebuilt, lower-cased, so people can still log in',
     (await wiped.get('email:dana@example.com')) === 'c1',
     'the stored address was mixed case; a login would fail without this');
  ok('a restore is reported by email, in case it was not you',
     sent.some((x) => x.u === 'sendEmail' && /restored/i.test(x.body.subject)));

  console.log('\na restore never deletes what is newer than the backup');
  const withNew = kv({ ...SEED, 'clients:index': ['c1', 'c2', 'c3'], 'client:c3': { id: 'c3', name: 'Signed up yesterday', projectIds: [] } });
  env = { PORTAL: withNew, RESEND_API_KEY: 're_test' };
  await (await M.adminRestore(env, { json: async () => ({ data: good, apply: true, confirm: 'RESTORE' }) })).json();
  const merged = await M.snapshot(env);
  ok('the client created after the backup survives it',
     !!merged.clients.c3,
     'deleting anything missing from a backup turns a partial backup into data loss - the exact thing you are restoring from');
  ok('and the restored ones are there too', merged.counts.clients === 3);

  console.log('\nrubbish is refused');
  env = { PORTAL: kv(SEED) };
  const bad1 = await M.adminRestore(env, { json: async () => ({}) });
  ok('a request with no file is refused', bad1.status === 400);
  const bad2 = await M.adminRestore(env, { json: async () => ({ data: { hello: 'world' } }) });
  ok('a file that is not a backup is refused', bad2.status === 400);

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
