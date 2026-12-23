// SPDX-License-Identifier: GPL-2.0-only
// What each display shows and when it must be repainted; draws PFD, ND and MCDU. No three.js, no DOM: testable in node.
// E/WD and system display pages have their own modules. Original drawing code: symbology facts (colours, flags,
// positions) were read from public descriptions and re-drawn; no image, font or code from another simulator or Airbus.
// Convention: an amber XX is a value this demonstrator does not know or simulate. It is never replaced by a guess.
import {busSource,hasAc} from "./electrical-logic.mjs";
import {irAir,irAligning,irAttitude,irHeading,irMode,irNavigates,irPhase,irShown} from "./inertial-logic.mjs";
import {COLORS,LINES,createPen} from "./displays-pen-logic.mjs";
import {EWD_FIELDS,ewdModel,paintEwd,shownPlan} from "./displays-ewd-logic.mjs";
import {flightData} from "./flight-data-logic.mjs";
import {interpolate} from "./rates-logic.mjs";
import {sdFields,sdModel,sdPage,paintSd} from "./displays-sd-logic.mjs";
export {COLORS,canWrite,textWidth} from "./displays-pen-logic.mjs";
export {sdPage,clockText} from "./displays-sd-logic.mjs";
export {apuN} from "./displays-sd-power-logic.mjs";
export const KINDS=Object.freeze(["PFD","ND","EWD","ECAM","MCDU"]);
// RGBA8 + mipmaps. All five kinds: 8.1 MB; plus the two reduced first officer copies: 9.7 MB (budget 10 MB).
export const DISPLAY_SIZE=Object.freeze({PFD:576,ND:512,EWD:576,ECAM:576,MCDU:512});
export const FO_SPLIT_SIZE=384;
export const APU_PAGE_HOLD_MS=10000;
export const displayBytes=size=>Math.ceil(size*size*4*4/3);
const C=COLORS,W=LINES,wrap=v=>((v%360)+360)%360,p3=v=>String(v).padStart(3,"0");
/** To the nearest multiple of `size`; null for what is no number, so that it is flagged and never drawn. */
const step=(v,size)=>Number.isFinite(v)?Math.round(v/size)*size||0:null;
/** The source of the captain's side; the other side when AC 1 is dead. */
export const acSource=s=>busSource(s,0)||busSource(s,1);
const SOURCE_NAMES={GEN1:"ENG GEN 1",GEN2:"ENG GEN 2",EXT:"EXT PWR",APU:"APU GEN"};
/** The unit that feeds a side. IR 3 is the spare; the switching to it is not simulated. */
const unitOf=side=>side==="fo"?1:0;
/** All that a side shows of its unit, as one number to compare. */
export const irFor=(s,side)=>irShown(s,unitOf(side));
/** Why the heading is flagged, for the ND; "" when the scale is there or the unit is off. */
const headingNote=(s,unit)=>irHeading(s,unit)?"":irAligning(s,unit)?"慣性系統校準中":irMode(s,unit)==="ATT"?"ATT 模式：航向輸入未實作":"";
const LOWEST_KT=30;                       // the speed scale begins here: a parked aircraft reads 30
const RADIO_BELOW=2500;                   // ft
const TREND_SECONDS=10,LEAST_TREND=2;     // the arrow shows the speed in 10 s, from 2 kt on
const TAS_FROM=60,WIND_FROM=100;          // kt, 示意: slower than this the air data units give no true airspeed and no wind
const data={},shown={};
/**
 * The movement as PFD and ND show it, rounded so that not every step of it asks for a new picture. The same object each
 * time. It comes from flightData() and from nowhere else, so nothing selected on the FCU can get in.
 */
function flight(s){
  const d=flightData(s,data),o=shown,trend=step(d.accel*TREND_SECONDS,1);
  o.speed=Number.isFinite(d.ias)?Math.max(LOWEST_KT,step(d.ias,.5)):null;
  o.trend=o.speed>LOWEST_KT&&Math.abs(trend)>=LEAST_TREND?trend:0;
  o.altitude=step(d.alt,10);o.verticalSpeed=step(d.vs,50);
  o.radio=d.ralt<=RADIO_BELOW?step(d.ralt,d.ralt<10?1:d.ralt<50?5:10):null;
  o.pitch=step(d.pitch,.25);o.roll=step(d.roll,.25);
  o.heading=step(d.headingMag,.25);if(o.heading!==null)o.heading=wrap(o.heading);
  o.groundSpeed=step(d.gs,1);o.track=o.groundSpeed>0?wrap(step(d.trackMag,.25)):null;
  o.tas=d.tas>=TAS_FROM?step(d.tas,1):null;
  o.windFrom=d.tas>=WIND_FROM?step(d.wind.from,1):null;o.windKt=o.windFrom===null?null:step(d.wind.kt,1);
  o.onGround=d.onGround;o.modes=d.modes;
  return o;
}
/** The demonstration flies its own speed: V2 and a little more in SRS, later as the thrust gives it, whatever the FCU says. */
const ownSpeed=f=>f.modes.vertical!=="";
/** The speed target to be shown: V2 in SRS, none in the climb, otherwise the one selected on the FCU. */
const speedTarget=(s,f)=>f.modes.vertical==="SRS"?shownPlan(s)?.v2??null:ownSpeed(f)?null:s.speed;
/** Columns of the flight mode annunciator, see flightModes(). */
const MODES=Object.freeze(["thrust","vertical","lateral","ap","fd","athr"]);
/**
 * Copies every value the picture depends on into `buf` and tells whether any differs from before.
 * Allocation free, so it may be called every frame.
 */
export function syncInputs(buf,kind,s,side="capt",holdApu=false){
  let i=0,changed=false;
  const put=v=>{if(buf[i]!==v){buf[i]=v;changed=true;}i++;};
  const on=hasAc(s);
  put(on);
  if(on)switch(kind){
    case "PFD":{
      const unit=unitOf(side),air=irAir(s,unit),level=irAttitude(s,unit),rose=irHeading(s,unit),f=flight(s);
      for(const name of MODES)put(f.modes[name]);
      put(air);put(level);put(rose);
      if(air){
        const plan=f.onGround?shownPlan(s):null;
        put(speedTarget(s,f));put(s.altitude);put(f.speed);put(f.trend);put(f.altitude);put(f.verticalSpeed);
        put(!!plan);if(plan){put(plan.v1);put(plan.vr);put(plan.v2);}
      }
      if(level){put(f.pitch);put(f.roll);put(f.radio);}
      if(rose){put(s.heading);put(f.heading);}
      break;}
    case "ND":{
      const unit=unitOf(side),rose=irHeading(s,unit),nav=irNavigates(s,unit),f=flight(s);
      put(rose);put(nav);put(headingNote(s,unit));put(irAir(s,unit)?f.tas:null);
      if(rose){put(s.heading);put(f.heading);}
      if(nav){put(f.groundSpeed);put(f.track);put(f.windFrom);put(f.windKt);}
      break;}
    case "EWD":
      for(const field of EWD_FIELDS)put(field[1](s));
      break;
    case "ECAM":{
      const page=sdPage(s,holdApu);
      put(page);put(s.scene?.timeText||"");
      for(const field of sdFields(page))put(field[1](s));
      break;}
    default:
      put(acSource(s));for(let n=0;n<s.ir.length;n++)put(irPhase(s,n));
  }
  if(buf.length!==i){buf.length=i;changed=true;}
  return changed;
}
/** Everything that will be shown, as plain data. Built only when a repaint is due. */
export function displayModel(kind,s,side="capt",holdApu=false){
  if(!hasAc(s))return {kind,on:false};
  // While a unit aligns its data come one after the other: air data, attitude, heading, and at the end the ground speed.
  // ATT: attitude and air data only. The heading stays flagged until the crew enters one, which is not implemented.
  const unit=unitOf(side),air=irAir(s,unit),nav=irNavigates(s,unit),f=flight(s),hdg=irHeading(s,unit)?f.heading:null;
  switch(kind){
    case "PFD":{
      const level=irAttitude(s,unit)&&f.pitch!==null&&f.roll!==null,spd=air?f.speed:null,alt=air?f.altitude:null,vs=air?f.verticalSpeed:null;
      const plan=air&&f.onGround?shownPlan(s):null;
      return {kind,on:true,modes:Object.fromEntries(MODES.map(name=>[name,f.modes[name]])),
        flags:{SPD:spd===null,ATT:!level,ALT:alt===null,"V/S":vs===null,HDG:hdg===null},
        airspeed:spd,trend:air?f.trend:0,pitch:level?f.pitch:0,roll:level?f.roll:0,altitude:alt,radio:level?f.radio:null,verticalSpeed:vs,heading:hdg,
        speeds:plan&&{v1:plan.v1,vr:plan.vr,v2:plan.v2},
        selected:air?{speed:speedTarget(s,f),managed:ownSpeed(f),heading:hdg===null?null:s.heading,altitude:s.altitude}:null};}
    case "ND":return {kind,on:true,flags:{HDG:hdg===null},heading:hdg,groundSpeed:nav?f.groundSpeed:null,tas:air?f.tas:null,
      track:nav&&hdg!==null?f.track:null,wind:nav&&f.windFrom!==null?{from:f.windFrom,kt:f.windKt}:null,note:headingNote(s,unit),
      selectedHeading:hdg===null?null:s.heading,map:"MAP NOT AVAIL"};
    case "EWD":return {kind,on:true,...ewdModel(s)};
    case "ECAM":return {kind,on:true,...sdModel(s,holdApu)};
    default:return {kind:"MCDU",on:true,source:SOURCE_NAMES[acSource(s)],ir:s.ir.map((_,i)=>irAligning(s,i)?"ALIGN":irMode(s,i))};
  }
}

// ---- When to repaint while the aircraft moves: every picture changes then, and one upload in a frame is enough ----
/** Milliseconds between two paintings: a little less than 1/15, 1/10 and 1/5 s, so that 4, 6 or 12 frames at 60 Hz are enough. */
export const REPAINT_MS=Object.freeze({PFD:66,ND:99,EWD:199,ISIS:199}),OTHERS_MS=499;
/** The aircraft moves and time goes on. Standing, a press must show at once, and little changes by itself. */
export const inMotion=s=>s.motion.phase!=="ended"&&s.motion.groundSpeed>0;
/**
 * Which of the rows {kind, at: ms when it had its last turn} comes next, or null. Only those whose time has come; of these
 * the stalest, measured by its own rhythm: on a slow device all become slower alike. `skip`: rows with this `asked` are out.
 */
export function nextRepaint(rows,now,skip=0){
  let best=null,most=1;
  for(const row of rows){
    const age=(now-row.at)/(REPAINT_MS[row.kind]||OTHERS_MS);
    if(row.asked!==skip&&(age>most||age===most&&!best)){best=row;most=age;}
  }
  return best;
}
let calls=0;
/**
 * Lets the rows paint themselves: each has paint(state, now), which returns true if it did. In motion at most one of them
 * and at its own pace, otherwise all that have changed. True if anything was painted.
 */
export function repaint(rows,state,now){
  let some=false;
  if(!inMotion(state)){
    for(const row of rows)if(row.paint(state,now)){row.at=now;some=true;}
    return some;
  }
  const call=++calls;
  for(let row;!some&&(row=nextRepaint(rows,now,call));){
    row.asked=call;row.at=now; // also when nothing has changed, or when it fails: the others get their turn
    some=row.paint(state,now);
  }
  return some;
}

const DEG=Math.PI/180;
/** The mode columns. The temperature for the reduced thrust is not known here, so it is an amber XX. */
function annunciator(p,m){
  const {line,text,box,zh}=p,{thrust,vertical,lateral,ap,fd,athr}=m.modes;
  for(const x of [100,196,292,392])line(C.frame,W.frame,x,14,x,78);
  if(thrust.startsWith("MAN ")){
    box(7,13,86,52,C.scale,W.scale);text("MAN",50,28,15,C.white,.5);
    if(thrust==="MAN FLX"){text("FLX",14,50,15,C.white);text("XX",87,50,15,C.amber,1);}
    else text(thrust.slice(4),50,50,15,C.white,.5);
  }else text(thrust,50,28,12.5,C.green,.5);
  text(vertical,148,28,vertical.length>4?14:16,C.green,.5);
  text(lateral,244,28,lateral.length>4?12.5:16,C.green,.5);
  text(ap,448,24,15,C.white,.5);text(fd,448,46,15,C.white,.5);
  if(athr)text("A/THR",448,68,15,athr==="active"?C.white:C.cyan,.5);
  if(vertical)zh("示範模式，不是認證的自動飛行系統",228,90,15,C.dim,"center");
}
/** V1, VR and V2 on the scale as far as it reaches, and always as numbers below it. */
function takeoffSpeeds(p,{speeds},y,seen){
  const {line,text,poly,arc,zh}=p,rows=[["V1",speeds.v1,C.cyan],["VR",speeds.vr,C.cyan],["V2",speeds.v2,C.magenta]];
  if(seen(speeds.v1)){line(C.cyan,2.5,84,y(speeds.v1),93,y(speeds.v1));text("1",93,y(speeds.v1),15,C.cyan);}
  if(seen(speeds.vr))arc(113,y(speeds.vr),5.5,0,Math.PI*2,C.cyan,2.5);
  if(seen(speeds.v2))poly([88,y(speeds.v2),102,y(speeds.v2)-9,102,y(speeds.v2)+9],null,C.magenta,2.5);
  rows.forEach(([name,v,color],i)=>{text(name,16,417+i*18,13.5,C.white);text(v,92,417+i*18,13.5,color,1);});
  zh("V 速度為示意",14,475,15,C.dim);zh("不是性能計算",14,492,15,C.dim);
}
// ft/min to units of the vertical speed scale: the marks 500, 1000, 1500, 2000, 4000 and 6000.
const VS_SCALE=[[0,0],[500,27],[1000,54],[1500,68],[2000,82],[4000,93],[6000,104]];

function pfd(p,m){
  const {c,line,marks,text,box,poly,arc,clip}=p,cy=252,top=122,bottom=382,cx=228;
  annunciator(p,m);
  // Speed scale. A parked aircraft reads the lowest value of the scale, 30 kt.
  if(m.flags.SPD){line(C.red,W.symbol,22,top,84,top,84,bottom,22,bottom);text("SPD",52,cy,17,C.red,.5);}
  else{
    const v=m.airspeed,k=3.1,y=s=>cy+(v-s)*k;
    c.fillStyle=C.grey;c.fillRect(22,top,62,bottom-top);
    clip(20,top,80,bottom-top,()=>{
      const long=[],short=[];
      for(let s=Math.max(LOWEST_KT,Math.floor(v/10)*10-50);s<=v+50;s+=10){(s%20?short:long).push([s%20?75:71,y(s),84,y(s)]);if(s%20===0)text(p3(s),63,y(s),13.5,C.white,1);}
      long.push([84,top,84,y(LOWEST_KT)]);marks(C.scale,W.tick,short);marks(C.scale,W.scale,long);
      if(m.trend){const to=y(v+m.trend),up=Math.sign(m.trend);line(C.yellow,3,77,cy,77,to);line(C.yellow,3,71,to+up*9,77,to,83,to+up*9);}
    });
    line(C.scale,W.scale,22,top,96,top);line(C.scale,W.scale,22,bottom,96,bottom);
    line(C.yellow,W.reference,14,cy,84,cy);poly([86,cy,100,cy-7,100,cy+7],C.yellow);
    const t=m.selected.speed,color=m.selected.managed?C.magenta:C.cyan,seen=s=>Math.abs(s-v)<=(cy-top)/k;
    if(t===null){p.zh("FCU 速度目標",14,475,15,C.dim);p.zh("示範不採用",14,492,15,C.dim);}
    else if(!seen(t))text(p3(t),96,t>v?106:398,16,color,1);
    else poly([88,y(t),102,y(t)-9,102,y(t)+9],null,color,2.5);
    if(m.speeds)takeoffSpeeds(p,m,y,seen);
  }
  // Attitude.
  if(m.flags.ATT)text("ATT",cx,cy,30,C.red,.5);
  else{
    c.save();c.beginPath();
    const r=136,hw=104,a=Math.acos(hw/r);
    c.arc(cx,cy,r,-Math.PI+a,-a);c.arc(cx,cy,r,a,Math.PI-a);c.closePath();c.clip();
    c.translate(cx,cy);c.rotate(-m.roll*DEG);c.translate(0,m.pitch*4.6);
    p.half(C.sky,-200,400,-170);p.half(C.ground,-200,400,170);
    line(C.white,2.2,-200,0,200,0);
    const long=[],short=[];
    for(let q=-20;q<=20;q+=2.5)if(q){
      const w=q%10===0?38:q%5===0?19:9,yy=-q*4.6;
      (q%5?short:long).push([-w,yy,w,yy]);
      if(q%10===0){text(Math.abs(q),-w-10,yy,12.5,C.white,1,.18);text(Math.abs(q),w+10,yy,12.5,C.white,0,.18);} // on colour, so bolder than on black
    }
    marks(C.white,W.tick,short);marks(C.white,W.scale,long);
    c.restore();
    const bank=(r1,...angles)=>angles.map(d=>[Math.sin(d*DEG),-Math.cos(d*DEG)]).map(([s,q])=>[cx+s*(r+1),cy+q*(r+1),cx+s*r1,cy+q*r1]);
    marks(C.scale,W.scale,bank(r+14,-30,30));marks(C.scale,W.tick,bank(r+9,-45,-20,-10,10,20,45));
    poly([cx,cy-r+1,cx-8,cy-r-12,cx+8,cy-r-12],null,C.yellow,2.5);
    c.save();c.translate(cx,cy);c.rotate(-m.roll*DEG);
    poly([0,3-r,-8,15-r,8,15-r],null,C.yellow,2.5);poly([-10,18-r,10,18-r,13,24-r,-13,24-r],null,C.yellow,2.2);
    c.restore();
    for(const s of [-1,1])poly([cx+s*88,cy-4,cx+s*40,cy-4,cx+s*40,cy+19,cx+s*48,cy+19,cx+s*48,cy+4,cx+s*88,cy+4],C.well,C.yellow,2);
    box(cx-4,cy-4,8,8,C.yellow,2,C.well);
    // Height above the ground: it follows from the movement, not from a radio altimeter.
    if(m.radio!==null){box(cx-37,cy+106,74,25,null,0,C.well);text(m.radio,cx,cy+119,18,C.green,.5);}
  }
  // Altitude scale.
  const ax=376,aw=48;
  if(m.flags.ALT){line(C.red,W.symbol,ax,top,ax+aw+18,top);line(C.red,W.symbol,ax+aw,top,ax+aw,bottom);line(C.red,W.symbol,ax,bottom,ax+aw+18,bottom);text("ALT",ax+23,cy,14.5,C.red,.5);}
  else{
    const h=m.altitude,k=.232,y=v=>cy+(h-v)*k,t=m.selected.altitude;
    c.fillStyle=C.grey;c.fillRect(ax,top,aw,bottom-top);
    clip(ax-14,top,aw+30,bottom-top,()=>{
      const long=[[ax+aw,top,ax+aw,bottom]],short=[];
      for(let v=Math.ceil((h-600)/100)*100;v<=h+600;v+=100){
        (v%500?short:long).push([ax+aw-(v%500?6:10),y(v),ax+aw,y(v)]);
        if(v%500===0&&Math.abs(v-h)>90)text(p3(Math.abs(v)/100),ax+2,y(v),12,C.white);
      }
      marks(C.scale,W.tick,short);marks(C.scale,W.scale,long);
      if(Math.abs(t-h)<=(cy-top)/k){
        const ty=y(t);
        poly([ax-10,ty-26,ax+8,ty-26,ax+8,ty-8,ax-2,ty,ax+8,ty+8,ax+8,ty+26,ax-10,ty+26],null,C.cyan,2.5);
      }
    });
    line(C.scale,W.scale,ax,top,ax+aw+20,top);line(C.scale,W.scale,ax,bottom,ax+aw+20,bottom);
    if(Math.abs(t-h)>(cy-top)/k)text(t,ax+aw+14,t>h?106:398,16,C.cyan,1);
    // Digital window: hundreds, and a rolling drum in steps of 20 ft.
    box(ax-4,cy-15,aw+4,30,null,0,C.well);box(ax+aw,cy-24,32,48,null,0,C.well);
    line(C.yellow,2.5,ax-4,cy-15,ax+aw,cy-15,ax+aw,cy-24,ax+aw+32,cy-24,ax+aw+32,cy+24,ax+aw,cy+24,ax+aw,cy+15,ax-4,cy+15);
    // Rounded to the nearest 20 ft first, so hundreds and drum can never disagree.
    const mag=Math.abs(h),near=Math.round(mag/20)*20,hundreds=Math.floor(near/100);
    text(hundreds,ax+aw-3,cy,20,C.green,1);
    if(h<0&&near)text("NEG",ax-2,cy+26,10,C.white);
    clip(ax+aw+2,cy-22,29,44,()=>{
      for(let n=-1;n<=1;n++){
        const v=near+n*20,dy=cy-(v-mag)*Math.sign(h||1)*.9;
        text(String(((v%100)+100)%100).padStart(2,"0"),ax+aw+4,dy,14,C.green);
      }
    });
    p.zh("氣壓設定",438,425,15,C.scale,"center");p.zh("未實作",438,443,15,C.amber,"center");
  }
  // Vertical speed.
  const vx=470;
  if(m.flags["V/S"]){text("V",vx+12,cy-24,17,C.red,.5);text("/",vx+12,cy,17,C.red,.5);text("S",vx+12,cy+24,17,C.red,.5);}
  else{
    poly([vx,132,vx+16,132,vx+34,204,vx+34,300,vx+16,372,vx,372],C.grey);
    const v=m.verticalSpeed,up=Math.sign(v),at=cy-up*interpolate(VS_SCALE,Math.abs(v)),digits=Math.abs(v)>=200?at-up*13:NaN;
    // A mark beside the digits would be read together with them, so its number is left out.
    for(const [n,o] of [["6",104],["2",82],["1",54]])for(const s of [-1,1]){
      line(C.scale,W.scale,vx+13,cy+s*o,vx+20,cy+s*o);if(!(Math.abs(cy+s*o-digits)<14))text(n,vx+9,cy+s*o,11,C.white,1);
    }
    marks(C.scale,W.tick,[-93,-68,-27,27,68,93].map(o=>[vx+14,cy+o,vx+20,cy+o]));
    line(C.yellow,W.arc,vx+6,cy,vx+20,cy);
    p.needle(vx+17,at,vx+36,cy+(at-cy)*.72,3.5);
    if(digits){box(vx+11,digits-9,31,18,null,0,C.well);text(p3(Math.round(Math.abs(v)/100)).slice(1),vx+40,digits,14.5,C.green,1);}
  }
  // Heading scale.
  const hx=cx-104,hy=432,hh=34;
  if(m.flags.HDG){line(C.red,W.symbol,hx,hy+hh,hx,hy,hx+208,hy,hx+208,hy+hh);text("HDG",cx,hy+20,21,C.red,.5);}
  else{
    const h=m.heading,k=4.4,sel=(m.selected.heading-h+540)%360-180;
    c.fillStyle=C.grey;c.fillRect(hx,hy,208,hh);
    clip(hx,hy,208,hh,()=>{
      const long=[],short=[];
      for(let v=Math.ceil((h-26)/5)*5;v<=h+26;v+=5){
        const x=cx+(v-h)*k;(v%10?short:long).push([x,hy,x,hy+(v%10?6:10)]);
        if(v%10===0)text(wrap(v)/10,x,hy+23,wrap(v)%30?11:15,C.white,.5);
      }
      marks(C.scale,W.tick,short);marks(C.scale,W.scale,long);
    });
    line(C.scale,W.scale,hx,hy+hh,hx,hy,hx+208,hy,hx+208,hy+hh);
    if(Math.abs(sel)<=23)poly([cx+sel*k,hy-2,cx+sel*k-7,hy-15,cx+sel*k+7,hy-15],null,C.cyan,2.5);
    else text(p3(m.selected.heading),sel>0?hx+208:hx,hy-13,14,C.cyan,sel>0?1:0);
    p.reference([cx,hy-14,cx,hy+10]);
  }
  p.mark(cx);
}

function nd(p,m){
  const {c,line,text,poly,arc,clip}=p,cx=256,cy=392,r=286;
  text("GS",16,24,12,C.white);text(m.groundSpeed===null?"---":m.groundSpeed,50,24,15,m.groundSpeed===null?C.white:C.green);
  text("TAS",104,24,12,C.white);text(m.tas??"---",146,24,15,m.tas===null?C.white:C.green);
  if(!m.wind)text("---/---",16,46,13,C.white);
  else{
    text(p3(m.wind.from)+"/"+m.wind.kt,16,46,13,C.green);
    if(!m.flags.HDG){c.save();c.translate(104,56);c.rotate((m.wind.from-m.heading)*DEG);line(C.green,2.4,0,-13,0,13);line(C.green,2.4,-6,6,0,13,6,6);c.restore();}
  }
  if(m.flags.HDG){text("HDG",cx,100,26,C.red,.5);}
  else{
    const h=m.heading;
    clip(0,60,512,390,()=>{
      arc(cx,cy,r,-Math.PI,0,C.scale,W.scale);
      c.setLineDash([11,9]);for(const f of [.25,.5,.75])arc(cx,cy,r*f,-Math.PI*.985,-Math.PI*.015,C.dim,W.tick);c.setLineDash([]);
      for(let v=Math.ceil((h-60)/5)*5;v<=h+60;v+=5){
        const a=(v-h)*DEG;
        c.save();c.translate(cx,cy);c.rotate(a);
        line(C.scale,v%10?W.tick:W.scale,0,-r,0,-r-(v%10?8:15));
        if(v%10===0)text(wrap(v)/10,0,-r-31,wrap(v)%30?12:17,C.white,.5);
        c.restore();
      }
      const sel=(m.selectedHeading-h+540)%360-180;
      if(Math.abs(sel)<=48){
        c.save();c.translate(cx,cy);c.rotate(sel*DEG);poly([0,-r-2,-9,-r-17,9,-r-17],null,C.cyan,2.6);c.restore();
      }else{
        c.save();c.translate(cx,cy);c.rotate(Math.sign(sel)*40*DEG);text(p3(m.selectedHeading),0,-r-60,13,C.cyan,.5);c.restore();
      }
      const track=m.track===null?NaN:(m.track-h+540)%360-180; // pushed backwards, the aircraft goes where the rose does not reach
      if(Math.abs(track)<=48){c.save();c.translate(cx,cy);c.rotate(track*DEG);poly([0,-r+1,-6,-r+10,0,-r+19,6,-r+10],null,C.green,2.6);c.restore();}
    });
    p.reference([cx,cy-r-18,cx,cy-r+16]);
  }
  // Own aircraft symbol, only meaningful with a heading reference.
  if(!m.flags.HDG)p.reference([cx,cy-15,cx,cy+25],[cx-20,cy,cx+20,cy],[cx-9,cy+19,cx+9,cy+19]);
  text(m.map,cx,m.flags.HDG?236:274,19,C.red,.5);
  p.zh("FMS 地圖未實作",cx,m.flags.HDG?266:300,15,C.amber,"center");
  if(m.note)p.zh(m.note,cx,136,15,C.amber,"center");
  p.mark();
}

function mcdu(p,m){
  const {text,zh,line}=p,x0=20,x1=492,row=i=>58+i*30;
  text("MCDU MENU",256,24,18,C.white,.5);
  ["FMGC","ATSU","AIDS","CFDS"].forEach((n,i)=>{
    const y=row(i*1.55+.35);
    text("<"+n,x0,y,18,C.dim);zh("未實作",x1,y,20,C.amber,"right");
  });
  line(C.frame,W.tick,x0,246,x1,246);
  text("SIM STATUS",x0,264,13,C.white);
  text("AC",x0,292,17,C.white);text(m.source,x1,292,17,C.green,1);
  m.ir.forEach((mode,i)=>{const y=322+i*27;text("ADIRS "+(i+1),x0,y,17,C.white);text(mode,x1,y,17,mode==="NAV"?C.green:C.white,1);});
  zh(m.ir.includes("ATT")?"ATT 的航向輸入未實作，只有姿態":"ADIRS 校準時間為示意",x0,404,15,m.ir.includes("ATT")?C.amber:C.dim);
  line(C.frame,W.tick,x0,424,x1,424);
  zh("MCDU 按鍵未接入，無法輸入航路",256,454,20,C.amber,"center");
  p.mark();
}
/** Paints a model. `trace`, when given, receives {text,color} for everything written (used by the tests). */
export function paintDisplay(c,m,size=512,trace=null){
  c.setTransform(1,0,0,1,0,0);
  c.fillStyle=m.on?C.bg:C.off;c.fillRect(0,0,size,size);
  if(!m.on)return;
  const k=size/512;c.setTransform(k,0,0,k,0,0);c.lineJoin="round";
  c.lineCap=m.kind==="EWD"||m.kind==="ECAM"?"square":"butt"; // pipes and wires close their corners, marks of a scale end where they should
  const p=createPen(c,trace);
  if(m.kind==="PFD")pfd(p,m);
  else if(m.kind==="ND")nd(p,m);
  else if(m.kind==="EWD")paintEwd(p,m);
  else if(m.kind==="ECAM")paintSd(p,m);
  else mcdu(p,m);
}
