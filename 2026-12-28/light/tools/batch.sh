# batch.sh 輸出前綴 TRY檔(可空)
cd WORK; J=$(cat gi/views.json)
f(){ TRYFILE=$2 node tools/shots2.mjs $1 stand $3 $4 "$J" > $1.log 2>&1; }
(f gi/$1-clear "$2" clear 10 & f gi/$1-dusk "$2" cloudy 18.6 & wait; f gi/$1-night "$2" clear 21.5)
