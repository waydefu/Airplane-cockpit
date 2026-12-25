# bash film/inside.sh W OUT: the clips of the flight deck that are not from version 8
cd "$(dirname "$0")/.."; export W=$1 OUT=$2 REEL_URL=${REEL_URL:-http://127.0.0.1:8174/}; node film/inside9.mjs signs beaconsw taxisw strobesw lampsw; node film/inside9b.mjs wake ext; echo done
