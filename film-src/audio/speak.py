"""Render the seven voiceover lines with Piper, paced to their scenes.

This is the stand-in voice. It exists so the film is not silent while Promise
records his own, and it is meant to be replaced: drop s1..s7 recordings into
film-src/vo/ and merge_vo.py will use those instead.

Setup, once:

    pip install piper-tts
    python3 -m piper.download_voices en_US-ryan-high      # ~120MB, keep it
                                                          # OUT of the repo

Then:

    python3 audio/speak.py /path/to/en_US-ryan-high.onnx /path/to/out-dir
    cp /path/to/out-dir/s?.wav vo/
    python3 audio/merge_vo.py

Each line is rendered once at natural speed to see how long it wants to be,
then again at a pace that sits inside its scene: slowed when there is room,
because the script asks for unhurried, and tightened only when it overruns.
Never past 1.18x, which is where it starts to sound rushed. If a line cannot
fit at that limit, shorten the line rather than speeding it up further.
"""
import json, subprocess, sys, os, wave, contextlib

MODEL = sys.argv[1]
OUT   = sys.argv[2]
HERE  = os.path.dirname(os.path.abspath(__file__))
LINES = json.load(open(os.path.join(os.path.dirname(HERE), "vo", "lines.json")))
HEADROOM = 0.25          # leave a breath at the end of each scene
MIN_SCALE = 0.87         # never faster than this

def say(text, scale, path):
    subprocess.run(["piper", "-m", MODEL, "-f", path,
                    "--length-scale", "%.3f" % scale,
                    "--sentence-silence", "0.22"],
                   input=text.encode(), check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with contextlib.closing(wave.open(path)) as w:
        return w.getnframes() / w.getframerate()

os.makedirs(OUT, exist_ok=True)
print("%-4s %7s %8s %8s %7s  %s" % ("line", "scene", "natural", "final", "pace", "fit"))
for key, start, length, text in LINES:
    budget = length - HEADROOM
    probe = os.path.join(OUT, key + ".probe.wav")
    nat = say(text, 1.0, probe)
    scale = max(MIN_SCALE, min(1.18, budget / nat))
    final = say(text, scale, os.path.join(OUT, key + ".wav"))
    os.remove(probe)
    print("%-4s %6.1fs %7.2fs %7.2fs %6.2f  %s"
          % (key, length, nat, final, scale, "ok" if final <= length else "** OVERRUNS **"))
