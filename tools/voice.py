"""The one voice every Vix Assist film speaks with.

Both films used to render their own voiceover with their own settings, and it
showed. Measured, the tour ran at 210 words a minute and the whiteboard film
at 182, and neither held a steady rate: line to line the tour swung between
189 and 238 wpm and the film between 151 and 220. That is what "rushing" and
"two different voices" sound like.

The fix is to stop setting a length-scale and start setting a RATE. Piper's
own pace varies with the text, so the same --length-scale gives a different
words-per-minute on every line; asking for a rate and solving for the scale
is what makes two lines - and two films - sound like one person.

    from tools.voice import say, RATE, MODEL_NAME

    say("Some words.", "out.wav")            # lands at RATE wpm
    say("Some words.", "out.wav", cap=5.6)   # ...unless that overruns 5.6s

Setup, once (the model is ~120MB and stays OUT of the repo):

    pip install piper-tts
    python3 -m piper.download_voices en_US-ryan-high

This is still the stand-in voice. Both pipelines prefer Promise's own
recordings wherever he drops them in, and neither will overwrite one.
"""
import contextlib
import os
import subprocess
import wave

# The voice itself. Changing this changes every film, which is the point.
MODEL_NAME = "en_US-ryan-high"

# Words a minute. 145-155 is unhurried explainer narration; news reading sits
# near 160; past about 190 a listener stops hearing the sentences and starts
# hearing the speed. Both films are rendered to this number.
RATE = 150.0

# The pause Piper leaves at a full stop. Without it the sentences run into one
# another, which reads as rushing even at a sane words-per-minute.
SENTENCE_SILENCE = 0.30

# How far the solver may stray from RATE to fit a line into a fixed scene.
# Past 1.18x it sounds rushed again; a line that cannot fit inside that is a
# line to shorten, not to speed up, and say() says so.
MIN_SCALE = 1.0 / 1.18


def _render(model, text, path, scale):
    subprocess.run(
        ["python3", "-m", "piper", "-m", model, "-f", path,
         "--length-scale", "%.4f" % scale,
         "--sentence-silence", "%.2f" % SENTENCE_SILENCE],
        input=text.encode("utf-8"), check=True,
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    return duration(path)


def duration(path):
    with contextlib.closing(wave.open(path)) as w:
        return w.getnframes() / float(w.getframerate())


def words(text):
    return len(text.split())


def say(text, path, model=None, cap=None, rate=RATE):
    """Speak `text` into `path` at `rate` words a minute.

    `cap` is a hard ceiling in seconds, for a film whose scenes are fixed. The
    line is tightened to fit, never past MIN_SCALE; if it still overruns, the
    result says so rather than speeding up further, because the answer there is
    a shorter line.

    Returns {dur, wpm, scale, fits}.
    """
    model = model or os.environ.get("VIX_VOICE_MODEL")
    if not model:
        raise SystemExit(
            "No voice model. Pass one, or set VIX_VOICE_MODEL to the path of "
            + MODEL_NAME + ".onnx (python3 -m piper.download_voices " + MODEL_NAME + ")")

    # Solve for the scale that lands this text on the target rate, by measuring
    # rather than by arithmetic. One pass is not enough: --sentence-silence
    # adds a fixed amount that length-scale does not stretch, and the leading
    # and trailing silence in the wav do not stretch either, so a single
    # division overshoots - which is how a ten-word line in a five-second
    # scene still came out at 174 wpm. Three passes land inside a word a
    # minute on every line in both films.
    n = words(text)
    want = n / rate * 60.0
    scale = 1.0
    dur = _render(model, text, path, scale)
    for _ in range(3):
        target = want if cap is None else min(want, cap)
        if dur <= 0 or abs(dur - target) < 0.02:
            break
        scale = max(MIN_SCALE, scale * target / dur)
        dur = _render(model, text, path, scale)
    return {
        "dur": dur,
        "wpm": n / dur * 60.0 if dur else 0.0,
        "scale": scale,
        "fits": cap is None or dur <= cap + 0.01,
    }
