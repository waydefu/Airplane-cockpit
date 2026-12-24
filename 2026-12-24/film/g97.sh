P=../venv/bin/python
sed 's#film/#film7/#g; s#done/#done7/#g' grade60.py > grade97.py
g(){ while [ $(ls film7/$1 2>/dev/null | wc -l) -lt $5 ] || [ $(( $(date +%s) - $(stat -c %Y film7/$1) )) -lt 8 ]; do sleep 3; done; m=$(( $5 - 2 )); nice -n 5 $P grade97.py $1 $2 $3 $4 $(seq -s, 0 $m); echo "graded $1"; }
( g sleep 1.75 1.12 .4 143; g wheel 1.8 1.12 .3 87; g nav 1.9 1.12 .3 87; g man 1.7 1.1 .3 44; g beacon 1.75 1.12 .3 102; g pfd 1.35 1.05 0 121; g navsw 1.9 1.08 .1 44; g apusw 1.8 1.08 .1 44; g apupage 1.35 1.05 0 47; g pumps 1.8 1.08 .1 44; g ewd 1.45 1.05 0 87 ) &
( g fan 1.9 1.12 .2 131; g taxi 1.6 1.12 .3 23; g blaze 1.5 1.12 .3 59; g dawn 1.4 1.12 0 132; g face 1.5 1.12 0 306; g dark 1.7 1.08 .3 3; g beaconsw 1.9 1.08 .1 30; g master1 1.8 1.08 .2 44; g alive 1.7 1.08 .3 47; g taxisw 1.9 1.08 .1 25; g ldgsw 1.9 1.08 .1 25 ) &
wait; echo ALL
