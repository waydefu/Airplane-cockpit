// SPDX-License-Identifier: GPL-2.0-only
// Movable parts for aircraft-parts.mjs: the radome, the doors of the APU and the small covers behind which the ground crew
// connects fuel, air, water and hydraulics. Pure, no three.js.
//
// Published by Airbus (Aircraft Characteristics 5-4 and 2-10): where each connection is and its size, 65 degrees for the
// radome. By eye (示意): size of the covers, that small ones hinge in front, 100 degrees, what lies behind them, and
// where the APU doors begin and end.
import {ACCESS} from "./access-logic.mjs";
import {withInside} from "./access-parts.mjs";

/**
 * x, z: where the skin is cut, metres. hinge: two points on the skin, in the order that makes a positive turn open it.
 * depth: of the space behind. scripts/aircraft/hatches.mjs cuts them and compares the hinge with the skin.
 */
export const HATCHES=Object.freeze({
  fuelPanel:{x:[13.62,13.98],z:[-1.86,-1.66],hinge:[[13.62,-2.1581,-1.66],[13.62,-1.885,-1.86]],open:100,depth:.09,on:"Fuselage",text:"加油員在這裡看三個油箱的油量、設定要加到多少。位置為公布值，面板的樣子為示意，數字不會動。"},
  fuelPort:{x:[15.14,15.38],z:[-9.95,-9.71],hinge:[[15.14,-.4029,-9.71],[15.14,-.3723,-9.95]],open:100,depth:.10,on:"Wings",text:"加油車的油管接在這裡，2.5 吋的標準接頭，每分鐘最多約 1,250 公升（公布值）。加油車來時由加油員打開。蓋子的外形為示意。"},
  airLow:{x:[9.95,10.29],z:[.94,1.26],hinge:[[9.95,-2.1123,1.26],[9.95,-2.1787,.94]],open:100,depth:.12,on:"Fuselage",text:"空調車由這個 8 吋接頭把冷氣或暖氣送進客艙（公布值）。蓋子與裡面的外形為示意，目前沒有空調車。"},
  airHigh:{x:[10.55,10.75],z:[.74,.94],hinge:[[10.55,-2.2827,.94],[10.55,-2.2852,.74]],open:100,depth:.10,on:"Fuselage",text:"APU 不能用時，氣源車由這個 3 吋接頭供應壓縮空氣來啟動引擎（公布值）。蓋子與裡面的外形為示意，目前沒有氣源車。"},
  water:{x:[28.80,29.14],z:[.16,.44],hinge:[[28.80,-1.0985,.44],[28.80,-1.1556,.16]],open:100,depth:.10,on:"Fuselage",text:"清水車由這裡加滿 200 公升的水箱（公布值）。清水和污水分開作業，避免污染。蓋子與裡面的外形為示意，目前沒有清水車。"},
  toilet:{x:[28.77,29.17],z:[-.96,-.64],hinge:[[28.77,-1.0344,-.64],[28.77,-.8317,-.96]],open:100,depth:.12,on:"Fuselage",text:"大的是 4 吋排放口，小的是 1 吋沖洗口，污水箱 177 公升（公布值）。蓋子與裡面的外形為示意，目前沒有污水車。"},
  hydGreen:{x:[16.62,17.06],z:[1.13,1.39],hinge:[[16.62,-2.2552,1.39],[16.62,-2.2988,1.13]],open:100,depth:.11,on:"Fuselage",text:"機務在這裡接地面液壓車、補充綠系統的液壓油。位置為公布值，裡面為示意。"},
  hydYellow:{x:[16.62,17.06],z:[-1.39,-1.13],hinge:[[16.62,-2.2988,-1.13],[16.62,-2.2525,-1.39]],open:100,depth:.11,on:"Fuselage",text:"黃系統的地面接頭。沒有電力時，也可以用手搖泵打開貨艙門。位置為公布值，裡面為示意，手搖泵不會動。"},
  hydBlue:{x:[17.67,18.11],z:[1.13,1.39],hinge:[[17.67,-2.1912,1.39],[17.67,-2.2265,1.13]],open:100,depth:.11,on:"Fuselage",text:"藍系統的地面接頭。位置為公布值，裡面為示意。"},
  oxygen:{x:[1.02,1.22],z:[1.06,1.22],hinge:[[1.02,-1.5828,1.22],[1.02,-1.7098,1.06]],open:100,depth:.08,on:"Fuselage",text:"補充駕駛艙氧氣瓶的接頭。純氧遇到油會起火，加油時不做這件事。位置為公布值，裡面為示意。"},
  apuL:{x:[32.66,34.07],z:[0,.5],hinge:[[34.07,.459,.5],[32.66,-.0644,.5]],open:100,on:"Fuselage",text:"左右兩片往下打開，裡面是輔助動力單元（APU），防火牆把它和機身隔開。前後位置與角度為示意。"},
  apuR:{x:[32.66,34.07],z:[-.5,0],hinge:[[32.66,-.0671,-.5],[34.07,.464,-.5]],open:100,on:"Fuselage",text:"左右兩片往下打開，裡面是輔助動力單元（APU），防火牆把它和機身隔開。前後位置與角度為示意。"}
});
/** The joint of the radome: a plane across the nose, metres. */
export const RADOME=Object.freeze({x:-1.32,top:.2105,bottom:-1.626,open:65});

const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);},AFT=[1,0,0];
/** Part id of a cover, and of what is behind it. */
export const hatchId=id=>"Hatch"+id[0].toUpperCase()+id.slice(1),bayId=id=>/^apu/.test(id)?"BayApu":"Bay"+id[0].toUpperCase()+id.slice(1);
const cover=([id,{hinge:[a,b],open,text}])=>({
  id:hatchId(id),fitted:true,name:ACCESS[id].name,text,door:id,pivot:a,axis:unit(b.map((v,k)=>v-a[k])),pose:(s,out)=>{out.angle=open*s.access.at[id];}
});
/** Drawn only while its cover is open. */
const bay=([id,{hinge,text}])=>({id:bayId(id),fitted:true,later:true,under:[id],name:ACCESS[id].name.replace(/蓋$/,""),text,door:id,pivot:hinge[0],axis:AFT,pose(){}});
const small=Object.entries(HATCHES).filter(([id])=>!/^apu/.test(id));

/** Under one open door of the APU the other is seen from inside. */
const APU=["apuL","apuR"];
export const SERVICE_PARTS=[
  ...Object.entries(HATCHES).flatMap(entry=>withInside(cover(entry),/^apu/.test(entry[0])?APU:undefined)),...small.map(bay),
  {id:"BayApu",fitted:true,later:true,under:APU,name:"輔助動力單元（APU）",text:"一具小渦輪引擎，在地面供電並提供引氣。進氣從前方的進氣門來，廢氣由尾錐末端排出。外形為示意。",pivot:[33.3,.5,0],axis:AFT,pose(){}},
  ...withInside({id:"Radome",fitted:true,name:ACCESS.radome.name,door:"radome",text:"機鼻的複合材料外罩，雷達波可以穿過。機務檢查天線時往上掀開 65 度（公布值），平常由扣件鎖住。",
    pivot:[RADOME.x,RADOME.top,0],axis:[0,0,-1],pose:(s,out)=>{out.angle=RADOME.open*s.access.at.radome;}}),
  {id:"BayRadome",fitted:true,later:true,under:["radome"],name:"氣象雷達天線",text:"平板天線左右掃描，把前方的雨區畫在導航螢幕上；下面的長條是下滑道天線。外形為示意，天線不會動。",door:"radome",pivot:[RADOME.x,-.7,0],axis:AFT,pose(){}}
];
