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

How long is measured against the LANGUAGE, not against English. A fixed
factor is an alphabetic assumption: Chinese and Japanese say the same
sentence in a third of the characters, so every long paragraph in those
dictionaries tripped the test at once - 38 of them in Chinese, which is
not a report, it is noise, and a real shift hiding in it would never be
seen. So the typical ratio for the dictionary is measured first, from the
dictionary itself, and a pair is only flagged when it is far off ITS OWN
language. A shift still lights up, because a 4-character source against a
150-character translation is an outlier in any script.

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
    pairs = [(i, en, d[en]) for i, en in enumerate(strings) if en in d]

    # How long a translation runs in THIS language, taken from this
    # dictionary: the median of every pair long enough to mean anything.
    # German runs above 1, Chinese well below, and neither is a fault.
    ratios = sorted(len(tr) / len(en) for _, en, tr in pairs if len(en) >= 12)
    typical = ratios[len(ratios) // 2] if ratios else 1.0

    shift, same = [], []
    for i, en, tr in pairs:
        a, b = len(en) * typical, len(tr)
        # Within a factor of three of what this language usually does,
        # plus 12 characters of slack for short strings. Past that the
        # pair is almost always a shift, not a long word.
        if len(en) >= 4 and (b > a * 3 + 12 or a > b * 3 + 12):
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

    print('%s: %d/%d translated, %d length mismatch(es) (typical %.2fx), '
          '%d untranslated'
          % (lang, len(d), len(strings), len(shift), typical, len(same)))
    return len(shift)


def main():
    strings = json.load(open(os.path.join(I18N, 'strings.json'), encoding='utf-8'))
    langs = sys.argv[1:] or sorted(
        f[:-5] for f in os.listdir(I18N)
        if f.endswith('.json') and f != 'strings.json')
    bad = sum(check(l, strings) for l in langs)
    sys.exit(1 if bad else 0)


main()
