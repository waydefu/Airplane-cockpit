P=../venv/bin/python
g(){ while [ $(ls film/$1 2>/dev/null | wc -l) -lt $5 ] || [ $(( $(date +%s) - $(stat -c %Y film/$1) )) -lt 8 ]; do sleep 3; done; n=$(( $5 - 1 )); nice -n 5 $P grade60.py $1 $2 $3 $4 $(seq -s, 0 $((n/2))) & nice -n 5 $P grade60.py $1 $2 $3 $4 $(seq -s, $((n/2+1)) $((n-1))) & wait; echo "graded $1"; }
g sleep 1.45 1.1 .5 143; g wheel 1.7 1.12 .3 87; g dark 1.7 1.08 .3 87; g bat 1.8 1.08 .2 77; g irs 1.8 1.08 .1 87; g tail 1.6 1.1 .3 87; g man 1.5 1.1 .3 87; g fan 1.8 1.12 .2 174; g dawn 1.4 1.12 0 132
