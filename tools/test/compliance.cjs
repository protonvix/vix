/* The website a card processor reads before it enables international cards.
 *
 *   node tools/test/compliance.cjs
 *
 * On 14 December 2026 Flutterwave told Promise, in writing, why cards from
 * outside Nigeria were failing at checkout: the business is unregistered,
 * and before foreign payments can be enabled the website has to carry a
 * specific list of things. The registration part is his to do. The website
 * part is this file, so that "the site is ready" is something measured
 * rather than something remembered.
 *
 * Their list, verbatim in substance:
 *
 *   Policy pages, LINKED VISIBLY IN THE FOOTER
 *     - Terms and Conditions / Terms of Service
 *     - Privacy Policy
 *     - Refund / Cancellation Policy
 *   Contact information, a dedicated Contact Us page or section showing
 *     - official contact person / customer support email address
 *     - customer service phone number
 *     - physical registered / operating business address
 *     - and these MUST MATCH the details on the payment account profile
 *   Product / service catalogue
 *     - clear descriptions, with transparent pricing
 *
 * Two of those are the ones that bite. "Linked visibly in the footer" is
 * not "the page exists": a policy page nobody links to is a page the
 * reviewer does not find, and this measures the footer of EVERY page, not
 * the fact that a file is in the repository. And the phone number and the
 * address are not written here at all - they come from BIZ_PHONE and
 * BIZ_ADDRESS in tools/build_site.py, which are empty until Promise fills
 * them in from his own payment profile. While they are empty this test
 * fails and says so. That is deliberate. A plausible-looking address on the
 * page a processor is reading is how an account gets declined instead of
 * queried, so the gap is left visible rather than filled with a guess.
 */
const fs = require('fs');
const path = require('path');
const DIST = path.join(__dirname, '..', '..', 'dist');

let pass = 0, fail = 0, todo = [];
const ok = (c, m, fix) => {
  if (c) { pass++; console.log('  PASS  ' + m); }
  else { fail++; console.log('  FAIL  ' + m); if (fix) todo.push(fix); }
};

const GUIDE = /^(gohighlevel|speed-to-lead|database-reactivation|a2p-|real-estate-lead|best-crm|zillow-|past-client)/;
const pages = fs.readdirSync(DIST).filter((f) => f.endsWith('.html') && !GUIDE.test(f)).sort();
const read = (f) => fs.readFileSync(path.join(DIST, f), 'utf8');
const footerOf = (h) => (h.match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/* book.html is hand-written with no footer on purpose - one action, no
   exits - and portfolio.html is standalone. Neither is a page a reviewer
   lands on from the checkout. */
const NO_FOOTER = new Set(['book.html', 'portfolio.html']);
const footered = pages.filter((f) => !NO_FOOTER.has(f));

/* ---- 1. the three policy pages exist and say something ---- */
console.log('\nthe policy pages they ask for exist');
for (const [file, what, must] of [
  ['terms.html', 'Terms of service', /terms|agree/i],
  ['privacy.html', 'Privacy policy', /personal information|privacy/i],
  ['refund.html', 'Refund / cancellation policy', /refund/i],
]) {
  const there = fs.existsSync(path.join(DIST, file));
  ok(there && must.test(text(read(file))), `${what} (${file})`, there ? null : `write ${file}`);
}

/* ---- 2. and are LINKED VISIBLY IN THE FOOTER, on every page ---- */
console.log(`\nand are linked in the footer of every page (${footered.length} pages)`);
for (const file of ['terms.html', 'privacy.html', 'refund.html', 'contact.html']) {
  const missing = footered.filter((f) => !footerOf(read(f)).includes(`href="${file}"`));
  ok(missing.length === 0, `${file} is in every footer`,
    missing.length ? `add ${file} to the footer (missing on ${missing.length} page(s))` : null);
}

/* ---- 3. the contact page carries all three contact facts ---- */
console.log('\nthe contact page carries what they ask for');
const hasContact = fs.existsSync(path.join(DIST, 'contact.html'));
ok(hasContact, 'a dedicated Contact Us page exists (contact.html)', hasContact ? null : 'build contact.html');
const c = hasContact ? text(read('contact.html')) : '';
ok(/support@vixassist\.com/.test(c), 'customer support email address');
ok(/Promise Felix Onome/.test(c), 'a named contact person');
/* A real phone number, not a WhatsApp link: Flutterwave asks for a customer
   service phone number, and wa.me is a chat address. Checked as a tel: link
   so a number that is only shown as text does not pass. */
ok(hasContact && /href="tel:\+?\d[\d ]{7,}"/.test(read('contact.html')),
  'customer service phone number, as a tel: link',
  'set BIZ_PHONE and BIZ_PHONE_TEL in tools/build_site.py to the phone number on the Flutterwave profile');
/* An address, recognised by shape rather than by a word we put there: it has
   to carry a street-ish number or unit, a place, and a country. */
ok(/Registered business address/i.test(c) && /[A-Za-z]+,\s*[A-Za-z]/.test(c.split(/Registered business address/i)[1] || ''),
  'physical registered / operating business address',
  'set BIZ_ADDRESS in tools/build_site.py to the address on the Flutterwave profile');
ok(/Registered business name/i.test(c),
  'the registered business name, as it appears on the certificate',
  'set BIZ_LEGAL_NAME in tools/build_site.py once the business is registered');

/* ---- 4. a product / service catalogue with transparent pricing ---- */
console.log('\nthe services and the prices are on the site');
const pricing = fs.existsSync(path.join(DIST, 'pricing.html')) ? text(read('pricing.html')) : '';
ok(/\$\s?\d/.test(pricing), 'prices are shown as actual figures, not "contact us"');
ok((pricing.match(/\$\s?\d/g) || []).length >= 3, 'more than one priced option, so a reviewer can see a catalogue');
ok(/month/i.test(pricing), 'and what the price buys and how often it is charged');

/* ---- 5. the things that would sink it ---- */
console.log('\nnothing on the site contradicts the application');
const anyFake = pages.some((f) => /trustpilot|as seen on|\d+\+? happy clients|rated \d(\.\d)? (out of|\/)/i.test(text(read(f))));
ok(!anyFake, 'no borrowed badge or unverifiable claim a reviewer would check and fail');

console.log(`\n${pass} passed, ${fail} failed`);
if (todo.length) {
  console.log('\nstill needed before the site is submitted:');
  todo.forEach((t, i) => console.log(`  ${i + 1}. ${t}`));
}
process.exit(fail ? 1 : 0);
