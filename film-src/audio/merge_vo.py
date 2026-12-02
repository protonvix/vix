"""Merge a recorded voiceover into the Vix Assist whiteboard film.

Record seven short clips, one a scene, into film-src/vo/ as s1 ... s7
(.wav, .m4a, .mp3 and .ogg all work; a phone voice memo is fine). Then:

    python3 audio/merge_vo.py

It lays each clip at its scene's start, ducks the music bed underneath the
voice, and writes assets/audio/mix.wav. Re-render afterwards and the film
carries the voice.

Clips are never cut off: one that overruns its scene is gently sped up to
fit (never past 1.18x, which starts to sound rushed) and the script says so.
"""
import json, os, subprocess, sys, wave
import numpy as np

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
VO = os.path.join(ROOT, "vo")
BED = os.path.join(ROOT, "assets", "audio", "bed.wav")
OUT = os.path.join(ROOT, "assets", "audio", "mix.wav")
MAX_STRETCH = 1.18

SCENES = json.load(open(os.path.join(VO, "lines.json")))   # [key, start, length, text]


def read_any(path):
    """Decode any audio file to mono float at SR, via ffmpeg."""
    p = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR),
         "-f", "f32le", "-"],
        capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)


def find_clip(key):
    for ext in (".wav", ".m4a", ".mp3", ".ogg", ".flac", ".aac"):
        p = os.path.join(VO, key + ext)
        if os.path.exists(p):
            return p
    return None


def trim_silence(x, thresh=0.012):
    """Drop the dead air at each end, so a clip starts on its first word."""
    loud = np.abs(x) > thresh
    if not loud.any():
        return x
    i, j = np.argmax(loud), len(x) - np.argmax(loud[::-1])
    pad = int(SR * 0.04)
    return x[max(0, i - pad): min(len(x), j + pad)]


def fit(x, budget, key):
    """Speed a clip up just enough to sit inside its scene."""
    want = len(x) / SR
    if want <= budget:
        return x, want, 1.0
    rate = want / budget
    if rate > MAX_STRETCH:
        print(f"  ! {key}: {want:.2f}s of voice for a {budget:.2f}s scene. "
              f"Fitting it would need {rate:.2f}x, past the {MAX_STRETCH}x that still "
              f"sounds natural. Re-record this line shorter, or the scene gets longer.")
        rate = MAX_STRETCH
    # ffmpeg's atempo keeps the pitch where it is
    p = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
         "-filter:a", f"atempo={rate:.5f}", "-f", "f32le", "-"],
        input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    y = np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)
    return y, len(y) / SR, rate


def main():
    bed = read_any(BED)
    n = len(bed)
    voice = np.zeros(n)
    missing = []

    print(f"bed: {n / SR:.1f}s")
    for key, start, length, text in SCENES:
        path = find_clip(key)
        if not path:
            missing.append(key)
            continue
        x = trim_silence(read_any(path))
        x, dur, rate = fit(x, length - 0.15, key)
        i = int(start * SR)
        j = min(i + len(x), n)
        # short fades, so no click where a clip starts or stops
        f = int(SR * 0.02)
        if len(x) > 2 * f:
            x[:f] *= np.linspace(0, 1, f)
            x[-f:] *= np.linspace(1, 0, f)
        voice[i:j] += x[: j - i]
        note = f" (sped {rate:.2f}x)" if rate > 1.001 else ""
        print(f"  {key} @ {start:>4.1f}s  {dur:.2f}s / {length:.1f}s{note}  \"{text[:46]}...\"")

    if missing:
        print(f"\nno clip yet for: {', '.join(missing)}  "
              f"(put s1.wav ... s7.wav in {VO})")
    if not np.any(voice):
        print("\nNothing to merge: no voice clips found. Nothing written.")
        return 1

    # normalise the voice to a steady broadcast-ish level
    peak = np.max(np.abs(voice))
    if peak:
        voice *= 0.72 / peak

    # duck the bed wherever the voice is speaking
    env = np.abs(voice)
    win = int(SR * 0.15)
    env = np.convolve(env, np.ones(win) / win, mode="same")
    env /= (env.max() or 1)
    duck = 1.0 - 0.72 * np.clip(env * 3.0, 0, 1)      # down to about -11dB under speech
    mix = bed * duck + voice

    mix = np.tanh(mix * 1.05) * 0.92
    p = np.max(np.abs(mix))
    if p: mix *= 0.89 / p

    pcm = (np.stack([mix, mix], 1) * 32767).astype(np.int16)
    with wave.open(OUT, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f"\nwrote {OUT}  ({len(mix) / SR:.1f}s)")
    print("Now point the composition's <audio> at assets/audio/mix.wav and re-render.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
