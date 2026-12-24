#!/bin/bash
# one.sh <tree> <port> <layout> <log>
cd $1; SMOKE_URL=http://127.0.0.1:$2/ SMOKE_CHANNEL= SMOKE_LAYOUT=$3 timeout 900 node tests/browser-sound.mjs > $4 2>&1; echo exit $? >> $4
