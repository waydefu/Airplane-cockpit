# bash setup.sh SITE WORK: makes the folder of the film. SITE: a checkout of the website (main with #97 merged, or the branch claude/full-flow). WORK: new folder, not inside a repository.
# Afterwards: cd WORK; (cd SITE && python3 -m http.server 8172 --bind 127.0.0.1 &); see README.md
set -e; HERE=$(cd "$(dirname "$0")" && pwd); SITE=$(cd "$1" && pwd); mkdir -p "$2"; cd "$2"
cp -r "$HERE/film" "$HERE/cards" "$HERE/voice" .; ln -sfn "$SITE" site; mkdir -p music font plan/voice plan/logo plan/shoot plan/test seq out hd clips film/logo9/three
for f in voice/*.flac; do ffmpeg -loglevel error -y -i $f plan/voice/$(basename $f .flac).wav; done
curl -sfL -o music/titan.mp3 https://www.scottbuckley.com.au/library/wp-content/uploads/2018/06/sb_titan.mp3
echo "fb921a09cc6181228b14945c7a6b90b50a83f4f38a37644a383bf7c70ea83729  music/titan.mp3" | sha256sum -c -
python3 film/longer.py -12 > plan/longer.log; tail -n 3 plan/longer.log | head -1
for p in noto-sans-tc@5.3.2 b612@5.3.1; do n=${p%@*}; mkdir -p font/fontsource-$n; (cd font && f=$(npm pack @fontsource/$p --silent) && tar -xzf $f -C fontsource-$n && rm $f); done
C=https://cdn.jsdelivr.net/npm/three@0.186.1/build; curl -sfL -o film/logo9/three/three.core.js $C/three.core.min.js; curl -sfL -o film/logo9/three/three.module.min.js $C/three.module.min.js
echo ready
