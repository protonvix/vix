"""Render the website tour voiceover with Piper, one wav per line.

This is the stand-in voice, the same arrangement as the whiteboard film: it
exists so the tour is not silent, and it is meant to be replaced by Promise's
own recordings. Drop <id>.wav files into media/tour/vo/ and build.py uses
those instead of re-rendering.

Setup, once (the model is ~120MB and stays OUT of the repo):

    pip install piper-tts
    python3 -m piper.download_voices en_US-ryan-high

Then:

    python3 media/tour/speak.py /path/to/en_US-ryan-high.onnx

Each line is rendered at a steady, unhurried pace. Unlike the film, nothing
here has to fit a fixed scene: the screen recording is built to the voice
rather than the other way round, so the voice sets the length and the camera
waits for it.
"""
import json, os, subprocess, sys, wave, contextlib

MODEL = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "vo")
SCRIPT = os.path.join(os.path.dirname(HERE), "vix-assist-tour-script.json")

# Higher is slower. The tour is someone showing you round, not an advert.
LENGTH_SCALE = "1.04"

os.makedirs(OUT, exist_ok=True)
lines = json.load(open(SCRIPT, encoding="utf-8"))
timings = []
start = 0.0

for item in lines:
    wav = os.path.join(OUT, item["id"] + ".wav")
    own = os.path.join(OUT, item["id"] + ".own.wav")
    if os.path.exists(own):
        # Promise recorded this one himself; never overwrite it.
        wav = own
    else:
        subprocess.run(
            ["python3", "-m", "piper", "-m", MODEL, "-f", wav, "--length-scale", LENGTH_SCALE],
            input=item["text"].encode("utf-8"), check=True,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
    with contextlib.closing(wave.open(wav)) as w:
        dur = w.getnframes() / float(w.getframerate())
    timings.append({"id": item["id"], "at": item.get("at", "top"),
                    "text": item["text"], "start": round(start, 3),
                    "dur": round(dur, 3), "own": wav.endswith(".own.wav")})
    # A beat between lines so it does not run together.
    start += dur + 0.65

json.dump(timings, open(os.path.join(OUT, "timings.json"), "w", encoding="utf-8"), indent=1)
total = start - 0.65
for t in timings:
    print(f'{t["id"]:<10} {t["start"]:>7.2f}  {t["dur"]:>6.2f}s  {"(own)" if t["own"] else ""}')
print(f"\ntotal {total:.1f}s  ({int(total // 60)}m {int(total % 60)}s)")
