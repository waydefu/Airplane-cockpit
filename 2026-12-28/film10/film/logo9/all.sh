# bash film/logo9/all.sh W SAMPLES OUT: every picture of the stage, three at a time. FILM=en: with the English name
cd "$(dirname "$0")/../.."; export W=$1 SAMPLES=$2; O=$3; S="node film/logo9/shoot.mjs"
($S alive 0 70 $O/alive; $S dead 0 45 $O/dead)& ($S alive 70 140 $O/alive; $S dead 45 90 $O/dead)& ($S alive 140 211 $O/alive; $S dead 90 135 $O/dead)& wait
export W=320 SAMPLES=10; ($S plate 0 100 $O/plate)& ($S plate 100 200 $O/plate)& ($S plate 200 304 $O/plate)& wait
node film/logo9/text.mjs $1 $O/text; ls $O/*/ | wc -l; echo done
