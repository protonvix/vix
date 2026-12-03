#!/usr/bin/env bash
# Muxes the recorded tour footage with the voiceover and writes
# media/vix-assist-tour.mp4, its .vtt captions and its .jpg poster.
#
# Order matters and the pieces are not interchangeable:
#   1. python3 media/tour/speak.py <voice.onnx>   -> vo/*.wav + vo/timings.json
#   2. node     media/tour/record.cjs             -> raw/*.webm + vo/shots.json
#   3. bash     media/tour/build.sh               -> the mp4, vtt and poster
#
# Each line is placed at the offset the CAMERA reported in shots.json, never at
# the offset speak.py computed. The camera waits for smooth scrolls to land, so
# the two clocks differ by seconds by the end of the tour; reconstructing the
# camera's arithmetic here is how the voice ends up describing the wrong
# section.
set -euo pipefail
cd "$(dirname "$0")/../.."

HERE=media/tour
VO=$HERE/vo
RAW=$(ls -1 "$HERE"/raw/*.webm | head -1)
OUT=media/vix-assist-tour

[ -f "$VO/shots.json" ] || { echo "no $VO/shots.json - run record.cjs first" >&2; exit 1; }

DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$RAW")
echo "footage: $RAW  ${DUR}s"

# Build the ffmpeg filter graph: every line delayed to its own shot offset,
# mixed into one track as long as the picture.
python3 - "$VO" "$DUR" <<'PYEOF'
import json, os, sys
vo, dur = sys.argv[1], float(sys.argv[2])
shots = {s["id"]: s["at"] for s in json.load(open(os.path.join(vo, "shots.json")))}
lines = json.load(open(os.path.join(vo, "timings.json")))
wavs, chains, labels = [], [], []
for t in lines:
    if t["id"] not in shots:
        print(f'line {t["id"]} was never filmed - skipped', file=sys.stderr)
        continue
    wavs.append(os.path.join(vo, t["id"] + (".own.wav" if t["own"] else ".wav")))
    n = len(wavs) - 1
    ms = int(round(shots[t["id"]] * 1000))
    # The footage is ffmpeg input 0, so wav number n is input n + 1.
    chains.append(f"[{n + 1}:a]aresample=48000,adelay={ms}|{ms}[d{n}]")
    labels.append(f"[d{n}]")
# Chains are joined with ';'. Without it ffmpeg reads the whole string as one
# filter and reports "trailing garbage", which says nothing about the cause.
graph = ";".join(chains) + ";" + "".join(labels) + (
    f"amix=inputs={len(labels)}:normalize=0:dropout_transition=0[mix];"
    f"[mix]apad,atrim=0:{dur:.3f},loudnorm=I=-16:TP=-1.5:LRA=11[a]")
open(os.path.join(vo, "_wavs.txt"), "w").write("\n".join(wavs) + "\n")
open(os.path.join(vo, "_filter.txt"), "w").write(graph)
PYEOF

mapfile -t WAVS < "$VO/_wavs.txt"
FILTER=$(cat "$VO/_filter.txt")

ARGS=()
for w in "${WAVS[@]}"; do ARGS+=(-i "$w"); done
echo "voice: ${#WAVS[@]} lines"

ffmpeg -y -v error -i "$RAW" "${ARGS[@]}" \
  -filter_complex "$FILTER" \
  -map 0:v -map "[a]" \
  -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p \
  -movflags +faststart -r 25 \
  -c:a aac -b:a 128k -ac 2 \
  "$OUT.mp4"

# Captions, from the same measured offsets.
python3 - "$VO" "$OUT.vtt" <<'PYEOF'
import json, os, sys
vo, out = sys.argv[1], sys.argv[2]
shots = {s["id"]: s["at"] for s in json.load(open(os.path.join(vo, "shots.json")))}
lines = json.load(open(os.path.join(vo, "timings.json")))

def ts(s):
    h, s = divmod(s, 3600); m, s = divmod(s, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}"

cues = ["WEBVTT", ""]
for t in lines:
    if t["id"] not in shots:
        continue
    a = shots[t["id"]]
    # Long lines get split on sentence ends so no cue sits on screen too long.
    bits = [x.strip() for x in t["text"].replace("? ", "?|").replace(". ", ".|")
            .replace("! ", "!|").split("|") if x.strip()]
    total = sum(len(b) for b in bits) or 1
    at = a
    for b in bits:
        span = t["dur"] * len(b) / total
        cues += [f"{ts(at)} --> {ts(at + span)}", b, ""]
        at += span
open(out, "w", encoding="utf-8").write("\n".join(cues))
print(f"captions: {out}")
PYEOF

# Poster: a frame from the middle of the three-pillars shot, not the title card.
ffmpeg -y -v error -ss 30 -i "$OUT.mp4" -frames:v 1 -q:v 3 "$OUT.jpg"

ls -l "$OUT.mp4" "$OUT.vtt" "$OUT.jpg"
ffprobe -v error -show_entries format=duration -show_entries stream=codec_name,width,height \
        -of default=nw=1 "$OUT.mp4"
