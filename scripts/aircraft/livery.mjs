// SPDX-License-Identifier: GPL-2.0-only
// Paints the skin. The colour scheme is our own and carries no airline, name or registration. From the upstream
// sheets only the drawing is used: panel lines, hatches, markings and the grey parts. The upstream sheet for the
// fuselage and wings is coloured like a factory primer; where it is, only the ratio to its surroundings is kept.
import path from "node:path";
import {partOfObject} from "../../src/aircraft-parts.mjs";
import {DISC,FAN} from "./engine.mjs";
import {buildBvh,trace} from "../raytrace.mjs";

const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const blend=(c,d,t)=>{for(let k=0;k<3;k++)c[k]=mix(c[k],d[k],t);};

// sRGB, 0 to 255
const WHITE=[213,216,219],BELLY=[150,156,163],TEAL=[13,84,96],TEAL_LIGHT=[24,120,130],AMBER=[226,150,42],
  WING_TOP=[166,171,176],WING_UNDER=[152,158,164],DARK=[24,26,29],ALUMINIUM=[205,208,212],LINER=[142,145,148],RED=[186,34,30];

const SHEETS=["Fuse-Main.png","engine-leap1a.png","LandingGears.png","Static-Elements.png"];
/** Loads the upstream pictures, plus a median of the first one that knows the colour around every line. */
export async function loadSkins(folder,sharp){
  const skins={};
  for(const name of SHEETS){
    const {data,info}=await sharp(path.join(folder,name)).flatten({background:"#f2f2f2"}).removeAlpha().raw().toBuffer({resolveWithObject:true});
    skins[name]={data,size:info.width};
  }
  const fuse=skins["Fuse-Main.png"],raw={width:fuse.size,height:fuse.size,channels:3};
  fuse.around=await sharp(fuse.data,{raw}).median(31).raw().toBuffer();
  const {data,info}=await sharp(path.join(folder,"placards.png")).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  skins.placards={data,size:info.width};
  return skins;
}
function sample({size},data,channels,u,v,out){
  const x=clamp(u*size-.5,0,size-1.001),y=clamp(v*size-.5,0,size-1.001),i=x|0,j=y|0,a=x-i,b=y-j,k=(j*size+i)*channels,r=size*channels;
  for(let c=0;c<channels;c++)out[c]=(data[k+c]*(1-a)+data[k+channels+c]*a)*(1-b)+(data[k+r+c]*(1-a)+data[k+r+channels+c]*a)*b;
  return out;
}

// Areas of the upstream pictures, in shares of their size: left, top, right, bottom.
const inside=(u,v,[a,b,c,d])=>u>a&&u<c&&v>b&&v<d;
const REGISTRATIONS=[[.648,.110,.697,.123],[.648,.308,.697,.322]];
/** Strips the upstream artist left black because other parts cover them; nothing drawn there is kept. */
const BLANKS=[[.3265,.117,.357,.318],[.5245,.127,.584,.303]];
const LOGOS=[[.14,.07,.24,.12],[.14,.262,.24,.298],[.14,.706,.24,.735],[.14,.889,.24,.92]];
const PURPLE=c=>c[0]>90&&c[2]>90&&c[1]<c[0]*.45&&c[1]<c[2]*.45; // marker patches of the upstream author

// ---------------------------------------------------------------- colour scheme

/** Distance behind the sweeping edge of the tail colour, in metres; negative in front of it. */
const tailEdge=p=>p[0]-(28.6-.95*Math.max(0,p[1]+1.9)-.10*(p[1]+1.9)**2);
function bodyColour(p,n,out,aa){
  const height=p[1]+.13; // above the middle of the fuselage
  for(let k=0;k<3;k++)out[k]=mix(BELLY[k],WHITE[k],smooth(-aa,aa,height+1.12-.10*Math.max(0,p[0]-22)));
  const e=tailEdge(p),band=(from,to)=>smooth(from-aa,from+aa,e)*(1-smooth(to-aa,to+aa,e));
  const deep=smooth(-2,8,p[1]);
  blend(out,[mix(TEAL[0],TEAL_LIGHT[0],deep),mix(TEAL[1],TEAL_LIGHT[1],deep),mix(TEAL[2],TEAL_LIGHT[2],deep)],smooth(-aa,aa,e));
  blend(out,AMBER,band(-.42,-.24));
  blend(out,TEAL_LIGHT,band(-.80,-.74));
  // The cone behind the tail stays bare: it surrounds the APU exhaust.
  blend(out,[150,152,154],smooth(-aa,aa,p[0]-34.25)*(1-smooth(2.2,2.6,p[1])));
}
function sharkletColour(p,n,out,aa){
  const rise=p[1]-.55;for(let k=0;k<3;k++)out[k]=WING_TOP[k];
  blend(out,TEAL,smooth(-aa,aa,rise));blend(out,AMBER,smooth(-aa,aa,rise)*(1-smooth(.09-aa,.09+aa,rise)));
}

// ---------------------------------------------------------------- windows

/** Segments of the outline of the windscreen, to paint its dark frame. */
function outline(triangles){
  const edges=new Map(),key=p=>p.map(x=>Math.round(x*500)).join();
  for(const t of triangles)for(let k=0;k<3;k++){
    const a=t.corners[k].p,b=t.corners[(k+1)%3].p,id=[key(a),key(b)].sort().join("|");
    edges.set(id,edges.has(id)?null:[a,b]);
  }
  return [...edges.values()].filter(Boolean);
}
function distanceTo(segments,p){
  let best=1e9;
  for(const [a,b] of segments){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy+(p[2]-a[2])*dz)/(dx*dx+dy*dy+dz*dz||1));
    best=Math.min(best,(p[0]-a[0]-dx*t)**2+(p[1]-a[1]-dy*t)**2+(p[2]-a[2]-dz*t)**2);
  }
  return Math.sqrt(best);
}
export const WINDOW={width:.245,height:.345,round:.105};
/** Signed distance to a cabin window outline, metres; negative inside. */
export function windowDistance(dx,dy){
  const x=Math.abs(dx)-WINDOW.width/2+WINDOW.round,y=Math.abs(dy)-WINDOW.height/2+WINDOW.round;
  return Math.hypot(Math.max(x,0),Math.max(y,0))+Math.min(Math.max(x,y),0)-WINDOW.round;
}
/** Middles of the cabin windows, found as grey spots in the olive window row of the upstream sheet: [{x,y,side,open}]. */
export function findWindows(skins,triangles){
  const skin=skins["Fuse-Main.png"],S=skin.size,out=[],body=triangles.filter(t=>t.object==="Fuselage");
  for(const [row,side] of [[397/4096,1],[1373/4096,-1]]){
    let start=-1;
    for(let x=Math.round(.15*S);x<.75*S;x++){
      const k=(Math.round(row*S)*S+x)*3,dark=skin.data[k]<180&&Math.abs(skin.data[k]-skin.data[k+2])<16;
      if(dark&&start<0)start=x;
      if(!dark&&start>=0){
        if(x-start>.004*S){
          const u=((start+x)/2+.5)/S,hit=body.map(t=>locate(t,u,row)).find(Boolean);
          if(hit&&Math.sign(hit[2])===side)out.push({x:hit[0],y:hit[1],side});
        }
        start=-1;
      }
    }
  }
  // Some blinds are down, a fixed pattern of our own.
  out.forEach((w,i)=>{w.open=(i*7919%31)%6!==0;});
  return out;
}
function locate(t,u,v){
  const [a,b,c]=t.corners.map(k=>k.uv),d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(!d)return null;
  const q=((u-a[0])*(c[1]-a[1])-(v-a[1])*(c[0]-a[0]))/d,r=((v-a[1])*(b[0]-a[0])-(u-a[0])*(b[1]-a[1]))/d;
  if(q<0||r<0||q+r>1)return null;
  return [0,1,2].map(k=>t.corners[0].p[k]*(1-q-r)+t.corners[1].p[k]*q+t.corners[2].p[k]*r);
}

// ---------------------------------------------------------------- stickers

/** The upstream stickers float a millimetre above the skin; a short ray from the skin finds them. */
function stickers(placards,skin){
  if(!placards.length)return ()=>{};
  const bvh=buildBvh(Float32Array.from(placards.flatMap(t=>t.corners.flatMap(c=>c.p)))),hit={},s=[0,0,0,0];
  return (p,n,out)=>{
    if(!trace(bvh,p[0]-n[0]*.012,p[1]-n[1]*.012,p[2]-n[2]*.012,n[0],n[1],n[2],.03,hit))return;
    const [a,b,c]=placards[hit.id].corners.map(k=>k.uv),w=1-hit.u-hit.v;
    sample(skin,skin.data,4,a[0]*w+b[0]*hit.u+c[0]*hit.v,a[1]*w+b[1]*hit.u+c[1]*hit.v,s);
    blend(out,s,s[3]/255);
  };
}

/** Returns colour(triangle, p, n, uv, texel, out): sRGB 0 to 255 for one point of the skin. */
export function createPainter({skins,triangles,placards,windows}){
  const frame=outline(triangles.filter(t=>t.object==="Windsheild")),sticker=stickers(placards,skins.placards);
  const c=[0,0,0],around=[0,0,0],BODY=/^(Fuselage|Door|Cargo|GPUServiceDoor|AvionicsVentDoor|OutflowValve|Antenna|AOASensor|ApuFlap|NLG|MLGGearDoor|RatDoor|Rudder)/;
  return (t,p,n,uv,texel,out)=>{
    const skin=skins[t.texture],[u,v]=uv,aa=texel*.6;
    if(!skin){for(let k=0;k<3;k++)out[k]=clamp(t.colour[k])*170+20;return out;}
    sample(skin,skin.data,3,u,v,c);
    if(t.texture!=="Fuse-Main.png"){
      for(let k=0;k<3;k++)out[k]=c[k];
      if(t.texture==="engine-leap1a.png"){
        const white=Math.min(...c)>225||LOGOS.some(r=>inside(u,v,r));
        if(white)for(let k=0;k<3;k++)out[k]=WHITE[k];
        if(/^Intake/.test(t.object))for(let k=0;k<3;k++)out[k]=ALUMINIUM[k]; // upstream paints a reflection on the polished lip
        if(/^EngineLEAP/.test(t.object)&&p[0]<FAN[0]+.06&&n[1]*(p[1]-FAN[1])+n[2]*(p[2]-Math.sign(p[2])*FAN[2])<0)blend(out,LINER,.7); // pale lining in front of the fan, near black upstream
        if(partOfObject(t.object)?.disc)for(let k=0;k<3;k++)out[k]*=DISC.paint;
        // One coloured ring just behind the inlet, matching the tail.
        if(/^(EngineLEAP[LR]$|Reverser.DoorLEAP$)/.test(t.object)&&white){
          const x=p[0]-FAN[0]+.12,ring=(a,b)=>smooth(a-aa,a+aa,x)*(1-smooth(b-aa,b+aa,x));
          blend(out,TEAL,ring(0,.30));blend(out,AMBER,ring(.34,.39));
        }
      }else if(PURPLE(c))for(let k=0;k<3;k++)out[k]=150;
      sticker(p,n,out);
      return out;
    }
    sample(skin,skin.around,3,u,v,around);
    const light=around[0]+around[1]+around[2],primer=Math.max(...around)-Math.min(...around)>12||light<40;
    // At the rim of a painted area the surroundings are blank paper: a ratio there would draw dark wedges.
    const rim=!primer&&Math.max(...c)-Math.min(...c)>12;
    const nose=t.object==="Fuselage"&&p[0]<.15; // a black radome upstream, white here
    const tip=p[1]>7.65; // the picture is black and blank paper around the top of the fin, never a drawing
    const lines=light<40||light>700||rim||nose||tip||[...REGISTRATIONS,...BLANKS].some(r=>inside(u,v,r))?1:clamp((c[0]+c[1]+c[2]+6)/(light+6),.25,1);
    const red=clamp((c[0]-Math.max(c[1],c[2])-70)/90);
    if(BODY.test(t.object)||t.object==="Fuselage"){
      bodyColour(p,n,out,aa);
      let keep=mix(1,lines,.85);
      if(t.object==="Fuselage"&&p[1]>.2&&p[1]<1&&p[0]>3.4&&p[0]<29.5){
        // Cabin windows are drawn here, sharper than the upstream picture; the glass itself is geometry.
        let d=1e9,near=null;
        for(const w of windows)if(Math.abs(w.x-p[0])<.4&&w.side*p[2]>0){const q=windowDistance(p[0]-w.x,p[1]-w.y);if(q<d){d=q;near=w;}}
        if(d<.16)keep=1;
        if(near){
          blend(out,[150,153,156],1-smooth(.022-aa,.022+aa,d));
          blend(out,near.open?DARK:[205,205,200],1-smooth(-aa,aa,d));
        }
      }
      if(t.object==="Fuselage"&&p[0]<3.2&&p[1]>.1&&p[1]<1.2)blend(out,DARK,1-smooth(.028-aa,.028+aa,distanceTo(frame,p))); // below the frames of nose.mjs
      for(let k=0;k<3;k++)out[k]*=keep;
      blend(out,RED,red);
    }else if(/^Sharklet/.test(t.object)){
      if(t.colour[0]===1&&t.colour[1]===1&&primer===false&&light<600)for(let k=0;k<3;k++)out[k]=c[k];
      else{sharkletColour(p,n,out,aa);for(let k=0;k<3;k++)out[k]*=mix(1,lines,.8);}
      // Coloured glass of the wing tip lamps.
      if(Math.max(...t.colour)-Math.min(...t.colour)>.3)for(let k=0;k<3;k++)out[k]=40+190*t.colour[k];
    }else if(primer){
      const base=n[1]>-.2?WING_TOP:WING_UNDER;
      for(let k=0;k<3;k++)out[k]=base[k]*mix(1,lines,.9);
      blend(out,RED,red);
    }else for(let k=0;k<3;k++)out[k]=c[k]*.82; // grey parts keep the upstream drawing
    sticker(p,n,out);
    return out;
  };
}
