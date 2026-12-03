#!/usr/bin/env bash
# Puts a new voiceover on the whiteboard film without re-rendering the picture.
#
# The animation does not change when the voice does, so a full HyperFrames
# render is wasted work: this swaps the audio track and leaves the h264 stream
# untouched (-c:v copy).
#
#   python3 film-src/audio/speak.py <voice.onnx> /tmp/filmvo   # render the VO
#   cp /tmp/filmvo/s?.wav film-src/vo/
#   python3 film-src/audio/merge_vo.py                         # VO + music bed
#   bash film-src/audio/remux.sh                               # onto the film
#
# The track is normalised to the same loudness as the website tour. "One voice"
# has to mean one level too: before this, merge_vo's own normalisation came out
# at -12.4 LUFS against the tour's -16.1, so the film was audibly louder than
# every other video on the site.
#
# Re-render through HyperFrames instead only when the PICTURE changes.
set -euo pipefail
cd "$(dirname "$0")/../.."

MIX=film-src/assets/audio/mix.wav
SITE=assets/video/how-it-works.mp4
SRC=film-src/how-it-works-vo.mp4
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

[ -f "$MIX" ] || { echo "no $MIX - run film-src/audio/merge_vo.py first" >&2; exit 1; }

ffmpeg -y -v error -i "$SITE" -i "$MIX" \
  -map 0:v -map 1:a -c:v copy \
  -af "loudnorm=I=-16:TP=-1.5:LRA=11" \
  -c:a aac -b:a 160k -ac 2 -shortest -movflags +faststart \
  "$TMP/out.mp4"

cp "$TMP/out.mp4" "$SITE"
cp "$TMP/out.mp4" "$SRC"     # keep the render output beside the project

echo "wrote $SITE and $SRC"
ffprobe -v error -show_entries format=duration,size -of default=nw=1 "$SITE"
ffmpeg -v info -i "$SITE" -af ebur128=framelog=quiet -f null - 2>&1 \
  | grep -A1 "Integrated loudness" | tr -s ' \n' ' '
echo
echo "Remember to bump the film's ?v= in tools/build_site.py."
