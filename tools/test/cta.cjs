/* The site has ONE direct call to action and ONE transitional one.
 *
 *   node tools/test/cta.cjs
 *
 * StoryBrand's rule, and the one this site broke hardest and longest:
 * repetition is what makes a call to action register, and variety is what
 * makes a visitor assume each button goes somewhere different and read none
 * of them. Measured before this test existed, 16 main-path pages carried
 *
 *   30 different primary button labels pointing at 19 destinations
 *
 * and the worst of it was on every page at once: the nav said "Find my lost
 * sales" and the footer on the SAME page said "Book my free 15 minutes",
 * both pointing at book.html. One destination, two promises, and nothing to
 * tell a visitor they were the same thing. Five more labels - "Show me where
 * it's leaking", "Show me which one is costing me", "Show me where I am
 * losing customers", "Show me where I am losing money" and "Find my lost
 * sales first" - all pointed at the free audit.
 *
 * Nothing about that was visible in a build, a screenshot or a page that
 * renders perfectly. Each label on its own reads well, which is exactly why
 * it accumulated: every one of them was written by somebody trying to make
 * THAT section better.
 *
 * Four things this checks, in order of how much they cost:
 *
 *   1. THE LABEL MATCHES THE DESTINATION. A button promising a free report
 *      that opens a quote form is the one failure a visitor punishes
 *      immediately. It already happened once: the shared pricing cards are
 *      re-pointed at the enquiry form on real-estate.html, so renaming them
 *      centrally made three buttons there promise a report and deliver a
 *      price form.
 *   2. BOTH CTAs ARE ON EVERY PAGE, with the deliberate exemptions below.
 *   3. NO COMPETING PRIMARY promises the same destination in other words.
 *   4. THE VISITOR'S VOICE. "my", never "your" - see CLAUDE.md. The supplier
 *      speaks as "we" and the customer speaks as "I", and a button rewritten
 *      into brand voice ("Get started", "Learn more") is both generic and
 *      the wrong person talking.
 */
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', '..', 'dist');

/* THE DOOR. The software's own front door, added when it turned out that
   "Create an account" in the nav of all 16 pages pointed at book.html?
   account=1 - the booking form - and that NOTHING on the public site linked
   to portal/signup/, the page the worker actually grants a trial from. The
   site had working software behind it and no way in, so every door opened
   onto a sales call and it read as an agency however the words were
   rewritten. One label for it, like the other two: "Start free" in the nav
   and something longer in the body would be this test's original bug again,
   where the nav said "Find my lost sales" and the footer on the same page
   said "Book my free 15 minutes", both pointing at book.html. */
const DOOR = 'Start my free trial';
const DOOR_TO = /^(\/)?portal\/signup\/$/;

const DIRECT = 'Book my free 15 minutes';
const DIRECT_TO = /^book\.html(\?|$)/;        // a service param is still the call
const TRANS = 'Get my free leak report';
const TRANS_TO = /#audit$/;

/* The SEO cluster is a separate, unlinked set of pages with its own job. */
const GUIDES = new Set([
  'gohighlevel-expert', 'gohighlevel-virtual-assistant', 'gohighlevel-pipelines',
  'gohighlevel-workflows', 'gohighlevel-for-real-estate', 'gohighlevel-ai-employee',
  'speed-to-lead', 'database-reactivation', 'gohighlevel-vs-follow-up-boss',
  'a2p-10dlc-gohighlevel', 'gohighlevel-uk', 'gohighlevel-cost', 'gohighlevel-guides',
  'real-estate-lead-follow-up', 'best-crm-for-real-estate-teams',
  'zillow-lead-conversion', 'real-estate-referral-system',
  'past-client-retention-real-estate',
]);

/* Deliberate exemptions, each with the reason, because an exemption without
   one is just a failing test somebody silenced. */
const NO_DIRECT = {
  'book.html': 'IS the destination - a page does not re-offer itself',
  'portfolio.html': 'standalone by design, loads neither stylesheet',
};
const NO_TRANS = {
  'book.html': 'IS the destination',
  'free-design.html': 'a free design is a stronger lead generator than the audit, on that page only',
  'portfolio.html': 'standalone by design',
};

/* Primary buttons that are a DIFFERENT offer, not another wording of the
   same one. A quote, a payment and a review are their own asks. Policy tab
   rows use btn-p to mark the current tab, which is a state, not a CTA. */
const OTHER_OFFERS = new Set([
  'Get my price', 'Get my fixed price', 'Confirm my call', 'Claim my free design',
  'Pay and start', 'Monthly plans', 'Write a review', 'Submit my review',
  'Get videos that bring me customers', 'Get a site that brings me customers',
  'Email me', 'Privacy', 'Security', 'Refund', 'Delivery', 'Payment', 'Terms of service',
]);

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  PASS  ' + m); } else { fail++; console.log('  FAIL  ' + m); } };

const pages = fs.readdirSync(DIST)
  .filter((f) => f.endsWith('.html') && !GUIDES.has(f.replace(/\.html$/, '')))
  .sort();

/* Every <a>/<button> carrying a btn class, with its label and href, however
   the attributes happen to be ordered in the markup. */
function buttons(html) {
  const out = [];
  const re = /<(a|button)\b([^>]*\bclass="btn[^"]*"[^>]*)>([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[2];
    const label = m[3].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    if (!label) continue;
    out.push({
      label,
      href: (attrs.match(/href="([^"]*)"/) || [, ''])[1],
      primary: /class="btn btn-p/.test(attrs),
      /* The audit form's own submit button carries the transitional label
         and has no href on purpose: it IS the audit, not a link to it. */
      submit: m[1] === 'button' && /type="submit"/.test(attrs),
    });
  }
  return out;
}

const byPage = new Map(pages.map((f) => [f, buttons(fs.readFileSync(path.join(DIST, f), 'utf8'))]));

/* ---- 1. the label matches the destination, everywhere ---- */
console.log(`\nthe promise on the button matches where it goes (${pages.length} main-path pages)`);
const lies = [];
for (const [f, btns] of byPage) {
  for (const b of btns) {
    if (b.submit) continue;              // the form itself, see buttons()
    if (b.label === DIRECT && !DIRECT_TO.test(b.href)) lies.push(`${f}: "${DIRECT}" -> ${b.href || '(no href)'}`);
    if (b.label === TRANS && !TRANS_TO.test(b.href)) lies.push(`${f}: "${TRANS}" -> ${b.href || '(no href)'}`);
    if (b.label === DOOR && !DOOR_TO.test(b.href)) lies.push(`${f}: "${DOOR}" -> ${b.href || '(no href)'}`);
  }
}
ok(lies.length === 0, lies.length
  ? `${lies.length} button(s) promise one thing and open another:\n        ` + lies.slice(0, 6).join('\n        ')
  : 'no button promises one thing and opens another');

/* ---- 2. both CTAs reach every page ---- */
console.log('\nboth calls to action reach every page');
/* The door rides in the nav and the footer, so it is on every page the nav
   is on. portfolio.html loads neither, by design. */
const missDoor = pages.filter((f) => f !== 'portfolio.html' && !byPage.get(f).some((b) => b.label === DOOR));
ok(missDoor.length === 0, missDoor.length
  ? `${missDoor.length} page(s) offer no way into the software: ${missDoor.join(', ')}`
  : `every page carries the way in ("${DOOR}" -> portal/signup/)`);

/* The specific lie that was shipping: a link whose words promise an account
   and whose href is the booking form. It was in the nav of all 16 pages, in
   the footer's Support column, in the mobile panel and on the floating pill
   that follows a visitor down every page - four separate places, all saying
   "Create an account", all opening a form that books a call with a person.
   This reads EVERY link, not just buttons, because three of those four were
   plain links and a button-only check would have found one of them. */
const accountLies = [];
for (const f of pages) {
  const html = fs.readFileSync(path.join(DIST, f), 'utf8');
  const re = /<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const href = m[1];
    const label = m[2].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    if (!/\b(create|open|start|make)\b.{0,20}\b(account|trial)\b|\bsign ?up\b|\bget started\b/i.test(label)) continue;
    if (/^(\/)?book\.html/.test(href)) accountLies.push(`${f}: "${label}" -> ${href}`);
  }
}
ok(accountLies.length === 0, accountLies.length
  ? `${accountLies.length} link(s) promise an account and open the booking form:\n        ` + [...new Set(accountLies)].slice(0, 6).join('\n        ')
  : 'no link promises an account and opens the booking form instead');

const missD = pages.filter((f) => !NO_DIRECT[f] && !byPage.get(f).some((b) => b.label === DIRECT));
const missT = pages.filter((f) => !NO_TRANS[f] && !byPage.get(f).some((b) => b.label === TRANS && !b.submit));
ok(missD.length === 0, missD.length ? `no way to book from: ${missD.join(', ')}` : 'every page can be booked from');
ok(missT.length === 0, missT.length ? `no soft option on: ${missT.join(', ')}` : 'every page offers the free audit as well');
for (const [f, why] of Object.entries(NO_DIRECT)) {
  if (!pages.includes(f)) continue;
  ok(!byPage.get(f).some((b) => b.label === DIRECT), `${f} has no direct CTA, deliberately: ${why}`);
}

/* ---- 3. nothing competes with them ---- */
console.log('\nnothing competes with them');
const rivals = new Map();
for (const [f, btns] of byPage) {
  for (const b of btns) {
    if (!b.primary || b.label === DIRECT || b.label === TRANS || b.label === DOOR) continue;
    if (OTHER_OFFERS.has(b.label)) continue;
    /* A primary button pointing at the shared destinations in different
       words is the thing this test exists to stop. */
    const k = `"${b.label}" -> ${b.href}`;
    if (!rivals.has(k)) rivals.set(k, []);
    rivals.get(k).push(f);
  }
}
const shared = [...rivals.entries()].filter(([k]) => /book\.html|#audit/.test(k));
ok(shared.length === 0, shared.length
  ? `${shared.length} rival wording(s) for the same destination:\n        ` +
    shared.map(([k, v]) => k + '  on ' + v.join(', ')).join('\n        ')
  : 'no second wording points at book.html or the audit');
const unknown = [...rivals.entries()].filter(([k]) => !/book\.html|#audit/.test(k));
ok(unknown.length === 0, unknown.length
  ? `${unknown.length} primary button(s) are neither CTA nor a listed separate offer, so one of the two lists is out of date:\n        ` +
    unknown.map(([k, v]) => k + '  on ' + v.join(', ')).join('\n        ')
  : 'every other primary button is a genuinely separate offer, and listed as one');

/* ---- 4. the visitor's voice ---- */
console.log("\nthe buttons are the customer speaking, not us");
ok(/\bmy\b/i.test(DIRECT) && /\bmy\b/i.test(TRANS) && /\bmy\b/i.test(DOOR),
   `all three say "my": "${DIRECT}" / "${TRANS}" / "${DOOR}"`);
ok(!/\byour\b/i.test(DIRECT + ' ' + TRANS + ' ' + DOOR), 'and none says "your", which would be us talking about them');
/* "Start free", "Get started" and "Sign up" are what every other tool's
   button says and none of them says what happens next. This one does. */
ok(!/^(learn more|submit|get started|sign up|start free|try it|click here)$/i.test(DOOR),
   'the way in is not a generic verb that could lead anywhere');
ok(!/^(learn more|submit|get started|click here|read more)$/i.test(DIRECT), 'the direct one is not a generic verb with no object');
/* Named in minutes on purpose: "book a call" is an open-ended commitment and
   fifteen minutes is not. */
ok(/\d+\s*minutes?/.test(DIRECT), 'and it says how long it takes, so the commitment is bounded');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
