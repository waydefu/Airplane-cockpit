// SPDX-License-Identifier: GPL-2.0-only
// The one table of movable parts outside the aircraft. The build script reads it to cut the model into nodes,
// aircraft.mjs to move them, and tapping a part shows `name` and `text`.
//
//   id        object name in the FlightGear model (GPL-2.0), also the node name in aircraft.glb
//   with      further objects that move with it
//   pivot, axis   a point on the hinge and the turning axis in cockpit metres (+x aft, +y up, +z left), right-hand rule
//   pose(state, out, motion)   writes out.angle in degrees and the shift out.x, out.y, out.z in metres.
//             It reads actual positions only, never what a lever asks for. `motion` holds pictures without a state:
//             motion.fan[i] and motion.disc[i] in degrees, motion.blur[i] and motion.wiper[i] from 0 to 1.
//   fan, disc engine index; disc marks the blurred picture that replaces the blades when they turn fast
//   seconds   time the picture takes to follow a state that jumps (default: the quarter second between two states)
//
// Hinge points, angles and travel come from the animation file of the upstream model (Models/Fuselage/fuselage.xml).
// They are a simulator's figures, not Airbus data. Doors take their names from doors-logic.mjs.
import {DOORS} from "./doors-logic.mjs";
import {FLAP_DEGREES,SLAT_DEGREES,SPOILERS} from "./flight-controls-logic.mjs";

/** The upstream XML gives metres aft, right and up of its own origin. */
export const ORIGIN=Object.freeze([16.47411,.09483,.00015]);
const at=(x,y,z)=>[x+ORIGIN[0],z+ORIGIN[1],-y+ORIGIN[2]];
const hinge=(x1,y1,z1,x2,y2,z2)=>{
  const p=at(x1,y1,z1),q=at(x2,y2,z2),d=p.map((v,i)=>q[i]-v),l=Math.hypot(...d);
  return {pivot:p,axis:d.map(v=>v/l)};
};
const AFT=[1,0,0],UP=[0,1,0],RIGHT=[0,0,-1];

/** Straight-line table: pairs of input and output, as in the upstream file. */
function along(table,x){
  if(x<=table[0][0])return table[0][1];
  for(let i=1;i<table.length;i++)if(x<=table[i][0]){
    const [a,p]=table[i-1],[b,q]=table[i];return p+(q-p)*(x-a)/(b-a);
  }
  return table.at(-1)[1];
}
export const FLAPS_FULL=FLAP_DEGREES.at(-1),SLATS_FULL=SLAT_DEGREES.at(-1);
const both=make=>[["L",1],["R",-1]].map(([side,sign])=>make(side,sign));
const zh={L:"左",R:"右"};

// ---- slats and flaps
const slat=(n,where,hinges)=>both((side,sign)=>({
  id:"Slat"+side+n,name:zh[side]+where+"前緣縫翼",text:"向前下方伸出，讓機翼在低速時仍有足夠升力。由綠、藍液壓系統驅動。",
  ...hinges[side],pose:(s,out)=>{out.angle=-sign*s.slats;}
}));
const flap=(n,where,axis,travel,sideways)=>both((side,sign)=>({
  id:"Flap"+side+n,name:zh[side]+where+"襟翼",text:"向後下方伸出，增加升力和阻力。由綠、黃液壓系統驅動，失去壓力時停在原位。",
  ...hinge(axis[0],-sign*axis[1],axis[2],axis[3],-sign*axis[4],axis[5]),
  pose:(s,out)=>{
    const f=s.flaps/FLAPS_FULL,t=along(travel,f)/Math.hypot(1,.5,sideways);
    out.angle=-sign*FLAPS_FULL*f;out.x=t;out.y=-.5*t;out.z=-sign*sideways*t;
  }
}));
const fairing=(n,axis,travel)=>both((side,sign)=>({
  id:"Fairing"+side+n,name:zh[side]+"襟翼滑軌整流罩",text:"罩住襟翼的滑軌和傳動機構，減少阻力；襟翼伸出時後段會跟著下垂。",
  ...hinge(axis[0],-sign*axis[1],axis[2],axis[3],-sign*axis[4],axis[5]),
  pose:(s,out)=>{out.angle=sign*along(travel,s.flaps/FLAPS_FULL);}
}));
const INNER_FAIRING=[[0,0],[.25,7],[.375,9.5],[.5,13.5],[1,22.5]],OUTER_FAIRING=[[0,0],[.2,5.75],[.5,11.75],[.75,15.25],[1,19]];

// ---- spoilers: the speed brake lever raises the three middle panels, the other two only help after landing
const spoiler=(n,left,right)=>both(side=>({
  id:"Spoiler"+side+n,name:zh[side]+"翼第 "+n+" 號擾流板",
  text:SPOILERS[n-1].speedBrake?"向上掀起可以減少升力、增加阻力，也協助側滾。減速板手柄會升起第 2 至 4 號板。":"落地後掀起，壓低升力讓輪胎抓地。停機時減速板手柄不會動到它。",
  ...(side==="L"?left:right),pose:(s,out)=>{out.angle=s.spoilers[n-1];}
}));

// ---- tail and ailerons. Sag without hydraulic pressure is our own estimate (示意), no public figure was found.
const AILERON_SAG=5,ELEVATOR_SAG=11;

// ---- doors
const DOOR_OUT={1:[[0,0],[.5,.225],[1,.2]],4:[[0,0],[.5,.25],[1,.4]]},DOOR_FORWARD=[[0,0],[.5,0],[1,-1]];
const ARM_TURN=[[0,0],[.5,-10],[.85,-45],[1,-70]],ARM_FORWARD=[[0,0],[.5,-.15],[1,-.15]];
const door=(n,x)=>both((side,sign)=>({
  id:"Door"+side+n,with:["Door"+side+n+".Inner"],name:DOORS[side+n].name,
  text:"先向外移出，再向前滑開。"+(side==="L"?"旅客通常由左側上下機。":"右側通常用來補給餐點和清潔。"),
  door:side+n,pivot:at(x,-sign*1.6,.4),axis:UP,
  pose:(s,out)=>{const k=s.doors[side+n];out.x=along(DOOR_FORWARD,k);out.z=sign*along(DOOR_OUT[n],k);}
}));
const arm=(n,door,x,y)=>both((side,sign)=>({
  id:"DoorHinge"+side+n,name:zh[side]+"側艙門支臂",text:"把艙門撐離機身並向前擺開。",door:side+door,
  pivot:at(x,-sign*y,.2213),axis:UP,
  pose:(s,out)=>{const k=s.doors[side+door];out.angle=sign*along(ARM_TURN,k);out.x=along(ARM_FORWARD,k);}
}));
const CARGO_TEXT="在機身右側，向外上方打開，由黃液壓系統驅動。";

/** Motion that is only a picture: fans turn with N1, wipers sweep while their switch is on. */
const BEHIND_BLADES=.36; // metres: as a fan spins up, the disc comes forward through the blades and swallows them bit by bit
const fan=(side,sign,i,disc)=>({
  id:(disc?"FanSpinningLEAP":"FanLEAP")+side,name:(i+1)+" 號引擎風扇",text:"複合材料葉片，產生大部分推力。轉速就是 N1。",
  fan:i,disc,pivot:at(-6.733,-sign*5.631,-2.330),axis:AFT,pose:(s,out,motion)=>{
    out.angle=-(disc?motion.disc:motion.fan)[i];
    if(disc)out.x=BEHIND_BLADES*(1-motion.blur[i]);
  }
});
const wiper=(side,sign,i,axis)=>({
  id:"WindshildWiper"+side,name:zh[side]+"雨刷",text:"刷去擋風玻璃上的雨水，由頂部面板的旋鈕控制。",
  ...hinge(...axis),pose:(s,out,motion)=>{out.angle=-sign*56*motion.wiper[i];}
});
const landing=(side,i)=>({
  id:"LightWing"+side,name:zh[side]+"降落燈",text:"平時收在翼根下方，開關離開 RETRACT 位置時向下轉出。",seconds:5, // 示意
  pivot:at(-2.11118,-(side==="L"?1:-1)*2.23648,-1.57986),axis:RIGHT,
  pose:(s,out)=>{const k=s.exteriorLights.landing[i]>0?1:0;out.angle=90*k;out.y=-.018*k;}
});

export const AIRCRAFT_PARTS=Object.freeze([
  ...slat(1,"內側",{L:hinge(-3.79913,-5.19121,-1.27821,-5.30738,-2.12168,-1.49252),R:hinge(-3.79913,5.1891,-1.27821,-5.30738,2.11957,-1.49252)}),
  ...slat(2,"外側",{L:hinge(1.76797,-16.34866,-.00821,-3.54786,-5.99527,-1.06999),R:hinge(1.76797,16.3465,-.00821,-3.54786,5.99316,-1.06999)}),
  ...flap(1,"內側",[-.40897,1.96981,-1.4725,-.40885,6.33455,-.802401],[[0,0],[.5,.20],[1,.30]],0),
  ...flap(2,"外側",[-.40519,6.44122,-.788081,1.92808,13.1844,-.065162],[[0,0],[.5,.16],[1,.27]],.2),
  ...fairing(1,[-1.35375,5.04032,-1.19595,-1.35375,4.6714,-1.24688],INNER_FAIRING),
  ...fairing(2,[-.75735,8.46311,-.789946,-.75735,8.09297,-.831006],OUTER_FAIRING),
  ...fairing(3,[.60609,12.0651,-.344492,.60609,11.7946,-.374512],OUTER_FAIRING),
  ...spoiler(1,hinge(-1.2047,-4.56129,-.854146,-1.20839,-6.1044,-.618676),hinge(-1.20923,6.10191,-.618062,-1.2052,4.55902,-.854871)),
  ...spoiler(2,hinge(-.98886,-6.96568,-.556706,-.432835,-8.51412,-.410596),hinge(-.432835,8.51412,-.410596,-.98886,6.96568,-.556706)),
  ...spoiler(3,hinge(-.3862,-8.64393,-.398151,.129795,-10.0795,-.262752),hinge(.129795,10.0795,-.262752,-.3862,8.64393,-.398151)),
  ...spoiler(4,hinge(.175515,-10.2055,-.250732,.668955,-11.5802,-.121072),hinge(.668955,11.5802,-.121072,.175515,10.2055,-.250732)),
  ...spoiler(5,hinge(.71227,-11.6975,-.109877,1.18591,-13.0159,.014588),hinge(1.18591,13.0159,.014588,.71227,11.6975,-.109877)),
  ...both((side,sign)=>({
    id:"Aileron"+side,name:zh[side]+"副翼",text:"左右反向偏轉，使飛機側滾。沒有液壓時會略微下垂。",
    ...hinge(1.44774,-sign*13.2833,-.005817,2.53379,-sign*16.2917,.293572),pose:(s,out)=>{out.angle=-sign*AILERON_SAG*s.aileronDroop;}
  })),
  ...both((side,sign)=>({
    id:"Elevator"+side,name:zh[side]+"升降舵",text:"控制機頭上下。沒有液壓時會自然下垂。",
    ...hinge(15.5724,-sign*.909268,.658597,17.3985,-sign*6.1085,1.48068),pose:(s,out)=>{out.angle=-sign*ELEVATOR_SAG*s.elevatorDroop;}
  })),
  {id:"Rudder",name:"方向舵",text:"控制機頭左右。停機時保持在中間。",...hinge(15.6479,.001397,3.88092,16.4401,-.000603,5.71732),pose:()=>{}},
  {id:"ApuFlap",name:"APU 進氣門",text:"輔助動力單元的進氣口，APU 主開關接通時打開。",seconds:4, // 示意
    pivot:at(15.4039,.000173,-.508579),axis:RIGHT,pose:(s,out)=>{out.angle=s.apuMaster?-10:0;}},
  {id:"Cargo1",with:["Cargo1.Inner"],name:DOORS.cargoFwd.name,text:CARGO_TEXT,door:"cargoFwd",
    pivot:at(-10.8477,1.87925,-.70975),axis:AFT,pose:(s,out)=>{out.angle=125*s.doors.cargoFwd;}},
  {id:"Cargo2",with:["Cargo2.Inner"],name:DOORS.cargoAft.name,text:CARGO_TEXT,door:"cargoAft",
    pivot:at(3.64802,1.86904,-.723425),axis:AFT,pose:(s,out)=>{out.angle=125*s.doors.cargoAft;}},
  {id:"Cargo3",with:["Cargo3.Inner"],name:DOORS.cargoBulk.name,text:"裝載零散行李的小門，由地勤用手向內推開。",door:"cargoBulk",
    ...hinge(7.8423,1.53011,-1.21223,7.11226,1.57592,-1.21271),
    pose:(s,out)=>{const k=s.doors.cargoBulk;out.angle=along([[0,0],[.1,0],[1,55]],k);out.z=along([[0,0],[.1,.025],[1,.05]],k);}},
  ...door(1,-13.78),...door(4,10.86),...arm(1,1,-14.2723,1.5992),...arm(2,4,10.3658,1.55292),
  {id:"GPUServiceDoor",name:"外部電源插座蓋",text:"地面電源車的電纜接在這裡，供應 115 伏特、400 赫茲交流電。",seconds:1.5,
    pivot:at(-16.31,0,-2.03),axis:RIGHT,pose:(s,out)=>{out.angle=s.externalConnected?100:0;}}, // 示意: upstream has no movement
  wiper("L",1,0,[-17.4353,-.119353,.290889,-17.4268,-.115183,.282531]),
  wiper("R",-1,1,[-17.4335,.119445,.29116,-17.4249,.115275,.282805]),
  fan("L",1,0,false),fan("R",-1,1,false),fan("L",1,0,true),fan("R",-1,1,true),landing("L",0),landing("R",1)
].map(Object.freeze));

const byObject=new Map();
for(const part of AIRCRAFT_PARTS)for(const object of [part.id,...part.with||[]])byObject.set(object,part);
/** The movable part an upstream object belongs to, or undefined for the fixed airframe. */
export const partOfObject=object=>byObject.get(object);

/** Writes the pose of one part. `out` is {angle,x,y,z}; nothing is allocated. */
export function writePartPose(part,state,motion,out){
  out.angle=out.x=out.y=out.z=0;part.pose(state,out,motion);return out;
}
