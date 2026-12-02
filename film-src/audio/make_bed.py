"""Original music bed for the Vix Assist whiteboard film.

Written here, note by note: nothing sampled, nothing licensed, so there is
no rights question wherever this gets posted.

60 BPM in A minor, so one beat a second and a four second bar. Every scene
cut in the film (0, 6, 11, 17, 23, 29, 34) lands on a beat. Mixed deliberately
low, with the mid range kept clear, so a voice sits on top of it rather than
fighting it.
"""
import numpy as np, wave

SR, BPM, DUR = 44100, 60.0, 40.0
BEAT = 60.0 / BPM          # 1.0s
BAR = BEAT * 4             # 4.0s
CUTS = [0.0, 6.0, 11.0, 17.0, 23.0, 29.0, 34.0]

n = int(SR * DUR)
mix = np.zeros(n)

# Am - F - C - G, one chord a bar, the whole way round twice and a half
CHORDS = [(220.00, 261.63, 329.63),   # Am
          (174.61, 220.00, 261.63),   # F
          (130.81, 164.81, 196.00),   # C
          (196.00, 246.94, 293.66)]   # G

def env(length, attack, release):
    e = np.ones(length)
    a = min(int(SR * attack), length // 2)
    r = min(int(SR * release), length // 2)
    if a: e[:a] = np.linspace(0, 1, a) ** 1.6
    if r: e[-r:] = np.linspace(1, 0, r) ** 1.4
    return e

# --- the pad ---
bar = 0
while bar * BAR < DUR:
    i, j = int(bar * BAR * SR), min(int((bar + 1) * BAR * SR), n)
    if j <= i: break
    t = np.arange(j - i) / SR
    voice = np.zeros(j - i)
    for f in CHORDS[bar % 4]:
        voice += np.sin(2 * np.pi * f * t)
        voice += 0.70 * np.sin(2 * np.pi * f * 1.004 * t)   # a touch of detune, so it breathes
        voice += 0.22 * np.sin(2 * np.pi * f * 2 * t)       # a quiet octave for air
    mix[i:j] += 0.042 * voice * env(j - i, 0.7, 1.1)
    bar += 1

# --- the beat: a soft kick on beats 1 and 3, felt more than heard ---
k = 0.0
while k < DUR - 0.3:
    i = int(k * SR)
    ln = int(SR * 0.19)
    t = np.arange(ln) / SR
    sweep = 78 * np.exp(-t * 24) + 42
    mix[i:i + ln] += 0.15 * np.sin(2 * np.pi * sweep * t) * np.exp(-t * 13)
    k += BEAT * 2

# --- a wooden tick on each scene cut, so the picture and the sound turn together ---
rng = np.random.default_rng(11)      # seeded: every build is identical
for cut in CUTS:
    i, ln = int(cut * SR), int(SR * 0.06)
    t = np.arange(ln) / SR
    tick = (np.sin(2 * np.pi * 1120 * t) * 0.6 + rng.normal(0, 0.22, ln)) * np.exp(-t * 95)
    j = min(i + ln, n)
    mix[i:j] += 0.035 * tick[: j - i]

# --- leave the voice its room: scoop 300Hz-3.5kHz, where speech lives ---
spec = np.fft.rfft(mix)
freq = np.fft.rfftfreq(n, 1 / SR)
duck = np.ones_like(freq)
band = (freq > 300) & (freq < 3500)
duck[band] = 0.45
spec *= duck
mix = np.fft.irfft(spec, n)

# --- ease in, fade the last bar out, keep plenty of headroom ---
mix[: int(SR * 1.2)] *= np.linspace(0, 1, int(SR * 1.2))
fade = int(SR * 3.0)
mix[-fade:] *= np.linspace(1, 0, fade) ** 1.4
mix = np.tanh(mix * 1.1) * 0.8
peak = float(np.max(np.abs(mix)))
mix = mix / peak * 0.34 if peak else mix        # quiet: a bed, not a track

pcm = (np.stack([mix, mix], 1) * 32767).astype(np.int16)
with wave.open("bed.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f"bed.wav written: {DUR:.0f}s, {BPM:.0f} BPM, peak {peak:.3f}")
