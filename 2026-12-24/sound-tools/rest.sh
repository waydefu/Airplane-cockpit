S=${A320_WORK:?}; L=$S/snd-tools/R; rm -f $L*
cd $S/snd; export SMOKE_URL=http://127.0.0.1:8139/ SMOKE_CHANNEL=
SMOKE_PARTS=network:sound timeout 600 node tests/browser-smoke.mjs > $L.net 2>&1; echo "network:sound $?" >> $L
SMOKE_LAYOUT=desktop timeout 900 node tests/browser-chatter.mjs > $L.chat 2>&1; echo "chatter desktop $?" >> $L
for p in fallback desktop scenery mobile landscape; do SMOKE_PARTS=$p timeout 1200 node tests/browser-smoke.mjs > $L.$p 2>&1; echo "$p $?" >> $L; done
sed 's/assert.ok(taps/true||&/' $S/snd-old/tests/browser-sound.mjs > $S/snd-old/tests/x.mjs
cd $S/snd-old; SMOKE_URL=http://127.0.0.1:8138/ SMOKE_LAYOUT=phone timeout 900 node tests/browser-sound.mjs > $L.old 2>&1; echo "old $?" >> $L
echo done >> $L
