/* Proves the phone-alert pipeline actually works, without a phone.
 *
 * Promise's report was "the alerts aren't reaching me". There are only three
 * places that can break, and two of them are invisible from the outside:
 *
 *   1. nothing CALLS the push          - checked by walking the API routes
 *   2. the VAPID signature is wrong    - the push service answers 401 and the
 *                                        code logs nothing
 *   3. the payload encryption is wrong - the push service answers 201 and the
 *                                        phone silently drops the message,
 *                                        which looks exactly like success
 *
 * (3) is the dangerous one: pushAdmin counts a 201 as sent. So this test does
 * what a browser does - generates a subscriber key pair, runs the REAL
 * encryptPush from functions/api, and decrypts the result per RFC 8291. If
 * the plaintext comes back, the encryption is right. Nothing is sent
 * anywhere and no key leaves the machine.
 *
 *   node tools/test/push.cjs
 */
const fs = require('fs');
const path = require('path');
const { webcrypto } = require('crypto');
const crypto = webcrypto;

const API = path.join(__dirname, '..', '..', 'functions', 'api', '[[path]].js');
const src = fs.readFileSync(API, 'utf8');

/* Take the crypto block straight out of the API rather than copying it: a
   copy would keep passing after the original broke. */
const from = src.indexOf('const enc = new TextEncoder();');
const to = src.indexOf('async function pushAdmin(');
if (from < 0 || to < 0) { console.error('could not find the push block in the API'); process.exit(1); }
const block = src.slice(from, to);

const sandbox = { crypto, btoa, atob, TextEncoder, URL, Date, Math, JSON, Uint8Array, NOTIFY_EMAIL: 'test@example.com' };
const fn = new Function(...Object.keys(sandbox),
  block + '\nreturn { encryptPush, vapidAuth, vapidKeys, b64u, unb64u, cat, hkdf };');
const M = fn(...Object.values(sandbox));

/* A tiny stand-in for the KV the real code stores the VAPID key in. */
const store = {};
const env = {};
global.get = async (e, k) => store[k];
global.put = async (e, k, v) => { store[k] = v; };
// the extracted block closes over get/put from module scope; expose them
const fn2 = new Function(...Object.keys(sandbox), 'get', 'put',
  block + '\nreturn { encryptPush, vapidAuth, vapidKeys };');
const P = fn2(...Object.values(sandbox), global.get, global.put);

const b64u = M.b64u, unb64u = M.unb64u, cat = M.cat;
const te = new TextEncoder();
const td = new TextDecoder();

const hkdf = async (salt, ikm, info, bytes) => {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
};

let fails = 0;
const ok = (name, pass, detail) => {
  console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!pass) fails++;
};

(async () => {
  console.log('Web Push encryption (RFC 8291):');

  /* ---- 1. act as the browser: make a subscription ---------------------- */
  const uaPair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const uaPub = new Uint8Array(await crypto.subtle.exportKey('raw', uaPair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', keys: { p256dh: b64u(uaPub), auth: b64u(auth) } };

  /* ---- 2. encrypt with the code that actually ships -------------------- */
  const payload = JSON.stringify({ title: '💰 Payment received: ₦450,000', body: 'Brightpath Dental Group · Paystack', url: '/portal/admin/' });
  const body = await P.encryptPush(sub, payload);

  ok('header length', body.length > 86, body.length + ' bytes');

  /* ---- 3. decrypt the way a phone does --------------------------------- */
  const salt = body.slice(0, 16);
  const rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0);
  const idlen = body[20];
  const asPub = body.slice(21, 21 + idlen);
  const ct = body.slice(21 + idlen);
  ok('record size field', rs === 4096, String(rs));
  ok('sender key is an uncompressed P-256 point', idlen === 65 && asPub[0] === 4, 'idlen=' + idlen);

  const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, uaPair.privateKey, 256));
  const ikm = await hkdf(auth, shared, cat(te.encode('WebPush: info\0'), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);

  let plain = null, why = '';
  try {
    plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, ct));
  } catch (e) { why = e.message; }
  ok('the phone can decrypt it', !!plain, why);

  if (plain) {
    const delim = plain[plain.length - 1];
    ok('padding delimiter is 2 (last record)', delim === 2, '0x0' + delim);
    const text = td.decode(plain.slice(0, -1));
    ok('plaintext survives the round trip', text === payload);
    if (text !== payload) console.log('        got: ' + text.slice(0, 120));
    else console.log('        "' + JSON.parse(text).title + '"');
  }

  /* ---- 4. the VAPID authorization header ------------------------------- */
  console.log('\nVAPID authorization:');
  const hdr = await P.vapidAuth(env, sub.endpoint);
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(hdr);
  ok('header shape', !!m);
  if (m) {
    const head = JSON.parse(td.decode(unb64u(m[1])));
    const claims = JSON.parse(td.decode(unb64u(m[2])));
    ok('signed with ES256', head.alg === 'ES256' && head.typ === 'JWT');
    ok('audience is the push service origin', claims.aud === 'https://fcm.googleapis.com', claims.aud);
    ok('subject is a mailto', /^mailto:/.test(claims.sub || ''), claims.sub);
    const life = claims.exp - Math.floor(Date.now() / 1000);
    ok('expiry within the 24h the spec allows', life > 0 && life <= 86400, Math.round(life / 3600) + 'h');

    const k = store['push:vapid'];
    const pub = await crypto.subtle.importKey('raw', unb64u(k.pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const good = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub,
      unb64u(m[3]), te.encode(m[1] + '.' + m[2]));
    ok('signature verifies against the advertised key', good);
    ok('the key sent as k= is the one the browser subscribes with', m[4] === k.pub);
  }

  /* ---- 5. which events actually fire a push ---------------------------- */
  console.log('\nEvents wired to a phone alert:');
  const pushCallers = [...src.matchAll(/pushAdmin\(/g)].length;
  const sendEmailCalls = [...src.matchAll(/await sendEmail\(env, \{[\s\S]{0,120}?subject: ([`"'])([^`"']{0,60})/g)]
    .map(x => x[2].replace(/\$\{[^}]*\}/g, '…').trim());
  ok('sendEmail pushes before it emails, so alerts survive a missing RESEND_API_KEY',
    /async function sendEmail[\s\S]{0,260}?pushAdmin\(/.test(src));
  ok('pushAdmin is reachable from more than just the test button', pushCallers >= 3, pushCallers + ' call sites');
  for (const s of sendEmailCalls) console.log('        • ' + s);

  console.log(`\n${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
