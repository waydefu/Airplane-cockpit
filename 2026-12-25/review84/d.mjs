const R="REPO/";
const {WAY,VEHICLES}=await import(R+"src/traffic-logic.mjs");console.log(JSON.stringify(WAY.map(p=>p.map(x=>+x.toFixed(0)))),VEHICLES);
