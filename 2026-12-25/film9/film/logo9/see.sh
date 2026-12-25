# bash film/logo9/see.sh PART "t1,t2" SAMPLES W OUT.jpg COLUMNS
cd "$(dirname "$0")/../.."; rm -f plan/logo/a*.png; timeout 115 node film/logo9/shoot.mjs still plan/logo/a%.png $1 $2 $3 $4 2>&1 | grep -v " ms"; cd plan/logo; f=""; for t in ${2//,/ }; do f="$f a$t.png"; done; python3 ../../film/look.py $5 $6 $f | tail -1
