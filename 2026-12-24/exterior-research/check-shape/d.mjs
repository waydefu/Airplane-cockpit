const {loadObjects,surfaceOf}=await import(process.env.A320_WORK+"/step7/scripts/aircraft/model.mjs");
const {nameOfFixed}=await import(process.env.A320_WORK+"/step7/src/aircraft-names.mjs");
for(const [o,p] of [["Fuselage",{x:.65,y:-1.3,z:1.5}],["Fuselage",{x:5.5-2.33,y:2,z:0}],["Fuselage",{x:15.0,y:-2.2,z:0}],["EngineLEAPL",{x:10.8,y:-1.2,z:6.5}],["Antenna1",{x:18,y:2,z:0}],["Fuselage",{x:23.7-2.33,y:-2.28,z:0}]])console.log(o,p,nameOfFixed(o,p).name);
