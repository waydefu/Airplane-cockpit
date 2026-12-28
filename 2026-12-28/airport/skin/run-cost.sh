cp ../review/skin/cost.mjs . 
timeout 1500 python3 WORK/gx/scripts/dev/browser-turn.py node -r ./kept.cjs cost.mjs 8201 8202 '[["rivw",[15.2,1.2,8.4],[15.6,-0.7,7.6],45],["whole",[-14,0.5,24],[14,-0.6,0],50],["sideB",[18,0.6,11],[18,-0.5,1.9],45],["wingtop",[21.5,3.2,9],[16.5,-0.6,7.5],48]]' 11 few high 5 boarding:90 > cost-high.txt 2>&1; echo "exit $?" >> cost-high.txt
