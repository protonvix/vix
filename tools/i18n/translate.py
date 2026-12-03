#!/usr/bin/env python3
"""Fill the translation dictionaries.

  python3 tools/i18n/translate.py --estimate            what it would cost
  python3 tools/i18n/translate.py --lang es             one language
  python3 tools/i18n/translate.py --all                 every language

THIS SPENDS MONEY. It calls the Claude API, so it does not run without
somebody deciding to run it. --estimate calls nothing and prints the token
count and the price first.

It only ever translates strings that are MISSING from the dictionary, so a
second run after a copy change costs a few cents rather than a full re-run,
and a translation that has been corrected by hand is never overwritten.

Needs ANTHROPIC_API_KEY in the environment.
"""
import json, os, re, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
STRINGS = os.path.join(ROOT, 'i18n', 'strings.json')
OUTDIR  = os.path.join(ROOT, 'i18n')

# Sonnet, not Opus, and deliberately: this is bulk translation of short
# marketing strings, which is squarely within Sonnet's range, and the whole
# job is ten languages wide. Pass --model to override.
MODEL = "claude-sonnet-5-5"
BATCH = 40          # strings per request; small enough that one bad batch is cheap

LANGS = {
 'es': 'Spanish (Latin American, neutral)', 'fr': 'French',
 'pt': 'Portuguese (Brazilian)',            'de': 'German',
 'it': 'Italian',                           'nl': 'Dutch',
 'ar': 'Arabic (Modern Standard)',          'hi': 'Hindi',
 'zh': 'Chinese (Simplified)',              'ja': 'Japanese',
}

# What the translator must and must not do. The brand name and the metric
# names are the two things most likely to be mangled, and both would make the
# site read as amateur in the target language - which is the opposite of why
# we are translating it.
SYSTEM = """You translate marketing copy for a performance marketing agency.

Rules:
- Translate into {target}. Natural, professional, how a native marketer writes.
- "Vix Assist" and "Promise Felix" are names. Never translate them.
- Industry terms keep their accepted form in the target language. Where the
  English acronym is what practitioners actually say (CAC, ROAS, LTV, CRO,
  SEO, CRM, SMS, DM), keep the acronym.
- Keep the register: confident, concrete, no hype, no exclamation marks.
- Preserve any leading or trailing punctuation and capitalisation style.
- Never add, explain or pad. A three-word string stays about three words.
- Prices, numbers and URLs pass through unchanged.

You are given a JSON array of strings. Return ONLY a JSON array of the same
length, in the same order, with each string translated. No commentary."""

def load(p, default):
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception:
        return default

def estimate(strings):
    # ~1.3 tokens per word for English, and translations run a little longer.
    words = sum(len(s.split()) for s in strings)
    tin  = int(words * 1.4) + len(strings) * 6 + 400 * (len(strings) // BATCH + 1)
    tout = int(words * 1.9) + len(strings) * 6
    return tin, tout

def price(tin, tout, model):
    # Published per-million rates; update if they move. Printed, not trusted.
    rates = {'claude-sonnet-5-5': (3.0, 15.0), 'claude-opus-5-5': (15.0, 75.0)}
    r = rates.get(model)
    if not r: return None
    return tin / 1e6 * r[0] + tout / 1e6 * r[1]

def translate(client, strings, target, model):
    out = []
    for i in range(0, len(strings), BATCH):
        chunk = strings[i:i + BATCH]
        for attempt in range(3):
            try:
                msg = client.messages.create(
                    model=model, max_tokens=8000,
                    system=SYSTEM.format(target=target),
                    messages=[{"role": "user",
                               "content": json.dumps(chunk, ensure_ascii=False)}])
                text = "".join(b.text for b in msg.content if b.type == "text").strip()
                text = re.sub(r'^```(?:json)?|```$', '', text, flags=re.M).strip()
                got = json.loads(text)
                if not isinstance(got, list) or len(got) != len(chunk):
                    raise ValueError(f"expected {len(chunk)} strings, got "
                                     f"{len(got) if isinstance(got, list) else type(got).__name__}")
                out.extend(str(g) for g in got)
                break
            except Exception as e:
                if attempt == 2:
                    print(f"    batch {i // BATCH + 1} failed after 3 tries: {e}")
                    out.extend(chunk)          # fall back to English for these
                else:
                    time.sleep(2 * (attempt + 1))
        print(f"    {min(i + BATCH, len(strings))}/{len(strings)}", flush=True)
    return out

def main():
    args = sys.argv[1:]
    model = MODEL
    if '--model' in args: model = args[args.index('--model') + 1]
    strings = load(STRINGS, None)
    if strings is None:
        sys.exit("No i18n/strings.json. Run: python3 tools/i18n/extract.py --write")

    targets = list(LANGS) if '--all' in args else (
        [args[args.index('--lang') + 1]] if '--lang' in args else [])

    if '--estimate' in args or not targets:
        print(f"{len(strings)} strings, {sum(len(s.split()) for s in strings)} words\n")
        total = 0.0
        for code, name in LANGS.items():
            have = load(os.path.join(OUTDIR, f'{code}.json'), {})
            missing = [s for s in strings if s not in have]
            tin, tout = estimate(missing)
            p = price(tin, tout, model)
            total += p or 0
            print(f"  {code}  {len(have):5d} done  {len(missing):5d} missing"
                  f"   ~{tin//1000}k in / {tout//1000}k out"
                  + (f"   ~${p:.2f}" if p is not None else ""))
        print(f"\n  model {model}")
        print(f"  all languages, missing strings only: ~${total:.2f}")
        if not targets:
            print("\nNothing run. Use --lang <code> or --all to actually translate.")
        return

    try:
        from anthropic import Anthropic
    except ImportError:
        sys.exit("pip install anthropic")
    if not os.environ.get("ANTHROPIC_API_KEY"):
        sys.exit("ANTHROPIC_API_KEY is not set.")
    client = Anthropic()

    for code in targets:
        if code not in LANGS: sys.exit(f"unknown language {code}")
        path = os.path.join(OUTDIR, f'{code}.json')
        have = load(path, {})
        missing = [s for s in strings if s not in have]
        print(f"\n{code} ({LANGS[code]}): {len(missing)} missing")
        if not missing:
            continue
        got = translate(client, missing, LANGS[code], model)
        for en, tr in zip(missing, got):
            if tr and tr != en: have[en] = tr
        os.makedirs(OUTDIR, exist_ok=True)
        json.dump(have, open(path, 'w', encoding='utf-8'),
                  ensure_ascii=False, indent=1, sort_keys=True)
        print(f"  wrote {path}: {len(have)} strings")

main()
