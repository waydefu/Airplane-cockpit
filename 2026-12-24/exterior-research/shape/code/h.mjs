const {loadObjects}=await import(process.env.A320_WORK+"/step7/scripts/aircraft/model.mjs");
const {ROLLING_RADIUS}=await import(process.env.A320_WORK+"/step7/src/aircraft-gear.mjs");
const o=loadObjects(process.env.A320_WORK+"/tarcmp/new/vendor/flightgear-a320/Models/Fuselage/res"),G=-4;
const box=(re,t=()=>true)=>{const v=o.filter(q=>re.test(q.name)).flatMap(q=>q.verts).filter(t);return [0,1,2].map(k=>[Math.min(...v.map(p=>p[k])),Math.max(...v.map(p=>p[k]))]);};
const h=(n,re,i,t)=>console.log(n,(box(re,t)[1][i]-G).toFixed(2));
const nose=box(/^Fuselage$/)[0][0];console.log("nose",nose,"axles",ROLLING_RADIUS);
h("VT fin top",/^(Fuselage|Rudder)$/,1);h("W1 sharklet top",/^Sharklet$/,1);h("HT tailplane top",/^(Hstabs|ElevatorL)$/,1);
h("N1 nacelle low",/^(EngineLEAPL|ReverserLDoorLEAP)$/,0);h("D1 door bottom",/^DoorL1$/,0);h("D4",/^DoorL4$/,0);h("C1",/^Cargo1$/,0);h("C2",/^Cargo2$/,0);h("C3",/^Cargo3$/,0);
const near=x=>p=>Math.abs(p[0]-nose-x)<1.0;h("F1 belly at 7",/^Fuselage$/,0,near(7));h("F2 belly at 23",/^Fuselage$/,0,p=>Math.abs(p[0]-nose-24)<1&&Math.abs(p[2])<1);h("F3 top",/^Fuselage$/,1,p=>p[0]-nose>10&&p[0]-nose<12);
h("BF1 fairing",/^Fuselage$/,0,p=>p[0]-nose>12&&p[0]-nose<18);
for(const n of[1,2,3])h("T"+(n+1),new RegExp("^FairingL"+n+"$"),0);
h("AP exhaust",/^Fuselage$/,1,p=>p[0]-nose>37.4);h("AP low",/^Fuselage$/,0,p=>p[0]-nose>37.4);
const w=box(/^MLGWheelsL$/),q=box(/^NLGWheels$/);console.log("tyre bottom",w[1][0]-G,q[1][0]-G);
const lip=o.find(q=>q.name==="IntakeLEAPL").verts;const top=lip.filter(p=>p[1]>-1.2),bot=lip.filter(p=>p[1]<-3.25);console.log("lip rake",Math.min(...top.map(p=>p[0])),Math.min(...bot.map(p=>p[0])));
for(const re of[/^Antenna1$/,/^Antenna2$/,/^OutflowValveDoor1/,/^AvionicsVentDoor/,/^AOASensor/]){const b=box(re);console.log(re,b.map(r=>r.map(x=>x.toFixed(2))),"nose+",(b[0][0]-nose).toFixed(2));}
