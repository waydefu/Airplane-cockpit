# all the pictures in four parts at once, then the sound; full size and a small one for a bad line
cd "$(dirname "$0")/.."; mkdir -p seq; N=$(python3 -c "import sys;sys.path.insert(0,'film');from edit8 import *;print(END)")
python3 - "$N" <<'P' > seq/parts
import sys;n=round(float(sys.argv[1])*30);c=[round(n*i/4) for i in range(5)]
for i in range(4):print(c[i]/30,c[i+1]/30,f"seq/p{i}.mp4")
P
while read a b o; do python3 film/picture8.py $a $b $o 1920 & done < seq/parts; wait
for i in 0 1 2 3; do echo "file p$i.mp4"; done > seq/list
ffmpeg -loglevel error -y -f concat -safe 0 -i seq/list -c copy seq/all.mp4; echo pictures done
