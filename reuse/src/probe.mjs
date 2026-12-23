// For checks on the computer: everything of the page without its interface.
import * as THREE from "three";
import {createCockpit,LAYER} from "./cockpit.mjs";
import {createWorld} from "./world.mjs";
import {createWays} from "./ways.mjs";
import {VIEWS,poseOf} from "./pose.mjs";
const canvas=document.getElementById("view");
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,preserveDrawingBuffer:true});renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;renderer.autoClear=false;renderer.info.autoReset=false;
const T=performance.now(),said=[];
async function make(){
  const cockpit=await createCockpit({renderer,tell:t=>{said.push(t+" "+(performance.now()-T|0));console.log(said.at(-1));}}),world=createWorld(),eye=[0,0,0],ways=createWays({renderer,cockpit,world,eye}),gl=renderer.getContext();
  const c2=document.createElement("canvas"),kept={};
  const flip=(d,w,h)=>{const o=new Uint8ClampedArray(d.length);for(let y=0;y<h;y++)o.set(d.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);return o;};
  const lum=(d,i)=>d[i]*.3+d[i+1]*.59+d[i+2]*.11;
  return {
    cockpit,world,ways,renderer,THREE,LAYER,said,gl,
    night(h){cockpit.setHours(h);world.set({night:h>19||h<5});},
    /** o: {way, view, yaw, pitch, zoom, from: [yaw, pitch] of an earlier frame, w, h, name} */
    shot({way,view="captain",yaw=0,pitch=0,zoom=1,from=null,w=1828,h=822,name,outside,time=3}){
      const p=poseOf(view);eye.splice(0,3,...p.eye);const at=(y,q,z=1)=>{const ty=Math.tan(p.fov*Math.PI/360)/z;return {yaw:p.yaw+y,pitch:p.pitch+q,tx:ty*w/h,ty};};
      world.set({time,work:0});cockpit.update();ways.fresh();const t=performance.now();if(from)ways.draw(way,at(...from),w,h,{outside});renderer.info.reset();const f=ways.draw(way,at(yaw,pitch,zoom),w,h,{outside}),d=flip(ways.read(f,0,0,w,h),w,h);
      const i=renderer.info.render,K=[...ways.keepers.values()][0];kept[name]={d,w,h};
      return {calls:i.calls,triangles:i.triangles,ms:performance.now()-t|0,exact:K?.exact,strips:K?.strips,error:gl.getError(),mb:+(ways.bytes/1e6).toFixed(1)};
    },
    png(name,x=0,y=0,w=kept[name].w,h=kept[name].h,k=1){const s=kept[name],o=document.createElement("canvas");o.width=s.w;o.height=s.h;o.getContext("2d").putImageData(new ImageData(s.d,s.w,s.h),0,0);c2.width=w*k;c2.height=h*k;const g=c2.getContext("2d");g.imageSmoothingEnabled=false;g.drawImage(o,x,y,w,h,0,0,w*k,h*k);return c2.toDataURL(k>1?"image/png":"image/jpeg",.93);},
    /** Differences of brightness; edge: strength of fine detail (mean of |4c-l-r-u-d|). */
    compare(a,b,box){const A=kept[a],B=kept[b],[x0,y0,w,h]=box||[0,0,A.w,A.h];let n=0,sum=0,most=0,over=0,over2=0,ea=0,eb=0,sq=0;const W=A.w;
      for(let y=Math.max(1,y0);y<Math.min(A.h-1,y0+h);y++)for(let x=Math.max(1,x0);x<Math.min(W-1,x0+w);x++){const i=(y*W+x)*4,d=Math.max(Math.abs(A.d[i]-B.d[i]),Math.abs(A.d[i+1]-B.d[i+1]),Math.abs(A.d[i+2]-B.d[i+2]));n++;sum+=d;sq+=d*d;if(d>most)most=d;if(d>8)over++;if(d>24)over2++;
        const E=D=>Math.abs(4*lum(D,i)-lum(D,i-4)-lum(D,i+4)-lum(D,i-W*4)-lum(D,i+W*4));ea+=E(A.d);eb+=E(B.d);}
      return {mean:+(sum/n).toFixed(3),psnr:+(10*Math.log10(65025/Math.max(sq/n,1e-9))).toFixed(1),most,over8:+(100*over/n).toFixed(3),over24:+(100*over2/n).toFixed(3),sharp:+(eb/ea).toFixed(3)};},
    diff(a,b,name,gain=8){const A=kept[a],B=kept[b],d=new Uint8ClampedArray(A.d.length);for(let i=0;i<d.length;i+=4){for(let k=0;k<3;k++)d[i+k]=Math.abs(A.d[i+k]-B.d[i+k])*gain;d[i+3]=255;}kept[name]={d,w:A.w,h:A.h};},
    /** Share of the picture: flight deck, displays, windows (glass counts as window). And shape work. */
    shares(view,w=1828,h=822){
      const p=poseOf(view);eye.splice(0,3,...p.eye);const ty=Math.tan(p.fov*Math.PI/360),v={yaw:p.yaw,pitch:p.pitch,tx:ty*w/h,ty};cockpit.update();ways.draw("plain",v,w,h);
      const pic=ways.picture(w,h,4),cam=ways.camera,count=(holes)=>{cockpit.asHoles(true);if(!holes)for(const m of cockpit.screenMaterials)m.blending=THREE.NormalBlending;pic.use();renderer.setClearColor(0,0);renderer.clear();cam.layers.mask=0;cam.layers.enable(LAYER.OPAQUE);cam.layers.enable(LAYER.SCREEN);renderer.info.reset();renderer.render(cockpit.scene,cam);const t=[renderer.info.render.calls,renderer.info.render.triangles];cockpit.asHoles(false);pic.settle();const d=ways.read(pic.flat,0,0,w,h);let n=0;for(let i=3;i<d.length;i+=4)n+=d[i];return [n/255/(w*h),t];};
      const [a]=count(true),[b,t]=count(false);pic.dispose();return {cockpit:+(100*a).toFixed(1),displays:+(100*(b-a)).toFixed(1),windows:+(100*(1-b)).toFixed(1),calls:t[0],triangles:t[1]};
    },
    /** Triangles sent for each strip of the present kept picture, and its tiles: solid, rim, empty. */
    strips(){const K=[...ways.keepers.values()][0],k=K.keeper.front,r=[],t=[0,0,0];return {w:k.width,h:k.height,yaw:k.yaw,tiles:(()=>{for(let i=0;i<k.strips;i++){const s=ways.stripOf(k,i),p=k.plates[i].tiles,d=ways.read(p,0,0,p.width,p.height);for(let y=0;y<Math.ceil(s.h/32);y++)for(let x=0;x<Math.ceil(s.w/32);x++){const o=(y*p.width+x)*4;t[d[o]>127?0:d[o+1]>127?1:2]++;}}return t;})()};}
  };
}
globalThis.done=make().then(o=>{globalThis.lab=o;return "ok";},e=>{console.error(e);return String(e.stack);});
