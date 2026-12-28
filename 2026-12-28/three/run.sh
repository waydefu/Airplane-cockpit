M=WORK/round1/cockpit/mix; cd $M; T=WORK/g3/scripts/dev/browser-turn.py; export SMOKE_CHANNEL=
rm -f done; timeout 3000 python3 $T node scripts/reload.mjs > reload.log 2>&1
timeout 3000 python3 $T node scripts/mix.mjs > mix.log 2>&1
timeout 3000 python3 $T node scripts/hosts.mjs silent,ok silent,403,retry html,html,retry html,ok 403,silent slow8,ok 403,403,retry > hosts.log 2>&1
echo x > done
