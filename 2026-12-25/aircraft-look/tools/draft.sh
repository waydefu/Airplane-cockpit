S=SCRATCH; . $S/env.sh; cd REPO
SEEN=$(node $S/work/look.mjs) || exit 1
sed "s#dropHidden(all)#dropHidden(all,JSON.parse(fs.readFileSync(\"$SEEN\")))#;s#from \"\./#from \"REPO/scripts/#g;s#from \"\.\./#from \"REPO/#g;s#fileURLToPath(import.meta.url)#\"REPO/scripts/x.mjs\"#" scripts/build-aircraft.mjs > $S/work/fast.mjs
sed -i "s@throw new Error(\"An opening@say(\"WOULD STOP@" $S/work/fast.mjs
node $S/work/fast.mjs ${DRAFT:---draft} ${BAKE:---no-bake} --out $S/$1 > $S/$1.log 2>&1; echo done >> $S/$1.log
