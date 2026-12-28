cd WORK/round1/flow/bus; R="python3 ../../../gf/scripts/dev/browser-turn.py node look.mjs"; export W=1600 H=900
V='[["near",[-8,-2.2,19.7],[1.5,-2.5,30],46],["back",[15,-2,19.7],[6,-2.6,30],46],["far-side",[13.5,-2.1,35.5],[6,-2.5,30],48],["stairs",[2.5,1.1,4.6],[2.6,-2.9,30],34]]'
for t in 11 22; do for p in 8182 8181; do n=$([ $p = 8182 ] && echo old || echo new); PORT=$p TIME=$t $R pics/$n-$t "$V" 2>&1 | tail -3; done; done
S='[["bus-logic.mjs",["x: 3.05, z: 30, heading: 0,","x: -9.8, z: 24, heading: 270,"]],["bus.mjs",["busLamps({dark: dark = now}, values)","busLamps({dark: dark = now, drives: true, blink: .9}, values)"]]]'
for t in 11 18.6; do SWAP="$S" AT=boarding:1 TIME=$t $R pics/road-$t '[["a",[0.5,-2.1,15.5],[-9,-2.7,21.5],46],["b",[-3.5,-2.2,19.8],[-9.3,-2.6,23.5],55]]' 2>&1 | tail -3; done
PORT=8181 TIME=11 $R pics/new-cockpit '[["w",[0.05,0.62,0.55],[-3,-3.6,30],50,"in"]]' | tail -2
echo SHOT
