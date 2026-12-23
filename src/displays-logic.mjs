// SPDX-License-Identifier: GPL-2.0-only
// What each display shows and when it must be repainted; draws PFD, ND and MCDU. No three.js, no DOM: testable in node.
// E/WD and system display pages have their own modules. Original drawing code: symbology facts (colours, flags,
// positions) were read from public descriptions and re-drawn; no image, font or code from another simulator or Airbus.
// Convention: an amber XX is a value this demonstrator does not know or simulate. It is never replaced by a guess.
import {busSource,hasAc} from "./electrical-logic.mjs";
import {irAir,irAligning,irAttitude,irHeading,irMode,irNavigates,irPhase,irShown} from "./inertial-logic.mjs";
import {COLORS,createPen} from "./displays-pen-logic.mjs";
import {EWD_FIELDS,ewdModel,paintEwd} from "./displays-ewd-logic.mjs";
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
const C=COLORS,wrap=v=>((v%360)+360)%360,p3=v=>String(v).padStart(3,"0");
const finite=v=>typeof v==="number"&&Number.isFinite(v);
/** The source of the captain's side; the other side when AC 1 is dead. */
export const acSource=s=>busSource(s,0)||busSource(s,1);
const SOURCE_NAMES={GEN1:"ENG GEN 1",GEN2:"ENG GEN 2",EXT:"EXT PWR",APU:"APU GEN"};
/** The unit that feeds a side. IR 3 is the spare; the switching to it is not simulated. */
const unitOf=side=>side==="fo"?1:0;
/** All that a side shows of its unit, as one number to compare. */
export const irFor=(s,side)=>irShown(s,unitOf(side));
/** Why the heading is flagged, for the ND; "" when the scale is there or the unit is off. */
const headingNote=(s,unit)=>irHeading(s,unit)?"":irAligning(s,unit)?"慣性系統校準中":irMode(s,unit)==="ATT"?"ATT 模式：航向輸入未實作":"";
const heading=s=>finite(s.scene?.headingDeg)?wrap(Math.round(s.scene.headingDeg)):null;
const elevation=s=>finite(s.scene?.elevationFt)?Math.round(s.scene.elevationFt):null;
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
      const unit=unitOf(side),air=irAir(s,unit),rose=irHeading(s,unit);
      put(!!s.fd[0]);put(!!s.fd[1]);put(air);put(irAttitude(s,unit));put(rose);
      if(air){put(s.speed);put(s.altitude);put(elevation(s));}
      if(rose){put(s.heading);put(heading(s));}
      break;}
    case "ND":{
      const unit=unitOf(side),rose=irHeading(s,unit);
      put(rose);put(irNavigates(s,unit));put(headingNote(s,unit));if(rose){put(s.heading);put(heading(s));}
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
  const unit=unitOf(side),air=irAir(s,unit),hdg=irHeading(s,unit)?heading(s):null,alt=air?elevation(s):null;
  switch(kind){
    case "PFD":return {kind,on:true,
      fd:s.fd[0]||s.fd[1]?(s.fd[0]?"1":"-")+" FD "+(s.fd[1]?"2":"-"):"",
      flags:{SPD:!air,ATT:!irAttitude(s,unit),ALT:alt===null,"V/S":!air,HDG:hdg===null},
      airspeed:air?30:null,pitch:0,roll:0,altitude:alt,verticalSpeed:air?0:null,heading:hdg,
      selected:air?{speed:s.speed,heading:hdg===null?null:s.heading,altitude:s.altitude}:null};
    case "ND":return {kind,on:true,flags:{HDG:hdg===null},heading:hdg,groundSpeed:irNavigates(s,unit)?0:null,note:headingNote(s,unit),
      selectedHeading:hdg===null?null:s.heading,map:"MAP NOT AVAIL"};
    case "EWD":return {kind,on:true,...ewdModel(s)};
    case "ECAM":return {kind,on:true,...sdModel(s,holdApu)};
    default:return {kind:"MCDU",on:true,source:SOURCE_NAMES[acSource(s)],ir:s.ir.map((_,i)=>irAligning(s,i)?"ALIGN":irMode(s,i))};
  }
}

const DEG=Math.PI/180;

function pfd(p,m){
  const {c,line,text,box,poly,arc,clip}=p,cy=252,top=122,bottom=382,cx=228;
  // FMA columns: no AP/FD mode is simulated, so they stay blank apart from the FD engagement status.
  for(const x of [100,196,292,392])line(C.grey,2,x,14,x,78);
  if(m.fd)text(m.fd,448,46,15,C.white,.5);
  // Speed scale. A parked aircraft reads the lowest value of the scale, 30 kt.
  if(m.flags.SPD){line(C.red,2.5,22,top,84,top);line(C.red,2.5,84,top,84,bottom);line(C.red,2.5,22,bottom,84,bottom);text("SPD",52,cy,17,C.red,.5);}
  else{
    const v=m.airspeed,k=3.1,y=s=>cy+(v-s)*k;
    c.fillStyle=C.grey;c.fillRect(22,top,62,bottom-top);
    clip(20,top,80,bottom-top,()=>{
      for(let s=30;s<=v+50;s+=10){line(C.white,2.2,s%20?74:70,y(s),84,y(s));if(s%20===0)text(p3(s),63,y(s),13.5,C.white,1);}
      line(C.white,2.5,84,top,84,y(30));
    });
    line(C.white,2.5,22,top,96,top);line(C.white,2.5,22,bottom,96,bottom);
    line(C.yellow,4,14,cy,84,cy);poly([86,cy,100,cy-7,100,cy+7],C.yellow);
    const t=m.selected.speed;
    if(t-v>(cy-top)/k)text(p3(t),96,106,16,C.cyan,1);
    else if(v-t>(bottom-cy)/k)text(p3(t),96,398,16,C.cyan,1);
    else poly([88,y(t),102,y(t)-9,102,y(t)+9],null,C.cyan,2.5);
  }
  // Attitude.
  if(m.flags.ATT)text("ATT",cx,cy,30,C.red,.5);
  else{
    c.save();c.beginPath();
    const r=136,hw=104,a=Math.acos(hw/r);
    c.arc(cx,cy,r,-Math.PI+a,-a);c.arc(cx,cy,r,a,Math.PI-a);c.closePath();c.clip();
    c.translate(cx,cy);c.rotate(-m.roll*DEG);c.translate(0,m.pitch*4.6);
    c.fillStyle=C.sky;c.fillRect(-200,-400,400,400);c.fillStyle=C.ground;c.fillRect(-200,0,400,400);
    line(C.white,2.5,-200,0,200,0);
    for(let q=-20;q<=20;q+=2.5)if(q){
      const w=q%10===0?38:q%5===0?19:9,yy=-q*4.6;
      line(C.white,2.2,-w,yy,w,yy);
      if(q%10===0){text(Math.abs(q),-w-10,yy,12,C.white,1);text(Math.abs(q),w+10,yy,12,C.white);}
    }
    c.restore();
    for(const d of [-45,-30,-20,-10,10,20,30,45]){
      const s=Math.sin(d*DEG),q=-Math.cos(d*DEG),r1=r+(d%30===0?14:9);
      line(C.white,2.2,cx+s*(r+1),cy+q*(r+1),cx+s*r1,cy+q*r1);
    }
    poly([cx,cy-r+1,cx-8,cy-r-12,cx+8,cy-r-12],null,C.yellow,2.5);
    poly([cx,cy-r+3,cx-8,cy-r+15,cx+8,cy-r+15],null,C.yellow,2.5);
    poly([cx-10,cy-r+18,cx+10,cy-r+18,cx+13,cy-r+24,cx-13,cy-r+24],null,C.yellow,2.2);
    for(const s of [-1,1])poly([cx+s*88,cy-4,cx+s*40,cy-4,cx+s*40,cy+19,cx+s*48,cy+19,cx+s*48,cy+4,cx+s*88,cy+4],"#000",C.yellow,2);
    box(cx-4,cy-4,8,8,C.yellow,2,"#000");
  }
  // Altitude scale.
  const ax=376,aw=48;
  if(m.flags.ALT){line(C.red,2.5,ax,top,ax+aw+18,top);line(C.red,2.5,ax+aw,top,ax+aw,bottom);line(C.red,2.5,ax,bottom,ax+aw+18,bottom);text("ALT",ax+23,cy,14.5,C.red,.5);}
  else{
    const h=m.altitude,k=.232,y=v=>cy+(h-v)*k,t=m.selected.altitude;
    c.fillStyle=C.grey;c.fillRect(ax,top,aw,bottom-top);
    clip(ax-14,top,aw+30,bottom-top,()=>{
      for(let v=Math.ceil((h-600)/100)*100;v<=h+600;v+=100){
        line(C.white,2.2,ax+aw-(v%500?6:10),y(v),ax+aw,y(v));
        if(v%500===0&&Math.abs(v-h)>90)text(p3(Math.abs(v)/100),ax+2,y(v),12,C.white);
      }
      line(C.white,2.5,ax+aw,top,ax+aw,bottom);
      if(Math.abs(t-h)<=(cy-top)/k){
        const ty=y(t);
        poly([ax-10,ty-26,ax+8,ty-26,ax+8,ty-8,ax-2,ty,ax+8,ty+8,ax+8,ty+26,ax-10,ty+26],null,C.cyan,2.5);
      }
    });
    line(C.white,2.5,ax,top,ax+aw+20,top);line(C.white,2.5,ax,bottom,ax+aw+20,bottom);
    if(Math.abs(t-h)>(cy-top)/k)text(t,ax+aw+14,t>h?106:398,16,C.cyan,1);
    // Digital window: hundreds, and a rolling drum in steps of 20 ft.
    box(ax-4,cy-15,aw+4,30,null,0,"#000");box(ax+aw,cy-24,32,48,null,0,"#000");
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
  }
  // Vertical speed.
  const vx=470;
  if(m.flags["V/S"]){text("V",vx+12,cy-24,17,C.red,.5);text("/",vx+12,cy,17,C.red,.5);text("S",vx+12,cy+24,17,C.red,.5);}
  else{
    poly([vx,132,vx+16,132,vx+34,204,vx+34,300,vx+16,372,vx,372],C.grey);
    for(const [n,o] of [["6",104],["2",82],["1",54]])for(const s of [-1,1]){line(C.white,2.6,vx+13,cy+s*o,vx+20,cy+s*o);text(n,vx+9,cy+s*o,11,C.white,1);}
    for(const s of [-1,1]){line(C.white,1.8,vx+14,cy+s*27,vx+20,cy+s*27);line(C.white,1.8,vx+14,cy+s*68,vx+20,cy+s*68);line(C.white,1.8,vx+14,cy+s*93,vx+20,cy+s*93);}
    line(C.yellow,3,vx+6,cy,vx+20,cy);line(C.green,3.5,vx+17,cy-m.verticalSpeed*.054,vx+36,cy-m.verticalSpeed*.03);
  }
  // Heading scale.
  const hx=cx-104,hy=432,hh=34;
  if(m.flags.HDG){line(C.red,2.5,hx,hy+hh,hx,hy,hx+208,hy,hx+208,hy+hh);text("HDG",cx,hy+20,21,C.red,.5);}
  else{
    const h=m.heading,k=4.4,sel=(m.selected.heading-h+540)%360-180;
    c.fillStyle=C.grey;c.fillRect(hx,hy,208,hh);
    clip(hx,hy,208,hh,()=>{
      for(let v=Math.ceil((h-26)/5)*5;v<=h+26;v+=5){
        const x=cx+(v-h)*k;line(C.white,2.2,x,hy,x,hy+(v%10?6:10));
        if(v%10===0)text(wrap(v)/10,x,hy+23,wrap(v)%30?11:15,C.white,.5);
      }
    });
    line(C.white,2.5,hx,hy+hh,hx,hy,hx+208,hy,hx+208,hy+hh);
    if(Math.abs(sel)<=23)poly([cx+sel*k,hy-2,cx+sel*k-7,hy-15,cx+sel*k+7,hy-15],null,C.cyan,2.5);
    else text(p3(m.selected.heading),sel>0?hx+208:hx,hy-13,14,C.cyan,sel>0?1:0);
    line(C.yellow,4,cx,hy-14,cx,hy+10);
  }
  p.mark(cx);
}

function nd(p,m){
  const {c,line,text,poly,arc,clip}=p,cx=256,cy=392,r=286;
  text("GS",16,24,12,C.white);text(m.groundSpeed===null?"---":m.groundSpeed,50,24,15,m.groundSpeed===null?C.white:C.green);
  text("TAS",104,24,12,C.white);text("---",146,24,15,C.white);
  text("---/---",16,46,13,C.white);
  if(m.flags.HDG){text("HDG",cx,100,26,C.red,.5);}
  else{
    const h=m.heading;
    clip(0,60,512,390,()=>{
      arc(cx,cy,r,-Math.PI,0,C.white,2.2);
      c.setLineDash([11,9]);for(const f of [.25,.5,.75])arc(cx,cy,r*f,-Math.PI*.985,-Math.PI*.015,C.dim,1.6);c.setLineDash([]);
      for(let v=Math.ceil((h-60)/5)*5;v<=h+60;v+=5){
        const a=(v-h)*DEG;
        c.save();c.translate(cx,cy);c.rotate(a);
        line(C.white,2.2,0,-r,0,-r-(v%10?8:15));
        if(v%10===0)text(wrap(v)/10,0,-r-31,wrap(v)%30?12:17,C.white,.5);
        c.restore();
      }
      const sel=(m.selectedHeading-h+540)%360-180;
      if(Math.abs(sel)<=48){
        c.save();c.translate(cx,cy);c.rotate(sel*DEG);poly([0,-r-2,-9,-r-17,9,-r-17],null,C.cyan,2.6);c.restore();
      }else{
        c.save();c.translate(cx,cy);c.rotate(Math.sign(sel)*40*DEG);text(p3(m.selectedHeading),0,-r-60,13,C.cyan,.5);c.restore();
      }
    });
    line(C.yellow,4.5,cx,cy-r-18,cx,cy-r+16);
  }
  // Own aircraft symbol, only meaningful with a heading reference.
  if(!m.flags.HDG){line(C.yellow,4.5,cx,cy-15,cx,cy+25);line(C.yellow,4.5,cx-20,cy,cx+20,cy);line(C.yellow,4.5,cx-9,cy+19,cx+9,cy+19);}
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
  line(C.grey,1.5,x0,246,x1,246);
  text("SIM STATUS",x0,264,13,C.white);
  text("AC",x0,292,17,C.white);text(m.source,x1,292,17,C.green,1);
  m.ir.forEach((mode,i)=>{const y=322+i*27;text("ADIRS "+(i+1),x0,y,17,C.white);text(mode,x1,y,17,mode==="NAV"?C.green:C.white,1);});
  zh(m.ir.includes("ATT")?"ATT 的航向輸入未實作，只有姿態":"ADIRS 校準時間為示意",x0,404,15,m.ir.includes("ATT")?C.amber:C.dim);
  line(C.grey,1.5,x0,424,x1,424);
  zh("MCDU 按鍵未接入，無法輸入航路",256,454,20,C.amber,"center");
  p.mark();
}
/** Paints a model. `trace`, when given, receives {text,color} for everything written (used by the tests). */
export function paintDisplay(c,m,size=512,trace=null){
  c.setTransform(1,0,0,1,0,0);
  c.fillStyle=m.on?C.bg:C.off;c.fillRect(0,0,size,size);
  if(!m.on)return;
  const k=size/512;c.setTransform(k,0,0,k,0,0);c.lineCap="round";c.lineJoin="round";
  const p=createPen(c,trace);
  if(m.kind==="PFD")pfd(p,m);
  else if(m.kind==="ND")nd(p,m);
  else if(m.kind==="EWD")paintEwd(p,m);
  else if(m.kind==="ECAM")paintSd(p,m);
  else mcdu(p,m);
}
