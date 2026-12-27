// SPDX-License-Identifier: GPL-2.0-only
// The one table of movable parts outside the aircraft. The build script reads it to cut the model into nodes,
// aircraft.mjs to move them, and tapping a part shows `name` and `text`.
//
//   id        object name in the FlightGear model (GPL-2.0), also the node name in aircraft.glb
//   with      further objects that move with it
//   pivot, axis   a point on the hinge and the turning axis in cockpit metres (+x aft, +y up, +z left), right-hand rule
//   on        id of the part that carries it: that part's motion comes after its own (wheel on tube on leg)
//   to        [id, point]: the part its far end is pinned to, and where; the tests follow the pin over the whole travel
//   pose(state, out, motion)   writes out.angle in degrees and the shift out.x, out.y, out.z in metres; a part that
//             hangs between two others writes the axis out.ax, out.ay, out.az as well.
//             It reads actual positions only, never what a lever asks for. `motion` holds pictures without a state:
//             motion.fan[i], motion.disc[i] and motion.wheel[i] in degrees, motion.blur[i] and motion.wiper[i] from 0 to 1.
//   fan, disc engine index; disc marks the blurred picture that replaces the blades when they turn fast
//   seconds   time the picture takes to follow a state that jumps (default: the quarter second between two states)
//   moves     ids in MOVES (aircraft-moves-logic.mjs) that move it by itself; their notes are added to `text`, so that a
//             card says what is only 示意 or known from one source
//   under     covers (access-logic.mjs): drawn only while one of them is open
//   shows     the same as a function of the state, for what no cover of the mechanic hides
//   later     in equipment.glb instead of aircraft.glb: fetched when it is about to be seen, see aircraft-equipment.mjs
//   like      id of a part of the same shape: the file holds it once
//   fitted    pivot and axis already are where aircraft-fit.mjs puts them
//
// Hinge points, angles and travel come from the animation file of the upstream model (Models/Fuselage/fuselage.xml).
// They are a simulator's figures, not Airbus data. Where aircraft-fit.mjs moves a part to its published place, the hinge
// moves along; the table below still gives the upstream figures. Doors take their names from doors-logic.mjs, the
// landing gear is in aircraft-gear.mjs, covers opened by hand are in access-parts.mjs, limits and sources of all travel in aircraft-moves-logic.mjs.
import {ACCESS_PARTS} from "./access-parts.mjs";
import {SERVICE_PARTS} from "./service-parts.mjs";
import {fitHinge} from "./aircraft-fit.mjs";
import {DOORS} from "./doors-logic.mjs";
import {FLAP_DEGREES,SLAT_DEGREES,SPOILERS} from "./flight-controls-logic.mjs";
import {GEAR_PARTS,ORIGIN,at,remember,take} from "./aircraft-gear.mjs";
import {actuator,chain,poseMatrix,turnedAbout} from "./aircraft-linkage-logic.mjs";
import {airframeOf,moveOf,within} from "./aircraft-moves-logic.mjs";

export {ORIGIN};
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
const both=make=>[["L",1],["R",-1]].map(([side,sign],i)=>make(side,sign,i));
const zh={L:"左",R:"右"};

// ---- slats and flaps
// Numbered from the fuselage outwards, as in the Airbus Aircraft Characteristics: 1 inboard of the engine, 2 to 5 outboard.
const slat=(n,hinges)=>both((side,sign)=>({
  id:"Slat"+side+n,name:zh[side]+"第 "+n+" 號前緣縫翼",text:"向前下方伸出，讓機翼在低速時仍有足夠升力。每側五片一起動，由綠、藍液壓系統驅動。",
  ...hinges[side],pose:(s,out)=>{out.angle=-sign*s.slats;}
}));
const flap=(n,where,axis,travel,sideways)=>both((side,sign)=>({
  id:"Flap"+side+n,name:zh[side]+where+"襟翼",text:"向後下方伸出，增加升力和阻力。由綠、黃液壓系統驅動，失去壓力時停在原位。",moves:["flaps"],
  ...hinge(axis[0],-sign*axis[1],axis[2],axis[3],-sign*axis[4],axis[5]),
  pose:(s,out)=>{
    const f=s.flaps/FLAPS_FULL,t=along(travel,f)/Math.hypot(1,.5,sideways);
    out.angle=-sign*FLAPS_FULL*f;out.x=t;out.y=-.5*t;out.z=-sign*sideways*t;
  }
}));
const fairing=(n,axis,travel)=>both((side,sign)=>({
  id:"Fairing"+side+n,name:zh[side]+"襟翼滑軌整流罩",text:"罩住襟翼的滑軌和傳動機構，減少阻力；襟翼伸出時後段會跟著下垂，下垂的角度為示意。",
  ...hinge(axis[0],-sign*axis[1],axis[2],axis[3],-sign*axis[4],axis[5]),
  pose:(s,out)=>{out.angle=sign*along(travel,s.flaps/FLAPS_FULL);}
}));
const INNER_FAIRING=[[0,0],[.25,7],[.375,9.5],[.5,13.5],[1,22.5]],OUTER_FAIRING=[[0,0],[.2,5.75],[.5,11.75],[.75,15.25],[1,19]];

// ---- spoilers: the speed brake lever raises the three middle panels, the other two only help after landing
// The actuator below each panel: pins on the wing (a line of the upstream file) and on the panel (the end of its rod in the model).
const ACTUATORS=[
  [[-1.23482,-5.41613,-.827841],[-1.22903,-5.26015,-.851441],[-1.04003,-5.33242,-.754702]],[[-.68752,-7.80725,-.533886],[-.74039,-7.65932,-.549421],[-.5293,-7.6602,-.4737]],
  [[-.105045,-9.42908,-.379897],[-.157915,-9.28115,-.395427],[.0532,-9.2820,-.3197]],[[.444885,-10.9603,-.234507],[.39202,-10.8124,-.250037],[.6031,-10.8132,-.1743]],
  [[.96858,-12.4253,-.096347],[.91571,-12.2774,-.111877],[1.12682,-12.2782,-.036176]]
];
const spoiler=(n,left,right)=>both((side,sign)=>{
  const panel=side==="L"?left:right,[a,b,end]=ACTUATORS[n-1].map(([x,y,z])=>at(x,sign*y,z)),t=(end[2]-a[2])/(b[2]-a[2]),pin=a.map((x,k)=>x+(b[k]-x)*t); // beside the rod
  const push=actuator({base:pin,end,normal:panel.axis}),pushed=remember(angle=>push(pin,turnedAbout(end,panel.pivot,panel.axis,angle)));
  const about={name:zh[side]+"翼第 "+n+" 號擾流板致動器",text:"用液壓把擾流板向上推起，失去壓力時擾流板停在原位或被氣流壓平。",moves:["spoilers"],pivot:pin,axis:panel.axis};
  return [spoilerPanel(n,side,panel),{id:"SpoilerActuator"+side+n,...about,pose:(s,out)=>take(out,pushed(spoilerAt(s,n)).body)},{id:"SpoilerActuatorRod"+side+n,...about,to:["Spoiler"+side+n,end],pose:(s,out)=>take(out,pushed(spoilerAt(s,n)).rod)}];
}).flat();
const spoilerAt=(s,n)=>within("spoilers",s.spoilers[n-1]);
const spoilerPanel=(n,side,panel)=>({
  id:"Spoiler"+side+n,name:zh[side]+"翼第 "+n+" 號擾流板",
  text:SPOILERS[n-1].speedBrake?"向上掀起可以減少升力、增加阻力，也協助側滾。減速板手柄會升起第 2 至 4 號板。":"落地後掀起，壓低升力讓輪胎抓地。停機時減速板手柄不會動到它。",moves:["spoilers"],
  ...panel,pose:(s,out)=>{out.angle=spoilerAt(s,n);}
});

// ---- tail and ailerons. Sag without hydraulic pressure is our own estimate (示意), no public figure was found.
const AILERON_SAG=5,ELEVATOR_SAG=11;
const REVERSER_TRAVEL=.5;          // metres, upstream "according to photo reference"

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
  id:(disc?"FanSpinningLEAP":"FanLEAP")+side,name:(i+1)+" 號引擎風扇",text:"複合材料葉片，產生大部分推力。轉速就是 N1；轉快後換成模糊的圓盤，為示意。",
  fan:i,disc,pivot:at(-6.733,-sign*5.631,-2.330),axis:AFT,pose:(s,out,motion)=>{
    out.angle=-(disc?motion.disc:motion.fan)[i];
    if(disc)out.x=BEHIND_BLADES*(1-motion.blur[i]);
  }
});
const wiper=(side,sign,i,axis)=>({
  id:"WindshildWiper"+side,name:zh[side]+"雨刷",text:"刷去擋風玻璃上的雨水，由頂部面板的旋鈕控制。外形、角度與快慢為示意。",
  ...hinge(...axis),pose:(s,out,motion)=>{out.angle=-sign*56*motion.wiper[i];}
});
const landing=(side,i)=>({
  id:"LightWing"+side,name:zh[side]+"降落燈",text:"平時收在翼根下方，開關離開 RETRACT 位置時向下轉出，快慢為示意。",seconds:5, // 示意
  pivot:at(-2.11118,-(side==="L"?1:-1)*2.23648,-1.57986),axis:RIGHT,
  pose:(s,out)=>{const k=s.exteriorLights.landing[i]>0?1:0;out.angle=90*k;out.y=-.018*k;}
});

const OUTER_SLATS={
  L:hinge(1.76797,-16.34866,-.00821,-3.54786,-5.99527,-1.06999),R:hinge(1.76797,16.3465,-.00821,-3.54786,5.99316,-1.06999)
};
const PARTS=[
  ...slat(1,{L:hinge(-3.79913,-5.19121,-1.27821,-5.30738,-2.12168,-1.49252),R:hinge(-3.79913,5.1891,-1.27821,-5.30738,2.11957,-1.49252)}),
  ...[2,3,4,5].flatMap(n=>slat(n,OUTER_SLATS)),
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
  ...both((side,sign,i)=>({
    id:"Aileron"+side,name:zh[side]+"副翼",text:"左右反向偏轉，使飛機側滾。沒有液壓時會略微下垂，角度為示意。",moves:["aileron"],
    ...hinge(1.44774,-sign*13.2833,-.005817,2.53379,-sign*16.2917,.293572),pose:(s,out)=>{out.angle=sign*(within("aileron",airframeOf(s).aileron[i])-AILERON_SAG*s.aileronDroop);}
  })),
  {id:"Hstabs",name:"水平安定面",text:"整片可以轉動來配平俯仰，抬頭最多 13.5 度、低頭 4 度，後緣是升降舵。",moves:["stabiliser"],
    pivot:at(15.1266,0,.669353),axis:[0,0,1],pose:(s,out)=>{out.angle=within("stabiliser",airframeOf(s).stabiliser);}},
  ...both((side,sign,i)=>({
    id:"Elevator"+side,on:"Hstabs",name:zh[side]+"升降舵",text:"控制機頭上下。沒有液壓時會自然下垂，角度為示意。",moves:["elevator"],
    ...hinge(15.5724,-sign*.909268,.658597,17.3985,-sign*6.1085,1.48068),pose:(s,out)=>{out.angle=sign*(within("elevator",airframeOf(s).elevator[i])-ELEVATOR_SAG*s.elevatorDroop);}
  })),
  {id:"Rudder",name:"方向舵",text:"控制機頭左右。停機時保持在中間。",moves:["rudder"],...hinge(15.6479,.001397,3.88092,16.4401,-.000603,5.71732),pose:(s,out)=>{out.angle=within("rudder",airframeOf(s).rudder);}},
  {id:"ApuFlap",name:"APU 進氣門",text:"輔助動力單元的進氣口，APU 啟動前打開，停轉後關上；打開的角度與快慢為示意。",
    pivot:at(15.4039,.000173,-.508579),axis:RIGHT,pose:(s,out)=>{out.angle=-10*s.apu.flap;}},
  {id:"Cargo1",with:["Cargo1.Inner"],name:DOORS.cargoFwd.name,text:CARGO_TEXT,door:"cargoFwd",
    pivot:at(-10.8477,1.87925,-.70975),axis:AFT,pose:(s,out)=>{out.angle=125*s.doors.cargoFwd;}},
  {id:"Cargo2",with:["Cargo2.Inner"],name:DOORS.cargoAft.name,text:CARGO_TEXT,door:"cargoAft",
    pivot:at(3.64802,1.86904,-.723425),axis:AFT,pose:(s,out)=>{out.angle=125*s.doors.cargoAft;}},
  {id:"Cargo3",with:["Cargo3.Inner"],name:DOORS.cargoBulk.name,text:"裝載零散行李的小門，由地勤用手向內推開。",door:"cargoBulk",
    ...hinge(7.8423,1.53011,-1.21223,7.11226,1.57592,-1.21271),
    pose:(s,out)=>{const k=s.doors.cargoBulk;out.angle=along([[0,0],[.1,0],[1,55]],k);out.z=along([[0,0],[.1,.025],[1,.05]],k);}},
  ...door(1,-13.78),...door(4,10.86),...arm(1,1,-14.2723,1.5992),...arm(2,4,10.3658,1.55292),
  {id:"GPUServiceDoor",name:"外部電源插座蓋",text:"地面電源車的電纜接在這裡，供應 115 伏特、400 赫茲交流電。蓋子打開的樣子為示意。",seconds:1.5,
    pivot:at(-16.31,0,-2.03),axis:RIGHT,pose:(s,out)=>{out.angle=s.externalConnected?100:0;}}, // 示意: upstream has no movement
  wiper("L",1,0,[-17.4353,-.119353,.290889,-17.4268,-.115183,.282531]),
  wiper("R",-1,1,[-17.4335,.119445,.29116,-17.4249,.115275,.282805]),
  fan("L",1,0,false),fan("R",-1,1,false),fan("L",1,0,true),fan("R",-1,1,true),landing("L",0),landing("R",1),
  ...both((side,sign,i)=>({
    id:"Reverser"+side+"DoorLEAP",with:["Reverser"+side+"DoorLEAP.Inner"],name:(i+1)+" 號引擎反推滑套",
    text:"落地後向後滑開，把風扇氣流導向前方幫助減速。停機時收起。裡面的導流格柵沒有畫出。",moves:["reverser"],
    pivot:at(-5.4,-sign*5.631,-2.330),axis:AFT,pose:(s,out)=>{out.x=REVERSER_TRAVEL*within("reverser",airframeOf(s).reverser[i]);}
  })),
  ...GEAR_PARTS,...ACCESS_PARTS,...SERVICE_PARTS
];
const fitted=part=>({...fitHinge(part.id,part.pivot,part.axis),...(part.to&&{to:[part.to[0],fitHinge(part.id,part.to[1],part.axis).pivot]})});
const noted=part=>part.text+(part.moves||[]).map(id=>moveOf(id).note).join("");
/** Metres: the file of the model holds positions as whole multiples of this, counted from the hinge of a part. */
export const FILE_STEP=.0008;
/** Kinds of skin with rows of rivets, or with nothing but a film of dirt, see outside-rivets-logic.mjs: the model has them in the byte for metalness, as paint is no metal. Up to 5. */
export const RIVETED=Object.freeze({none:0,body:1,wing:2,lip:3,film:4});
/** Hinges on that grid as well: the edges of a door and of the skin around it then get the same places, and no light shows between. */
const onGrid=part=>({...part,pivot:part.pivot.map(x=>+(Math.round(x/FILE_STEP)*FILE_STEP).toFixed(4))});
export const AIRCRAFT_PARTS=Object.freeze(PARTS.map(part=>Object.freeze(onGrid({...part,text:noted(part),...(part.fitted?{}:fitted(part))}))));

const byObject=new Map();
for(const part of AIRCRAFT_PARTS)for(const object of [part.id,...part.with||[]])byObject.set(object,part);
/** The movable part an upstream object belongs to, or undefined for the fixed airframe. */
export const partOfObject=object=>byObject.get(object);

/** False for what a closed cover or door hides in this state. Blades and discs of the fans: see aircraft-logic.mjs. */
export const uncovered=(part,state)=>part.shows?part.shows(state):!part.under||part.under.some(id=>state.access.at[id]>0);

/** Writes the pose of one part, before the motion of the part that carries it. `out` is {angle,x,y,z,ax,ay,az}. */
export function writePartPose(part,state,motion,out){
  out.angle=out.x=out.y=out.z=0;out.ax=part.axis[0];out.ay=part.axis[1];out.az=part.axis[2];part.pose(state,out,motion);return out;
}

const CARRIER=AIRCRAFT_PARTS.map(part=>{const i=AIRCRAFT_PARTS.findIndex(p=>p.id===part.on);if(part.on&&i<0)throw new Error("Nothing carries "+part.id);return i;});
const ORDER=[];                    // a part comes after the one that carries it
for(const wanted=AIRCRAFT_PARTS.map((_,i)=>i);wanted.length;){const i=wanted.shift();if(CARRIER[i]<0||ORDER.includes(CARRIER[i]))ORDER.push(i);else wanted.push(i);}
const POSE=["angle","x","y","z","ax","ay","az"];
/**
 * Turns the poses of all parts into matrices for points of the parked model in cockpit metres, three rows of four.
 * update() works on what has changed only and says so in changed[i].
 */
export function createPlaces(){
  const own=AIRCRAFT_PARTS.map(()=>new Float64Array(12)),matrices=own.map((m,i)=>CARRIER[i]<0?m:new Float64Array(12));
  const seen=AIRCRAFT_PARTS.map(()=>new Float64Array(POSE.length).fill(NaN)),changed=new Uint8Array(AIRCRAFT_PARTS.length);
  return {matrices,changed,update(poses){
    for(const i of ORDER){
      let moves=0;for(let k=0;k<POSE.length;k++){const v=poses[i][POSE[k]];if(seen[i][k]!==v){seen[i][k]=v;moves=1;}}
      if(moves)poseMatrix(poses[i],AIRCRAFT_PARTS[i].pivot,own[i]);
      const on=CARRIER[i];changed[i]=moves||on>=0&&changed[on]?1:0;
      if(on>=0&&changed[i])chain(matrices[on],own[i],matrices[i]);
    }
  }};
}
/** Matrices of all parts for one state, by id: for the build, tests and pictures. */
export function placesOf(state,motion){
  const places=createPlaces();places.update(AIRCRAFT_PARTS.map(p=>writePartPose(p,state,motion,{})));
  return new Map(AIRCRAFT_PARTS.map((p,i)=>[p.id,places.matrices[i]]));
}
