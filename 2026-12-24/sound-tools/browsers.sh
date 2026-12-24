#!/bin/bash
# browsers.sh <tree> <port> <log>: one after another
cd $1; export SMOKE_URL=http://127.0.0.1:$2/ SMOKE_CHANNEL=
for l in phone desktop; do SMOKE_LAYOUT=$l timeout 600 node tests/browser-sound.mjs > $3.sound-$l 2>&1; echo "sound $l exit $?" >> $3; done
SMOKE_PARTS=network:sound timeout 600 node tests/browser-smoke.mjs > $3.net 2>&1; echo "network:sound exit $?" >> $3
for l in desktop phone; do SMOKE_LAYOUT=$l timeout 900 node tests/browser-chatter.mjs > $3.chatter-$l 2>&1; echo "chatter $l exit $?" >> $3; done
echo done >> $3
