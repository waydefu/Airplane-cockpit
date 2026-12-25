// SPDX-License-Identifier: GPL-2.0-only
// The landing gear as movable parts for aircraft-parts.mjs: legs, wheels, struts, stays and doors through the whole
// retraction. Pure, no three.js.
//
// Hinges, travel and order come from the animation file of the upstream model (fuselage.xml, GPL-2.0), which are a
// simulator's figures. Stays and links are not animated by table here: both ends are known, so their place follows
// (aircraft-linkage-logic.mjs). The model is built as the aircraft stands on its wheels; all poses count from there.
import {fit} from "./aircraft-fit.mjs";
import {actuator,add,knee,pinFor,sub,turnedAbout,unit} from "./aircraft-linkage-logic.mjs";
import {airframeOf,gearStage,within} from "./aircraft-moves-logic.mjs";
import {STAND} from "./environment-logic.mjs";

/** The upstream XML gives metres aft, right and up of its own origin; the world has +x aft, +y up, +z left. */
export const ORIGIN=Object.freeze([16.47411,.09483,.00015]);
export const at=(x,y,z)=>[x+ORIGIN[0],z+ORIGIN[1],-y+ORIGIN[2]];

/**
 * Upstream models the struts without weight on them: tyres end .29 and .24 m below the apron. The sliding tube moves up
 * along the strut by `rise`, and the pairs of links between tube and strut fold. The build presses the gear down with
 * this table, and a strut in the air comes out again by the same way. Links: hinge on the strut, elbow, hinge on the tube.
 */
const rise=low=>STAND.groundY-(low+ORIGIN[1]),up=(rise,along)=>[along[0]*rise/along[1],rise,0];
const strut=(side,sign)=>({
  name:"MLG",side,shift:up(rise(-4.385),[.137,-.99]),slide:["MLGSlidingTubeAxle"+side,"MLGWheels"+side,"MLGCables"+side+"2"],
  links:[["MLGTorqueLink"+side,[-1.408,-3.186],[-1.595,-3.53],[-1.25,-3.87]],["MLGSlaveLink"+side,[-1.095,-3.156],[-.875,-3.43],[-1.0,-3.82]]]
    .map(([id,...points])=>({id,points:points.map(([x,z])=>at(x,-sign*3.87,z))}))
});
export const STRUTS=[strut("L",1),strut("R",-1),{
  name:"NLG",side:"",shift:up(rise(-4.337),[-.15,-.988]),slide:["NLGSlidingTubeAxle","NLGWheels"],
  links:[{id:"NLGTorqueLink",points:[at(-13.468,0,-3.344),at(-13.27,0,-3.675),at(-13.56,0,-3.915)]}]
}];
const ACROSS=[0,0,1];
/** One pair of links as upstream has it; the function takes how far the tube has moved. */
export function linksOf({points:[base,elbow,end]}){
  const way=sub(end,base),out=sub(elbow,base),side=way[0]*out[1]-way[1]*out[0]>0?1:-1; // normal × way points this way
  const solve=knee({base,elbow,end,normal:ACROSS,side});return shift=>solve(base,add(end,shift));
}

/** Height of the axles above the apron when the aircraft stands, metres: nose, left, right. A wheel rolls on this radius. */
export const ROLLING_RADIUS=[["NLG",at(-13.6545,0,-3.96094)],["MLG",at(-1.12983,-3.86,-3.84487)]].map(([name,axle],i)=>axle[1]+STRUTS[i?0:2].shift[1]-STAND.groundY);
ROLLING_RADIUS.push(ROLLING_RADIUS[1]);

/** Keeps the last answer: a gear that stands still costs nothing while the fans turn. */
export function remember(solve){
  let known=NaN,answer;return x=>{if(x!==known){known=x;answer=solve(x);}return answer;};
}
/** Copies a pose of the linkage into the pose of a part. */
export function take(out,{angle,axis,shift}){
  out.angle=angle;out.ax=axis[0];out.ay=axis[1];out.az=axis[2];if(shift){out.x=shift[0];out.y=shift[1];out.z=shift[2];}
}
const stage={},legAt=(s,i)=>gearStage(airframeOf(s).gear[i],stage).leg,doorAt=(s,i)=>Math.max(gearStage(airframeOf(s).gear[i],stage).door,s.access?.at.wells??0); // a mechanic opens them on the ground
/** How far the strut has come out, 0 to 1. */
const outAt=(s,i)=>1-within("compression",airframeOf(s).compression[i]);

const PRESSED=.35; // above this share the strut is so long that the tyre hardly presses on the ground
/** Tube, wheels and links of one strut. on: the part that carries them, i: number of the gear. */
function strutParts({name,side,shift,links},{on,i,axle,leg}){
  // In the fitted shape the main legs lean a little, so the tube slides along the fitted strut.
  const top=[0,-1.5,axle[2]],foot=add(top,shift,-1.5/shift[1]),lean=sub(fit(name+"Fitting",foot),fit(name+"Fitting",top)),out=lean.map(x=>-x*shift[1]/lean[1]);
  const tube=name+"SlidingTubeAxle"+side,text=leg==="鼻輪"?"兩個小輪胎，可以轉向，推車時由拖桿或抱輪車帶動。":"每側兩個輪胎，輪內是碳纖維煞車。停機時會放輪擋。";
  const parts=[
    {id:tube,on,with:side?["MLGCables"+side+"2"]:[],name:leg==="鼻輪"?"前起落架減震支柱":leg.slice(0,1)+"主起落架減震支柱",text:"內筒隨機重伸縮，離地後完全伸出。",moves:["compression"],
      pivot:axle,axis:ACROSS,pose:(s,o)=>{const k=outAt(s,i);o.x=out[0]*k;o.y=out[1]*k;o.z=out[2]*k;}},
    {id:name+"Wheels"+side,on:tube,name:leg,text,moves:[],pivot:add(axle,shift),axis:ACROSS,...(side==="R"&&{like:name+"WheelsL"}),pose:(s,o,motion)=>{o.angle=motion.wheel?.[i]||0;}}
  ];
  for(const link of links){
    const pressed=linksOf(link)(shift),[base,,end]=link.points,upper=link.id+"1",lower=link.id+"2";
    const place=[fit(upper,base),fit(upper,pressed.elbow),fit(lower,add(end,shift))],solve=linksOf({points:place}),bent=remember(k=>solve(out.map(x=>x*k)));
    const about={on,name:/Torque/.test(link.id)?"扭力臂":"管線連桿",text:"把支柱的內筒和外筒連在一起，讓輪子不會自己轉動，並隨支柱伸縮折疊。",moves:["compression"]};
    parts.push({id:upper,...about,fitted:true,to:[lower,place[1]],pivot:place[0],axis:ACROSS,pose:(s,o)=>take(o,bent(outAt(s,i)).upper)},
      {id:lower,...about,fitted:true,to:[tube,place[2]],pivot:place[1],axis:ACROSS,pose:(s,o)=>take(o,bent(outAt(s,i)).lower)});
  }
  parts.push({id:"TyreBulge"+(side||"N"),on:tube,name:leg,text,moves:[],pivot:add(axle,shift),axis:ACROSS,shows:s=>outAt(s,i)<PRESSED,pose(){}});
  return parts;
}

const DOOR_TEXT="收起起落架時關上，讓機腹保持平順。",LEG_TEXT="油氣式減震支柱承受大部分機重，向內收進機腹。",STAY_TEXT="放下時撐直並鎖住，讓支柱不會折回去；收起時從中間折疊。";
const MAIN_UP=81.11,NOSE_UP=92;       // degrees a leg swings; the published figures are 80.5 and 92, the leg door is level with the wing at 81.11
const MAIN_DOOR=84;                    // degrees, Airbus Aircraft Characteristics 2-9-0: open on the ground for maintenance
const HINGED_PANEL=121.5,NOSE_DOOR=73,AFT_DOOR=55,LIFT=.04;
const AFT_SHARE=.25;                   // of the way of the nose leg in which it pushes its rear doors open, 示意

function mainGear(side,sign,i){
  const zh=sign>0?"左":"右",p=(x,y,z)=>at(x,-sign*y,z);
  const from=p(-1.35004,3.84617,-1.05491),axis=unit(sub(p(-2.02267,3.85672,-1.17403),from)).map(x=>x*sign),leg="MLGFitting"+side;
  const swing=(q,k)=>turnedAbout(q,from,axis,-MAIN_UP*k);
  // Side stay: pin in the structure, knee, pin on the leg. Lock stay: from the knee to the leg.
  const base=fit("SideStayL1",p(-2.19175,2.77511,-1.36926)),elbow=fit("SideStayL1",p(-1.79538,3.22299,-1.94457)),foot=fit("SideStayL2",p(-1.33776,3.71481,-2.60177));
  const flip=v=>[v[0],v[2],-sign*v[1]].map(x=>x*sign);              // a pin direction of the XML in the world, mirrored for the right side
  const way=unit(sub(foot,base)),raw=flip([.856519,.13707,.497581]),pin=unit(add(raw,way,-(raw[0]*way[0]+raw[1]*way[1]+raw[2]*way[2])));
  const post=flip([.039747,-.978743,.2012]),k=post[0]*pin[0]+post[1]*pin[1]+post[2]*pin[2],joint=unit(add(post,pin,-k));
  const stay=knee({base,elbow,end:foot,normal:pin,side:-1});
  const hook=fit("MLGLockStayL2",p(-1.84599,3.23597,-1.85424)),middle=fit("MLGLockStayL1",p(-1.88007,3.47957,-1.72857)),lug=fit("MLGLockStayL1",p(-1.97681,3.87645,-1.45257));
  const lock=knee({base:hook,elbow:middle,end:lug,normal:pin,side:1});
  const cup=fit("MLGLockstayActuatorL1",p(-2.045,2.995,-1.565)),rod=fit("MLGLockstayActuatorL2",p(-1.865,3.34,-1.765)),release=actuator({base:cup,end:rod,normal:pin}); // read off the model
  // Known fault, measured in tests/aircraft-stays.test.mjs: the knee of the side stay passes through the forward arm of the
  // leg on the middle of the way, and stands 4 to 5 cm out of the upper skin of the wing when the gear is up. The pins that
  // the upstream model draws at the wing and at the foot of the stay lead to the same way, and the one fixed hinge that
  // clears the leg lifts the knee far out of the wing. A cure needs another shape, not another hinge.
  const folded=remember(position=>{
    const {leg,door}=gearStage(position,stage),now=swing(foot,1-leg),turn=pinFor(pin,joint,sub(now,base)),s=stay(base,now,turn);
    const carried=(q,hinge,{axis,angle,shift})=>add(turnedAbout(q,hinge,axis,angle),shift);
    // The actuator pulls the lock stay through its middle while the doors open; from there it folds away from the leg.
    const l=lock(carried(hook,base,s.upper),swing(lug,1-leg),turn,leg<1?-1:1-2*door);
    return {stay:s,lock:l,jack:release(carried(cup,base,s.upper),carried(rod,hook,l.upper),turn)};
  });
  const doorPin=p(-.959303,.254655,-2.39315),doorAxis=unit(sub(p(-2.40568,.254654,-2.39429),doorPin)).map(x=>x*sign);
  const jack=p(-2.40532,.294007,-2.06384),eye=p(-2.40532,.838963,-2.39852),push=actuator({base:jack,end:eye,normal:doorAxis}),pushed=remember(open=>push(jack,turnedAbout(eye,doorPin,doorAxis,-MAIN_DOOR*open)));
  const panel=p(-1.92859,3.97265,-1.31724),panelAxis=unit(sub(p(-1.17361,3.94135,-1.23611),panel)).map(x=>x*sign);
  const strut=STRUTS[i-1],name=zh+"主起落架",stayName=name+"側撐桿";
  return [
    {id:leg,with:["MLGWingDoor"+side+"1","MLGWingDoor"+side+"1.Inner"],name,text:LEG_TEXT,pivot:from,axis,pose:(s,o)=>{o.angle=-MAIN_UP*(1-legAt(s,i));}},
    ...strutParts(strut,{on:leg,i,axle:p(-1.12983,3.86049,-3.84487),leg:zh+"主輪"}),
    {id:"SideStay"+side+"1",name:stayName,text:STAY_TEXT,fitted:true,to:["SideStay"+side+"2",elbow],pivot:base,axis:pin,pose:(s,o)=>take(o,folded(airframeOf(s).gear[i]).stay.upper)},
    {id:"SideStay"+side+"2",name:stayName,text:STAY_TEXT,fitted:true,to:[leg,foot],pivot:elbow,axis:pin,pose:(s,o)=>take(o,folded(airframeOf(s).gear[i]).stay.lower)},
    {id:"MLGLockStay"+side+"2",name:name+"鎖撐",text:STAY_TEXT,fitted:true,to:["SideStay"+side+"1",hook],pivot:hook,axis:pin,pose:(s,o)=>take(o,folded(airframeOf(s).gear[i]).lock.upper)},
    {id:"MLGLockStay"+side+"1",name:name+"鎖撐",text:STAY_TEXT,fitted:true,to:[leg,lug],pivot:middle,axis:pin,pose:(s,o)=>take(o,folded(airframeOf(s).gear[i]).lock.lower)},
    {id:"MLGLockstayActuator"+side+"1",name:name+"解鎖致動器",text:"收起落架時先把鎖撐拉開。",fitted:true,to:["SideStay"+side+"1",cup],pivot:cup,axis:pin,pose:(s,o)=>take(o,folded(airframeOf(s).gear[i]).jack.body)},
    {id:"MLGLockstayActuator"+side+"2",name:name+"解鎖致動器",text:"收起落架時先把鎖撐拉開。",fitted:true,to:["MLGLockStay"+side+"2",rod],pivot:cup,axis:pin,pose:(s,o)=>take(o,folded(airframeOf(s).gear[i]).jack.rod)},
    {id:"MLGWingDoor"+side+"2",with:["MLGWingDoor"+side+"2.Inner"],name:"起落架艙門",text:"跟著支柱開合的小蓋板。"+DOOR_TEXT,pivot:panel,axis:panelAxis,pose:(s,o)=>{o.angle=-HINGED_PANEL*legAt(s,i);}},
    {id:"MLGGearDoor"+side,with:["MLGGearDoor"+side+".Inner"],name:"主起落架艙門",text:"由綠液壓系統打開讓支柱通過，然後再關上，所以停機時是關著的。機務可以在地面打開，最多 84 度，離地只剩 0.14 公尺（公布值）。",door:"wells",pivot:doorPin,axis:doorAxis,pose:(s,o)=>{o.angle=-MAIN_DOOR*doorAt(s,i);}},
    {id:"GearLDoorActuator"+side,name:"艙門致動器",text:"用液壓推開主起落架艙門。",pivot:jack,axis:doorAxis,pose:(s,o)=>take(o,pushed(doorAt(s,i)).body)},
    {id:"GearLDoorActuatorRod"+side,name:"艙門致動器",text:"用液壓推開主起落架艙門。",to:["MLGGearDoor"+side,eye],pivot:jack,axis:doorAxis,pose:(s,o)=>take(o,pushed(doorAt(s,i)).rod)}
  ];
}

function noseGear(){
  const from=at(-13.3241,0,-2.01238),swing=(q,k)=>turnedAbout(q,from,ACROSS,-NOSE_UP*k),leg="NLGFitting",lower="NLGFittingLower";
  const base=at(-14.6646,0,-1.17297),elbow=at(-13.9746,0,-2.23817),foot=at(-13.6434,0,-2.7498),hook=at(-13.9064,0,-2.24031),middle=at(-13.701,0,-2.16679),lug=at(-13.5173,0,-2.09164);
  const stay=knee({base,elbow,end:foot,normal:ACROSS,side:1}),lock=knee({base:hook,elbow:middle,end:lug,normal:ACROSS,side:1});
  const folded=remember(leg=>{
    const s=stay(base,swing(foot,1-leg)),hung=add(turnedAbout(hook,elbow,s.lower.axis,s.lower.angle),s.lower.shift);
    return {stay:s,lock:lock(hung,swing(lug,1-leg))};
  });
  const text="可轉向的減震支柱，上面裝有滑行燈和起飛燈，向前收進機鼻。";
  const doors=[["L",1],["R",-1]].flatMap(([side,sign])=>{
    const p=(x,y,z)=>at(x,-sign*y,z),front=p(-15.6204,.52,-2.00992),hinge=unit(sub(p(-13.8945,.52,-2.15419),front)).map(x=>x*sign);
    return [
      {id:"NLGForewardDoor"+side,with:["NLGForewardDoor"+side+".Inner"],name:"前起落架前艙門",text:"由綠液壓系統打開讓支柱通過，然後再關上，所以停機時是關著的。",pivot:front,axis:hinge,
        pose:(s,o)=>{const k=doorAt(s,0);o.angle=-NOSE_DOOR*k;o.y=LIFT*k;}},
      {id:"NLGAftDoor"+side,with:["NLGAftDoor"+side+".Inner"],name:"前起落架後艙門",text:"由支柱帶動，起落架放下時一直開著。",pivot:p(-13.4018,.518,-2.17508),axis:[-sign,0,0],
        pose:(s,o)=>{const k=Math.min(1,legAt(s,0)/AFT_SHARE);o.angle=AFT_DOOR*k;o.y=LIFT*k;}}
    ];
  });
  return [
    {id:leg,with:["NLGFittingPanel"],name:"前起落架",text,pivot:from,axis:ACROSS,pose:(s,o)=>{o.angle=-NOSE_UP*(1-legAt(s,0));}},
    {id:lower,on:leg,name:"前起落架轉向座",text:"液壓從這裡轉動鼻輪，最多左右各 75 度。",moves:["noseWheel"],pivot:at(-13.5256,0,-3.11144),axis:unit(sub(at(-13.5725,0,-3.42216),at(-13.5256,0,-3.11144))),
      pose:(s,o)=>{o.angle=within("noseWheel",airframeOf(s).noseWheel);}},
    ...strutParts(STRUTS[2],{on:lower,i:0,axle:at(-13.6545,0,-3.96094),leg:"鼻輪"}),
    {id:"NLGDragStrutAssembly1",name:"前起落架阻力撐桿",text:STAY_TEXT,to:["NLGDragStrutAssembly2",elbow],pivot:base,axis:ACROSS,pose:(s,o)=>take(o,folded(legAt(s,0)).stay.upper)},
    {id:"NLGDragStrutAssembly2",name:"前起落架阻力撐桿",text:STAY_TEXT,to:[leg,foot],pivot:elbow,axis:ACROSS,pose:(s,o)=>take(o,folded(legAt(s,0)).stay.lower)},
    {id:"NLGLockStay2",name:"前起落架鎖撐",text:STAY_TEXT,to:["NLGDragStrutAssembly2",hook],pivot:hook,axis:ACROSS,pose:(s,o)=>take(o,folded(legAt(s,0)).lock.upper)},
    {id:"NLGLockStay1",name:"前起落架鎖撐",text:STAY_TEXT,to:[leg,lug],pivot:middle,axis:ACROSS,pose:(s,o)=>take(o,folded(legAt(s,0)).lock.lower)},
    ...doors
  ];
}

/**
 * How far the doors that hang on leg i are shut, 0 to 1: they take on the light of the skin around them over the last
 * part of the way, when they are nearly level with it.
 */
export function doorsShut(state,i){const k=1-Math.min(1,legAt(state,i)/.25);return k*k*(3-2*k);}

/** What hangs on the walls of the main wheel wells, made in scripts/aircraft/wells.mjs. It shows while one of the big doors is open. */
const fittings={id:"WellFittings",later:true,fitted:true,name:"主輪艙的液壓設備",text:"蓄壓器、閥塊、濾清器與管線，供起落架、煞車和舵面使用。樣子與位置為示意。",door:"wells",moves:[],pivot:[15,-1.5,0],axis:ACROSS,
  shows:s=>doorAt(s,1)>0||doorAt(s,2)>0,pose(){}};
/** Every part of the landing gear, in the form of the table in aircraft-parts.mjs. */
export const GEAR_PARTS=[...mainGear("L",1,1),...mainGear("R",-1,2),...noseGear(),fittings].map(part=>({moves:["gear"],...part}));
