# bash film/draft.sh OUT: a small version from the clips of 640 points, to look at the order and the pace
cd "$(dirname "$0")/.."; export HD=mixhd/; N=$(python3 -c "import sys;sys.path.insert(0,'film');from edit9 import *;print(END)")
(REEL_URL=${REEL_URL:-http://127.0.0.1:8172/} node film/sfx9.mjs > plan/sfx.log 2>&1 && python3 film/mix9.py > plan/mix.log 2>&1) &
python3 - "$N" <<'P' > seq/parts
import sys;n=round(float(sys.argv[1])*30);c=[round(n*i/3) for i in range(4)]
for i in range(3):print(c[i]/30,c[i+1]/30,f"seq/d{i}.mp4")
P
while read a b o; do python3 film/picture9.py $a $b $o 640 & done < seq/parts; wait
for i in 0 1 2; do echo "file d$i.mp4"; done > seq/list; ffmpeg -loglevel error -y -f concat -safe 0 -i seq/list -c copy seq/draft.mp4
O="-c:v libx264 -preset slow -b:v 185k -maxrate 700k -bufsize 1400k -pix_fmt yuv420p"
ffmpeg -loglevel error -y -i seq/draft.mp4 $O -pass 1 -passlogfile seq/pd -an -f null /dev/null; ffmpeg -loglevel error -y -i seq/draft.mp4 -i plan/mix.wav -map 0:v -map 1:a $O -pass 2 -passlogfile seq/pd -c:a aac -aac_pns 0 -aac_is 0 -aac_tns 0 -af alimiter=limit=0.75:level=false:attack=3:release=60,aresample=48000 -b:a 96k -movflags +faststart -shortest "$1"
ls -la "$1"; echo done
