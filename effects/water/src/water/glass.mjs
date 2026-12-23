// SPDX-License-Identifier: GPL-2.0-only
// Water on the panes: puts the rules of rain-logic.mjs on the screen. One map of water for all panes, one picture of small drops, one of dashes.
import {PANES_OF,WIPER,caught,refill,largest,dashes,dashSpeed,smear,lying,ramp,clamp,wiperAt,createRunners,createClock,threadLife} from "./rain-logic.mjs";
import {SHEETS,CELL,RAMP,LONG,dropTile,dashTile,GLASS_VS,GLASS_FS,RUN_VS,RUN_FS,TRAIL_VS,TRAIL_FS,WIPE_VS,WIPE_FS,LINE_VS,LINE_FS,FILL_FS,FLAT_FS,BLADE_VS,BLADE_FS,GHOST_FS} from "./shaders.mjs";
const GHOST_SCALE=2.5,frac=x=>x-Math.floor(x),BLADES=[[0,5,1],[1,1,-1]]; // which knob, which sheet, which side
/** o: {map: texels of a pane, running: number of running drops, wave: the picture of soft waves}. Uses ctx (gl.mjs), ctx.shared.PANES, PANES_UV, EYE. */
export async function createGlass(ctx,{map=512,running=130,wave}){
  const {gl,shared,UNIT}=ctx,U={uDrops:UNIT,uWater:UNIT+1,uWave:UNIT+2,uDashes:UNIT+3,uGhost:UNIT+4},D={EYE_AT:shared.EYE.map(x=>x.toFixed(5)).join(",")},kinds=SHEETS.map(s=>PANES_OF[s.kind]);
  const make=x=>{const p=ctx.program({samplers:U,...x,...(x.vs?{vs:RAMP+x.vs}:{}),fs:RAMP+x.fs,defines:{...D,...x.defines}});p.use();
    if(p.at.uSheetU){gl.uniform3fv(p.at.uSheetU,SHEETS.flatMap(s=>s.U));gl.uniform3fv(p.at.uSheetV,SHEETS.flatMap(s=>s.V));gl.uniform3fv(p.at.uSheetO,SHEETS.flatMap(s=>s.O));}if(p.at.uSheetFrom)gl.uniform1fv(p.at.uSheetFrom,SHEETS.map(s=>s.u0));return p;};
  const drops=ctx.texture({width:512,height:512,data:dropTile(),filter:"nearest"});await ctx.wait();
  const dashPicture=ctx.texture({width:256,height:512,format:"r8",data:dashTile(),mips:true});await ctx.wait();
  const water=ctx.target({width:map*3,height:Math.round(map*CELL[1]/CELL[0])*2,format:"rg8"}),ghostPicture=ctx.target({width:864,height:404});let ghostKey=null;
  const glasses=new Map(),glassOf=(...on)=>{const k=on.filter(Boolean).join();if(!glasses.has(k))glasses.set(k,make({vs:GLASS_VS,fs:GLASS_FS(GHOST_SCALE),attributes:{at:0,uv:1},defines:Object.fromEntries(on.filter(Boolean).map(d=>[d,1]))}));return glasses.get(k);};
  for(const s of [0,"SMEAR"])for(const k of [["LIE"],["LIE","DASH"],[0,"DASH"]]){glassOf(...k,s);await ctx.wait();}glassOf("DRY");glassOf();
  const run=make({vs:RUN_VS,fs:RUN_FS,attributes:{at:0,more:1}}),trail=make({vs:TRAIL_VS,fs:TRAIL_FS,attributes:{at:0,more:1,was:2}}),wipe=make({vs:WIPE_VS,fs:WIPE_FS}),line=make({vs:LINE_VS,fs:LINE_FS});await ctx.wait();
  const fill=make({fs:FILL_FS}),flat=make({fs:FLAT_FS}),blade=make({vs:BLADE_VS,fs:BLADE_FS}),ghost=make({fs:GHOST_FS(GHOST_SCALE)});await ctx.wait();
  const paneV=ctx.vao([{at:0,buffer:ctx.buffer(shared.PANES),size:3},{at:1,buffer:ctx.buffer(shared.PANES_UV),size:2}]);
  const sheets=SHEETS.map((s,i)=>({pane:kinds[i],out:s.out,box:s.box,share:s.share,wiper:s.wiper})),drawnAt=new Float32Array(running*2),B=new Float32Array(running*10),buffer=ctx.buffer(B,{usage:"DYNAMIC_DRAW"});
  const runV=ctx.vao([0,4,8].map((o,i)=>({at:i,buffer,size:i<2?4:2,stride:40,offset:o*4,divisor:1})));
  let runners,clock,shown,runs,lie,since,owed,fade,seed,count,drew;
  function restart(){runners=createRunners({count:running,sheets});clock=createClock();shown=[0,0];runs=SHEETS.map(()=>[0,0]);lie=true;since=1e9;owed=new Float64Array(6);fade=0;seed=0;count=0;drew=new Uint32Array(running);}
  restart();
  const over=()=>{gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);},bindMap=()=>{gl.bindFramebuffer(gl.FRAMEBUFFER,water.framebuffer);gl.viewport(0,0,water.width,water.height);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);};
  /** Where the blade is now, between two steps. */
  const phaseNow=k=>{const a=runners.s.before[k],b=runners.s.phase[k].phase;return frac(a+((b<a?b+1:b)-a)*clock.part);};
  /** Marks the map for what happened since the last picture. */
  function mark(o,d){
    const F=kinds.map(k=>caught(o.mm,o.v,k)),q=runners.s;
    // drops fall
    let most=0;for(let i=0;i<6;i++){owed[i]+=(o.mm>0?refill(F[i]):.012)*d;most=Math.max(most,owed[i]);}
    if(most>.008){fill.use();gl.uniform1f(fill.at.uDepth,0);gl.uniform1fv(fill.at.uAdd,Float32Array.from(owed));gl.uniform1f(fill.at.uSeed,seed=(seed+.618)%97);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);if(o.mm<=0)gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);ctx.fullscreen();gl.blendEquation(gl.FUNC_ADD);owed.fill(0);}
    // thin water breaks up and dries, faster in the wind
    fade+=d;if(fade>(o.v>25?.06:.2)){const k=Math.exp(-fade/threadLife(o.v));fade=0;flat.use();gl.uniform1f(flat.at.uDepth,0);gl.uniform4f(flat.at.uAdd,0,0,0,0);gl.enable(gl.BLEND);gl.blendColor(1,k,1,1);gl.blendFunc(gl.ZERO,gl.CONSTANT_COLOR);ctx.fullscreen();}
    // the running ones clear their way and leave a thread of water
    count=0;const e=clock.part;for(let i=0;i<running;i++){
      const j=i*2,k=count*10,u=q.pu[i]+(q.u[i]-q.pu[i])*e,v=q.pv[i]+(q.v[i]-q.pv[i])*e,w=q.pd[i]+(q.d[i]-q.pd[i])*e;if(drew[i]!==q.born[i]){drew[i]=q.born[i];drawnAt[j]=u;drawnAt[j+1]=v;}if(w<=.05)continue;
      const still=!q.du[i]&&!q.dv[i];B[k]=u;B[k+1]=v;B[k+2]=w*.0005;B[k+3]=1+Math.min(3.2,q.speed[i]*6);B[k+4]=q.sheet[i];B[k+5]=q.du[i];B[k+6]=still?-1:q.dv[i];B[k+7]=frac(i*.618+q.born[i]*.31);B[k+8]=drawnAt[j];B[k+9]=drawnAt[j+1];drawnAt[j]=u;drawnAt[j+1]=v;count++;}
    if(count){ctx.update(buffer,B.subarray(0,count*10));trail.use();over();gl.bindVertexArray(runV);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);}
    // the blades: dry behind them, a line of water where they turn
    for(const [k,s,m] of BLADES){
      const now=phaseNow(k),was=shown[k];if(now===was)continue;shown[k]=now;const to=now<was?now+1:now,ridge=F[s]>0?clamp(.5+F[s]/14):0,cuts=[was,...[.5,1].filter(x=>x>was&&x<=to),to];gl.bindVertexArray(null);over();
      wipe.use();gl.uniform1f(wipe.at.uSheet,s);gl.uniform3f(wipe.at.uHub,WIPER.hub[0]*m,WIPER.hub[1],0);gl.uniform1f(wipe.at.uRidge,ridge);
      for(let i=1;i<cuts.length;i++){gl.uniform4f(wipe.at.uArc,wiperAt(cuts[i-1])*m,wiperAt(cuts[i])*m,...WIPER.blade);gl.drawArrays(gl.TRIANGLE_STRIP,0,26);}
      if(ridge>0)for(const x of cuts.slice(1,-1)){line.use();gl.uniform1f(line.at.uSheet,s);gl.uniform3f(line.at.uHub,WIPER.hub[0]*m,WIPER.hub[1],0);gl.uniform1f(line.at.uRidge,ridge);gl.uniform4f(line.at.uArc,wiperAt(x)*m,x===.5?-m:m,...WIPER.blade);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);}
    }
  }
  return {
    water,restart,get wet(){return since<60;},get runners(){return runners;},get lying(){return lie;},get count(){return count;},phase:phaseNow,
    /** o: {mm, v (air speed along the nose, kt), gust 0..1, knob:[left,right], power, reduced: less motion wanted, the dashes stand still}. dt: real seconds since the last picture. */
    advance(o,dt){
      const n=clock.pass(dt);for(let i=0;i<n;i++)runners.step(o);lie=lying(o.v,lie);const v=dashSpeed(o.v)/LONG;
      if(!o.reduced)for(const r of runs){r[0]=(r[0]+v*dt)%4096;r[1]=(r[1]+v*.44*dt)%4096;}
      if(o.mm>.02)since=0;else since+=dt;if(since<60&&dt>0){bindMap();mark(o,dt);}else for(const [k] of BLADES)shown[k]=phaseNow(k);
    },
    /** Starts with empty glass and lets some seconds of it happen now, in coarse pictures. */
    settle(o,seconds,full=.75){restart();lie=o.v<75;bindMap();gl.clearColor(o.mm>0?full:0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);if(o.mm<=0)return;since=0;for(let t=0;t<seconds;t+=1/15){const n=clock.pass(1/15);for(let i=0;i<n;i++)runners.step(o);mark(o,1/15);}},
    prepareGhost(world){
      const lamp=world.lamps*Math.min(1,world.exposure*1.67),k=[lamp,...world.ambient];if(ghostKey&&!k.some((v,i)=>Math.abs(v-ghostKey[i])>.012*(Math.abs(ghostKey[i])+.004)))return;
      ghostKey=k;gl.bindFramebuffer(gl.FRAMEBUFFER,ghostPicture.framebuffer);gl.viewport(0,0,ghostPicture.width,ghostPicture.height);gl.disable(gl.BLEND);ghost.use();gl.uniform1f(ghost.at.uDepth,0);ctx.fullscreen();
    },
    /** The whole glass over the finished outside, then drops that run, then the blades. */
    draw(world,o){
      ctx.bind(U.uDrops,drops);ctx.bind(U.uWater,water.texture);ctx.bind(U.uWave,wave);ctx.bind(U.uDashes,dashPicture);ctx.bind(U.uGhost,ghostPicture.texture);
      const F=kinds.map(k=>caught(o.mm,o.v,k)),share=F.map(f=>dashes(f,o.v)),melt=F.map((f,i)=>smear(f,o.coating??kinds[i].coating)),wet=since<60&&!shared.dryGlass,soft=1.5+1.5*world.night,left=lie?1-ramp(58,75,o.v):0;
      const glass=wet?glassOf(left>0&&"LIE",share[5]>.002&&"DASH",melt.some(x=>x>.015)&&"SMEAR"):glassOf("DRY");gl.disable(gl.BLEND);gl.depthMask(true);glass.use();
      if(glass.at.uFlow)gl.uniform4fv(glass.at.uFlow,SHEETS.flatMap((s,i)=>{const a=kinds[i].away*Math.PI/180;return [s.out*Math.sin(a),Math.cos(a),largest(o.v),melt[i]];}));
      if(glass.at.uDash)gl.uniform4fv(glass.at.uDash,share.flatMap((x,i)=>[x,...runs[i],0]));if(glass.at.uPour)gl.uniform4f(glass.at.uPour,left,soft,o.mm>0?1:.4,0);
      gl.bindVertexArray(paneV);gl.drawArrays(gl.TRIANGLES,0,shared.PANES.length/3);over();gl.depthMask(false);
      if(count&&wet){run.use();gl.uniform1f(run.at.uSoft,soft);gl.bindVertexArray(runV);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);}
      blade.use();gl.bindVertexArray(null);for(const [k,s,m] of BLADES){const p=phaseNow(k),moves=p>0&&runners.s.phase[k].phase!==runners.s.before[k];gl.uniform4f(blade.at.uHub,WIPER.hub[0]*m,WIPER.hub[1],wiperAt(p)*m,s);gl.uniform4f(blade.at.uBar,(p<.5?-1:1)*m,moves?clamp(F[s]/6)*Math.abs(Math.sin(p*2*Math.PI)):0,...WIPER.blade);gl.drawArrays(gl.TRIANGLES,0,18);}
    }
  };
}
