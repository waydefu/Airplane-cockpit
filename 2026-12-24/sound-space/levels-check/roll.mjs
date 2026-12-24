import {pathToFileURL} from "node:url";
const S=process.argv[2]+"/src/";const {outsideViews}=await import(pathToFileURL(S+"views-outside.mjs"));const {SOURCES,decibels}=await import(pathToFileURL(S+"mix-logic.mjs"));const {ITEMS}=await import(pathToFileURL(S+"audio-items.mjs"));
const l=ITEMS["idle-outside"].now.loops;
for(const [ro,dir] of [[.7,1],[1,1],[1,0],[.7,0]]){const o=[];for(const [id,v] of Object.entries(outsideViews))for(const q of [v,v.tall]){if(!q)continue;
 const g=n=>{const {at,ref,level,faces,back}=SOURCES[n],x=at[0]-q.p[0],y=at[1]-q.p[1],z=at[2]-q.p[2],d=Math.hypot(x,y,z),lx=q.t[0]-q.p[0],lz=q.t[2]-q.p[2];const ah=(x*lx+z*lz)/(Math.hypot(x,z)*Math.hypot(lx,lz));return level*(ref/Math.max(5,d))**ro*(dir?decibels((1+faces*x/d)/2*back[0]+Math.max(0,-ah)*-3):1);};
 o.push(10*Math.log10([1,2].reduce((s,i)=>s+(l.engine1CoreOutside.gain*g("jet"+i))**2+(l.engine1FanOutside.gain*g("engine"+i))**2+(l.engine1ShaftOutside.gain*g("engine"+i))**2,0)));}
 console.log('rolloff',ro,'direction',dir,'spread',(Math.max(...o)-Math.min(...o)).toFixed(1),o.map(x=>x.toFixed(1)).join(' '));}
