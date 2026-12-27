// SPDX-License-Identifier: GPL-2.0-only
// The drawn pavement: the published widths, all wheels on it with room to spare, paint and lamps where they belong, and
// nothing of the baked airport in the way.
import test from "node:test";
import assert from "node:assert/strict";
import {HOLDING_POSITION,OBSTACLES,OUR_STAND,POINTS,ROADS,RUNWAY,STANDS,TAXIWAY_WIDTH} from "../src/airport-logic.mjs";
import {OUTER_WHEEL,OUTLINE,WHEELBASE,noseWheelOf,parkedAt,pointOf} from "../src/aircraft-size-logic.mjs";
import {buildRoute,poseAt} from "../src/tow-route-logic.mjs";
import {BAKED_GROUND,LAMPS,PAINT,SLOPE,drawnGround,layoutPavement,pavementMesh,roomAt} from "../src/pavement-logic.mjs";
import {BLUE,GREEN,joinLamps} from "../src/pavement-place-logic.mjs";
import {APRON_2,ISLANDS,ISLAND_MASTS} from "../src/pavement-outlines-logic.mjs";
import {MASTS} from "../scripts/build-terrain.mjs";
import {runwayToScene} from "../src/environment-logic.mjs";
import {SCENE_ORIGIN,clearance,fromScene,solidPoints} from "./baked-airport-kit.mjs";

const layout=layoutPavement(),ground=drawnGround(layout),mesh=pavementMesh(layout),route=buildRoute();
const near=(actual,wanted,within,what="")=>assert.ok(Math.abs(actual-wanted)<=within,what+" "+actual+" instead of "+wanted);
const threes=a=>Array.from({length:a.length/3},(_,i)=>[a[3*i],a[3*i+1],a[3*i+2]]);
const toLine=(p,points)=>Math.min(...points.slice(1).map((b,i)=>{
  const a=points[i],du=b[0]-a[0],dv=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*du+(p[1]-a[1])*dv)/(du*du+dv*dv)));
  return Math.hypot(p[0]-a[0]-t*du,p[1]-a[1]-t*dv);
}));
const middle=(a,b,t=.5)=>[POINTS[a].u+(POINTS[b].u-POINTS[a].u)*t,POINTS[a].v+(POINTS[b].v-POINTS[a].v)*t];
const paint=Array.from({length:mesh.paint.position.length/2},(_,i)=>({
  at:[mesh.paint.position[2*i],mesh.paint.position[2*i+1]],half:mesh.paint.line[4*i+2]*.05,look:mesh.paint.line[4*i+3]
}));
const paintTriangles=threes(mesh.paint.index);
const inside=([a,b,c],[u,v])=>{
  const side=(p,q)=>Math.sign((q[0]-p[0])*(v-p[1])-(q[1]-p[1])*(u-p[0])),s=[side(a,b),side(b,c),side(c,a)];
  return !(s.includes(1)&&s.includes(-1));
};
/** What is painted at a place: PAINT of the triangles over it. */
const paintedAt=(u,v)=>[...new Set(paintTriangles.filter(t=>inside(t.map(i=>paint[i].at),[u,v])).map(t=>paint[t[0]].look))];
const blue=threes(mesh.lamps.position).slice(0,mesh.lamps.blue),green=threes(mesh.lamps.position).slice(mesh.lamps.blue);

test("runway and taxiways have their published size",()=>{
  near(roomAt(layout,1800,0),RUNWAY.width/2,1e-6);
  near(roomAt(layout,2604,0),1,1e-6);near(roomAt(layout,1,-10),1,1e-6);
  assert.ok(roomAt(layout,2606,0)<0&&roomAt(layout,-1,0)<0&&roomAt(layout,1800,31)<0);
  // Where nothing widens the taxiway its middle has half the width on both sides.
  for(const [a,b,t] of [["W jog west","W parallel",.4],["W jog east","W jog west",.5],["W bend","W jog east",.5],["W/CC","W bend",.6],["N2/CC","W/CC",.3]])
    for(const side of [-1,1]){
      const p=middle(a,b,t),way=Math.atan2(POINTS[b].v-POINTS[a].v,POINTS[b].u-POINTS[a].u),half=TAXIWAY_WIDTH.W/2;
      const at=by=>[p[0]-Math.sin(way)*side*by,p[1]+Math.cos(way)*side*by];
      assert.ok(roomAt(layout,...at(half-.1))>0,a+" is too narrow");
      if(a!=="N2/CC"||side>0)near(roomAt(layout,...at(half+.5)),-.5,.02,a); // apron 3 lies on the other side of CC
    }
  const p=middle("N1/CC","N1",.6);
  near(roomAt(layout,p[0],p[1]-TAXIWAY_WIDTH.N1/2-.5),-.5,.02,"N1");
  assert.ok(roomAt(layout,p[0],p[1]+TAXIWAY_WIDTH.N1/2)>5,"apron 3 begins beside N1");
});
test("the edge closes: one line around everything and one around the grass between runway, W and CC",()=>{
  assert.equal(layout.edge.length,2);
  assert.ok(layout.edge.every(line=>line.closed));
  assert.ok(roomAt(layout,700,150)<-100,"grass in the middle");
  for(const line of [...layout.edge,...layout.marked])line.points.forEach((p,i)=>{
    const q=line.points[i+1]||(line.closed?line.points[0]:null);
    assert.ok(!q||Math.hypot(p[0]-q[0],p[1]-q[1])>.05,"a piece without length at "+p);
  });
});
test("every wheel stays on the pavement on the whole way, never closer than 6 m to its edge",()=>{
  const tyres=[[WHEELBASE,-.35],[WHEELBASE,.35],[0,OUTER_WHEEL],[0,-OUTER_WHEEL]];
  let least=Infinity,on=0;
  for(let i=0;i<route.count;i++)for(const tyre of tyres){
    const room=roomAt(layout,...pointOf({u:route.u[i],v:route.v[i],heading:route.heading[i]},...tyre));
    if(room>0)on++;
    least=Math.min(least,room);
  }
  assert.equal(on,route.count*tyres.length,"all of them");
  assert.ok(least>6,"least room "+least);
});
test("the nose wheel follows the painted line",()=>{
  for(let i=0;i<route.count;i++)if(route.s[i]>route.pushEnd&&route.u[i]>70){
    const nose=noseWheelOf({u:route.u[i],v:route.v[i],heading:route.heading[i]});
    assert.ok(nose[1]<.1||toLine(nose,layout.centres[0])<.1,"at "+route.s[i]);
  }
});
test("what is drawn holds the whole pavement, and nothing was left out that would leave a hole",()=>{
  for(const {id,faces} of layout.areas)for(const [a,b,c] of faces)for(let i=1;i<12;i++)for(let j=1;i+j<12;j++){
    const [u,v]=[0,1].map(k=>(a[k]*i+b[k]*j+c[k]*(12-i-j))/12);
    assert.ok(roomAt(ground,u,v)>-1e-3||roomAt(ground,u+.01,v+.01)>0,"nothing drawn under "+id+" at "+u+", "+v);
  }
  assert.ok(ground.edge.every(line=>line.closed));assert.equal(ground.edge.length,layout.edge.length+ISLANDS.length+ISLAND_MASTS.length);
});
test("the vehicles drive on concrete: no road leaves it, and it holds what the chart shows as apron 2",()=>{
  // The road north of stand 41 lies up to .7 m over the chart's edge of the apron, that over E 1.6 m over an island: less than either drawing is good to.
  for(const {id,width,line} of Object.values(ROADS))for(let i=1;i<line.length;i++){
    const [[a,b],[c,d]]=[line[i-1],line[i]],long=Math.hypot(c-a,d-b);
    for(let s=0;s<=long;s++)for(const [side,least] of [[0,2],[-width/2,-1.7],[width/2,-1.7]]){
      const u=a+(c-a)*s/long-(d-b)/long*side,v=b+(d-b)*s/long+(c-a)/long*side;
      if(v<480)assert.ok(roomAt(ground,u,v)>least,id+" at "+u+", "+v+" is on the grass"); // beyond lie the pictures of the town and no lawn
    }
  }
  for(const [i,[u,v]] of APRON_2.entries())if(i<2||i>7)assert.ok(roomAt(ground,u,v)>-1.1,"corner "+i+" of apron 2");
});
test("every mast of the aprons stands on a paved foot",()=>{
  // MASTS is in the frame of the baked pictures, turned against the runway.
  const table=(u,v)=>runwayToScene([u,v]),zero=table(0,0),along=table(1,0).map((x,k)=>x-zero[k]),across=table(0,1).map((x,k)=>x-zero[k]),on=(p,way)=>(p[0]-zero[0])*way[0]+(p[1]-zero[1])*way[1];
  const masts=MASTS.map(p=>[on(p,along),on(p,across)]),near=masts.filter(([,v])=>v<480);assert.ok(near.length>=5);
  for(const [u,v] of near)assert.ok(roomAt(ground,u,v)>1.8,"the mast at "+u+", "+v+" stands in the grass");
  for(const mast of ISLAND_MASTS)assert.ok(masts.some(([u,v])=>Math.hypot(u-mast[0],v-mast[1])<.01),"no mast stands at "+mast);
});
test("the mesh is small, faces up, and ends in a slope of 4 m",()=>{
  const arrays=[...Object.values(mesh.surface),...Object.values(mesh.paint),mesh.lamps.position];
  const bytes=arrays.reduce((sum,a)=>sum+a.byteLength,0),triangles=(mesh.surface.index.length+mesh.paint.index.length)/3;
  assert.ok(bytes<=40000,bytes+" bytes");
  assert.ok(triangles<=1800,triangles+" triangles");
  const points=threes(mesh.surface.position);
  let level=0,slope=0;
  for(const [i,j,k] of threes(mesh.surface.index)){
    const [a,b,c]=[points[i],points[j],points[k]],up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    assert.ok(up>0,"face looks down at "+a);
    if(a[1]===0&&b[1]===0&&c[1]===0)level++;else slope++;
  }
  assert.equal(slope,2*ground.edge.reduce((sum,line)=>sum+line.points.length,0),"a slope along every edge");
  assert.ok(level>100);
  for(const [u,height,v] of points){
    assert.ok(height===0||height===-SLOPE.drop);
    // At outer corners its own corner lies farther out, so that both sides are 4 m wide.
    const wide=-roomAt(ground,u,v);
    if(height)assert.ok(wide>SLOPE.width-.02&&wide<=SLOPE.width*Math.SQRT2+.02,"the slope is "+wide+" m wide at "+u+", "+v);
  }
  const {position,index}=mesh.paint;
  for(const [i,j,k] of threes(index)){
    const [a,b,c]=[i,j,k].map(n=>[position[2*n],position[2*n+1]]);
    assert.ok((b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1])>0,"paint looks down at "+a);
  }
  assert.deepEqual(pavementMesh(layoutPavement()),mesh,"always the same");
});
test("paint lies on the pavement, white on the runway and yellow on the taxiways",()=>{
  for(const {at,look} of paint){
    assert.ok(roomAt(layout,...at)>-.02,"paint beside the pavement at "+at);
    if(look===PAINT.white)assert.ok(Math.abs(at[1])<=RUNWAY.width/2+1e-3);
    if(look===PAINT.doubleYellow)assert.ok(at[1]>RUNWAY.width/2-.6);
  }
  // Seen by the pilot the left figure comes first: 1 on the left of runway 10, 2 on the left of runway 28.
  const figure=(from,to,side)=>paint.filter(p=>p.at[0]>from&&p.at[0]<to&&p.at[1]*side>1.5&&p.at[1]*side<12).length;
  assert.ok(figure(53,73,-1)<figure(53,73,1),"10");
  const end=RUNWAY.length;
  assert.ok(figure(end-73,end-53,1)<figure(end-73,end-53,-1),"28");
});
test("runway paint is really there: both thresholds, the centre line, the side lines and the aiming points",()=>{
  const L=RUNWAY.length,white=(u,v)=>assert.ok(paintedAt(u,v).includes(PAINT.white),"white at "+u+", "+v),bare=(u,v)=>assert.ok(!paintedAt(u,v).includes(PAINT.white),"bare at "+u+", "+v);
  for(const place of [u=>u,u=>L-u]){
    for(let i=0;i<8;i++)for(const side of [-1,1]){white(place(25),side*(2.7+3.6*i));if(i<7)bare(place(25),side*(4.5+3.6*i));bare(place(48),side*(2.7+3.6*i));}
    white(place(420),15.75);white(place(420),-15.75);bare(place(420),8);white(place(160),12);bare(place(640),19.6);
  }
  for(let u=85;u<L-120;u+=60){white(u+18,0);bare(u+48,0);}
  for(let u=5;u<L;u+=100)for(const side of [-1,1])white(u,side*29.55);
});
test("every painted line is drawn: two triangles for each piece, and yellow along the way of the nose wheel",()=>{
  assert.equal(new Set(mesh.paint.index).size,paint.length,"no point without a triangle");
  assert.ok(paintTriangles.length>=paint.length/2);
  for(const line of layout.centres)for(let i=1;i<line.length;i++)
    assert.ok(paintedAt((line[i][0]+line[i-1][0])/2,(line[i][1]+line[i-1][1])/2).includes(PAINT.yellow),"no centre line at "+line[i]);
  for(const {points} of layout.marked)for(let i=1;i<points.length;i++){
    const [a,b]=[points[i-1],points[i]],long=Math.hypot(b[0]-a[0],b[1]-a[1]);if(long<2)continue;
    // The outside is on the left, the double line on the inside.
    assert.ok(paintedAt((a[0]+b[0])/2-(b[1]-a[1])/long*.25,(a[1]+b[1])/2+(b[0]-a[0])/long*.25).includes(PAINT.doubleYellow),"no edge line at "+a);
  }
});
test("the holding marking has its solid lines on the side of the taxiway",()=>{
  const {from,to}=HOLDING_POSITION,long=Math.hypot(to[0]-from[0],to[1]-from[1]);
  // Metres from the farther edge towards the runway, for paint across W.
  const rows=paint.filter(p=>p.look===PAINT.yellow&&Math.abs(p.half)>.12&&p.at[0]<300).map(p=>
    Math.abs((p.at[0]-from[0])*(to[1]-from[1])-(p.at[1]-from[1])*(to[0]-from[0]))/long);
  assert.equal(rows.filter(d=>d<1.05).length,8,"two solid lines");
  assert.ok(rows.filter(d=>d>1.1).length>200,"two broken lines");
  assert.ok(Math.max(...rows)<2.2);
  assert.ok(toLine(middle("W jog west","W parallel",.85),[from,to])<20);
});
test("blue lamps stand beside the taxiways, green ones lie in the centre lines",()=>{
  assert.ok(blue.length>80&&green.length>150,blue.length+" and "+green.length);
  const taxiway=layout.areas.filter(a=>!a.apron).flatMap(a=>a.faces);
  for(const [u,,v] of blue){
    assert.ok(!taxiway.some(face=>inside(face,[u,v])),"a blue lamp stands on the taxiway at "+u+", "+v);
    assert.ok(v>RUNWAY.width/2,"none on the runway");
    assert.ok(Math.min(...layout.marked.map(line=>toLine([u,v],line.points)))>LAMPS.blue.out-.05,"clear of the edge at "+u);
  }
  for(const [u,,v] of green)assert.ok(Math.min(...layout.centres.map(line=>toLine([u,v],line)))<.01);
  for(const [lamps,{apart,least}] of [[blue,LAMPS.blue],[green,LAMPS.green]])lamps.forEach(([u,,v],i)=>{
    const next=Math.min(...lamps.filter((_,k)=>k!==i).map(q=>Math.hypot(q[0]-u,q[2]-v)));
    assert.ok(next>=least-1e-3&&next<=apart+1,"next lamp "+next+" m from "+u+", "+v);
  });
  for(let s=0;s<route.end;s+=2)for(const right of [-OUTER_WHEEL,OUTER_WHEEL]){
    const [u,v]=pointOf(poseAt(route,s,{}),0,right);
    assert.ok(blue.every(q=>Math.hypot(q[0]-u,q[2]-v)>5),"no wheel runs over a lamp");
  }
});
test("no edge line and no blue lamp runs across open concrete, wherever a taxiway passes a drawn apron",()=>{
  // Over the whole airport: the lines as they are laid out, the paint and the lamps as they are drawn. The lines are half a metre wide.
  const within=1.5,wrong=[];let long=0;
  const look=(what,u,v)=>{const room=roomAt(ground,u,v);if(room>within)wrong.push(what+" "+u.toFixed(0)+", "+v.toFixed(0)+": "+room.toFixed(1)+" m inside");};
  for(const {points,closed} of layout.marked)for(let i=closed?0:1;i<points.length;i++){
    const a=points.at(i-1),b=points[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]))||1;long+=n;
    for(let k=0;k<=n;k++)look("line",a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n);
  }
  for(const {at,look:kind} of paint)if(kind===PAINT.doubleYellow)look("paint",...at);
  for(const [u,,v] of blue)look("lamp",u,v);
  assert.deepEqual(wrong,[]);
  assert.ok(long>1900,long+" m of line"); // that none is missing: next test
});
/** Every half metre of the sides of the taxiways where grass begins, as drawn: place and direction, one after another. */
const grassSides=(()=>{
  const facesOf=(areas,yes)=>areas.filter(a=>yes===(!a.apron&&a.id!=="runway")).flatMap(a=>a.faces),out=[];
  const taxiway=facesOf(layout.areas,true),other=facesOf(ground.areas,false);
  for(const {points,closed} of ground.edge)for(let i=closed?0:1;i<points.length;i++){
    const a=points.at(i-1),b=points[i],long=Math.hypot(b[0]-a[0],b[1]-a[1]),du=(b[0]-a[0])/long,dv=(b[1]-a[1])/long;
    for(let s=.25;s<long;s+=.5){
      const at=[a[0]+du*s,a[1]+dv*s],near=[.1,-.1].map(x=>[at[0]-dv*x,at[1]+du*x]).find(p=>taxiway.some(face=>inside(face,p)));
      if(near&&!other.some(face=>inside(face,near)))out.push([...at,Math.atan2(dv,du)]);
    }
  }
  return out;
})();
test("every side of a taxiway that borders grass has its blue lamps at the usual distance, so none is missing",()=>{
  // Chart: here the taxiway goes on, or WH and apron 1 join it. They are not drawn, so there are no lamps although we show grass.
  const open={"apron 1":[[925,462.5],[972,459]],"N1 to the east":[[1560,168],[1560,193]],WH:[[494,250.5],[577,303]]},seen=new Set();
  const {apart,turn,out}=LAMPS.blue,dark=[];
  // Between two lamps nobody is farther from the next one than half their distance. In a bend they stand closer: `since` the last
  // lamp counts the way in distances and the turn in what one lamp may turn, and there it is time for the next at 1.
  let since=0,last=null;
  for(const [u,v,way] of grassSides){
    const next=Math.min(...blue.map(q=>Math.hypot(q[0]-u,q[2]-v))),step=last?Math.hypot(u-last[0],v-last[1]):Infinity;
    const name=Object.keys(open).find(n=>toLine([u,v],open[n])<5);
    since=name||step>2||next<out+1?0:since+step/apart+Math.abs(Math.atan2(Math.sin(way-last[2]),Math.cos(way-last[2])))/turn;
    last=[u,v,way];
    if(next<=apart/2+1&&since<=1.1)continue;
    if(name)seen.add(name);else dark.push(u.toFixed(0)+", "+v.toFixed(0));
  }
  assert.deepEqual(dark,[],"grass beside a taxiway without a lamp");
  assert.deepEqual([...seen].sort(),Object.keys(open).sort(),"no exception that is not needed");
  assert.ok(grassSides.length>4400,grassSides.length/2+" m of side");
});
test("no thin wedge of grass is left between apron 2 and the taxiways at its west end",()=>{
  for(let u=586;u<=640;u+=.5)for(let v=296;v<=322;v+=.5)assert.ok(roomAt(ground,u,v)>0,"grass at "+u+", "+v);
});
test("the circle of the baked ground picture lies around our flight deck, and all stands inside it",()=>{
  const [u,v]=pointOf(parkedAt(OUR_STAND),15.34);
  near(BAKED_GROUND.u,u,1e-9);near(BAKED_GROUND.v,v,1e-9);
  for(const stand of Object.values(STANDS))for(const corner of OUTLINE){
    const p=pointOf(parkedAt(stand),...corner);
    assert.ok(Math.hypot(p[0]-u,p[1]-v)<BAKED_GROUND.radius&&roomAt(layout,...p)>0,"stand "+stand.id);
  }
});
test("concrete reaches from the circle to the terminal, so that it does not end on an arc",()=>{
  const {u,v,radius}=BAKED_GROUND,[from,to,front]=OBSTACLES.find(o=>o.id==="terminal piers").box;
  for(let a=0;a<=180;a++)assert.ok(roomAt(layout,u+(radius+3)*Math.cos(a*Math.PI/180),v+(radius+3)*Math.sin(a*Math.PI/180))>3,a+" degrees");
  for(let x=from;x<=to;x+=5)for(let y=440;y<=front;y+=5)assert.ok(roomAt(layout,x,y)>0,"no concrete at "+x+", "+y);
});
test("the scene of the baked airport has its origin where the runway frame puts it",()=>{
  assert.deepEqual(fromScene(0,-4,0).map(x=>x+0),[SCENE_ORIGIN.u,SCENE_ORIGIN.v,0]);
});

test("nothing baked comes within 7 m of the aircraft on the whole way",()=>{
  const solids=solidPoints(),room=s=>clearance(solids,poseAt(route,s,{}));
  assert.ok(solids.size>200,"the baked airport is read");
  for(let s=0;s<=route.end;s+=2)assert.ok(room(s)>=7,room(s).toFixed(1)+" m at "+s);
});

test("the lamps of the taxiways join the baked ones, each where the chart has it",()=>{
  const baked={position:new Float32Array([1,2,3]),color:new Uint8Array([9,8,7,6]),info:new Float32Array([1.5,2,.3])},all=joinLamps(baked,mesh.lamps),n=mesh.lamps.position.length/3;
  assert.deepEqual([[...all.position.slice(0,3)],[...all.color.slice(0,4)],all.info[1]],[[1,2,3],[9,8,7,6],2],"the baked ones stay first");
  assert.deepEqual([all.position.length,all.color.length,all.info.length],[3*(n+1),4*(n+1),3*(n+1)]);
  for(let i=0;i<n;i++){
    const [u,v,up]=fromScene(...all.position.slice(3*i+3,3*i+6)),[wu,h,wv]=mesh.lamps.position.slice(3*i,3*i+3);
    near(u,wu,.01,"u of "+i);near(v,wv,.01,"v of "+i);near(up,h,.01,"height of "+i);
    assert.deepEqual([...all.color.slice(4*i+4,4*i+8)],[...(i<mesh.lamps.blue?BLUE:GREEN)]);assert.equal(all.info[3*i+4],0,"they do not flash");
  }
});
