/* The one support claim this site is allowed to make.
 *
 *   node tools/test/support-claim.cjs
 *
 * Promise asked for the site to read as a tool with a professional team of
 * assistants behind it rather than a one-man agency, and to say that the
 * team is there when a client has a problem. The honest version of that has
 * two halves, and they are not the same promise:
 *
 *   THE SYSTEM answers the client's CUSTOMERS at any hour. True, and it is
 *   true because it is software. Saying "answered in seconds, day or night"
 *   is fine and the site says it in several places.
 *
 *   THE PEOPLE answer the CLIENT in working hours. Also true. A trained
 *   assistant is put on the account and replies on WhatsApp, email or a
 *   call while they are awake.
 *
 * Run the two together - "24/7 support", "a team on hand round the clock",
 * "someone is always available" - and the site is making the single claim a
 * buyer can test for free, on a Sunday night, with one message. They do test
 * it. It is the cheapest way to lose somebody who was about to buy, and it
 * costs nothing to be straight about instead, which is why the whole site is
 * built on "authority without a history that is not true".
 *
 * This measures dist/, because dist/ is the website. It checks three things:
 * that no page runs the two halves together, that the home page actually
 * carries the positioning rather than quietly reverting to the old agency
 * framing, and that the hero panel still says it is an illustration - it
 * shows a customer answered at 2:14am and an assistant replying at 9:12am,
 * which would be a fabricated client record if it were not labelled.
 */
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', '..', 'dist');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}`); };

/* Strip tags so a class name like "always-on" is not read as a promise, and
   collapse whitespace so a claim split over two source lines still matches.
   Entities are decoded for the few that appear inside prose. */
const text = (html) => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&(nbsp|#160);/g, ' ')
  .replace(/&(mdash|#8212);/g, '-')
  .replace(/&(middot|#183);/g, '-')
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ');

/* "Always" in any of its forms. */
const ALWAYS = '24\\s*/\\s*7|24-7|twenty[- ]four seven|round[- ]the[- ]clock|around the clock|always (?:available|on hand|there|awake|reachable)|any time of (?:the )?day or night|day and night|at all times|at all hours';
/* A person, in any of theirs. Deliberately not "support" on its own: the
   site is allowed to say support is available in working hours. */
const PERSON = 'team|teams|staff|assistant|assistants|person|people|human|humans|agent|agents|someone|somebody|specialist|specialists|advisor|advisors|operator|operators|receptionist';

/* People near always, in either order, inside one sentence. The 70-character
   window is what keeps "answered in seconds, day or night" (the system) out
   of it while catching "a real person, day or night" (not true). */
const CLAIMS = [
  new RegExp(`\\b(?:${PERSON})\\b[^.!?]{0,70}?\\b(?:${ALWAYS})`, 'i'),
  new RegExp(`\\b(?:${ALWAYS})\\b[^.!?]{0,70}?\\b(?:${PERSON})\\b`, 'i'),
  /\b24\s*\/\s*7\s+(?:support|service|cover|coverage|help|assistance)\b/i,
  /\b(?:support|cover|coverage|assistance)\s+24\s*\/\s*7\b/i,
];

const files = fs.readdirSync(DIST).filter(f => f.endsWith('.html'));

console.log(`\nno page promises a person is awake at three in the morning (${files.length} page(s))`);
let bad = 0;
for (const f of files) {
  const t = text(fs.readFileSync(path.join(DIST, f), 'utf8'));
  for (const re of CLAIMS) {
    const hit = t.match(new RegExp(`.{0,60}(?:${re.source}).{0,40}`, 'i'));
    if (!hit) continue;
    bad++;
    console.log(`  FAIL  ${f}: "...${hit[0].trim()}..."`);
    break;
  }
}
ok(bad === 0, bad ? `${bad} page(s) run the two halves together` :
  'the system is "any hour", the people are "working hours", and no page blurs the two');

/* The positioning itself. A rewrite that quietly reverts the home page to
   the old one-man agency framing would break nothing visible - the page
   still builds, still reads, still passes every other test in this folder. */
const home = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const homeText = text(home);

console.log('\nthe home page says what it is');
ok(/\bsoftware\b/i.test(homeText) && /\b(team|assistant)\b/i.test(homeText),
  'the page names both halves: software, and the people behind it');
ok(/software with a trained team behind it/i.test(homeText),
  'the hero eyebrow is the positioning, not "built and run for you"');
ok(/a real person in working hours/i.test(homeText),
  'the hero states the people half in the words the whole site is held to');

/* The section that backs the hero's claim. Checked by what it SAYS, not by
   its id, because an id survives having its contents rewritten. */
console.log('\nand backs it with the section that explains the split');
ok(/id="behind"/.test(home), 'the section is on the page');
ok(/answers your customers at any hour/i.test(homeText),
  'it says plainly which half never sleeps');
ok(/during working hours/i.test(homeText),
  'and which half does');
ok(/va-services\.html/.test(home),
  'and sends somebody who wants a person full time to the page that sells that');

/* Promise's face is the strongest "this is one man" signal on the site. It
   belongs on the page once, where a human face helps - the audit offer -
   and not in the hero, where a buyer is looking for the product. His full
   name stays in that caption: the site is a team LED by a named person, and
   dropping the name would be the opposite mistake. */
console.log('\none face, named in full, in one place');
const faces = (home.match(/brand\/promise\.jpg/g) || []).length;
ok(faces === 1, `the home page carries his photograph ${faces} time(s); it belongs there once`);
ok(/<figcaption>Promise Felix Onome[^<]*Chief Executive/.test(home.replace(/&middot;/g, '-')),
  'and it is still captioned with his full name and title');

/* The hero panel is an illustration of one enquiry. It is not a real
   client's account, and a picture of a customer message with a timestamp on
   it reads as one unless it says otherwise - which would be a fabricated
   record on the first screen of the site, under the same rule that bans a
   fake review. */
console.log('\nthe hero panel admits it is an illustration');
ok(/class="fh2-live"/.test(home), 'the panel is in the hero');
ok(/class="fhl-top"[^>]*>[\s\S]{0,200}?Illustration/i.test(home),
  'it is labelled on its face, where somebody looking at it will read it');
ok(/role="img"[^>]*aria-label="An illustration of one enquiry/.test(home),
  'and to a screen reader, which cannot see the label');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
