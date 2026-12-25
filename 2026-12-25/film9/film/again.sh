cd "$(dirname "$0")/.."; until tail -n 1 plan/shoot/a.log | grep -q ^done; do sleep 5; done
export W=640 OUT=clips11 REEL_URL=http://127.0.0.1:8174/; for n in line behind capline caplit nose tail engine wheel skim; do node film/fly9.mjs $n; done > plan/shoot/a2.log 2>&1; echo done >> plan/shoot/a2.log
