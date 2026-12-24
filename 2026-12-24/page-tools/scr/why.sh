S=${A320_WORK:?}
run(){ (cd $1; SMOKE_URL=http://127.0.0.1:$2/ SMOKE_CHANNEL= SMOKE_LAYOUT=phone SMOKE_PARTS=pages timeout 112 node tests/zz-why.mjs 2>&1 | grep -E "DRAWS|Error" | cut -c1-1300 | sed "s/^/$3 /"); }
(run $S/snd 8129 snd & run $S/glass 8128 glass & wait)
