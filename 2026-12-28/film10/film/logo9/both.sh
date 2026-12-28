# bash film/logo9/both.sh W SAMPLES: the mark for both films, into brandW-zh/ and brandW-en/; the opening is the same picture in both
cd "$(dirname "$0")/../.."; W=$1; N=$2; FILM=zh bash film/logo9/all.sh $W $N logo$W-zh
mkdir -p logo$W-en; ln -sfn ../logo$W-zh/dead logo$W-en/dead; S="node film/logo9/shoot.mjs"; O=logo$W-en; export FILM=en
export W SAMPLES=$N; ($S alive 0 70 $O/alive)& ($S alive 70 140 $O/alive)& ($S alive 140 211 $O/alive)& wait
export W=320 SAMPLES=10; ($S plate 0 100 $O/plate)& ($S plate 100 200 $O/plate)& ($S plate 200 304 $O/plate)& wait
node film/logo9/text.mjs $1 $O/text; for l in zh en; do python3 film/logo9/join.py $1 logo$1-$l brand$1-$l; done; echo both done
