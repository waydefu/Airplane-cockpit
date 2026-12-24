P=../venv/bin/python
g(){ while [ $(ls film7/$1 2>/dev/null | wc -l) -lt $5 ] || [ $(( $(date +%s) - $(stat -c %Y film7/$1) )) -lt 8 ]; do sleep 3; done; m=$(( $5 - 2 )); nice -n 5 $P grade97.py $1 $2 $3 $4 $(seq -s, 0 $m); echo "graded $1"; }
( mv done7/pfd done7/pfd-old; g pfd 1.35 1.05 0 121; g navsw 1.9 1.08 .1 44; g beaconsw 1.9 1.08 .1 30; g taxisw 1.9 1.08 .1 25; g ldgsw 1.9 1.08 .1 25 ) &
g face 1.5 1.12 0 306 &
wait; echo ALL
