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

Promise's own recordings take precedence: an <id>.own.<ext> in media/tour/vo/
is used as it is and never overwritten. Any format a phone produces works -
.m4a from a voice memo, .mp3, .wav, .ogg, .aac - because requiring a .wav
meant converting eleven files by hand before the pipeline would look at them,
which is the kind of small obstacle that stops a thing getting done at all.
Anything that is not already a wav is converted once into <id>.own.wav and
the original is left alone.
"""
import json, os, subprocess, sys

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

# Audio first, then the video containers. Promise records by talking to a
# camera, so what lands here is usually a .mp4 or a .mov off a phone, not an
# audio file at all. ffmpeg lifts the audio track out of a video exactly the
# same way it converts an .m4a, so the only thing that was ever missing was
# the extension being on this list - a recording that existed and was simply
# not looked for is the worst way to lose one.
OWN_EXTS = (".wav", ".m4a", ".mp3", ".ogg", ".aac", ".opus", ".flac", ".webm",
            ".mp4", ".mov", ".m4v", ".3gp", ".mkv", ".avi")


def own_recording(line_id):
    """The path to Promise's own take for this line, as a wav, or None.

    A phone writes .m4a and the rest of the pipeline wants a wav, so anything
    that is not one is converted here, once, into <id>.own.wav. The original
    is never touched or deleted: it is the master, and a conversion that goes
    wrong should cost a re-run, not a recording."""
    wav = os.path.join(OUT, line_id + ".own.wav")
    for ext in OWN_EXTS:
        src = os.path.join(OUT, line_id + ".own" + ext)
        if not os.path.exists(src):
            continue
        if ext == ".wav":
            return src
        if os.path.exists(wav) and os.path.getmtime(wav) >= os.path.getmtime(src):
            return wav                      # already converted, and still current
        # -vn drops the picture explicitly. ffmpeg already ignores a video
        # stream when the target is a .wav, so this is not fixing a failure -
        # it is saying out loud that a video input is expected here, and it
        # stops the encoder doing any work on frames nobody wants.
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-vn",
                        "-ac", "1", "-ar", "22050", wav], check=True)
        print("  converted %s -> %s" % (os.path.basename(src), os.path.basename(wav)))
        return wav
    return None


print("%-10s %8s %8s  %s" % ("line", "length", "pace", ""))
for item in lines:
    wav = os.path.join(OUT, item["id"] + ".wav")
    own = own_recording(item["id"])
    if own:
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
