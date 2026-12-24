P=../venv/bin/python
g(){ until [ $(ls film7/$1 2>/dev/null | wc -l) -ge $5 ] && [ $(( $(date +%s) - $(stat -c %Y film7/$1) )) -ge 8 ]; do sleep 2; if [ -n "$(grep -i 'error' d98f.log)" ]; then echo FAIL; exit 1; fi; done; m=$(( $5 - 1 )); nice -n 5 $P grade97.py $1 $2 $3 $4 $(seq -s, 0 $m); echo "graded $1"; }
( g bat 1.8 1.08 .2 77; g irs 1.8 1.08 .1 87 ) & ( g ext 1.8 1.08 .2 98; g ewd 1.45 1.05 0 87 ) & wait
$P cut97.py > cut97.log 2>&1; echo "cut exit $?"; tail -1 cut97.log
