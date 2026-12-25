// SPDX-License-Identifier: GPL-2.0-only
// Signs of use, kept faint: a well kept aircraft some weeks after its last wash. Everything is a small step towards the
// colour of dust, oil or soot at a place where it gathers on a real one; how much is by eye (示意).
import {COWL} from "../../src/access-parts.mjs";
import {wheelsOf} from "./tyres.mjs";

const clamp=x=>x<0?0:x>1?1:x,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const blend=(c,d,t)=>{for(let k=0;k<3;k++)c[k]+=(d[k]-c[k])*t;};
const DUST=[118,111,100],OIL=[62,55,46],SOOT=[52,50,48],CHIP=[104,104,102];
const hash=(i,j,k)=>{let h=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(k,1274126177);h=Math.imul(h^h>>>13,1103515245);return ((h^h>>>16)>>>0)/4294967296;};
/** Smooth random numbers from 0 to 1, one hill or dip per unit of length. */
export function noise(x,y,z){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),e=t=>t*t*(3-2*t),u=e(x-i),v=e(y-j),w=e(z-k),mix=(a,b,t)=>a+(b-a)*t;
  const row=(b,c)=>mix(hash(i,b,c),hash(i+1,b,c),u);
  return mix(mix(row(j,k),row(j+1,k),v),mix(row(j,k+1),row(j+1,k+1),v),w);
}
const rough=(x,y,z)=>noise(x,y,z)*.75+noise(x*2.1+9,y*2.1,z*2.1)*.25;
/** Long marks along the flow of the air, about a hand wide, with clean paint between them. */
const streaks=(p,across=5)=>smooth(.42,.80,rough(p[0]*.45,p[1]*across,p[2]*across));
const tint=(out,k)=>{for(let i=0;i<3;i++)out[i]*=k;};

function onBody(p,n,out){
  const x=p[0],under=smooth(.1,-.75,n[1]);
  // Behind the nose wheel, and more behind the main wheels, spray and oil dry on the belly.
  const behind=smooth(3,4,x)*(1-smooth(5.5,8,x))*.6+smooth(15.6,17,x)*(1-smooth(23,30,x));
  if(under*behind>.01){blend(out,DUST,under*behind*(.07+.24*streaks(p)));blend(out,OIL,under*behind*.15*smooth(.60,.85,rough(x*.35+3,p[1]*11,p[2]*11)));}
  // Moist cabin air leaves a trail behind the outflow valve.
  const dx=x-26.5;if(dx>0&&dx<4&&p[2]<0){const away=Math.hypot(p[1]+.97-dx*.05,p[2]+1.38-dx*.03),wide=.10+.05*dx;blend(out,DUST,.42*Math.exp(-((away/wide)**2))*Math.exp(-dx/1.5)*(.6+.4*streaks(p)));}
  if(x>33.4)blend(out,SOOT,.42*smooth(34.35,35.2,x)*(.55+.45*rough(x*3,p[1]*7,p[2]*7)));
  // Insects and grit on the foremost metre.
  if(x<-1.55)blend(out,CHIP,.34*smooth(-1.7,-2.3,x)*smooth(.80,.90,noise(p[0]*85,p[1]*85,p[2]*85)));
}
function onWing(t,p,n,out){
  const side=Math.abs(p[2]),top=n[1]>0;
  blend(out,DUST,top?.09:.08);
  if(top||p[0]>22)return;
  const along=streaks([p[0]*1.3,0,p[2]],6),inner=1-smooth(6.5,9,side); // what the wheels throw up and the engines leave
  if(inner>0)blend(out,DUST,.16*inner*along*smooth(13,15.5,p[0]));
  blend(out,SOOT,.18*smooth(13.8,15.2,p[0])*(1-smooth(.35,.95,Math.abs(side-5.75)))*(.4+.6*along));
  if(side<5)blend(out,OIL,.14*smooth(15.6,16.6,p[0])*(1-smooth(4.2,5,side))*smooth(.55,.85,rough(p[0],p[2]*10,2)));
  if(/^Fairing/.test(t.object))blend(out,OIL,.15*smooth(.55,.85,rough(p[0]*.6,p[1]*9,p[2]*9)));
}
function onNacelle(p,n,out){
  const [,y,z]=COWL.centres[p[2]<0?1:0],across=p[2]-z,low=smooth(.55,.98,-(p[1]-y)/Math.hypot(p[1]-y,across));
  blend(out,DUST,.06);
  if(low>0)blend(out,OIL,low*smooth(9.7,10.6,p[0])*(.05+.34*smooth(.50,.80,rough(p[0]*.6,3,p[2]*11)))*(1-smooth(.12,.42,Math.abs(across))));
  blend(out,SOOT,.20*smooth(12.45,12.9,p[0])*(.5+.5*rough(p[0]*2,p[1]*6,p[2]*6)));
}

const clean=[0,0,0],STEP=3;
/**
 * Wears the paint of one point: `out` is sRGB, 0 to 255. The change goes in small steps, which nobody sees under the grain
 * of the material: large areas stay of one colour, and the pictures pack to little more than those of a clean aircraft.
 */
export function wear(t,p,n,out){
  for(let k=0;k<3;k++)clean[k]=out[k];
  soil(t,p,n,out);
  const change=(Math.abs(out[0]-clean[0])+Math.abs(out[1]-clean[1])+Math.abs(out[2]-clean[2]))/3;if(change<1e-6)return;
  const share=Math.round(change/STEP)*STEP/change;for(let k=0;k<3;k++)out[k]=clean[k]+(out[k]-clean[k])*share;
}
function soil(t,p,n,out){
  const name=t.object;
  if(/^(Fan|FanSpinning|Intake|GuideVanes|WindowFrames|WindshildWiper)/.test(name)&&!/^FanC/.test(name))return;
  if(wheelsOf(name))return blend(out,DUST,.09);           // as the tyre around it
  if(t.colour.rgb){                                       // our own shapes: oil gathers at the bottom of an engine
    if(/^(Gearbox|FanCase|EnginePipes|Engine[SGP])/.test(name))blend(out,OIL,.34*smooth(-2.9,-3.35,p[1])*smooth(.4,.75,rough(p[0]*6,p[1]*6,p[2]*6)));
    return;
  }
  if(t.texture==="LandingGears.png"){
    if(/Wheels/.test(name)){if(out[0]+out[1]+out[2]<200)blend(out,DUST,.09);}
    else blend(out,OIL,.24*smooth(.60,.82,rough(p[0]*6,p[1]*4,p[2]*6)));
    return;
  }
  if(t.texture==="Static-Elements.png"||/\.Inner$/.test(name)){if(p[1]<-1.05&&p[0]>13&&p[0]<17)blend(out,OIL,.24*smooth(.55,.8,rough(p[0]*2.5,p[1]*2.5,p[2]*2.5)));return;}
  if(/^(EngineLEAP|Reverser|FanCowl|OilDoor)/.test(name))return void onNacelle(p,n,out);
  if(/^Pylon/.test(name))return blend(out,SOOT,.05+.18*smooth(13,14.5,p[0])*streaks(p,5));
  if(/^Exhaust/.test(name))return tint(out,.90+.18*rough(p[0]*1.5,p[1]*12,p[2]*12));
  if(/^(Wings|Slat|Flap|Fairing|Spoiler|Aileron|LightWing|Hstabs|Elevator)/.test(name))return void onWing(t,p,n,out);
  if(!/^Sharklet/.test(name))onBody(p,n,out);
}
