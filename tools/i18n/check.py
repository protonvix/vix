#!/usr/bin/env python3
"""Flag translations that look misaligned with their English source.

The merge tool keys on an index, so a line I forget shifts every line after
it. The dictionary is then perfectly valid JSON, every entry is real
Spanish, the coverage test passes, and the page reads as nonsense. That
happened: a dropped "too." moved eighteen strings by one, and the only
reason it was caught was reading the two columns side by side.

A translation is not the same length as its source, but it is the same
ORDER of length. "too." does not become a 150-character sentence. Compare
the two and a one-line shift lights up, because a shifted pair is a short
string against a long one.

  python3 tools/i18n/check.py          # every dictionary
  python3 tools/i18n/check.py es
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
I18N = os.path.join(ROOT, 'i18n')

# Strings that are meant to come through unchanged: addresses, numbers,
# brand names on their own, platform names. Identical is correct for these,
# so they are not reported as untranslated.
SAME_OK = re.compile(
    r'^(?:[\w.+-]+@[\w.-]+|[^A-Za-z]*|Vix|Assist|Vix Assist|Promise Felix|'
    r'LinkedIn|TikTok|Instagram|Facebook|WhatsApp|Zoom|Google Meet|Blog|'
    r'Pipeline|Front Desk|Customer Bridge|Kestrel Motors|Ember & Salt|'
    r'Ember and Salt|app\.yourcrm\.com.*|WhatsApp \+44.*|\+234 or \+44|'
    r'support@vixassist\.com)$'
)


def check(lang, strings):
    path = os.path.join(I18N, lang + '.json')
    d = json.load(open(path, encoding='utf-8'))
    shift, same = [], []
    for i, en in enumerate(strings):
        tr = d.get(en)
        if tr is None:
            continue
        a, b = len(en), len(tr)
        # A real translation stays within a factor of roughly two either
        # way. Three is slack for German compounds and Spanish verbosity;
        # past that the pair is almost always a shift, not a long word.
        if a >= 4 and (b > a * 3 + 12 or a > b * 3 + 12):
            shift.append((i, en, tr))
        elif tr == en and not SAME_OK.match(en):
            same.append((i, en))

    for i, en, tr in shift:
        print('  SHIFT? %s[%d] %r' % (lang, i, en[:48]))
        print('           -> %r' % tr[:48])
    for i, en in same[:8]:
        print('  SAME   %s[%d] %r' % (lang, i, en[:48]))
    if len(same) > 8:
        print('  SAME   ... and %d more' % (len(same) - 8))

    print('%s: %d/%d translated, %d length mismatch(es), %d untranslated'
          % (lang, len(d), len(strings), len(shift), len(same)))
    return len(shift)


def main():
    strings = json.load(open(os.path.join(I18N, 'strings.json'), encoding='utf-8'))
    langs = sys.argv[1:] or sorted(
        f[:-5] for f in os.listdir(I18N)
        if f.endswith('.json') and f != 'strings.json')
    bad = sum(check(l, strings) for l in langs)
    sys.exit(1 if bad else 0)


main()
