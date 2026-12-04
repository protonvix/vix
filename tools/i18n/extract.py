#!/usr/bin/env python3
"""Pull every visible string out of the built site.

Run:  python3 tools/i18n/extract.py            report only
      python3 tools/i18n/extract.py --write    write i18n/strings.json

Why the BUILT html and not the Python source: the source is full of f-strings,
loops and shared components, so the same sentence is written once and rendered
on nine pages. The rendered page is the only place the real set of visible
strings exists, and it is also exactly what the visitor's browser will hand to
the translator at runtime - so what we extract here and what gets swapped
there cannot drift apart.

What counts as translatable:
  * text nodes, outside script/style/code/pre
  * placeholder, aria-label, title, alt, and the content of meta description
Not translatable: anything inside the SEO guide cluster (those pages rank in
English and are not on the main path), numbers, prices, URLs, and single
characters.
"""
import json, os, re, sys, html
from collections import OrderedDict

DIST = os.path.join(os.path.dirname(__file__), '..', '..', 'dist')
OUT  = os.path.join(os.path.dirname(__file__), '..', '..', 'i18n')

# Legal and contractual pages are NOT translated, for three reasons that all
# point the same way:
#   1. A machine translation of a refund policy, a privacy notice or delivery
#      terms is a liability. The convention everywhere is that the English
#      version is the authoritative one, and the way to mean that is to only
#      have an English one.
#   2. privacy.html and security.html are the two pages that name the supplier
#      on purpose, because disclosure law requires the sub-processor list.
#      Translating them would copy that name into ten PUBLIC json files -
#      which is the exact leak the rest of the site is built to avoid, through
#      a door nobody was watching.
#   3. They are a third of the word count and almost none of the persuasion.
LEGAL = {'privacy', 'security', 'refund', 'delivery', 'payment'}

GUIDES = {
 'gohighlevel-expert','gohighlevel-virtual-assistant','gohighlevel-pipelines',
 'gohighlevel-workflows','gohighlevel-for-real-estate','gohighlevel-ai-employee',
 'speed-to-lead','database-reactivation','gohighlevel-vs-follow-up-boss',
 'a2p-10dlc-gohighlevel','gohighlevel-uk','gohighlevel-cost','gohighlevel-guides',
 'real-estate-lead-follow-up','best-crm-for-real-estate-teams','zillow-lead-conversion',
 'real-estate-referral-system','past-client-retention-real-estate',
}

SKIP_TAGS = re.compile(r'<(script|style|code|pre|svg)\b.*?</\1>', re.S | re.I)
TAG       = re.compile(r'<[^>]+>')
ATTRS     = re.compile(r'(?:placeholder|aria-label|title|alt)="([^"]+)"', re.I)

# A string worth translating has a letter in it and is more than a symbol.
def worth(t):
    t = t.strip()
    if len(t) < 2 or len(t) > 600: return False
    if not re.search(r'[A-Za-z]{2}', t): return False
    if re.fullmatch(r'[\W\d\s]+', t): return False
    if re.fullmatch(r'(USD|GBP|EUR|CAD|AUD|NGN)?\s*[\d.,$£€]+\s*(\+|/mo|per month)?', t, re.I): return False
    if t.startswith(('http://', 'https://', '/', '#', 'mailto:', 'tel:')): return False
    if re.fullmatch(r'[a-z0-9_-]+\.(js|css|png|jpg|svg|webp|mp4|json|xml)', t, re.I): return False
    return True

def strings_in(path):
    raw = open(path, encoding='utf-8').read()
    found = []
    for m in ATTRS.finditer(raw):
        found.append(html.unescape(m.group(1)))
    body = SKIP_TAGS.sub(' ', raw)
    m = re.search(r'<body\b.*?>(.*)</body>', body, re.S | re.I)
    body = m.group(1) if m else body
    for chunk in TAG.split(body):
        for line in chunk.split('\n'):
            t = html.unescape(line).strip()
            if t: found.append(t)
    return [t for t in found if worth(t)]

def main():
    pages = sorted(f for f in os.listdir(DIST) if f.endswith('.html'))
    main_path = [f for f in pages if f[:-5] not in GUIDES and f[:-5] not in LEGAL]
    seen = OrderedDict()
    per_page = {}
    for f in main_path:
        got = strings_in(os.path.join(DIST, f))
        per_page[f] = len(got)
        for t in got:
            seen.setdefault(t, 0)
            seen[t] += 1

    print(f'{len(main_path)} page(s) translated, {len(GUIDES)} guide(s) and {len(LEGAL)} legal page(s) left in English\n')
    for f, n in sorted(per_page.items(), key=lambda kv: -kv[1])[:12]:
        print(f'  {n:5d}  {f}')
    words = sum(len(t.split()) for t in seen)
    print(f'\n{len(seen)} unique string(s), {words} words')
    shared = sum(1 for v in seen.values() if v > 1)
    print(f'{shared} of them appear on more than one page (nav, footer, chrome)')

    if '--write' in sys.argv:
        os.makedirs(OUT, exist_ok=True)
        p = os.path.join(OUT, 'strings.json')
        json.dump(list(seen.keys()), open(p, 'w', encoding='utf-8'),
                  ensure_ascii=False, indent=1)
        print(f'\nwrote {p}')

main()
