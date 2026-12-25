# bash film/out9.sh: the film in full size from mixfull/ and brand1920/, the mix, and three files: 1080p, 720p for a bad line, 540p below 7 MB
cd "$(dirname "$0")/.."; export HD=mixfull/ LOGOS=brand1920/; mkdir -p seq out; N=$(python3 -c "import sys;sys.path.insert(0,'film');from edit9 import *;print(END)")
if [ "$1" != out ]; then
(REEL_URL=${REEL_URL:-http://127.0.0.1:8172/} node film/sfx9.mjs > plan/sfx.log 2>&1 && python3 film/mix9.py > plan/mix.log 2>&1; echo mix done) &
python3 - "$N" <<'P' > seq/parts
import sys;n=round(float(sys.argv[1])*30);c=[round(n*i/4) for i in range(5)]
for i in range(4):print(c[i]/30,c[i+1]/30,f"seq/p{i}.mp4")
P
while read a b o; do python3 film/picture9.py $a $b $o 1920 & done < seq/parts; wait
for i in 0 1 2 3; do echo "file p$i.mp4"; done > seq/list; ffmpeg -loglevel error -y -f concat -safe 0 -i seq/list -c copy seq/all.mp4; echo pictures done; fi
T='冷艙 COLD & DARK｜A320 網頁駕駛艙 預告片'; C='Music: "Titan" by Scott Buckley, CC BY 4.0, www.scottbuckley.com.au (mixed with sound effects). Film: GPL-2.0.'
A="-c:a aac -aac_pns 0 -aac_is 0 -aac_tns 0 -af alimiter=limit=0.75:level=false:attack=3:release=60,aresample=48000"; IN="-i seq/all.mp4 -i plan/mix.wav -map 0:v -map 1:a"; M=(-metadata title="$T" -metadata comment="$C" -movflags +faststart -shortest)
two(){ local O="-c:v libx264 -preset slow -b:v $1 -maxrate $2 -bufsize $3 -pix_fmt yuv420p -vf scale=$4:flags=lanczos"; ffmpeg -loglevel error -y -i seq/all.mp4 $O -pass 1 -passlogfile seq/p${4%:*} -an -f null /dev/null; ffmpeg -loglevel error -y $IN $O -pass 2 -passlogfile seq/p${4%:*} $A -b:a $5 "${M[@]}" "$6"; }
two 165k 800k 1600k 960:540 96k out/v9-drive.mp4; two 420k 1500k 3000k 1280:720 128k "out/冷艙預告片-第九版-720p.mp4"
ffmpeg -loglevel error -y $IN -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p $A -b:a 256k "${M[@]}" "out/冷艙預告片-第九版-1080p.mp4"; ls -la out; echo all done
