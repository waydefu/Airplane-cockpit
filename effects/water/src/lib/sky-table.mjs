// SPDX-License-Identifier: GPL-2.0-only
// The clear sky for every height of the sun, worked out once: moving the clock then only moves one texture coordinate.
// Scattering code from src/environment-logic.mjs (this project), changed to take the elevation of the sun.
const RAD=Math.PI/180,clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export const SKY={w:32,h:32,d:36,lowest:-12,power:1.7}; // bearing from the sun, elevation, sun elevation
export const sunCoord=e=>Math.pow(clamp((e-SKY.lowest)/(90-SKY.lowest)),1/SKY.power);
const sunOf=t=>SKY.lowest+(90-SKY.lowest)*t**SKY.power;
const RE=6360e3,RA=6440e3,HR=8000,HM=1300,BR=[5.8e-6,13.5e-6,33.1e-6],OZ=[.65e-6,1.881e-6,.085e-6],HAZE=7e-6,E=20;
const hitTop=(r,mu)=>{const d=r*r*(mu*mu-1)+RA*RA;return -r*mu+Math.sqrt(Math.max(d,0));};
const TW=64,TH=24,muOf=x=>{const s=x*2-1;return Math.sign(s)*Math.abs(s)**2.2*(s<0?.35:1);},xOf=mu=>clamp(((mu<0?-((-mu/.35)**(1/2.2)):mu**(1/2.2))+1)/2);
let table=null;
function transmittance(){
  if(table)return table;table=new Float32Array(TW*TH*3);
  for(let j=0;j<TH;j++)for(let i=0;i<TW;i++){
    const r=RE+(j/(TH-1))**2*(RA-RE-1),mu=muOf(i/(TW-1)),L=hitTop(r,mu),N=24,k=(j*TW+i)*3;
    for(let s=0;s<N;s++){const a=(s/N)**2*L,b=((s+1)/N)**2*L,t=(a+b)/2,h=Math.sqrt(r*r+t*t+2*r*mu*t)-RE,w=b-a;table[k]+=Math.exp(-h/HR)*w;table[k+1]+=Math.exp(-h/HM)*w;table[k+2]+=Math.max(0,1-Math.abs(h-25000)/15000)*w;}
  }
  return table;
}
function sunThrough(h,mu,out){
  const r=RE+h,horizon=-Math.sqrt(Math.max(0,1-(RE/r)**2)),vis=smooth(horizon-.006,horizon+.006,mu);
  if(vis<=0){out[0]=out[1]=out[2]=0;return;}
  const t=transmittance(),x=xOf(mu)*(TW-1),y=Math.sqrt(clamp(h/(RA-RE-1)))*(TH-1),i=Math.min(x|0,TW-2),j=Math.min(y|0,TH-2),a=x-i,b=y-j,k=(j*TW+i)*3,d=[0,0,0];
  for(let c=0;c<3;c++)d[c]=(t[k+c]*(1-a)+t[k+3+c]*a)*(1-b)+(t[k+TW*3+c]*(1-a)+t[k+TW*3+3+c]*a)*b;
  for(let c=0;c<3;c++)out[c]=vis*Math.exp(-(BR[c]*d[0]+HAZE*1.11*d[1]+OZ[c]*d[2]));
}
/** Colour of sunlight at a height in metres, for a sun elevation in degrees. */
export function sunColour(elevation,height=15){const o=[0,0,0];sunThrough(clamp(height,0,60000),Math.sin(elevation*RAD),o);return o.map(x=>x*E);}
const half=new Float32Array(1),bits=new Uint32Array(half.buffer);
/** Positive numbers only. */
const toHalf=v=>{half[0]=Math.min(v,65000);const x=bits[0],e=(x>>>23)-112;return e<=0?0:(e<<10)|((x>>>13)&1023);};
function slice(z,data,out){
  const {w:W,h:H,d:D}=SKY,elevation=sunOf(z/(D-1)),sx=Math.cos(elevation*RAD),sy=Math.sin(elevation*RAD),N=20,g=.78,ts=[0,0,0],sum=[0,0,0];let weight=0;const amb=[0,0,0];
  for(let j=0;j<H;j++){const v=j/(H-1),el=Math.max(.0025,v*v*Math.PI/2),dy=Math.sin(el),dh=Math.cos(el);
    for(let i=0;i<W;i++){const u=i/(W-1),az=u*u*Math.PI,dx=dh*Math.cos(az),dz=dh*Math.sin(az),c0=clamp(dx*sx+dy*sy,-1,1),pr=3/(16*Math.PI)*(1+c0*c0),pm=3/(8*Math.PI)*((1-g*g)*(1+c0*c0))/((2+g*g)*(1+g*g-2*g*c0)**1.5),r0=RE+15,L=Math.min(hitTop(r0,dy),420e3);
      sum[0]=sum[1]=sum[2]=0;let dr=0,dm=0,doz=0;
      for(let s=0;s<N;s++){const a=(s/N)**2*L,b=((s+1)/N)**2*L,t=(a+b)/2,w=b-a,px=dx*t,py=r0+dy*t,pz=dz*t,r=Math.hypot(px,py,pz),h=r-RE,rr=Math.exp(-h/HR),mm=Math.exp(-h/HM),oo=Math.max(0,1-Math.abs(h-25000)/15000),o0=dr+rr*w/2,o1=dm+mm*w/2,o2=doz+oo*w/2;
        dr+=rr*w;dm+=mm*w;doz+=oo*w;const mu=(px*sx+py*sy)/r;sunThrough(h,mu,ts);const ms=smooth(-.17,.30,mu)*.085;
        for(let c=0;c<3;c++){const T=Math.exp(-(BR[c]*o0+HAZE*1.11*o1+OZ[c]*o2)),sr=BR[c]*rr,sm=HAZE*mm;sum[c]+=w*T*(ts[c]*(sr*pr+sm*pm)+ms*[.75,.9,1][c]*(sr+sm));}}
      const k=((z*H+j)*W+i)*4,solid=Math.cos(el)*2*v*2*u*(j===H-1||j===0||i===0||i===W-1?.5:1);weight+=solid*dy;
      for(let c=0;c<3;c++){data[k+c]=toHalf(sum[c]*E);amb[c]+=sum[c]*E*solid*dy;}data[k+3]=15360;}}
  for(let c=0;c<3;c++)out[z*3+c]=amb[c]/weight*Math.PI;
}
/** {data: half floats RGBA, ambient(elevation)}; rest() is awaited now and then so that the page stays alive. */
export async function makeSkyTable(rest=()=>null){
  const {w,h,d}=SKY,data=new Uint16Array(w*h*d*4),amb=new Float32Array(d*3);let since=performance.now();
  for(let z=0;z<d;z++){slice(z,data,amb);if(performance.now()-since>12){await rest(z/d);since=performance.now();}}
  return {data,ambient(e){const x=sunCoord(e)*(d-1),i=Math.min(x|0,d-2),f=x-i;return [0,1,2].map(c=>amb[i*3+c]*(1-f)+amb[i*3+3+c]*f);}};
}
