/* Measures every WhatsApp link the site and the control room can produce.
 *
 * wa.me only ever accepts a full international number: digits only, no plus,
 * no leading zero. The four admin buttons used to normalise with
 *
 *     (whatsapp || "").replace(/[^\d]/g, "").replace(/^0/, "234")
 *
 * which assumes every leading zero is Nigerian. The markets are the US, the
 * UK, Canada and Australia, so a client's own way of writing their number
 * broke in all four:
 *
 *   07723 149573   (UK)  -> wa.me/2347723149573    a real Nigerian number
 *   0412 345 678   (AU)  -> wa.me/234412345678     a real Nigerian number
 *   (415) 555-0132 (US)  -> wa.me/4155550132       no country code, dead
 *   0044 7723 1495 (any) -> wa.me/23404477231495   16 digits, nonsense
 *
 * The first two are the dangerous ones, and the payment-link and kickoff
 * buttons carry a client's secure payment link in the prefilled message. The
 * reason this went unseen for so long: wa.me answers HTTP 200 for any digits
 * at all and only checks the number in the browser, so there is no failing
 * request to notice, and the fixtures in admin.cjs happened to hold numbers
 * that were already international. A test with tidy fixtures proves nothing
 * here, so the ones below are the formats people really type.
 *
 *   node tools/test/whatsapp.cjs
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let pass = 0, fail = 0;
const ok = (m) => { console.log('  PASS  ' + m); pass++; };
const no = (m, d) => { console.log('  FAIL  ' + m + (d ? '\n        ' + d : '')); fail++; };
const is = (c, m, d) => (c ? ok(m) : no(m, d));

/* The real helper, loaded the way the browser loads it. */
global.window = {};
new Function(read('portal/common.js'))();
const VX = global.window.VX;

console.log('\nthe number wa.me is given');

/* [what a client types, where they are, the digits wa.me must receive or
   null if the number cannot be resolved without guessing a country] */
const CASES = [
  ['+44 7723 149573',   'UK, written out',        '447723149573'],
  ['447723149573',      'UK, no plus',            '447723149573'],
  ['0044 7723 149573',  'UK, 00 prefix',          '447723149573'],
  ['+1 415 555 0132',   'US, written out',        '14155550132'],
  ['14155550132',       'US, no plus',            '14155550132'],
  ['+1 (416) 555-0199', 'Canada, written out',    '14165550199'],
  ['+61 412 345 678',   'Australia, written out', '61412345678'],
  ['+234 803 123 4567', 'Nigeria, written out',   '2348031234567'],
  ['+254 712 345678',   'Kenya, written out',     '254712345678'],
  /* Local format: the country is genuinely unknown, so it must refuse. */
  ['07723 149573',      'UK, local habit',        null],
  ['0412 345 678',      'Australia, local habit', null],
  ['(415) 555-0132',    'US, local habit',        null],
  ['(416) 555-0199',    'Canada, local habit',    null],
  ['0803 123 4567',     'Nigeria, local habit',   null],
  ['07723149573',       'UK, local, no spaces',   null],
  ['ask me on email',   'not a number at all',    null],
  ['123',               'too short',              null],
  ['',                  'left blank',             null]
];

let wrong = [];
for (const [raw, what, want] of CASES) {
  const r = VX.wa(raw);
  const got = r.ok ? r.num : null;
  if (got !== want) wrong.push(`${what}: "${raw}" -> ${got === null ? 'refused' : 'wa.me/' + got} (wanted ${want === null ? 'refused' : 'wa.me/' + want})`);
}
is(!wrong.length, `${CASES.length} ways of writing a number resolve or refuse correctly`, wrong.join('\n        '));

/* The specific historical bug, named, so it cannot come back quietly. */
const nigerianised = CASES.filter(([raw, , want]) => want === null)
  .map(([raw]) => VX.wa(raw))
  .filter(r => r.ok && r.num.startsWith('234'));
is(!nigerianised.length, 'no local-format number is turned into a Nigerian one',
  nigerianised.map(r => `"${r.raw}" -> wa.me/${r.num}`).join('\n        '));

/* A refusal has to say why, or Promise sees a missing button and no reason. */
const mute = CASES.filter(([raw, , want]) => want === null && raw.trim())
  .map(([raw]) => VX.wa(raw)).filter(r => !r.why);
is(!mute.length, 'every refusal carries a reason to show');

/* E.164 is 15 digits at most; anything longer is a sign of double-prefixing. */
const long = CASES.map(([raw]) => VX.wa(raw)).filter(r => r.ok && r.num.length > 15);
is(!long.length, 'no resolved number exceeds the 15 digits E.164 allows');

console.log('\nthe button, and the reason there is not one');

const good = VX.waBtn('+44 7723 149573', 'hello', '');
is(good.includes('href="https://wa.me/447723149573?text=hello"') && good.includes('btn-wa'),
  'an international number gets a real link, with the message prefilled', good.slice(0, 160));

const bad = VX.waBtn('07723 149573', 'secret payment link', '');
is(!/href=|wa\.me\//.test(bad) && !bad.includes('<a ') && bad.includes('wa-bad'),
  'a local-format number gets no link at all, so nothing can be sent to a stranger', bad.slice(0, 160));
is(!bad.includes('secret payment link'),
  'and the prefilled message is not left sitting in the markup of the refusal');
is(bad.includes('needs a country code'),
  'the refusal says what is wrong with the number');
is(bad.includes('07723 149573'),
  'and shows the number as the client typed it, so it can be corrected');
is(VX.waBtn('', 'x', '') === '' && VX.waBtn(null, 'x', '') === '',
  'a client who gave no number gets no button and no warning');

/* A number arriving from a form is attacker-controlled text. */
const xss = VX.waBtn('0770 "><img src=x onerror=alert(1)>', '', '');
is(!xss.includes('<img') && xss.includes('&lt;img') && !/onerror=alert\(1\)>/.test(xss),
  'a number carrying markup is escaped in the refusal', xss.slice(0, 160));

console.log('\nnothing is left normalising numbers on its own');

/* Every wa.me in the shipped source must be either a literal number of
   Promise's own, or produced by the helper. A fresh call site that rolls its
   own normalisation is how this happened in the first place. */
const SRC = ['portal/admin/admin.js', 'portal/dashboard.js', 'portal/common.js',
  'chatbot.js', 'quote.js', 'home.js', 'book.js'];
const guessers = [];
/* Comments are stripped first: common.js documents the old
   .replace(/^0/, "234") in prose so it stays explained, and a guard that
   fires on its own documentation is a guard nobody keeps. */
const code = t => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
for (const f of SRC) {
  const t = code(read(f));
  if (/replace\(\s*\/\^0\/\s*,\s*"[^"]+"\s*\)/.test(t))
    guessers.push(`${f}: still rewrites a single leading zero into a country code by hand`);
  /* a wa.me built from a variable that is not the helper's output */
  const dyn = t.match(/wa\.me\/"\s*\+\s*([A-Za-z_$][\w$]*)/g) || [];
  for (const d of dyn) {
    const v = d.split('+')[1].trim();
    if (!/^(WA|WA_UK|WHATSAPP_NUMBER|OWNER_WA|r\.num)$/.test(v))
      guessers.push(`${f}: wa.me built from ${v}, which is not a fixed number or the helper`);
  }
}
is(!guessers.length, `${SRC.length} scripts build every wa.me link from a fixed number or the helper`,
  guessers.join('\n        '));

/* The forms that feed those buttons. A field with no hint invites the local
   format that cannot be resolved, and "+234…" is the wrong hint to show a
   client in Boston, Leeds, Toronto or Perth. */
const FORMS = ['tools/build_site.py', 'book.html', 'pay/index.html', 'portal/admin/index.html'];
const hintless = [];
for (const f of FORMS) {
  const t = read(f);
  const fields = t.match(/<input name="whatsapp"[^>]*>/g) || [];
  if (!fields.length) hintless.push(`${f}: no WhatsApp field found - has it moved?`);
  fields.forEach((x, i) => {
    if (!/placeholder=/.test(x)) hintless.push(`${f} field ${i + 1}: no placeholder, so nothing suggests the country code`);
    else if (!/placeholder="\+/.test(x)) hintless.push(`${f} field ${i + 1}: placeholder does not start with a +`);
    if (/\+234/.test(x)) hintless.push(`${f} field ${i + 1}: still shows a Nigerian example to a US, UK, Canadian or Australian client`);
  });
}
is(!hintless.length, `${FORMS.length} sources ask for the country code in every WhatsApp field`,
  hintless.join('\n        '));

/* Promise's own links are hard-coded and must stay a single number, since
   every page carries them and a typo there is silent. */
const site = ['tools/build_site.py', 'chatbot.js', 'quote.js', 'home.js', 'book.js',
  'portal/index.html', 'portal/dashboard.js', 'tools/make-pages.py']
  .flatMap(f => (read(f).match(/wa\.me\/(\d{6,})/g) || []));
const nums = [...new Set(site.map(s => s.replace('wa.me/', '')))];
is(nums.length === 1 && nums[0] === '447723149573',
  'every hard-coded link on the site points at the one UK number',
  'found: ' + nums.join(', '));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
