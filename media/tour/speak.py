"""Render the website tour voiceover, one wav per line.

The voice, the pace and the pause at a full stop all come from tools/voice.py,
which is shared with the whiteboard film so the two sound like one person.
Nothing about the voice is set here.

Nothing in the tour has to fit a fixed scene - record.cjs films to the voice,
not the other way round - so no line is capped. Every line lands on the target
rate exactly.

Setup, once (the model is ~120MB and stays OUT of the repo):

    pip install piper-tts
    python3 -m piper.download_voices en_US-ryan-high

Then:

    python3 media/tour/speak.py /path/to/en_US-ryan-high.onnx

Promise's own recordings take precedence: a <id>.own.wav in media/tour/vo/ is
used as it is and never overwritten.
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))   # the repo root
from tools.voice import say, duration, words, RATE  # noqa: E402

MODEL = sys.argv[1]
OUT = os.path.join(HERE, "vo")
SCRIPT = os.path.join(os.path.dirname(HERE), "vix-assist-tour-script.json")

os.makedirs(OUT, exist_ok=True)
lines = json.load(open(SCRIPT, encoding="utf-8"))
timings = []
start = 0.0

print("%-10s %8s %8s  %s" % ("line", "length", "pace", ""))
for item in lines:
    wav = os.path.join(OUT, item["id"] + ".wav")
    own = os.path.join(OUT, item["id"] + ".own.wav")
    if os.path.exists(own):
        # Promise recorded this one himself; never overwrite it.
        wav = own
        dur = duration(wav)
        wpm = words(item["text"]) / dur * 60.0
    else:
        r = say(item["text"], wav, model=MODEL)
        dur, wpm = r["dur"], r["wpm"]
    print("%-10s %7.2fs %6.0f wpm  %s" % (item["id"], dur, wpm,
                                          "(own)" if wav.endswith(".own.wav") else ""))
    timings.append({"id": item["id"], "at": item.get("at", "top"),
                    "text": item["text"], "start": round(start, 3),
                    "dur": round(dur, 3), "own": wav.endswith(".own.wav")})
    # A beat between lines so it does not run together.
    start += dur + 0.65

json.dump(timings, open(os.path.join(OUT, "timings.json"), "w", encoding="utf-8"), indent=1)
total = start - 0.65
spoken = sum(t["dur"] for t in timings)
allw = sum(words(t["text"]) for t in timings)
print("\ntotal %.1fs  (%dm %ds)   overall %.0f wpm  (target %.0f)"
      % (total, total // 60, total % 60, allw / spoken * 60.0, RATE))
