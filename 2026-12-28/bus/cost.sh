cd WORK/round1/flow/bus
P='[["stand","view","outFrontLeft"],["near",[-8,-2.2,19.7],[-7.8,-2.21,19.9],46]]'
P='[["stand","view","outFrontLeft"],["near",[-8,-2.2,15],[-4,-2.3,19.9],50],["wing","view","outWing"]]'
for t in low medium high; do python3 ../../../gf/scripts/dev/browser-turn.py node cost.mjs 8182 8181 "$P" 11 scattered $t 7 boarding:60; done
echo COSTED
