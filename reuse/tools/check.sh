cd WORK/reuse
node tools/build.mjs src/probe.mjs build/probe.html && timeout 110 node tools/dry.mjs build/probe.html 2>&1 | cut -c1-900 | tail -${1:-30}
