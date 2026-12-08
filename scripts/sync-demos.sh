#!/usr/bin/env bash
# Puts the exercise pictures on the server the app loads them from (src/domain/demos.ts).
# They are other people's work and stay out of this repository: see the README for whose.
#   scripts/sync-demos.sh <ssh host>
# demos.tsv: our exercise id, its id in RepDB, its file in exercises-dataset ("-" when it has none).
set -euo pipefail
host=$1
here=$(cd "$(dirname "$0")" && pwd)
out=$(mktemp -d)
repdb=https://raw.githubusercontent.com/RepDB/exercise-dataset/HEAD/images/flat
gifs=https://cdn.jsdelivr.net/gh/hasaneyldrm/exercises-dataset@7455efae41b330c265e7cd4b78dfa848e7ce5ebd/videos
while IFS=$'\t' read -r id drawn gif; do
  curl -sSfL -o "$out/$id-start.webp" "$repdb/$drawn-start.webp"
  curl -sSfL -o "$out/$id-peak.webp" "$repdb/$drawn-peak.webp"
  if [ "$gif" != - ]; then curl -sSfL -o "$out/$id.gif" "$gifs/$gif.gif"; fi
done < "$here/demos.tsv"
chmod 755 "$out" && chmod 644 "$out"/*
rsync -rltz --delete "$out/" "$host:/var/www/kailian-media/"
rm -r "$out"
