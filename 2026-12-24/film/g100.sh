# shoots with the new glass and grades; one shooting program and one grader at a time
P=../venv/bin/python
sed 's#film7/#film8/#g; s#done7/#done8/#g' grade97.py > grade100.py; sed 's#film7/#film8/#g; s#done7/#done8/#g' grade99.py > grade101.py
(node shoot100.mjs full fire dawn sleep man beacon day > r100a.log 2>&1; SETTLE=35.4 CALM=.8 node shoot100.mjs full face > r100b.log 2>&1) &
g(){ until [ $(ls film8/$2 2>/dev/null | wc -l) -ge $6 ]; do sleep 3; done; sleep 4; nice -n 5 $P $1 $2 $3 $4 $5 $(seq -s, 0 $(( $6 - 2 ))) && echo "graded $2"; }
g grade101.py fire 1.45 1.2 0 77; g grade100.py dawn 1.4 1.12 0 132; g grade100.py sleep 1.75 1.12 .4 143; g grade100.py man 1.7 1.1 .3 44; g grade100.py beacon 1.75 1.12 .3 102; g grade100.py day 1.25 1.1 0 155; g grade100.py face 1.5 1.12 0 306; wait
