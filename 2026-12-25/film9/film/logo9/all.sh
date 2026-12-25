# bash film/logo9/all.sh W SAMPLES OUT: every picture of the stage, three at a time
cd "$(dirname "$0")/../.."; export W=$1 SAMPLES=$2; O=$3; S="node film/logo9/shoot.mjs"
($S alive 0 70 $O/alive; $S dead 0 33 $O/dead)& ($S alive 70 140 $O/alive; $S dead 33 66 $O/dead)& ($S alive 140 211 $O/alive; $S dead 66 100 $O/dead)& wait
export W=320 SAMPLES=10; ($S plate 0 100 $O/plate)& ($S plate 100 200 $O/plate)& ($S plate 200 304 $O/plate)& wait
node film/logo9/text.mjs $1 $O/text; ls $O/*/ | wc -l; echo done
