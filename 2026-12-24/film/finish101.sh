cd ${A320_WORK:?}/film
until grep -q done full-day.log && grep -q done full-apuout.log; do sleep 2; done
(K=.9 SRC=film9 ../venv/bin/python grade103.py day 1.25 1.1 0; K=0 ZOOM=16 SRC=film9 ../venv/bin/python grade103.py apuout 2.0 1.12 .3)
../venv/bin/python cut101.py
