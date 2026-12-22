// SPDX-License-Identifier: GPL-2.0-only
// 按鍵行程、旋鈕角度、告示燈與 FCU 數字窗的純邏輯（不依賴 three，可在 Node 測試）。
// 角度、行程方向與燈號條件依 FlightGear A320-family 的 Models/FlightDeck/a320.flightdeck.xml（GPL-2.0）。
import {CONTROL_LABELS,hasAc,hasDc,effectiveLighting} from "./sim.mjs";

const OVERHEAD_PUSH=[-.36500,.93101,0]; // XML translate axis (-.13646,0,.904695)→(-.14011,0,.914005)
const GLARESHIELD_PUSH=[-.96043,-.27854,0]; // XML (-.366265,·,.481225)→(-.375885,·,.478435)
const button=(push,travel,denied=false)=>({kind:"button",push,travel,denied});
const turn=(kind,angle,denied=false)=>({kind,angle,denied});
const lightKnob=key=>turn("knob",s=>-125+250*s.lights[key]);
// XML 的頂板按鍵行程為 0.75 mm、遮光罩按鍵 1.5 mm；手機上看不出來，這裡刻意放大。
const OVERHEAD_TRAVEL=.0022,GLARESHIELD_TRAVEL=.0024;
const overhead=()=>button(OVERHEAD_PUSH,OVERHEAD_TRAVEL);
// 角度採右手定則。XML 的大小照用；撥桿與停留煞車的正負號以面板印字（ON／TEST／BRT 在後方、PARK BRK ON 為順時針）校正並經截圖確認。
export const CONTROL_MOTION=Object.freeze({
BatteryBtn1:overhead(),BatteryBtn2:overhead(),ExtPwrBtn:overhead(),
APUMasterBtn:overhead(),APUStartBtn:overhead(),APUGenBtn:overhead(),APUBleedBtn:overhead(),
fd1:button(GLARESHIELD_PUSH,GLARESHIELD_TRAVEL),fd2:button(GLARESHIELD_PUSH,GLARESHIELD_TRAVEL),
ap1:button(GLARESHIELD_PUSH,GLARESHIELD_TRAVEL,true),
IR1ModeKnb:turn("knob",s=>s.ir[0]?0:-35),IR2ModeKnb:turn("knob",s=>s.ir[1]?0:-35),IR3ModeKnb:turn("knob",s=>s.ir[2]?0:-35),
BeaconLtSwtch:turn("switch",s=>s.beacon?-30:30),SeatBeltSwtch:turn("switch",s=>s.seatbelts?-30:30),
DomeLtSwtch:turn("switch",s=>(1-s.dome)*30),AnnunciatorLtSwtch:turn("switch",s=>(1-s.annunciator)*30),
OHPMarkLtKnb:lightKnob("overhead"),integ_lt:lightKnob("panel"),flood_lt_main:lightKnob("flood"),flood_lt_ped:lightKnob("pedestalFlood"),
ParkBrk:turn("lever",s=>s.parkingBrake?-90:0),
"spd-sel":turn("encoder",null),hdg_sel:turn("encoder",null),"alt-sel":turn("encoder",null),
// 引擎系統未實作：只做「推了但推不動」的小幅回彈，不留在新位置。
Lcutoff:turn("guarded",()=>0,true),Rcutoff:turn("guarded",()=>0,true),eng_mode:turn("guarded",()=>0,true)
});
export const NUDGE_DEG=6,DETENT_DEG=11.25;

const controlIds=Object.keys(CONTROL_LABELS).sort((a,b)=>b.length-a.length);
/** 回傳部件所屬控制器；字尾僅限燈號（1F、2O…）、.mark 與 _led。 */
export function ownerOf(name){
  if(Object.hasOwn(CONTROL_LABELS,name))return name;
  for(const id of controlIds)if(name.startsWith(id)&&/^(?:[A-Za-z0-9]{1,3}|\.mark|_led)$/.test(name.slice(id.length)))return id;
  return null;
}
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
/** 轉軸：優先使用資產的真實軸；缺少時退回包圍盒中心與面板法線。 */
export function axisFor(id,meta){
  const found=meta?.axes?.[id]||meta?.axes?.[id+".axis"];
  const ok=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
  if(found&&ok(found.pivot)&&ok(found.direction)&&Math.hypot(...found.direction)>1e-6)
    return {pivot:found.pivot.slice(),direction:unit(found.direction),fallback:false};
  const part=meta?.parts?.find?.(p=>p.name===id);
  if(!part||!ok(part.min)||!ok(part.max))return null;
  const pivot=part.min.map((v,i)=>(v+part.max[i])/2);
  const direction=pivot[1]>.8?unit(OVERHEAD_PUSH):pivot[1]>.3?unit(GLARESHIELD_PUSH):[-.165,-.986,0];
  return {pivot,direction:unit(direction),fallback:true};
}
/** 右手定則旋轉矩陣（列優先），寫入 out。 */
export function rotationInto(out,axis,degrees){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a),t=1-c,[x,y,z]=axis;
  out[0]=t*x*x+c;out[1]=t*x*y-s*z;out[2]=t*x*z+s*y;
  out[3]=t*x*y+s*z;out[4]=t*y*y+c;out[5]=t*y*z-s*x;
  out[6]=t*x*z-s*y;out[7]=t*y*z+s*x;out[8]=t*z*z+c;
  return out;
}
/** 與幀率無關的指數趨近；距離夠小時直接到位，讓動畫能真正結束。 */
export function approach(current,target,dt,tau,snap){
  const next=target+(current-target)*Math.exp(-dt/tau);
  return Math.abs(next-target)<=snap?target:next;
}
export const PRESS_HOLD=.085;

const FCU=[["speed",1],["heading",1],["altitude",1000]];
/** 目標值改變時旋鈕要轉幾度；順時針為增加。航向跨 360 取短邊，單次最多半圈。 */
export function encoderTurn(key,from,to){
  let delta=to-from;
  if(key==="heading")delta=((delta+540)%360+360)%360-180;
  const step=FCU.find(f=>f[0]===key)[1];
  return Math.max(-180,Math.min(180,delta/step*DETENT_DEG));
}
export const ENCODERS=Object.freeze({"spd-sel":"speed",hdg_sel:"heading","alt-sel":"altitude"});

/** 告示燈是否點亮。沒有對應模擬的 FAULT／MASTER WARN 等只在 ANN LT TEST 亮。 */
const LAMPS={
BatteryBtn12O:s=>hasDc(s)&&!s.batteries[0],BatteryBtn22O:s=>hasDc(s)&&!s.batteries[1],
// 地面電源接上插座時 AVAIL 由外部電源本身點亮，冷艙也看得到。
ExtPwrBtn1A:s=>s.externalConnected&&!s.externalPower,ExtPwrBtn2O:s=>s.externalConnected&&s.externalPower,
APUMasterBtn2O:s=>hasDc(s)&&s.apuMaster,
APUStartBtn1A:s=>hasDc(s)&&s.apuAvailable,APUStartBtn2O:s=>hasDc(s)&&s.apuStarting,
APUGenBtn2O:s=>hasDc(s)&&!s.apuGenerator,APUBleedBtn2O:s=>hasDc(s)&&s.apuBleed,
fd1_led:s=>hasAc(s)&&s.fd[0],fd2_led:s=>hasAc(s)&&s.fd[1]
};
/** FCU 視窗固定顯示「選定」模式的標籤；代管（managed）圓點、MACH、TRK、FPA 未實作。 */
const FCU_SELECTED=new Set(["spd.ind","hdg.ind","hdg2.ind","alt.ind","lvlch.ind","vs.ind","vs.ind.001","vs.dash"]);
export const FCU_PARTS=Object.freeze([...FCU_SELECTED,"mach.ind","trk.ind","trk2.ind","fpa.ind","fpa.ind.001","spd.fmgc","lat.fmgc","ver.fmgc","spd.dash","lat.dash"]);
export const lampTest=s=>hasDc(s)&&effectiveLighting(s).annunciator==="TEST";
export function lampOn(name,state){
  if(FCU_PARTS.includes(name))return hasAc(state)&&(lampTest(state)?name!=="spd.dash"&&name!=="lat.dash":FCU_SELECTED.has(name));
  if(lampTest(state))return true;
  return !!LAMPS[name]?.(state);
}
export const KNOWN_LAMPS=Object.freeze(Object.keys(LAMPS));

/** FCU 數字窗：選定的速度、航向、高度（目標值，不是飛機狀態）。無 AC 時全暗。 */
export function fcuDigits(state){
  if(!hasAc(state))return "           ";
  if(lampTest(state))return "88888888888";
  return String(state.speed).padStart(3,"0")+String(state.heading).padStart(3,"0")+String(state.altitude).padStart(5,"0");
}
export const GLYPHS="0123456789- ";
// 七段：a 上、b 右上、c 右下、d 下、e 左下、f 左上、g 中
export const SEGMENTS=Object.freeze({0:"abcdef",1:"bc",2:"abdeg",3:"abcdg",4:"bcfg",5:"acdfg",6:"acdefg",7:"abc",8:"abcdefg",9:"abcdfg","-":"g"," ":""});
// XML <text> 的位置，y 下移 0.7 mm 以避開上方標籤（x、y、z 公尺；FG 的 y 向右等於本模型的 -z）。
export const DIGIT_WINDOWS=Object.freeze([
{center:[-.377,.5018,.08943],count:3},{center:[-.377,.5018,.04941],count:3},{center:[-.377,.5018,-.0432],count:5}]);
export const DIGIT_SIZE=Object.freeze({pitch:.0060,width:.0056,height:.0066});
/** 11 個數字方塊的頂點（左上、右上、左下、右下）。面板法線 (.960,.279,0)。 */
export function digitPositions(){
  const out=new Float32Array(11*12),up=[GLARESHIELD_PUSH[1],-GLARESHIELD_PUSH[0],0];
  let o=0;
  for(const {center,count} of DIGIT_WINDOWS)for(let i=0;i<count;i++){
    const right=(i-(count-1)/2)*DIGIT_SIZE.pitch;
    for(const [h,v] of [[-.5,.5],[.5,.5],[-.5,-.5],[.5,-.5]]){
      const v1=v*DIGIT_SIZE.height;
      out[o++]=center[0]+up[0]*v1;out[o++]=center[1]+up[1]*v1;out[o++]=center[2]-right-h*DIGIT_SIZE.width;
    }
  }
  return out;
}
/** 依字串更新 UV；回傳是否有變。 */
export function writeDigitUvs(out,text){
  let changed=false;
  for(let i=0;i<11;i++){
    const g=Math.max(0,GLYPHS.indexOf(text[i])),u0=g/GLYPHS.length,u1=(g+1)/GLYPHS.length,o=i*8;
    if(out[o]===Math.fround(u0)&&out[o+2]===Math.fround(u1))continue;
    out[o]=u0;out[o+1]=1;out[o+2]=u1;out[o+3]=1;out[o+4]=u0;out[o+5]=0;out[o+6]=u1;out[o+7]=0;changed=true;
  }
  return changed;
}

// fd_buttons.png（1024 正規化座標）中「點亮狀態」燈號的範圍：u0,v0,u1,v1。最後一項是音量鈕接收中的白色亮面。
export const LAMP_RECTS=Object.freeze([
[0,0,384.5,131.5],[384,64.5,448,128.5],[512,0,640,33],[773,0,828,26],[836,0,1009,126],
[650,70,695,115],[779,107,792,119],[968,124,1015,144],[848,136,942,184],[64,191.5,833,256.5],
[109,565,189,622]]);
const within=(rects,u,v)=>{
  const x=u*1024,y=v*1024;
  for(const r of rects)if(x>=r[0]&&y>=r[1]&&x<=r[2]&&y<=r[3])return true;
  return false;
};
export const isLampUv=(u,v)=>within(LAMP_RECTS,u,v);
// fd_glare.png 中未模擬的亮面：RMP NAV 鍵點亮的白片、起落架手柄紅色箭頭。兩者平時不顯示。
export const UNLIT_LABEL_RECTS=Object.freeze([[672,1008,701,1020],[538,887,551,919]]);
export const isUnlitLabelUv=(u,v)=>within(UNLIT_LABEL_RECTS,u,v);
/** 把三角形索引分成一般與燈號兩組；uvAt(i,out) 寫入最終貼圖座標。 */
export function splitLampTriangles(index,uvAt,test=isLampUv){
  const lamp=[],rest=[],uv=[0,0];
  const inside=i=>{uvAt(i,uv);return test(uv[0],uv[1]);};
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    (inside(a)&&inside(b)&&inside(c)?lamp:rest).push(a,b,c);
  }
  return {lamp,rest};
}

/** 震動樣式（毫秒）。 */
export const HAPTICS=Object.freeze({button:12,switch:16,knob:8,encoder:6,lever:24,denied:[8,40,8]});
export function hapticFor(id){const m=CONTROL_MOTION[id];return !m?null:m.denied?HAPTICS.denied:HAPTICS[m.kind];}

/** 著色器用的燈光量。白天自發光被日光蓋過，因此降低；master 為 UI 滑桿覆寫（0–1 或 null）。 */
export function lampLevels(state,{isNight=false,panel=null,flood=null}={},out={}){
  const l=effectiveLighting(state),ac=hasAc(state),dc=hasDc(state),k=isNight?1:.18;
  out.panel=(ac?panel??l.panel:0)*k;out.overhead=(ac?panel??l.overhead:0)*k;
  out.flood=(dc?flood??l.flood:0)*k;out.pedestalFlood=(dc?flood??l.pedestalFlood:0)*k;
  out.dome=l.dome*k;out.annunciator=l.annunciator==="DIM"?.4:1;
  return out;
}
