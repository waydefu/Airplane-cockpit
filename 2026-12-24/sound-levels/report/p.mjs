process.argv[4]="x";const {parts,states,loudness}=await import("./levels.mjs");
for(const k of ["start35","idle","packs"])console.log(k,parts(states[k],"inside").map(p=>[p.name,(loudness([p])-1.94).toFixed(1)]).join("  "),states[k].engines.map(e=>e.phase+e.n2.toFixed(0)).join());
