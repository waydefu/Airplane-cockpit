# rec.sh TAG URL : the three clips at the same time -> out/TAG-clip.wav
cd "$(dirname "$0")/../out"; for c in outside cockpit start; do (node ../bin/audio.mjs $1 $2 $c; ffmpeg -v error -y -f s16le -ar 48000 -ac 2 -i $1-$c.pcm $1-$c.wav; rm $1-$c.pcm)& done; wait
