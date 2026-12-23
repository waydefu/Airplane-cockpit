// SPDX-License-Identifier: GPL-2.0-only
// Ground and town seen from the air and from the stand: real heights, river, streets and lamps of Taipei; buildings partly from permits,
// the rest made up along the real streets. See README.md beside this file.
import {PLANES,BLOB} from "./data.mjs";
import {unpack,makeLand,makeStreets,makePaths,makeRoads,makeTrees,makeLamps,makeCars,makeBuildings,makeLots,airportLights,HALF,GRID,LAND,TOWER} from "./gen.mjs";
import {SHADERS as S} from "./shaders.mjs";
import {planesOf,boxSeen as seen,boxFar,smallTiles} from "../lib/cull.mjs";
export const CREDITS=Object.freeze([
  "臺北市路燈位置分布圖，臺北市政府工務局公園路燈工程管理處，2026（https://data.gov.tw/dataset/128270）：路網由路燈位置連成，路燈沿路重新均分。臺北市建築執照套繪圖，臺北市建築管理工程處（https://data.gov.tw/dataset/151936）：外框化簡為長方形。內政部，2026年版全臺灣20公尺網格數值地形模型DTM資料（https://data.gov.tw/dataset/178729）：平均為 160 公尺。以上依政府資料開放授權條款第 1 版（https://data.gov.tw/license）使用。",
  "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium，CC BY 4.0（https://doi.org/10.5281/zenodo.7254221）：水域、建成區、樹木，已降低解析度。"
]);
const PIECE=1280,WEEK=[[.55,.25,1],[1,.10,.08],[1,.42,.08],[1,.80,.15],[.15,1,.25],[.20,.45,1],[.35,.25,1]]; // Sunday first
/** The landmark as plain triangles: position, normal, wall coordinate. */
export function towerMesh(){
  const v=[],ring=(a,b,y0,y1,corner)=>{ // eight-sided ring: a and b half widths below and above, corners cut
    const p=(h,y)=>{const c=h*corner;return [[h,y,-h+c],[h,y,h-c],[h-c,y,h],[-h+c,y,h],[-h,y,h-c],[-h,y,-h+c],[-h+c,y,-h],[h-c,y,-h]];},A=p(a,y0),B=p(b,y1);
    for(let i=0;i<8;i++){const j=(i+1)%8,q=[A[i],A[j],B[j],B[i]],ux=q[1][0]-q[0][0],uz=q[1][2]-q[0][2],l=Math.hypot(ux,uz)||1,m=(a-b)/(y1-y0),n=[uz/l,m,-ux/l],k=Math.hypot(...n);
      for(const t of [0,1,2,0,2,3])v.push(...q[t],n[0]/k,n[1]/k,n[2]/k,t===0||t===3?0:l,q[t][1]);
      for(const t of [[0,y1,0],B[i],B[j]])v.push(...t,0,1,0,0,y1);}};
  ring(31.5,23,0,113,.10);for(let i=0;i<8;i++){const y=113+i*34.6;ring(21.5,26,y,y+31.6,.16);ring(27.2,27.2,y+31.6,y+34.6,.16);}
  ring(17,16,390,408,.2);ring(13.5,12.5,408,428,.2);ring(10.5,9.5,428,438,.25);ring(6.5,5.5,438,450,.3);ring(4.2,3.4,450,462,.3);ring(1.9,.5,462,508,.3);return new Float32Array(v);
}

/** Houses in squares of 256 m inside their tiles, each with its real height, so that fewer are sent for nothing. */
function smallHouses(B){
  const I=new Int16Array(B.data),U=new Uint16Array(B.data),b=new Uint8Array(B.data),L=new Float64Array(B.data),{order,tiles}=smallTiles(B.groups,B.count,k=>[I[k*8]*.5,I[k*8+1]*.5,(I[k*8+2]+U[k*8+3])*.1,Math.hypot(b[k*16+8],b[k*16+9])/2]),out=new Float64Array(L.length);
  order.forEach((i,k)=>{out[k*2]=L[i*2];out[k*2+1]=L[i*2+1];});return {data:new Uint8Array(out.buffer),tiles};
}
/** Cars by the square of 1,024 m in which the middle of their street lies. The box of a square holds the whole of its streets. */
function carTiles(C,paths){
  const boxes=new Map(),of=i=>{const k=C.data[i*5];let o=boxes.get(k);if(!o){o={x0:1e9,z0:1e9,x1:-1e9,z1:-1e9};for(let q=k;q<k+C.data[i*5+1];q++){const x=paths.data[q*4]*.5,z=paths.data[q*4+1]*.5;o.x0=Math.min(o.x0,x-8);o.x1=Math.max(o.x1,x+8);o.z0=Math.min(o.z0,z-8);o.z1=Math.max(o.z1,z+8);}
      let m=0;const u=Math.floor((o.x0+o.x1)/2048)+32,v=Math.floor((o.z0+o.z1)/2048)+32;for(let q=0;q<6;q++)m|=(u>>q&1)<<2*q|(v>>q&1)<<2*q+1;o.key=m;boxes.set(k,o);}return o;};
  const order=Array.from({length:C.count},(_,i)=>i).sort((a,b)=>of(a).key-of(b).key),src=new Uint32Array(C.data.buffer),out=new Uint32Array(src.length),tiles=[];let last=null;
  order.forEach((i,k)=>{out.set(src.subarray(i*5,i*5+5),k*5);const o=of(i);if(!last||last.key!==o.key)tiles.push(last={key:o.key,x0:1e9,z0:1e9,x1:-1e9,z1:-1e9,from:k,count:0});last.count++;last.x0=Math.min(last.x0,o.x0);last.x1=Math.max(last.x1,o.x1);last.z0=Math.min(last.z0,o.z0);last.z1=Math.max(last.z1,o.z1);});
  return {data:new Float32Array(out.buffer),tiles};
}
/** What does not depend on the amount, worked out once a visit: some three seconds here, plain arrays, no GPU memory. */
let plain=null;
async function survey(wait){
  const data=await unpack(PLANES,BLOB),land=await makeLand(data,wait);await wait();const streets=makeStreets(data,land),paths=makePaths(streets,land);await wait();const roads=makeRoads(streets);await wait();
  return {data,land,streets,paths,roads,lots:await makeLots(data,land,streets,wait)};
}
export default {
  id:"city",title:"地面與城市",note:"真實地形與河；臺北市內的街道與路燈數是真的，路燈沿路重新均分；9,529 棟依建照外框，其中 1,789 棟高度是猜的。市界外的街道與路燈、其餘房屋、機場建築、車流與高塔外形是示意",order:10,
  passes:["opaque","blend"],inSmall:true,inMirror:true,wants:["mirror"],replaces:["ground"],credits:CREDITS,
  levels:{normal:{buildings:48000,clutter:24000,trees:30000,cars:9000,plan:2048,shade:1536,reach:3200,far:1},ultra:{buildings:110000,clutter:50000,trees:80000,cars:26000,plan:3072,shade:2048,reach:5200,far:1.7}},
  async create(ctx,{level,amount=1,buildings,clutter,trees,cars,plan,shade,reach,far}){
    const gl=ctx.gl,wait=ctx.wait,U=ctx.UNIT,{data,land,streets,paths,roads,lots}=await (plain||=survey(wait).catch(e=>{plain=null;throw e;}));await wait();
    const B=await makeBuildings(data,land,streets,{count:Math.min(400000,Math.round(buildings*amount)),clutter:Math.round(clutter*amount),lots},wait);await wait();
    const L=makeLamps(streets,land,Math.min(1,.35+.65*amount),airportLights().concat(B.red));await wait();const C=makeCars(streets,Math.round(cars*amount)),W=makeTrees(streets,land,Math.round(trees*amount));
    if(amount<.6)plan=Math.min(plan,1024);
    // --- textures
    const half=new Uint16Array(GRID*GRID*2),f32=new Float32Array(1),u32=new Uint32Array(f32.buffer),toHalf=x=>{f32[0]=x;const b=u32[0],s=b>>>16&0x8000,e=(b>>>23&255)-112;return e<=0?s:s|e<<10|b>>>13&1023;};
    for(let y=0;y<GRID;y++)for(let x=0;x<GRID;x++){const k=y*GRID+x;half[k*2]=toHalf(land.height[k]);half[k*2+1]=toHalf(land.built(x*80-HALF,y*80-HALF));}
    const height=ctx.texture({width:GRID,height:GRID,format:"rg16f",data:half,wrap:"clamp"}),ground=ctx.texture({width:LAND,height:LAND,data:land.land,wrap:"clamp",mips:true,anisotropy:4});
    const path=ctx.own(gl.createTexture(),t=>gl.deleteTexture(t),"texture",paths.data.byteLength);gl.activeTexture(gl.TEXTURE0+U);gl.bindTexture(gl.TEXTURE_2D,path);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16I,paths.width,paths.rows);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,paths.width,paths.rows,gl.RGBA_INTEGER,gl.SHORT,paths.data);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    const picture=ctx.texture({width:plan,height:plan,wrap:"clamp",mips:true,anisotropy:4});
    const depth=ctx.texture({width:shade,height:shade,format:"depth",wrap:"clamp"});gl.bindTexture(gl.TEXTURE_2D,depth);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);gl.bindTexture(gl.TEXTURE_2D,null);
    const frameOf=(attach,x)=>{const f=ctx.own(gl.createFramebuffer(),o=>gl.deleteFramebuffer(o));gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,attach,gl.TEXTURE_2D,x,0);return f;};
    const planFrame=frameOf(gl.COLOR_ATTACHMENT0,picture),shadeFrame=frameOf(gl.DEPTH_ATTACHMENT,depth);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    const shadeWorks=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null); // without it: a plain average shade
    // --- shapes
    const at=(buffer,size,type,stride,offset,index,o={})=>({at:index,buffer,size,type,stride,offset,divisor:1,...o});
    const small=smallHouses(B),house=ctx.buffer(small.data),houseAt={at:0,base:1,tall:2,size:3,luck:4},houseVao=ctx.vao([at(house,2,"SHORT",16,0,0),at(house,1,"SHORT",16,4,1),at(house,1,"UNSIGNED_SHORT",16,6,2),at(house,4,"UNSIGNED_BYTE",16,8,3),at(house,4,"UNSIGNED_BYTE",16,12,4)]);
    const strip=ctx.buffer(roads.data),roadVao=ctx.vao([at(strip,4,"SHORT",16,0,0),at(strip,4,"SHORT",16,8,1)]);
    const lamp=ctx.buffer(L.data),lampVao=ctx.vao([at(lamp,3,"SHORT",8,0,0,{divisor:0}),at(lamp,2,"UNSIGNED_BYTE",8,6,1,{divisor:0,normalized:true})]);
    const wood=ctx.buffer(W.data),woodVao=ctx.vao([at(wood,3,"SHORT",8,0,0,{divisor:0}),at(wood,2,"UNSIGNED_BYTE",8,6,1,{divisor:0})]);
    const crowd=carTiles(C,paths),car=ctx.buffer(crowd.data),carVao=ctx.vao([at(car,4,"FLOAT",20,0,0),at(car,4,"UNSIGNED_BYTE",20,16,1,{normalized:true})]);
    const mesh=towerMesh(),tower=ctx.buffer(mesh),towerVao=ctx.vao([at(tower,3,"FLOAT",32,0,0,{divisor:0}),at(tower,3,"FLOAT",32,12,1,{divisor:0}),at(tower,2,"FLOAT",32,24,2,{divisor:0})]);
    // terrain pieces: 16 x 16 or 8 x 8 cells and a skirt
    const grids=[16,8].map(n=>{const v=[],i=[],row=n+3;for(let y=-1;y<=n+1;y++)for(let x=-1;x<=n+1;x++){const cx=Math.min(n,Math.max(0,x)),cy=Math.min(n,Math.max(0,y));v.push(cx/n,cy/n,cx!==x||cy!==y?1:0);}for(let y=0;y<n+2;y++)for(let x=0;x<n+2;x++){const k=y*row+x;i.push(k,k+row,k+1,k+1,k+row,k+row+1);}return {v:ctx.buffer(new Float32Array(v)),i:ctx.buffer(new Uint16Array(i),{target:"ELEMENT_ARRAY_BUFFER"}),n:i.length};});
    const pieces=[],N=HALF*2/PIECE;for(let y=0;y<N;y++)for(let x=0;x<N;x++){let lo=1e9,hi=-1e9;for(let j=0;j<=16;j++)for(let i=0;i<=16;i++){const h=land.height[(y*16+j)*GRID+x*16+i];lo=Math.min(lo,h);hi=Math.max(hi,h);}pieces.push([x*PIECE-HALF,y*PIECE-HALF,PIECE,lo-65,hi]);}
    for(let y=-8;y<8;y++)for(let x=-8;x<8;x++)if(x<-4||x>3||y<-4||y>3)pieces.push([x*5120,y*5120,5120,-260,1100]);
    const shown=new Float32Array(pieces.length*3),pieceBuffer=ctx.buffer(shown.byteLength,{usage:"DYNAMIC_DRAW"}),landVao=grids.map(g=>ctx.vao([{at:0,buffer:g.v,size:3},{at:1,buffer:pieceBuffer,size:3,divisor:1}],g.i));
    // --- programs
    const samplers={uHeight:U,uShade:U+1,uBake:U+2,uLand:U+3,uPath:U+4},make=(vs,fs,attributes,defines={})=>ctx.program({vs:S.TOOLS+vs,fs:S.TOOLS+fs,attributes,defines,samplers});
    const P={land:make(S.LAND_VS,S.LAND_FS,{at:0,piece:1},{MIRROR:1}),house:make(S.HOUSE_VS,S.HOUSE_FS,houseAt),houseShade:make(S.HOUSE_VS,S.EMPTY_FS,houseAt,{SHADE:1}),tower:make(S.TOWER_VS,S.TOWER_FS,{at:0,normal:1,wall:2}),towerShade:make(S.TOWER_VS,S.EMPTY_FS,{at:0},{SHADE:1})};await wait();
    Object.assign(P,{road:make(S.ROAD_VS,S.ROAD_FS,{ends:0,rest:1}),tree:make(S.TREE_VS,S.TREE_FS,{at:0,look:1}),car:make(S.CAR_VS,S.CAR_FS,{car:0,look:1}),beam:make(S.BEAM_VS,S.GLOW_FS,{car:0,look:1}),lamp:make(S.LAMP_VS,S.GLOW_FS,{at:0,look:1})});await wait();
    /** The plan from above, drawn once: in the first prepare(), because only then the state blocks of the frame are bound. */
    const bakePrograms=[make(S.PLAN_ROAD_VS,S.PLAN_ROAD_FS,{ends:0,rest:1}),make(S.PLAN_LAMP_VS,S.PLAN_LAMP_FS,{at:0,look:1}),make(S.PLAN_HOUSE_VS,"void main(){color=vec4(0.,0.,1.,0.);}",houseAt)];let baked=false;
    function bake(){
      const [a,b,c]=bakePrograms;
      gl.bindFramebuffer(gl.FRAMEBUFFER,planFrame);gl.viewport(0,0,plan,plan);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      gl.blendEquation(gl.MAX);a.use();gl.bindVertexArray(roadVao);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,roads.count);c.use();gl.bindVertexArray(houseVao);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,B.count);
      gl.blendEquation(gl.FUNC_ADD);b.use();gl.uniform1f(b.at.uPixel,S.BAKE.size/plan);gl.bindVertexArray(lampVao);gl.drawArrays(gl.POINTS,0,L.count);
      gl.disable(gl.BLEND);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);ctx.bind(U,picture);gl.generateMipmap(gl.TEXTURE_2D);ctx.bind(U,null);for(const p of [a,b,c])ctx.drop(p.program);baked=true;
    }
    const towerPlace=[TOWER.x,land.ground(TOWER.x,TOWER.z),TOWER.z,0],shadow={x:0,z:0,size:0,sun:[0,0],on:false,age:99,key:""},NEAR=[1e9,9000*far,4200*far];
    /** Draw the parts of a buffer that belong to visible tiles; neighbours in the buffer go together. pointer(from) moves the attributes. */
    function tiles(list,test,run,gap=160){let from=-1,to=-1;for(const t of list){if(!test(t))continue;if(from>=0&&t.from-to<=gap)to=t.from+t.count;else{if(from>=0)run(from,to-from);from=t.from;to=t.from+t.count;}}if(from>=0)run(from,to-from);}
    const point=(buffer,list,stride)=>from=>{gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(const [i,n,type,offset,norm] of list)gl.vertexAttribPointer(i,n,gl[type],!!norm,stride,offset+from*stride);};
    const houseFrom=point(house,[[0,2,"SHORT",0],[1,1,"SHORT",4],[2,1,"UNSIGNED_SHORT",6],[3,4,"UNSIGNED_BYTE",8],[4,4,"UNSIGNED_BYTE",12]],16),carFrom=point(car,[[0,4,"FLOAT",0],[1,4,"UNSIGNED_BYTE",16,1]],20),tune=ctx.shared.tune,roadFrom=point(strip,[[0,4,"SHORT",0],[1,4,"SHORT",8]],16);
    const common=p=>{p.use();if(p.at.uShadeAt)gl.uniform4f(p.at.uShadeAt,shadow.x,shadow.z,1/(shadow.size||1),shadow.on?1:0);if(p.at.uShadeSun)gl.uniform4f(p.at.uShadeSun,shadow.sun[0],shadow.sun[1],shadow.strength||0,0);if(p.at.uReach)gl.uniform1f(p.at.uReach,reach);};
    const bindAll=()=>{ctx.bind(U,height);ctx.bind(U+1,depth);ctx.bind(U+2,picture);ctx.bind(U+3,ground);ctx.bind(U+4,path);};
    const distance=(t,e,s=1024)=>Math.hypot(Math.max(t.x-e[0],0,e[0]-t.x-s),Math.max(t.z-e[2],0,e[2]-t.z-s));
    let eye=[0,4,0],ahead=[0,0,1],towerTone=[1,1,1];
    return {
      update(world,{camera}){eye=camera.eye;ahead=camera.forward;const d=world.date,day=new Date(Date.UTC(d.year,d.month-1,d.day)).getUTCDay();towerTone=WEEK[day];},
      /** Shadow map: only when the sun or the aircraft has moved enough. */
      prepare(world){
        if(!baked)bake();
        const s=world.sun,strength=world.sunElevation>1.2?Math.min(1,(world.sunElevation-1.2)/3):0;shadow.strength=strength;shadow.age++;if(!strength||!shadeWorks||world.sunColor[0]<1e-3){shadow.on=false;return;}
        const size=level==="ultra"?6400:5200,step=640,sy=Math.max(s[1],.035),x=Math.round((eye[0]+ahead[0]*size*.36)/step)*step,z=Math.round((eye[2]+ahead[2]*size*.36)/step)*step,key=[x,z,(s[0]/sy*70)|0,(s[2]/sy*70)|0].join();
        if(shadow.on&&(key===shadow.key||shadow.age<6))return;Object.assign(shadow,{x,z,size,sun:[s[0]/sy,s[2]/sy],on:true,age:0,key});
        gl.bindFramebuffer(gl.FRAMEBUFFER,shadeFrame);gl.viewport(0,0,shade,shade);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);ctx.bind(U,height);ctx.bind(U+2,picture);ctx.bind(U+1,null);
        const reachOut=size*.5+Math.min(4000,150*Math.hypot(...shadow.sun));common(P.houseShade);gl.bindVertexArray(houseVao);
        for(const g of [0,1])tiles(B.groups[g],t=>Math.abs(t.x+512-x)<reachOut+512&&Math.abs(t.z+512-z)<reachOut+512,(from,n)=>{houseFrom(from);gl.drawArraysInstanced(gl.TRIANGLES,0,18,n);});
        common(P.towerShade);gl.uniform4fv(P.towerShade.at.uPlace,towerPlace);gl.bindVertexArray(towerVao);gl.drawArrays(gl.TRIANGLES,0,mesh.length/8);gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      },
      draw(pass,view,world){
        const F=planesOf(view.viewProjection),e=view.eye,main=view.name==="main",mirror=view.name==="mirror",less=(main?1:.35)*(e[1]<30?.42:1), // near the ground the first rows hide the rest
          at_=(t,y1,limit)=>distance(t,e)<limit*less&&seen(F,t.x-60,-15,t.z-60,t.x+1084,y1,t.z+1084);bindAll();
        if(pass==="blend"){
          if(world.lamps<.02)return;gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
          common(P.lamp);gl.uniform2f(P.lamp.at.uGain,main?3.:1.5,7500*far);gl.bindVertexArray(lampVao);
          const some=(from,n)=>gl.drawArrays(gl.POINTS,from,n);
          // a quarter of the lamps everywhere, the others only near; the far quarter shines for all
          tiles(L.groups[0],t=>at_(t,900,1e9),some,3000);if(main)tiles(L.groups[1],t=>at_(t,900,7500*far),some,3000);tiles(L.groups[2],()=>true,some,3000);
          if(main&&C.count){common(P.beam);gl.bindVertexArray(carVao);if(tune.cull)tiles(crowd.tiles,t=>seen(F,t.x0,-15,t.z0,t.x1,320,t.z1),(from,n)=>{carFrom(from);gl.drawArraysInstanced(gl.POINTS,0,3,n);},120);else{carFrom(0);gl.drawArraysInstanced(gl.POINTS,0,3,C.count);}}
          return;
        }
        // houses and the landmark first: they hide much of the ground
        common(P.house);gl.bindVertexArray(houseVao);
        if(tune.cull)for(const g of main?[0,1,2]:mirror?[0]:[0,1]){const limit=(g||e[1]>30?NEAR[g]:24000)*less;tiles(small.tiles[g],t=>boxFar(t.x0,t.z0,t.x1,t.z1,e)<limit&&seen(F,t.x0,-15,t.z0,t.x1,t.y1+1,t.z1),(from,n)=>{houseFrom(from);gl.drawArraysInstanced(gl.TRIANGLES,0,18,n);},80);}
        else for(const g of main?[0,1,2]:mirror?[0]:[0,1])tiles(B.groups[g],t=>at_(t,g?160:330,g||e[1]>30?NEAR[g]:24000),(from,n)=>{houseFrom(from);gl.drawArraysInstanced(gl.TRIANGLES,0,18,n);});
        if(seen(F,TOWER.x-40,0,TOWER.z-40,TOWER.x+40,520,TOWER.z+40)){common(P.tower);gl.uniform4fv(P.tower.at.uPlace,towerPlace);gl.uniform3fv(P.tower.at.uTone,towerTone);gl.bindVertexArray(towerVao);gl.drawArrays(gl.TRIANGLES,0,mesh.length/8);}
        if(mirror)return;
        if(main&&e[1]>20){
          if(C.count){ // at night only the lights of a far car can be seen; by day its body is a dot of two pixels at 1,700 m
            const r=Math.min(reach,tune.cull?world.lamps>.5?600:1700:2600);common(P.car);gl.uniform1f(P.car.at.uReach,r);gl.bindVertexArray(carVao);
            if(tune.cull)tiles(crowd.tiles,t=>Math.hypot(boxFar(t.x0,t.z0,t.x1,t.z1,e),Math.max(0,e[1]-320))<r&&seen(F,t.x0,-15,t.z0,t.x1,320,t.z1),(from,n)=>{carFrom(from);gl.drawArraysInstanced(gl.TRIANGLES,0,18,n);},40);else{carFrom(0);gl.drawArraysInstanced(gl.TRIANGLES,0,18,C.count);}}
          common(P.road);gl.bindVertexArray(roadVao);tiles(roads.tiles,t=>at_(t,320,reach),(from,n)=>{roadFrom(from);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n);});
          common(P.tree);gl.bindVertexArray(woodVao);tiles(W.tiles,t=>at_(t,120,reach),(from,n)=>gl.drawArrays(gl.POINTS,from,n),2000);
        }
        const sets=[[],[]];for(const p of pieces){const d=distance({x:p[0],z:p[1]},e,p[2]);if(!seen(F,p[0],p[3],p[1],p[0]+p[2],p[4],p[1]+p[2]))continue;sets[d<(main?e[1]<30?3000:(tune.cull?5000:9000)*far:2500)||p[2]>PIECE?0:1].push([d,p]);}
        let k=0;const from=[];for(const s of sets){s.sort((a,b)=>a[0]-b[0]);from.push(k/3);for(const [,p] of s){shown[k++]=p[0];shown[k++]=p[1];shown[k++]=p[2];}}if(!k)return;ctx.update(pieceBuffer,shown.subarray(0,k));
        common(P.land);sets.forEach((s,i)=>{if(!s.length)return;gl.bindVertexArray(landVao[i]);gl.bindBuffer(gl.ARRAY_BUFFER,pieceBuffer);gl.vertexAttribPointer(1,3,gl.FLOAT,false,12,from[i]*12);gl.drawElementsInstanced(gl.TRIANGLES,grids[i].n,gl.UNSIGNED_SHORT,0,s.length);});
      },
      info:{buildings:B.count,real:B.real,supply:B.supply,lamps:L.count,cars:C.count,trees:W.count,streets:streets.length,roads:roads.count,shadeWorks},
      get bytes(){return ctx.bytes;},
      dispose(){ctx.dispose();}
    };
  }
};
