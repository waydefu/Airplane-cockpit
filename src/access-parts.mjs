// SPDX-License-Identifier: GPL-2.0-only
// Movable parts for aircraft-parts.mjs that open by hand or by themselves on the outside: fan cowls with their struts,
// oil doors, the ram air turbine, the outflow valve and the vanes for the angle of attack. Pure, no three.js.
//
// Published by Airbus: where the fan cowls begin and end, that they hinge at the pylon, where the oil doors are (438BR,
// 448BR), the flag on the left cowl. Angles of the LEAP-1A cowls are not published: 示意, after its sister engines (40 and
// 55 degrees on the CFM56). Turbine and outflow valve move as in the upstream model (fuselage.xml), a simulator's figures.
import {ACCESS} from "./access-logic.mjs";
import {fit,fitHinge} from "./aircraft-fit.mjs";
import {at,remember,take} from "./aircraft-gear.mjs";
import {actuator,turnedAbout} from "./aircraft-linkage-logic.mjs";
import {airframeOf,within} from "./aircraft-moves-logic.mjs";

const AFT=[1,0,0],RIGHT=[0,0,-1],RAD=Math.PI/180;
/** Middle of an engine, i 0 left and 1 right. */
const centre=i=>fitHinge("FanLEAPL",at(-6.733,(i?1:-1)*5.631,-2.330),AFT).pivot;
/**
 * The cowls, in metres aft and in degrees around the engine from the top, to the left positive. Both engines are the same,
 * not mirrored. scripts/aircraft/cowls.mjs cuts the nacelle there.
 */
export const COWL=Object.freeze({front:9.48,rear:11.06,hinge:14,radius:1.245,open:55,centres:[centre(0),centre(1)]});
/** On the right cowl of both engines. The size is by eye (示意). */
export const OIL_DOOR=Object.freeze({front:9.98,rear:10.36,top:-74,bottom:-91.5,radius:1.29,open:90});
/** Point beside an engine. */
export const around=(i,x,degrees,radius)=>{const [,y,z]=COWL.centres[i];return [x,y+radius*Math.cos(degrees*RAD),z+radius*Math.sin(degrees*RAD)];};
/** Struts of each cowl: x, then degrees and radius of the pin on the fan case and of the one on the closed cowl. */
export const STRUT=Object.freeze({x:[9.66,10.86],base:[80,1.09],pin:[116,1.2]});

/** The inner side of a cover: a part of its own on it, so that it costs nothing while the covers through which it is seen are closed. */
export const insideOf=({id,pivot,axis,name,text,door},under)=>({id:id+"Inside",with:[id+".Inner"],on:id,under,fitted:true,name,text,door,pivot,axis,pose(){}});
export const withInside=(part,under=[part.door])=>[part,insideOf(part,under)];

/** What gives a view under the cowls of an engine. */
const covers=i=>["cowl"+(i+1)+"L","cowl"+(i+1)+"R","oil"+(i+1)];
const cowl=(i,side,sign)=>{
  const key="cowl"+(i+1)+side,id="FanCowl"+(i+1)+side,pivot=around(i,COWL.front,sign*COWL.hinge,COWL.radius),name=ACCESS[key].name;
  const angle=s=>-sign*COWL.open*s.access.at[key];
  const struts=STRUT.x.flatMap((x,n)=>{
    const base=around(i,x,sign*STRUT.base[0],STRUT.base[1]),end=around(i,x,sign*STRUT.pin[0],STRUT.pin[1]),push=actuator({base,end,normal:AFT});
    const solved=remember(turn=>push(base,turnedAbout(end,pivot,AFT,turn))),about={fitted:true,later:true,under:[key],name:"風扇罩撐桿",text:"罩子打開後把它撐住，拉長到底會自己鎖住。數量與粗細為示意。",door:key,pivot:base,axis:AFT};
    return [{id:"CowlStrut"+(i+1)+side+n,...about,pose:(s,out)=>take(out,solved(angle(s)).body)},{id:"CowlStrutRod"+(i+1)+side+n,...about,to:[id,end],pose:(s,out)=>take(out,solved(angle(s)).rod)}];
  });
  const skin={
    id,fitted:true,name,door:key,pivot,axis:AFT,pose:(s,out)=>{out.angle=angle(s);},
    text:"機務檢查引擎時，鬆開最下緣的扣件，再往外往上掀開。前後位置為公布值，打開 55 度為示意。扣件上有感測器：沒關好時，上方螢幕顯示 ENG "+(i+1)+" FAN COWL NOT CLSD。"
  };
  return [skin,insideOf(skin,covers(i)),...struts]; // under an open one the closed one opposite is seen from inside
};
const oilDoor=i=>({
  id:"OilDoor"+(i+1),on:"FanCowl"+(i+1)+"R",fitted:true,name:ACCESS["oil"+(i+1)].name,door:"oil"+(i+1),
  text:"機務由這裡看滑油油位、補充滑油，不必打開整片風扇罩。編號 4"+(3+i)+"8BR 與大約位置為公布值，大小與打開的角度為示意。",
  pivot:around(i,OIL_DOOR.front,OIL_DOOR.top,OIL_DOOR.radius),axis:AFT,pose:(s,out)=>{out.angle=OIL_DOOR.open*s.access.at["oil"+(i+1)];}
});
/** The small flag that comes out of the left cowl while its front latch is open. */
const flag=i=>({
  id:"CowlFlag"+(i+1),on:"FanCowl"+(i+1)+"L",fitted:true,name:"風扇罩未扣警告旗",door:"cowl"+(i+1)+"L",
  text:"左側風扇罩的前扣件沒扣好時，這片小旗會彈出來，讓繞機檢查的人看到。有這片旗為公布的事實，位置、大小和顏色為示意。",
  pivot:around(i,9.72,150,1.262),axis:AFT,pose:(s,out)=>{out.angle=-80*Math.min(1,s.access.at["cowl"+(i+1)+"L"]*8);}
});

/**
 * What stands under the cowls. It does not move: it is a part so that it is drawn only while a cover is open, and so that both
 * engines share one shape in the file (`like`). Made in scripts/aircraft/accessories.mjs.
 */
const UNDER=[
  ["FanCase","風扇機匣","圍住風扇的環，葉片斷裂時要能擋住碎片。肋條與螺栓的樣子為示意。"],
  ["Gearbox","附件齒輪箱","由引擎的高壓轉子帶動，再帶動發電機、液壓泵、燃油泵和滑油泵。外形與位置為示意。"],
  ["OilTank","滑油箱","加滿是 23.45 公升（公布值）。側面的玻璃看油位，上面是加油口。外形為示意，油位沒有模擬。"],
  ["EngineStarter","啟動機","用引氣吹動，帶動齒輪箱讓引擎開始轉。外形與位置為示意。"],
  ["EngineGenerator","整合驅動發電機（IDG）","把變動的引擎轉速變成固定轉速，發出 115 伏特、400 赫茲的交流電。外形與位置為示意。"],
  ["EnginePump","液壓泵","由齒輪箱帶動。1 號引擎供綠系統，2 號引擎供黃系統。外形與位置為示意。"],
  ["EngineComputer","控制電腦","兩個通道互相備援，控制燃油、點火和可動葉片。外形與位置為示意。"],
  ["EnginePipes","管線","引氣、燃油和滑油管。走法為示意，沒有照真機一條條畫。"],
  ["EngineHarness","線束","把感測器和各部件接到引擎控制電腦。走法為示意。"],
  ["CowlFrame","風扇罩後方的隔框","風扇罩關上時靠在這圈框上。外形為示意。",true]
];
const units=i=>UNDER.map(([id,name,text,own])=>({
  id:id+(i+1),fitted:true,later:true,under:covers(i),name:(i+1)+" 號引擎"+name,text,pivot:COWL.centres[i],axis:AFT,...(i&&!own&&{like:id+"1"}),pose(){}
}));

// ---- ram air turbine: both doors open first, then the arm swings down
const TURBINE="失去全部主要電力時自動放出，由氣流吹動，驅動藍液壓系統。在這裡是機務在地面放下來檢查，不供壓力；放下後葉片離地只有 0.64 公尺（公布值）。開門與放下的角度取自模擬器模型，次序與快慢為示意。";
const share=(a,b,x)=>{const k=Math.max(0,Math.min(1,(x-a)/(b-a)));return k*k*(3-2*k);};
const line=(object,x1,y1,z1,x2,y2,z2)=>{const p=at(x1,y1,z1),q=at(x2,y2,z2),d=q.map((v,k)=>v-p[k]),l=Math.hypot(...d);return fitHinge(object,p,d.map(v=>v/l));};
const turbineDoor=(side,degrees,axis)=>({
  id:"RatDoor"+side,fitted:true,name:"衝壓空氣渦輪艙門",text:TURBINE,door:"rat",...line("RatDoor"+side,...axis),pose:(s,out)=>{out.angle=degrees*share(0,.45,s.access.at.rat);}
});
const turbine={
  id:"Rat",with:["RatSpinner"],fitted:true,later:true,under:["rat"],name:"衝壓空氣渦輪",text:TURBINE,door:"rat",...line("Rat",-2.58751,-1.68915,-2.20464,-2.58751,-1.59255,-2.23052),
  pose:(s,out)=>{out.angle=90*(1-share(.4,1,s.access.at.rat));}
};

// ---- outflow valve and vanes
const VALVE="客艙壓力由它控制：在地面全開，起飛後慢慢關小。";
const flap=(n,degrees,axis)=>({id:"OutflowValveDoor"+n,fitted:true,name:"排氣活門",text:VALVE,moves:["outflow"],...line("OutflowValveDoor"+n,...axis),pose:(s,out)=>{out.angle=degrees*within("outflow",airframeOf(s).outflow);}});
const vane=(id,x,y,z)=>({
  id,fitted:true,name:"攻角感測器",text:"隨氣流轉動的小葉片，量測機身與氣流的夾角；沒有風時停在原來的角度。飛行時會加熱，靠近時要小心。",moves:["alpha"],
  pivot:fit(id,at(x,y,z)),axis:RIGHT,pose:(s,out)=>{out.angle=-within("alpha",airframeOf(s).alpha);}
});

export const ACCESS_PARTS=[
  ...[0,1].flatMap(i=>[...cowl(i,"L",1),...cowl(i,"R",-1),...withInside(oilDoor(i),covers(i)),flag(i),...units(i)]),
  ...withInside(turbineDoor("L",-105,[-3.55938,-1.75372,-2.21517,-2.56435,-1.75542,-2.20495])),...withInside(turbineDoor("R",135,[-3.55938,-1.53239,-2.3598,-2.56435,-1.53327,-2.35378])),turbine,
  flap(1,-75,[9.86024,1.53631,-.93133,9.86015,1.34027,-1.19836]),flap(2,75,[10.197,1.27348,-1.19836,10.1971,1.49002,-.931125]),
  vane("AOASensorL1",-11.0935,-1.97097,-.27039),vane("AOASensorR",-11.0935,1.96202,-.27039),vane("AOASensorL2",-12.0842,-1.81232,-.98641)
];
