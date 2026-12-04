#!/usr/bin/env python3
"""Merge hand-written translations into i18n/<lang>.json.

Reads TAB-separated "index<TAB>translation" lines on stdin, where index is
the position in i18n/strings.json. Keying on the index rather than on the
English text means the translation is written once, not alongside a copy of
the source - and a typo in a repeated English key cannot silently drop a
string on the floor. The index is checked against the source list, so a
misaligned or duplicated line is an error here instead of a wrong word on
the page.

Never overwrites an existing translation: a line for a string that is
already in the dictionary is reported and skipped, so a hand-corrected
string survives every later run. Same rule as translate.py.

  python3 tools/i18n/merge.py es < batch.tsv
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'i18n', 'strings.json')


def main():
    if len(sys.argv) < 2:
        sys.exit('usage: merge.py <lang-code> < lines.tsv')
    lang = sys.argv[1]
    strings = json.load(open(SRC, encoding='utf-8'))
    out = os.path.join(ROOT, 'i18n', lang + '.json')
    have = {}
    if os.path.exists(out):
        have = json.load(open(out, encoding='utf-8'))

    added = kept = 0
    bad = []
    seen = set()
    for n, raw in enumerate(sys.stdin, 1):
        line = raw.rstrip('\n')
        if not line.strip():
            continue
        if '\t' not in line:
            bad.append('line %d: no tab' % n)
            continue
        idx, text = line.split('\t', 1)
        try:
            i = int(idx)
        except ValueError:
            bad.append('line %d: index %r is not a number' % (n, idx))
            continue
        if not 0 <= i < len(strings):
            bad.append('line %d: index %d out of range (0-%d)'
                       % (n, i, len(strings) - 1))
            continue
        if i in seen:
            bad.append('line %d: index %d given twice' % (n, i))
            continue
        seen.add(i)
        text = text.strip()
        if not text:
            bad.append('line %d: index %d has no translation' % (n, i))
            continue
        key = strings[i]
        if key in have:
            kept += 1
            continue
        have[key] = text
        added += 1

    for m in bad:
        print('  ERROR ' + m, file=sys.stderr)

    with open(out, 'w', encoding='utf-8') as f:
        json.dump(have, f, ensure_ascii=False, indent=1, sort_keys=False)
        f.write('\n')

    total = len(set(strings))
    print('%s: +%d new, %d already there, %d/%d of the source (%.0f%%)'
          % (lang, added, kept, len(have), total, 100.0 * len(have) / total))
    missing = [i for i, s in enumerate(strings) if s not in have]
    if missing:
        print('   %d still missing, first at index %d' % (len(missing), missing[0]))
    if bad:
        sys.exit(1)


main()
