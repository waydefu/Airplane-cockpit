P=../venv/bin/python
# shot, light, colour, cool, pictures needed, first, last
g(){ while [ $(ls film/$1 2>/dev/null | wc -l) -lt $5 ] || [ $(( $(date +%s) - $(stat -c %Y film/$1) )) -lt 8 ]; do sleep 3; done; m=$(( ($6+$7)/2 )); nice -n 5 $P grade60.py $1 $2 $3 $4 $(seq -s, $6 $m) & nice -n 5 $P grade60.py $1 $2 $3 $4 $(seq -s, $((m+1)) $7) & wait; echo "graded $1"; }
while ! grep -q "graded dawn" g96.log; do sleep 3; done
g beacon 1.7 1.12 .2 116 0 110; g lights 1.5 1.1 .4 77 0 60; g pfd 1.35 1.05 0 145 36 128; g apu 1.8 1.08 .1 87 0 85
while ! grep -q "^screens" d96b.log; do sleep 3; done; g ext 1.8 1.08 .1 98 0 96; g screens 1.7 1.08 .1 87 0 85
while ! grep -q "^alive" d96f.log; do sleep 3; done; g eng 1.8 1.08 .2 87 0 85; g n2 1.35 1.05 0 87 0 85; g alive 1.7 1.08 .3 87 0 85
while ! grep -q "^day" r96b.log; do sleep 3; done; g day 1.25 1.1 0 154 0 152
