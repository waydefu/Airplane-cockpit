#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Draws the printed card beside each seat (res/checklist.png of the flight deck, material "checklist.000"). Everything on
// it is ours: words, arrangement, paper and wear. It takes the place of upstream's picture, which looked like a scan of a
// real card and named no origin. The card is an ornament, not a checklist: it says so itself, and it is not for flight.
//
//   A320_TOOLS=/dir/with/node_modules node scripts/draw-checklist.mjs OUT.png
//
// The lettering uses Liberation Sans (OFL 1.1) and WenQuanYi Zen Hei (GPL-2.0 with font exception) of the system. No font
// file is distributed. scripts/clean-sources.mjs puts the finished picture into the source archive.
import path from "node:path";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";

export const SIZE=[1024,512];
// The part of the picture that upstream's two stickers show, 137 by 64 mm. The rest is never seen.
export const CARD=Object.freeze({x0:7,y0:7,x1:838,y1:375});
export const WORDS=Object.freeze({
  title:"COCKPIT CARD",number:"示意 No. 1",
  columns:[
    ["GETTING READY",["Doors shut","Brake holding","Beacon light on","People clear"]],
    ["BEFORE WE GO",["Controls move freely","Flaps where planned","Cabin is ready","Right runway"]],
    ["BACK AT THE GATE",["Engines off","Beacon light off","Wheels blocked","Cabin lights on"]]
  ],
  small:"示意  NOT FOR FLIGHT  –  a drawing for a web page, not a real checklist"
});

const INK=[52,50,51],PAPER=[226,221,207],SCALE=4;
function random(seed){let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
/** Smooth random field, about -1 to 1, with spots `cell` pixels wide. */
function field(seed,cell){
  const next=random(seed),w=Math.ceil(SIZE[0]/cell)+3,h=Math.ceil(SIZE[1]/cell)+3,v=Float32Array.from({length:w*h},()=>next()*2-1);
  return (x,y)=>{
    const u=x/cell+1,t=y/cell+1,i=u|0,j=t|0,f=u-i,g=t-j,a=f*f*(3-2*f),b=g*g*(3-2*g),k=j*w+i;
    return (v[k]*(1-a)+v[k+1]*a)*(1-b)+(v[k+w]*(1-a)+v[k+w+1]*a)*b;
  };
}
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),step=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};

function lettering(){
  const {x0,y0,x1}=CARD,left=x0+34,wide=x1-x0-68,gap=16,column=(wide-2*gap)/3;
  const sans='font-family="Liberation Sans"',word=(x,y,size,words,more="")=>`<text x="${x}" y="${y}" font-size="${size}" ${more}>${words}</text>`;
  let out=word(left,y0+50,28,WORDS.title,`${sans} font-weight="bold" letter-spacing="3"`)
    +word(left+wide,y0+49,17,WORDS.number,'font-family="Liberation Sans, WenQuanYi Zen Hei" text-anchor="end"')
    +`<rect x="${left}" y="${y0+63}" width="${wide}" height="2.4"/>`;
  WORDS.columns.forEach(([head,lines],i)=>{
    const x=left+i*(column+gap);
    out+=`<rect x="${x}" y="${y0+82}" width="${column}" height="31" rx="3"/>`+word(x+11,y0+104,17.5,head,`${sans} font-weight="bold" letter-spacing="1" fill="#000"`);
    lines.forEach((line,k)=>{
      const y=y0+148+k*41;
      out+=`<rect x="${x+3}" y="${y-15}" width="16" height="16" rx="1.5" fill="none" stroke="#fff" stroke-width="1.9"/>`+word(x+31,y,20.5,line,sans);
      if(k<lines.length-1)out+=`<rect x="${x+31}" y="${y+11.5}" width="${column-31}" height=".8" opacity=".55"/>`;
    });
  });
  out+=word(left,CARD.y1-23,14.5,WORDS.small,'font-family="Liberation Sans, WenQuanYi Zen Hei" letter-spacing=".3"');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE[0]*SCALE}" height="${SIZE[1]*SCALE}" viewBox="0 0 ${SIZE.join(" ")}"><rect width="100%" height="100%" fill="#000"/>`
    +`<g fill="#fff" transform="rotate(-.28 420 190)">${out}</g></svg>`;
}
export async function drawChecklist(sharp){
  const [W,H]=SIZE,w=W*SCALE,h=H*SCALE;
  // The ink has spread a little into the paper.
  const {data:ink}=await sharp(Buffer.from(lettering())).removeAlpha().toColourspace("b-w").blur(SCALE*.42).raw().toBuffer({resolveWithObject:true});
  const waveX=field(1,90),waveY=field(2,70),press=field(3,120),blot=field(4,17),ragged=field(5,2.2),grain=field(6,1.6),cloud=field(7,150),soil=field(8,42),hair=random(9);
  const {x0,y0,x1,y1}=CARD,out=Buffer.alloc(W*H*3);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    if(x>CARD.x1+24||y>CARD.y1+24){PAPER.forEach((v,k)=>{out[(y*W+x)*3+k]=v;});continue;} // never seen
    let cover=0;
    for(let j=0;j<SCALE;j++)for(let i=0;i<SCALE;i++){
      const px=x+(i+.5)/SCALE,py=y+(j+.5)/SCALE; // paper stretches in the press, so no line is quite straight
      const sx=clamp(Math.round((px+.55*waveX(px,py))*SCALE),0,w-1),sy=clamp(Math.round((py+.55*waveY(px,py))*SCALE),0,h-1);
      cover+=step(.28,.72,ink[sy*w+sx]/255+.13*ragged(px,py));
    }
    cover/=SCALE*SCALE;
    // Where many thumbs held it, and along the fold across one corner, the print is worn.
    const edge=Math.min(x-x0,x1-x,y-y0,y1-y),thumb=Math.max(0,1-Math.hypot((x-x1+30)/120,(y-y1+90)/100),1-Math.hypot((x-x0-25)/90,(y-y1+60)/90));
    const fold=Math.abs((x-x0)*.62+(y-y0)-92-2.5*waveX(x*2%W,y))/1.15,crease=Math.max(0,1-fold)*(x-x0<150?1:0);
    const strength=clamp(.86+.07*press(x,y)+.06*blot(x,y)-.16*thumb-.45*crease);
    const light=1+.012*cloud(x,y)+.007*grain(x,y)-.05*thumb*(.75+.5*soil(x,y))-.012*Math.max(0,soil(x,y))-.035*Math.exp(-Math.max(0,edge)/5)-.07*crease+.03*Math.max(0,1-Math.abs(fold-2.2));
    const yellow=.02*Math.exp(-Math.max(0,edge)/38)+.02*thumb,speck=hair()<.00012?.8:1;
    for(let k=0;k<3;k++){
      const paper=PAPER[k]*light*(1-yellow*k)*speck;
      out[(y*W+x)*3+k]=Math.round(clamp(paper+(INK[k]-paper)*cover*strength,0,255));
    }
  }
  return sharp(out,{raw:{width:W,height:H,channels:3}}).png({compressionLevel:9}).toBuffer();
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  if(!process.env.A320_TOOLS||!process.argv[2])throw new Error("Set A320_TOOLS and name the file to write");
  const sharp=createRequire(path.join(path.resolve(process.env.A320_TOOLS),"index.js"))("sharp"),{writeFileSync}=await import("node:fs");
  writeFileSync(process.argv[2],await drawChecklist(sharp));
}
