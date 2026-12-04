/* The supplier is never named on a main-path page.
 *
 *   node tools/test/supplier.cjs
 *
 * This is the rule most likely to be broken by accident, because breaking it
 * looks like nothing: the page builds, renders and reads perfectly well with
 * the name in it. Competitors sell on the same platform, so a prospect who
 * reads the name here can price the platform directly and cut Promise out.
 *
 * Three sets of pages, three different rules:
 *
 *   MAIN PATH     the name must not appear at all, in text, in markup, in an
 *                 attribute value, or in a comment. Everything a visitor or
 *                 their browser's inspector can reach.
 *   GUIDES        a deliberate SEO cluster that keeps the name and keeps
 *                 ranking. They are not linked from the nav or the footer,
 *                 which this also checks - an accidental link would pull the
 *                 name onto the main path from every page on the site.
 *   LEGAL         privacy.html and security.html name it in their
 *                 sub-processor lists because disclosure law requires it.
 *                 Those two are allowed, and only there.
 *
 * tools/test/chatbot.cjs covers the same rule for the assistant's answers.
 * This covers the pages. delivery.html named the supplier three times in
 * visible prose - quote scope, a package name and an onboarding
 * requirement - for as long as it has existed, and nothing looked wrong.
 */
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', '..', 'dist');
const NAME = /gohighlevel|high\s*level|\bghl\b/i;

/* The SEO cluster, by slug. Anything not listed here is main path. */
const GUIDES = new Set([
  'gohighlevel-expert', 'gohighlevel-virtual-assistant', 'gohighlevel-pipelines',
  'gohighlevel-workflows', 'gohighlevel-for-real-estate', 'gohighlevel-ai-employee',
  'speed-to-lead', 'database-reactivation', 'gohighlevel-vs-follow-up-boss',
  'a2p-10dlc-gohighlevel', 'gohighlevel-uk', 'gohighlevel-cost',
  'gohighlevel-guides',
  'real-estate-lead-follow-up', 'best-crm-for-real-estate-teams',
  'zillow-lead-conversion', 'real-estate-referral-system',
  'past-client-retention-real-estate'
]);
/* Disclosure, required by law, deliberate, and to stay. */
const LEGAL = new Set(['privacy', 'security']);

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}`); };

const files = fs.readdirSync(DIST).filter(f => f.endsWith('.html'));
const main = files.filter(f => {
  const slug = f.replace(/\.html$/, '');
  return !GUIDES.has(slug) && !LEGAL.has(slug);
});

console.log(`\n${main.length} main-path page(s), ${files.length - main.length} exempt`);
for (const f of main) {
  const html = fs.readFileSync(path.join(DIST, f), 'utf8');
  const hits = html.match(new RegExp(NAME.source, 'gi')) || [];
  if (!hits.length) { pass++; continue; }
  fail++;
  console.log(`  FAIL  ${f}: names the supplier ${hits.length}x`);
  // show where, so the fix is obvious rather than a hunt
  const re = new RegExp('.{0,70}(' + NAME.source + ').{0,50}', 'gi');
  (html.match(re) || []).slice(0, 4).forEach(m =>
    console.log(`        …${m.replace(/\s+/g, ' ').trim()}…`));
}
if (!fail) console.log(`  PASS  none of them name the supplier`);

/* A link from the nav or footer would put the name one click from every
   page, which is the same leak by a different route. */
console.log('\nthe SEO cluster stays unlinked');
let linked = [];
for (const f of main) {
  const html = fs.readFileSync(path.join(DIST, f), 'utf8');
  const chrome = (html.match(/<header class="nav"[\s\S]*?<\/header>/i) || [''])[0]
               + (html.match(/<div class="mpanel"[\s\S]*?<\/div>\s*(?=<main|<section|$)/i) || [''])[0]
               + (html.match(/<footer[\s\S]*?<\/footer>/i) || [''])[0];
  for (const slug of GUIDES) {
    if (new RegExp(`href="[^"]*${slug}`, 'i').test(chrome)) linked.push(`${f} -> ${slug}`);
  }
}
ok(linked.length === 0, linked.length ? `linked from nav/footer: ${linked.slice(0,5).join(', ')}` : 'no nav or footer links into it');

/* The published JavaScript is as reachable as the HTML: "view source" is one
   menu item. Scanned separately because the answers here are different.

   chatbot.js is the one deliberate case. Its keyword list has to contain the
   supplier's name so the assistant RECOGNISES "do you build on <supplier>?"
   and answers it honestly - the rule is that the bot never names the platform
   unprompted and never denies it either, and it cannot do the second without
   matching the word. Moving that match server-side would remove the word from
   the page without changing what a visitor is told; that is a change to how
   the bot works, so it is Promise's call and not a silent edit.

   Everything else must stay clean. */
console.log('\npublished scripts');
const DELIBERATE = { 'chatbot.js': 3 };   // one keyword list: the 3 spellings a visitor might type
const scripts = fs.readdirSync(DIST).filter(f => /\.js$/.test(f));
let jsBad = 0;
for (const f of scripts) {
  const src = fs.readFileSync(path.join(DIST, f), 'utf8');
  // Word-bounded, so .tt-card-highlight and friends are not false alarms.
  const hits = src.match(/gohighlevel|high ?level|\bghl\b/gi) || [];
  const allowed = DELIBERATE[f] || 0;
  if (hits.length <= allowed) continue;
  jsBad++;
  console.log(`  FAIL  ${f}: ${hits.length} mention(s), ${allowed} allowed`);
  (src.match(/.{0,60}(gohighlevel|high ?level|\bghl\b).{0,40}/gi) || []).slice(0, 3)
    .forEach(m => console.log(`        …${m.replace(/\s+/g, ' ').trim()}…`));
}
ok(jsBad === 0, jsBad ? `${jsBad} script(s) leak the name` : `${scripts.length} script(s) clean (chatbot.js keyword match allowed)`);

/* The translation dictionaries are published JSON that anyone can fetch, and
   they are generated, so nobody reads them. They carried the supplier's name
   before this check existed: privacy.html and security.html name it on
   purpose for the sub-processor disclosure, the extractor swept every
   main-path page, and the name would have been copied into ten public files
   - the exact leak the rest of the site is built to prevent, through a door
   nobody was watching. extract.py now leaves the legal pages in English,
   which is right on its own terms as well: a machine-translated privacy
   notice or refund policy is a liability, and the English version is meant
   to be the authoritative one. This makes sure it stays that way. */
console.log('\ntranslation dictionaries');
const I18N = path.join(DIST, 'i18n');
let dicts = [], dictBad = 0;
try { dicts = fs.readdirSync(I18N).filter(f => f.endsWith('.json')); } catch (e) {}
for (const f of dicts) {
  const raw = fs.readFileSync(path.join(I18N, f), 'utf8');
  const hits = raw.match(/gohighlevel|high ?level/gi) || [];
  if (!hits.length) continue;
  dictBad++;
  console.log(`  FAIL  i18n/${f}: ${hits.length} mention(s)`);
}
ok(dictBad === 0, dicts.length
  ? `${dicts.length} dictionar(ies) clean`
  : 'no dictionaries published yet (nothing to leak)');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
