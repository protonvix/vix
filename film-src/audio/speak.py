"""Render the whiteboard film's voiceover, one wav per scene.

The voice, the pace and the pause at a full stop all come from tools/voice.py,
which is shared with the website tour so the two films sound like one person.
Nothing about the voice is set here.

Unlike the tour, this film's scenes are a fixed length, so each line is capped
at its scene. A line that cannot hold the shared rate inside its scene is
reported as OVER PACE: the answer is a shorter line, not a faster one, because
speeding it up is exactly what made the two films sound different.

Setup, once:

    pip install piper-tts
    python3 -m piper.download_voices en_US-ryan-high      # ~120MB, keep it
                                                          # OUT of the repo
Then:

    python3 film-src/audio/speak.py /path/to/en_US-ryan-high.onnx /path/to/out-dir
    cp /path/to/out-dir/s?.wav film-src/vo/
    python3 film-src/audio/merge_vo.py

Promise's own recordings replace these: drop s1..s6 into film-src/vo/ in any
common audio format and merge_vo.py uses those instead.
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))          # the repo root
sys.path.insert(0, ROOT)
from tools.voice import say, words, RATE  # noqa: E402

MODEL = sys.argv[1]
OUT = sys.argv[2]
LINES = json.load(open(os.path.join(os.path.dirname(HERE), "vo", "lines.json")))

# merge_vo.py lays each clip at its scene start and leaves this much air at the
# end, so this is the real ceiling a line has to sit inside.
HEADROOM = 0.15

os.makedirs(OUT, exist_ok=True)

# The s?.txt files are what Promise reads from when he records these himself.
# They are rewritten from lines.json on every run, because they had drifted:
# they still held the longer wording from before the lines were shortened to
# hold the shared pace, so recording from them would have produced clips that
# merge_vo.py then had to speed up - the exact thing the shortening avoided.
VO_DIR = os.path.join(os.path.dirname(HERE), "vo")
for key, _s, _l, text in LINES:
    with open(os.path.join(VO_DIR, key + ".txt"), "w", encoding="utf-8") as f:
        f.write(text + "\n")

print("%-4s %7s %8s %8s  %s" % ("line", "scene", "length", "pace", ""))
over = []
for key, start, length, text in LINES:
    cap = length - HEADROOM
    r = say(text, os.path.join(OUT, key + ".wav"), model=MODEL, cap=cap)
    flag = ""
    if not r["fits"]:
        flag = "** OVERRUNS %.2fs **" % cap
    elif r["wpm"] > RATE * 1.08:
        flag = "** OVER PACE - shorten this line **"
        over.append(key)
    print("%-4s %6.1fs %7.2fs %6.0f wpm  %s" % (key, length, r["dur"], r["wpm"], flag))

if over:
    print("\n%s run faster than the shared %.0f wpm to fit their scenes."
          % (", ".join(over), RATE))
    print("Shorten those lines in film-src/vo/lines.json rather than letting")
    print("them speed up, or the film stops matching the tour's voice.")
