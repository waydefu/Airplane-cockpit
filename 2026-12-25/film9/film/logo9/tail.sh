# bash film/logo9/tail.sh W SAMPLES IN OUT: only the part with the name on the floor again (pictures 102 to 210), then joined
cd "$(dirname "$0")/../.."; export W=$1 SAMPLES=$2; S="nice -n 10 node film/logo9/shoot.mjs alive"; $S 102 139 $3/alive & $S 139 175 $3/alive & $S 175 211 $3/alive & wait
nice -n 10 python3 film/logo9/join.py $1 $3 $4; echo tail done
