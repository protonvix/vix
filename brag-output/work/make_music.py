"""Original score for the Vix Assist brag film.

Written here, note by note: a sustained pad, a muted kick and a soft wooden
tick on each cut. Nothing sampled, nothing licensed. 100 BPM in A minor, so
0.6s a beat and 2.4s a bar, which puts every cut in the storyboard on beat 1
of a bar.
"""
import numpy as np
import wave

SR = 44100
BPM = 100.0
BEAT = 60.0 / BPM          # 0.6s
BAR = BEAT * 4             # 2.4s
DUR = 21.0
n = int(SR * DUR)
t = np.arange(n) / SR
mix = np.zeros(n)

# --- the pad: one chord a bar, A minor round the houses ---
CHORDS = [
    (220.00, 261.63, 329.63),   # Am
    (174.61, 220.00, 261.63),   # F
    (130.81, 164.81, 196.00),   # C
    (196.00, 246.94, 293.66),   # G
]

def envelope(length, attack, release):
    e = np.ones(length)
    a = min(int(SR * attack), length // 2)
    r = min(int(SR * release), length // 2)
    if a:
        e[:a] = np.linspace(0, 1, a) ** 1.6
    if r:
        e[-r:] = np.linspace(1, 0, r) ** 1.4
    return e

bar = 0
while bar * BAR < DUR:
    start = int(bar * BAR * SR)
    end = min(int((bar + 1) * BAR * SR), n)
    if end <= start:
        break
    seg = np.arange(end - start) / SR
    env = envelope(end - start, 0.35, 0.65)
    voice = np.zeros(end - start)
    for f in CHORDS[bar % len(CHORDS)]:
        # two voices a few cents apart so the pad breathes instead of buzzing
        voice += np.sin(2 * np.pi * f * seg)
        voice += 0.75 * np.sin(2 * np.pi * f * 1.004 * seg)
        voice += 0.30 * np.sin(2 * np.pi * f * 2 * seg)   # a quiet octave for air
    mix[start:end] += 0.055 * voice * env
    bar += 1

# --- kick on beats 1 and 3, felt rather than heard ---
k = 0.0
while k < DUR - 0.2:
    i = int(k * SR)
    ln = int(SR * 0.17)
    seg = np.arange(ln) / SR
    sweep = 82 * np.exp(-seg * 26) + 44          # pitch falls away fast
    body = np.sin(2 * np.pi * sweep * seg) * np.exp(-seg * 15)
    mix[i:i + ln] += 0.17 * body
    k += BEAT * 2

# --- a soft wooden tick on each of the seven cuts ---
rng = np.random.default_rng(7)                    # seeded, so every build is identical
for cut in [0.0, 2.4, 4.8, 7.8, 12.0, 15.0, 18.0]:
    i = int(cut * SR)
    ln = int(SR * 0.06)
    seg = np.arange(ln) / SR
    tick = (np.sin(2 * np.pi * 1180 * seg) * 0.6 + rng.normal(0, 0.25, ln)) * np.exp(-seg * 95)
    end = min(i + ln, n)
    mix[i:end] += 0.045 * tick[: end - i]

# --- mix: ease in, fade the last bar out, leave headroom ---
mix[: int(SR * 0.4)] *= np.linspace(0, 1, int(SR * 0.4))
fade = int(SR * 2.2)
mix[-fade:] *= np.linspace(1, 0, fade) ** 1.5
mix = np.tanh(mix * 1.15) * 0.82                  # gentle glue, no clipping
peak = float(np.max(np.abs(mix)))
mix = mix / peak * 0.72 if peak else mix

stereo = np.stack([mix, mix], axis=1)
pcm = (stereo * 32767).astype(np.int16)
with wave.open("score.wav", "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())

print(f"score.wav written: {DUR:.0f}s, {BPM:.0f} BPM, peak {peak:.3f}")
