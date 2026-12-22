// SPDX-License-Identifier: GPL-2.0-only
// Display content and drawing for PFD, ND, E/WD, SD and MCDU. No three.js, no DOM: testable in node.
// Original drawing code. Symbology facts (colours, flags, positions) were read from public descriptions
// and re-drawn; no image, font or code from another simulator or from Airbus is used.
// Convention: an amber XX is a value this demonstrator does not simulate. It is never replaced by a guess.
import {hasAc,apuSpoolingDown} from "./sim.mjs";
export const KINDS=Object.freeze(["PFD","ND","EWD","ECAM","MCDU"]);
// RGBA8 + mipmaps. All five kinds: 8.1 MB; plus the two reduced first officer copies: 9.7 MB (budget 10 MB).
export const DISPLAY_SIZE=Object.freeze({PFD:576,ND:512,EWD:576,ECAM:576,MCDU:512});
export const FO_SPLIT_SIZE=384;
export const APU_PAGE_HOLD_MS=10000;
export const displayBytes=size=>Math.ceil(size*size*4*4/3);
export const COLORS=Object.freeze({bg:"#05080b",off:"#030405",white:"#f2f4f5",green:"#25e645",cyan:"#22d3f5",amber:"#ff9a1f",
red:"#ff2f2f",yellow:"#ffee2e",grey:"#4a545e",dim:"#7d8a94",sky:"#1b7fd0",ground:"#80461c",dark:"#141a1f"});
const C=COLORS,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),wrap=v=>((v%360)+360)%360,p3=v=>String(v).padStart(3,"0");
const finite=v=>typeof v==="number"&&Number.isFinite(v);
const N_STEP=2;                     // the APU N readout moves in 2 % steps, so a start or a run-down costs 50 small repaints at most
export function apuN(s){
  if(s.apuAvailable)return 100;
  return clamp(Math.floor((s.apuN||0)/N_STEP)*N_STEP,0,98);
}
/** SD page: APU from MASTER ON until shortly after AVAIL and while it runs down, otherwise ELEC.
 *  (The real default with engines off is DOOR, which is not implemented; ELEC is a labelled simplification.) */
export const sdPage=(s,holdApu=false)=>(s.apuAvailable?holdApu:s.apuMaster||apuSpoolingDown(s))?"APU":"ELEC";
/** The AC source in use. EXT PWR has priority over the APU generator, as on the aircraft. */
export const acSource=s=>s.externalPower?"EXT":s.apuAvailable&&s.apuGenerator?"APU":"";
export const irFor=(s,side)=>!!(hasAc(s)&&s.ir&&s.ir[side==="fo"?1:0]);
const heading=s=>finite(s.scene?.headingDeg)?wrap(Math.round(s.scene.headingDeg)):null;
const elevation=s=>finite(s.scene?.elevationFt)?Math.round(s.scene.elevationFt):null;
export function clockText(raw){
  const m=/(?:^|\D)(\d{1,2}):(\d{2})/.exec(raw||"");
  return m?m[1].padStart(2,"0")+" H "+m[2]:"";
}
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
      const ir=irFor(s,side);
      put(!!s.fd[0]);put(!!s.fd[1]);put(ir);
      if(ir){put(s.speed);put(s.heading);put(s.altitude);put(heading(s));put(elevation(s));}
      break;}
    case "ND":{
      const ir=irFor(s,side);
      put(ir);if(ir){put(s.heading);put(heading(s));}
      break;}
    case "EWD":
      put(!!s.parkingBrake);put(!!s.seatbelts);put(!!s.apuAvailable);put(!!s.apuBleed);
      break;
    case "ECAM":
      put(sdPage(s,holdApu));put(!!s.apuStarting);put(s.scene?.timeText||"");put(!!s.externalPower);
      put(!!s.apuMaster);put(!!s.apuAvailable);put(!!s.apuGenerator);
      put(!!s.batteries[0]);put(!!s.batteries[1]);put(!!s.externalConnected);put(!!s.apuBleed);put(apuN(s));
      break;
    default:
      put(acSource(s));put(!!s.apuAvailable);put(!!s.ir[0]);put(!!s.ir[1]);put(!!s.ir[2]);
  }
  if(buf.length!==i){buf.length=i;changed=true;}
  return changed;
}
/** Everything that will be shown, as plain data. Built only when a repaint is due. */
export function displayModel(kind,s,side="capt",holdApu=false){
  if(!hasAc(s))return {kind,on:false};
  const ir=irFor(s,side),hdg=ir?heading(s):null,alt=ir?elevation(s):null,src=acSource(s);
  switch(kind){
    case "PFD":return {kind,on:true,
      fd:s.fd[0]||s.fd[1]?(s.fd[0]?"1":"-")+" FD "+(s.fd[1]?"2":"-"):"",
      flags:{SPD:!ir,ATT:!ir,ALT:alt===null,"V/S":!ir,HDG:hdg===null},
      airspeed:ir?30:null,pitch:0,roll:0,altitude:alt,verticalSpeed:ir?0:null,heading:hdg,
      selected:ir?{speed:s.speed,heading:s.heading,altitude:s.altitude}:null};
    case "ND":return {kind,on:true,flags:{HDG:hdg===null},heading:hdg,groundSpeed:ir?0:null,
      selectedHeading:hdg===null?null:s.heading,map:"MAP NOT AVAIL"};
    case "EWD":return {kind,on:true,engines:null,memoLeft:[s.seatbelts&&"SEAT BELTS"].filter(Boolean),
      memo:[s.parkingBrake&&"PARK BRK",s.apuAvailable&&(s.apuBleed?"APU BLEED":"APU AVAIL")].filter(Boolean)};
    case "ECAM":return {kind,on:true,page:sdPage(s,holdApu),time:clockText(s.scene?.timeText),source:src,
      batteries:[!!s.batteries[0],!!s.batteries[1]],
      ext:s.externalConnected||s.externalPower?{contactor:!!s.externalPower}:null,
      apu:{master:!!s.apuMaster,starting:!!s.apuStarting,n:apuN(s),available:!!s.apuAvailable,generator:!!s.apuGenerator,bleed:!!(s.apuAvailable&&s.apuBleed),
        contactor:src==="APU"}};
    default:return {kind:"MCDU",on:true,source:src==="EXT"?"EXT PWR":"APU GEN",ir:[!!s.ir[0],!!s.ir[1],!!s.ir[2]]};
  }
}

// ---- Stroke lettering: original single-line glyphs on a 4 x 6 grid ("xy" pairs), so the displays
// look the same on every device and stay sharp at any canvas size.
const GLYPHS={
"0":"10 30 41 45 36 16 05 01 10","1":"11 20 26","2":"01 10 30 41 42 06 46","3":"01 10 30 41 42 33 44 45 36 16 05|13 33",
"4":"36 30 04 44","5":"40 00 02 32 43 45 36 16 05","6":"40 20 02 05 16 36 45 43 32 02","7":"00 40 16",
"8":"13 02 01 10 30 41 42 33 13 04 05 16 36 45 44 33","9":"44 13 02 01 10 30 41 44 26 06",
A:"06 20 46|14 34",B:"03 33 44 45 36 06 00 30 41 42 33",C:"41 30 10 01 05 16 36 45",D:"00 20 42 44 26 06 00",E:"40 00 06 46|03 33",
F:"40 00 06|03 33",G:"41 30 10 01 05 16 36 45 43 23",H:"00 06|40 46|03 43",I:"20 26",J:"40 45 36 16 05 04",K:"00 06|40 03 46",
L:"00 06 46",M:"06 00 23 40 46",N:"06 00 46 40",O:"10 30 41 45 36 16 05 01 10",P:"06 00 30 41 42 33 03",Q:"10 30 41 45 36 16 05 01 10|24 46",
R:"06 00 30 41 42 33 03|23 46",S:"41 30 10 01 02 13 33 44 45 36 16 05",T:"00 40|20 26",U:"00 05 16 36 45 40",V:"00 26 40",
W:"00 16 22 36 40",X:"00 46|40 06",Y:"00 23 40|23 26",Z:"00 40 06 46",
"-":"03 43","+":"03 43|21 25","/":"06 40",".":"26 26",":":"22 22|25 25","<":"30 03 36",">":"10 43 16","(":"30 21 25 36",")":"10 21 25 16",
"%":"06 40|00 10 11 01 00|35 45 46 36 35","°":"10 20 31 22 12 01 10","=":"02 42|04 44","·":"23 23"};
const strokes=new Map(Object.entries(GLYPHS).map(([k,v])=>[k,v.split("|").map(l=>l.split(" ").map(p=>[+p[0],+p[1]]))]));
export const canWrite=text=>[...text].every(ch=>ch===" "||strokes.has(ch));
const ADVANCE=5.9;
export const textWidth=(text,size)=>text.length?(text.length*ADVANCE-1.9)*size/6:0;
function pen(c,trace){
  const line=(color,width,...pts)=>{
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();
    for(let i=0;i<pts.length;i+=2)i?c.lineTo(pts[i],pts[i+1]):c.moveTo(pts[i],pts[i+1]);
    c.stroke();
  };
  // y is the vertical centre of the capitals; align 0 left, .5 centre, 1 right.
  const text=(value,x,y,size,color,align=0,weight=.145)=>{
    value=String(value);trace?.push({text:value,color});
    const k=size/6,x0=x-textWidth(value,size)*align,y0=y-size/2;
    c.strokeStyle=color;c.lineWidth=Math.max(1.5,size*weight);c.beginPath();
    for(let i=0;i<value.length;i++){
      const g=strokes.get(value[i]);
      if(g)for(const l of g)for(let j=0;j<l.length;j++){
        const px=x0+(i*ADVANCE+l[j][0])*k,py=y0+l[j][1]*k;
        j?c.lineTo(px+(l.length===2&&l[0]===l[1]?.01:0),py+.01):c.moveTo(px,py);
      }
    }
    c.stroke();
  };
  const zh=(value,x,y,size,color,align="left")=>{
    trace?.push({text:value,color});
    c.font="600 "+size+"px \"Noto Sans TC\",\"PingFang TC\",\"Microsoft JhengHei\",\"Noto Sans CJK TC\",sans-serif";
    c.textAlign=align;c.textBaseline="middle";c.fillStyle=color;c.fillText(value,x,y);
  };
  const box=(x,y,w,h,color,width=2,fill)=>{
    if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}
    if(width){c.strokeStyle=color;c.lineWidth=width;c.strokeRect(x,y,w,h);}
  };
  const poly=(pts,fill,stroke,width=2)=>{
    c.beginPath();for(let i=0;i<pts.length;i+=2)i?c.lineTo(pts[i],pts[i+1]):c.moveTo(pts[i],pts[i+1]);c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  };
  const arc=(x,y,r,a,b,color,width=2)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,y,r,a,b);c.stroke();};
  const clip=(x,y,w,h,draw)=>{c.save();c.beginPath();c.rect(x,y,w,h);c.clip();draw();c.restore();};
  const mark=(x=256,align=.5)=>text("DEMO · NOT FOR FLIGHT",x,501,8.5,C.dim,align,.14);
  return {c,line,text,zh,box,poly,arc,clip,mark};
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
  p.mark();
}

function gauge(p,x,y,r,label,sub){
  const {arc,line,text}=p,a0=-Math.PI*1.12,a1=Math.PI*.12;
  arc(x,y,r,a0,a1,C.amber,2.6);
  for(const a of [a0,a1])line(C.amber,2.6,x+Math.cos(a)*(r-8),y+Math.sin(a)*(r-8),x+Math.cos(a)*r,y+Math.sin(a)*r);
  text("XX",x,y+4,label==="N1"?20:18,C.amber,.5);
}
function ewd(p,m){
  const {line,text,zh,poly}=p,L=132,R=316,mid=(L+R)/2;
  for(const x of [L,R]){gauge(p,x,62,43,"N1");gauge(p,x,162,34,"EGT");}
  const row=(name,unit,y,size=15)=>{text(name,mid,y-8,size,C.white,.5);text(unit,mid,y+11,11,C.cyan,.5);};
  row("N1","%",62);row("EGT","°C",160);
  for(const [name,unit,y] of [["N2","%",222],["FF","KG/H",260]]){
    text(name,mid,y-(unit==="%"?5:7),14,C.white,.5);text(unit,mid,y+11,9.5,C.cyan,.5);
    for(const x of [L,R])text("XX",x,y,17,C.amber,.5);
    for(const s of [-1,1])line(C.white,2,mid+s*36,y-4,mid+s*54,y+3);
  }
  // Fuel quantity and slat/flap position are not simulated either.
  text("FOB",24,306,15,C.white);text("XX",112,306,17,C.amber,.5);text("KG",146,306,11,C.cyan);
  text("S",326,300,12,C.white);text("F",416,300,12,C.white);text("FLAP",374,321,12,C.white,.5);
  poly([356,294,392,294,400,306,350,306],C.grey);text("XX",430,320,15,C.amber,.5);
  text("ENG 1",430,48,13,C.white);text("ENG 2",430,70,13,C.white);zh("未實作",430,96,20,C.amber);
  line(C.white,2.6,14,342,318,342);line(C.white,2.6,342,342,498,342);line(C.white,2.6,330,354,330,476);
  m.memoLeft.forEach((t,i)=>text(t,20,366+i*25,14.5,C.green));
  zh("引擎系統未實作",20,400,21,C.amber);
  text("ENG NOT SIMULATED",20,428,13,C.white);
  zh("XX = 未模擬的數值",20,454,17,C.dim);
  m.memo.forEach((t,i)=>text(t,348,366+i*25,14.5,C.green));
  p.mark();
}

function sdFrame(p,m,title){
  const {line,text}=p;
  text(title,16,24,19,C.white);line(C.white,2.2,14,40,18+textWidth(title,19),40);
  line(C.white,2.4,8,436,504,436);line(C.white,2.4,164,436,164,488);line(C.white,2.4,338,436,338,488);
  text("TAT",16,452,12,C.white);text("XX",74,452,13,C.amber);text("°C",116,452,11,C.cyan);
  text("SAT",16,474,12,C.white);text("XX",74,474,13,C.amber);text("°C",116,474,11,C.cyan);
  if(m.time)text(m.time,251,463,18,C.green,.5);
  text("GW",352,463,13,C.white);text("-----",396,463,14,C.cyan);text("KG",474,463,11,C.cyan);
  p.mark();
}
function box3(p,x,y,w,name,rows,nameColor=C.white){
  const {box,text}=p;
  box(x,y,w,20+rows.length*20,C.grey,2,C.bg);text(name,x+w/2,y+12,name.length>6?11:12.5,nameColor,.5);
  rows.forEach(([v,u,color],i)=>{const yy=y+32+i*19;text(v,x+w*.56,yy,13.5,color||C.green,1);text(u,x+w*.64,yy,10.5,C.cyan);});
}
function elec(p,m){
  const {line,text,box,poly}=p,live=C.green;
  sdFrame(p,m,"ELEC");
  const bus=(name,x,y,w,amber=false)=>{box(x-w/2,y-10,w,20,null,0,"#39434c");text(name,x,y,14,amber?C.amber:C.green,.5);};
  // Wires first. Both AC buses are fed from the single active source through the bus tie.
  const w=2.8,X1=72,X2=440,XE=256,tie=290;
  line(live,w,X1,210,X1,120);line(live,w,X2,210,X2,120);                 // AC 1/2 > TR > DC 1/2
  line(live,w,X1+36,110,180,110,180,66,212,66);                           // DC 1 > DC BAT
  line(live,w,XE,68,XE,100);                                              // DC BAT > DC ESS
  line(live,w,X1+36,220,212,220);                                         // AC 1 > AC ESS
  line(live,w,X1,tie,X1,230);line(live,w,X2,tie,X2,230);line(live,w,X1,tie,X2,tie);
  if(m.source==="EXT")line(live,w,318,tie,318,306);else line(live,w,194,tie,194,306);
  for(const [i,x] of [[0,128],[1,384]]){                                  // batteries: idle in AUTO while the TRs feed DC BAT, so no line is drawn
    const on=m.batteries[i];
    box3(p,x-34,14,68,"BAT "+(i+1),on?[["28","V"],["XX","A",C.amber]]:[]);
    if(!on)text("OFF",x,40,13,C.white,.5);
  }
  bus("DC BAT",XE,58,88);bus("DC 1",X1,110,72);bus("DC ESS",XE,110,88);bus("DC 2",X2,110,72);
  box3(p,X1-38,136,76,"TR 1",[["28","V"],["XX","A",C.amber]]);box3(p,X2-38,136,76,"TR 2",[["28","V"],["XX","A",C.amber]]);
  text("ESS TR",206,156,12,C.white,.5);text("EMER GEN",306,156,12,C.white,.5);
  bus("AC 1",X1,220,72);bus("AC ESS",XE,220,88);bus("AC 2",X2,220,72);
  // The engine generators do not turn: engines are not simulated.
  for(const [x,n] of [[X1,"1"],[X2,"2"]]){
    box3(p,x-38,306,76,"GEN "+n,[["0","%",C.amber],["0","V",C.amber],["0","HZ",C.amber]],C.amber);
    text("IDG "+n,x,402,12.5,C.white,.5);text("XX",x-2,421,13,C.amber,1);text("°C",x+6,421,10.5,C.cyan);
  }
  const a=m.apu,off=a.master&&!a.generator;
  box3(p,156,306,76,"APU GEN",!a.master||off?[]:[["XX","%",C.amber],a.available?["115","V"]:["0","V",C.amber],a.available?["400","HZ"]:["0","HZ",C.amber]],
    a.master&&(off||!a.available)?C.amber:C.white);
  if(off)text("OFF",194,336,13,C.white,.5);
  if(m.ext)box3(p,280,306,76,"EXT PWR",[["115","V"],["400","HZ"]]);
  p.zh("簡化電力 · V/HZ 為標稱值 · XX 未模擬",256,412,13,C.dim,"center");
}
function apu(p,m){
  const {c,line,text,box,poly,arc}=p,a=m.apu;
  sdFrame(p,m,"APU");
  if(a.available)text("AVAIL",256,30,17,C.green,.5);
  if(a.contactor){line(C.green,2.8,106,76,106,58);poly([106,46,99,58,113,58],null,C.green,2.5);}
  if(!a.generator){box3(p,62,76,88,"APU GEN",[],C.amber);text("OFF",106,108,13,C.white,.5);}
  else box3(p,62,76,88,"APU GEN",[["XX","%",C.amber],a.available?["115","V"]:["0","V",C.amber],a.available?["400","HZ"]:["0","HZ",C.amber]],a.available?C.white:C.amber);
  // Bleed: valve position follows the simulation; the duct pressure is not simulated.
  const bx=392;
  box3(p,bx-44,96,88,"BLEED",[["XX","PSI",C.amber]]);
  line(C.green,2.8,bx,96,bx,86);arc(bx,72,13,0,Math.PI*2,C.green,2.8);
  if(a.bleed){line(C.green,2.8,bx,85,bx,46);poly([bx,34,bx-7,46,bx+7,46],null,C.green,2.5);}
  else line(C.green,2.8,bx-13,72,bx+13,72);
  line(C.white,2.6,40,176,472,176);line(C.white,2.6,40,176,40,192);line(C.white,2.6,472,176,472,192);
  const dial=(y,name,unit,value,frac,red)=>{
    const x=150,r=46,a0=-Math.PI*1.1,a1=Math.PI*.1,at=f=>a0+(a1-a0)*f;
    arc(x,y,r,a0,at(red),value===null?C.amber:C.white,2.6);if(value!==null)arc(x,y,r,at(red),a1,C.red,4);
    if(value!==null){const q=at(frac);line(C.green,4,x+Math.cos(q)*(r-24),y+Math.sin(q)*(r-24),x+Math.cos(q)*(r+7),y+Math.sin(q)*(r+7));}
    text(value===null?"XX":value,x+8,y+20,19,value===null?C.amber:C.green,.5);
    text(name,226,y-14,15,C.white);text(unit,226,y+8,12,C.cyan);
  };
  dial(252,"N","%",a.n,a.n/120,.89);
  dial(362,"EGT","°C",null,0,1);
  if(a.master)text("FLAP OPEN",330,262,15,C.green);
  p.zh(a.available?"啟動完成（簡化模擬）":a.starting?"啟動中（簡化模擬）":a.n>0?"停轉中（簡化模擬）":"尚未按下 START",330,300,15,C.amber);
  p.zh("時間壓縮，非實機數據",330,324,14,C.dim);
  p.zh("XX = 未模擬的數值",330,362,14,C.dim);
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
  m.ir.forEach((on,i)=>{const y=322+i*27;text("ADIRS "+(i+1),x0,y,17,C.white);text(on?"NAV":"OFF",x1,y,17,on?C.green:C.white,1);});
  zh("ADIRS 為簡化模擬，無對準程序",x0,404,15,C.dim);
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
  const p=pen(c,trace);
  if(m.kind==="PFD")pfd(p,m);
  else if(m.kind==="ND")nd(p,m);
  else if(m.kind==="EWD")ewd(p,m);
  else if(m.kind==="ECAM")(m.page==="APU"?apu:elec)(p,m);
  else mcdu(p,m);
}
