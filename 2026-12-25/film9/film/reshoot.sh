# bash film/reshoot.sh W OUT: every picture of the outside again with the lights of today, two at a time
cd "$(dirname "$0")/.."; export W=$1 OUT=$2 REEL_URL=${REEL_URL:-http://127.0.0.1:8174/}; mkdir -p $OUT plan/shoot
A="line behind capline caplit nose tail engine wheel skim top fin cap cap2 n1up pfdroll v1 capup noseup retract lift climb dawn"
B="board boardtop bar tractor pin beacon wands pushB tip pushA fan pylon hot pushC unhook thumb walkoff litgo flaps taxi hold"
(for n in $A; do node film/fly9.mjs $n; done > plan/shoot/a.log 2>&1; echo done >> plan/shoot/a.log) &
(node film/ground9.mjs > plan/shoot/g.log 2>&1; node film/stand9.mjs > plan/shoot/s.log 2>&1; for n in $B; do node film/fly9.mjs $n; done > plan/shoot/b.log 2>&1; echo done >> plan/shoot/b.log) &
wait; echo alldone
