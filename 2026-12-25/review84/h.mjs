import {kit,mk,hand,ground,ctl,dep,size,tow} from "./kit.mjs";
const R="REPO/";
const ap=await import(R+"src/airport-logic.mjs"),tl=await import(R+"src/tug-logic.mjs");
console.log("stand88",ap.STANDS["88"],"90",ap.STANDS["90"],"72",ap.STANDS["72"]);
const {route}=kit;for(const w of [route.pushEnd,route.pushEnd+105,route.pushEnd+200,route.pushEnd+259,route.pushEnd+300,2000]){const p=tl.tugPlan(ap.OUR_STAND).place("taxi",0,w,tl.newTugPlace("bar"));console.log(w.toFixed(0),"tug",p.u.toFixed(1),p.v.toFixed(1),(p.heading*57.3).toFixed(0),"bar",p.bar.u.toFixed(1),p.bar.v.toFixed(1),"solid?",ground.solidsNow(w).some(x=>x.what==="tug"));}
