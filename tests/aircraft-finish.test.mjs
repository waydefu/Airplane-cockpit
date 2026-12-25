// SPDX-License-Identifier: GPL-2.0-only
// Curves, lamps, tyres and finishes that scripts/aircraft/ gives the upstream model.
import test from "node:test";
import assert from "node:assert/strict";
import {cutFinishes,dress} from "../scripts/aircraft/finish.mjs";
import {fairingDistance,fairingLines} from "../scripts/aircraft/fairing.mjs";
import {lensColour} from "../scripts/aircraft/lamps.mjs";
import {piecesOf,wicks} from "../scripts/aircraft/pieces.mjs";
import {add,cross,dot,facing,length,loft,minus,paintOf,pipe,rod,unit} from "../scripts/aircraft/shapes.mjs";
import {coverage,makeCharts,pointOn} from "../scripts/aircraft/atlas.mjs";
import {moveAlong} from "../scripts/aircraft/fittings.mjs";
import {evenOut} from "../scripts/aircraft/rolling.mjs";
import {gapsAt} from "../scripts/aircraft/openings.mjs";
import {patchOf,proudSeals,seals} from "../scripts/aircraft/seals.mjs";
import {smoothOut} from "../scripts/aircraft/smooth.mjs";
import {bulges} from "../scripts/aircraft/tyres.mjs";

const GREY=paintOf([100,100,100],[.5,0],"test"),key=p=>p.map(x=>Math.round(x*1e6)).join();
/** Quarter of a tube of radius 2 along x, in coarse steps, with the normals of the true cylinder. */
function tube(object="Fuselage"){
  const rows=[0,30,60,90].map(a=>[0,1,2,3,4].map(x=>[x,2*Math.cos(a*Math.PI/180),2*Math.sin(a*Math.PI/180)]));
  return facing(loft(object,GREY,rows),t=>{const p=t.corners[0].p;return [0,p[1],p[2]];}).map(t=>({...t,corners:t.corners.map(c=>({...c,n:unit([0,c.p[1],c.p[2]])}))}));
}
/** Edges with one face only, as sorted pairs of points. */
const open=list=>{const n=new Map();for(const t of list)for(let k=0;k<3;k++){const id=[key(t.corners[k].p),key(t.corners[(k+1)%3].p)].sort().join("|");n.set(id,(n.get(id)||0)+1);}return [...n].filter(([,v])=>v===1).map(([k])=>k);};

test("coarse faces are bent onto the curve of their normals without opening a joint",()=>{
  const flat=tube(),bent=smoothOut(flat,()=>true,.002),worst=list=>Math.max(...list.flatMap(t=>[0,1,2].map(k=>{const [a,b]=[t.corners[k].p,t.corners[(k+1)%3].p];return Math.abs(2-Math.hypot((a[1]+b[1])/2,(a[2]+b[2])/2));})));
  // The open ends stay straight and the faces beside them lead over to the curve, so only the middle of the tube counts.
  const ends=t=>t.corners.some(c=>c.p[0]<1||c.p[0]>3),inner=bent.filter(t=>!ends(t));
  assert.ok(worst(flat)>.06);assert.ok(inner.length>20&&worst(inner)<worst(flat)/10,"still "+worst(inner));
  assert.deepEqual(open(bent).sort(),open(flat).sort(),"an edge without a neighbour stays where it is");
  assert.ok(open(smoothOut(flat,()=>true,.002,p=>p[0]<.1)).length>open(flat).length,"unless nothing else ends there");
  for(const t of bent)for(const c of t.corners)assert.ok(Math.abs(length(c.n)-1)<1e-6&&c.p.every(Number.isFinite));
  assert.equal(smoothOut(flat,()=>false).length,flat.length);
});
test("A long thin face between two curves makes no step, although its normals disagree",()=>{
  // As under the tail: 1.6 m long, 3 cm wide at one end, and the two corners there are 4 degrees apart.
  const lean=(x,z)=>{const l=Math.hypot(x,1,z);return [x/l,1/l,z/l];},at=(p,n)=>({p,n,uv:[p[0],p[2]]});
  const tip=at([1.6,0,0],lean(.06,0)),near=at([0,0,.30],lean(-.01,.01)),odd=at([.1,0,.33],lean(.06,.01)),low=at([0,0,0],lean(-.06,0)),high=at([.1,0,.6],lean(-.02,.05));
  const bent=smoothOut([[tip,low,near],[tip,near,odd],[tip,odd,high]].map(corners=>({object:"Skin",corners})),()=>true,.001);
  const steep=t=>{const [a,b,c]=t.corners.map(k=>k.p),u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);return l<1e-7?0:Math.acos(Math.min(1,Math.abs(n[1])/l))*180/Math.PI;};
  assert.ok(bent.length>8,"it is bent: "+bent.length);assert.ok(Math.max(...bent.map(steep))<20,"steepest face "+Math.max(...bent.map(steep)).toFixed(1)+" degrees");
});
test("a plate on a flat face stays on the skin when that is bent",()=>{
  // One thin plate over the middle of a face, 2 mm above it: the curve rises by 7 cm there.
  const n=unit([0,Math.cos(Math.PI/12),Math.sin(Math.PI/12)]),m=[2.5,...[1,2].map(k=>2*Math.cos(Math.PI/12)*n[k])],at=(x,z)=>add(add(m,[1,0,0],x),cross([1,0,0],n),z);
  const plate=[[[-.05,-.05],[.05,-.05],[.05,.05]],[[-.05,-.05],[.05,.05],[-.05,.05]]].map(f=>({object:"Fuselage",texture:null,colour:GREY,corners:f.map(([x,z])=>({p:add(at(x,z),n,.002),n,uv:[0,0]}))}));
  const flat=[...tube(),...plate],bent=[...smoothOut(tube(),()=>true,.002),...plate],height=list=>Math.min(...list.slice(-2).flatMap(t=>t.corners.map(c=>Math.hypot(c.p[1],c.p[2])-2)));
  assert.ok(height(bent)<-.05,"it was under the skin");const moved=height(moveAlong(flat,bent,"Fuselage"));assert.ok(Math.abs(moved)<.005,"as close as the bent faces come to the circle, not "+moved);
  assert.equal(moveAlong(flat,bent,"Wings").at(-1),bent.at(-1),"other parts are left alone");
});
/** The tube with one face of it as a door, and a frame that goes 10 cm inwards from the edge of the opening. */
function doorway(){
  const skin=tube().map((t,k)=>({...t,object:k===10||k===11?"DoorL1":"Fuselage"})),FRAME=paintOf([90,90,90],[.5,0],"Static-Elements"),door=skin.filter(t=>t.object==="DoorL1");
  const rim=open(door).map(id=>id.split("|").map(p=>p.split(",").map(x=>x/1e6))),inwards=p=>[p[0],p[1]*.95,p[2]*.95],corner=p=>({p,n:[1,0,0],uv:[0,0]});
  const frame=rim.flatMap(([a,b])=>[[a,b,inwards(b)],[a,inwards(b),inwards(a)]].map(c=>({object:"Static-Elements",colour:FRAME,corners:c.map(corner)})));
  return {skin,frame,flat:[...skin,...frame]};
}
test("the frame of a door follows the bent skin, so no gap shows when the door opens",()=>{
  const {skin,frame,flat}=doorway(),isSkin=t=>t.object!=="Static-Elements",bent=smoothOut(flat,isSkin,.002);
  assert.ok(gapsAt(flat,[...smoothOut(skin,()=>true,.002),...frame],["DoorL1"]).DoorL1>5,"a frame that stays straight is noticed");
  assert.ok(gapsAt(flat,bent,["DoorL1"]).DoorL1<.1,JSON.stringify(gapsAt(flat,bent,["DoorL1"])));
  assert.ok(bent.filter(t=>!isSkin(t)).length>frame.length,"it is bent, not the skin left flat");
});
test("an edge stays straight where something ends in the middle of it",()=>{
  const {skin,frame}=doorway(),isSkin=t=>t.object!=="Static-Elements";
  const halves=frame.flatMap(t=>{const [a,b,c]=t.corners,m={...a,p:a.p.map((x,k)=>(x+b.p[k])/2)};return [{...t,corners:[a,m,c]},{...t,corners:[m,b,c]}];}),flat=[...skin,...halves];
  assert.ok(gapsAt(flat,smoothOut(flat,isSkin,.002),["DoorL1"]).DoorL1<.1);
});
test("a seal that comes through the skin is noticed",()=>{
  const {skin}=doorway(),paper=skin.map(t=>({...t,texture:"skin.png"})),cover=paper.filter(t=>t.object==="DoorL1"),at=under=>proudSeals([...paper,...seals(cover,()=>"Fuselage",under)]);
  // The skin of a cowl folds inwards at one corner. The seal follows the large face, whichever comes last.
  const fold={...cover[0],corners:[cover[0].corners[0],...[[.001,0,0],[0,.001,0]].map(d=>({...cover[0].corners[0],p:add(cover[0].corners[0].p,d,1)}))].map(c=>({...c,n:[1,0,0]}))};
  assert.deepEqual(patchOf([...cover,fold]).normalAt(cover[0].corners[0].p),cover[0].corners[0].n);
  assert.deepEqual(at(.1),[]);const out=at(-.004);assert.ok(out.length>3&&out[0].out>.003&&out[0].out<.01,JSON.stringify(out[0]));
});
test("a static discharger is drawn with few triangles, at the same place",()=>{
  const fine=rod("Rudder",GREY,[30,5,0],[30.2,5,0],[[0,.006],[.5,.006],[1,.006]],10).flatMap(t=>[t,...Array.from({length:4},()=>({...t}))]),panel=tube("Rudder");
  const {triangles,made}=wicks([...panel,...fine]);
  assert.equal(triangles.length,panel.length);assert.ok(made.length>10&&made.length<fine.length/3);
  const x=made.flatMap(t=>t.corners.map(c=>c.p[0]));assert.ok(Math.abs(Math.min(...x)-30)<.01&&Math.abs(Math.max(...x)-30.2)<.01);
  assert.equal(piecesOf([...panel,...made]).length,2);
});
test("a pipe spends no sections on what is straight",()=>{
  const straight=pipe("x",GREY,[[0,0,0],[1,0,0],[2,0,0]],.01),bent=pipe("x",GREY,[[0,0,0],[1,0,0],[1.4,.4,0],[1.4,1.4,0]],.01);
  assert.equal(straight.length,2*6+2*4);assert.ok(bent.length>4*straight.length);
});
test("the glass of a lamp has a bulb, a mirror around it and a dark rim",()=>{
  const lens={at:[0,0,0],radius:.09},at=r=>{const out=[0,0,0];lensColour(lens,[0,0,r*.09],out);return out[0];};
  assert.ok(at(0)>230&&at(.17)<90&&at(.6)>150&&at(.98)<60);
});
test("the joint of the belly fairing lies at the same place on both sides and closes below",()=>{
  const at=(x,degrees,side=1)=>{const a=degrees*Math.PI/180;return [x,-.13+2*Math.cos(a),side*2*Math.sin(a)];};
  assert.ok(fairingDistance(at(14,150))<0&&fairingDistance(at(14,60))>0&&fairingDistance(at(4,150))>0&&fairingDistance(at(25,150))>0);
  for(const [x,a] of [[9,130],[14,99],[19,140]])assert.ok(Math.abs(fairingDistance(at(x,a))-fairingDistance(at(x,a,-1)))<1e-9);
  const colour=p=>{const out=[230,230,230];fairingLines(p,out,.01);return out[0];};
  assert.ok(colour(at(12.7,97.2))<120,"sealant");assert.equal(colour(at(14,60)),230);
});
test("the finishes of a pylon meet along a cut, and none of its faces share a place on the sheets",()=>{
  const wall=side=>facing(loft("PylonLEAPL",GREY,[9,13,16].map(x=>[-2,-1.3,-.4].map(y=>[x,y,5.75+side*.2]))),()=>[0,0,side]).map(t=>({...t,texture:"upstream.png"}));
  const dressed=dress(cutFinishes([...wall(1),...wall(-1)]));
  assert.equal(new Set(dressed.map(t=>t.look.finish.join())).size,3,"metal, paint and heat shield");
  const faces=new Set();
  for(const t of dressed){
    const [a,b,c]=t.corners.map(k=>k.uv),z=Math.sign(t.corners[0].p[2]-5.75);assert.ok(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))>1e-9);
    for(const k of t.corners)faces.add([Math.round(k.uv[0]*1e4),Math.round(k.uv[1]*1e4),z].join());
    const colour=[0,0,0];t.look.paint(t.corners[0].p,t.corners[0].n,[255,0,255],colour,.01);assert.ok(Math.max(...colour)-Math.min(...colour)<60,"nothing of the upstream picture");
  }
  const left=[...faces].filter(f=>f.endsWith(",1")).map(f=>f.slice(0,-2)),right=new Set([...faces].filter(f=>f.endsWith(",-1")).map(f=>f.slice(0,-3)));
  assert.ok(left.every(f=>!right.has(f)));
  const normal=t=>cross(minus(t.corners[1].p,t.corners[0].p),minus(t.corners[2].p,t.corners[0].p));assert.ok(dressed.every(t=>dot(normal(t),t.corners[0].n)>0));
});
test("the baked light of a wheel is the same all around it, and the swelling of its tyre takes that over",()=>{
  // A disc whose lower half was baked dark, beside a patch on the same axle that was darker still.
  const ring=(object,z,from,to,steps)=>facing(loft(object,GREY,Array.from({length:steps+1},(_,i)=>[.2,.3].map(r=>{const a=(from+(to-from)*i/steps)*Math.PI/180;return [Math.sin(a)*r,-Math.cos(a)*r,z];}))),()=>[0,0,1]).map(t=>({...t,corners:t.corners.map(c=>({...c,uv:[c.p[0],c.p[1]]}))}));
  const triangles=[...ring("NLGWheels",.1,0,360,24),...ring("TyreBulgeN",.105,-30,30,4)],size=1024,charts=makeCharts(triangles,()=>1.5,size);
  charts.reduce((x,c)=>{Object.assign(c,{sheet:0,x,y:0,turned:false});return x+c.width+2;},0);
  const {owner,b,c}=coverage(charts,0,size,triangles,2),light=owner.map((id,k)=>!id?0:triangles[id-1].object==="TyreBulgeN"?20:pointOn(triangles[id-1],[1-b[k]-c[k],b[k],c[k]]).p[1]<0?50:150),open=[Uint8Array.from(light)];
  evenOut({open,charts,size,triangles});
  const of=object=>[...owner.keys()].filter(k=>owner[k]&&triangles[owner[k]-1].object===object).map(k=>open[0][k]);
  assert.ok(of("NLGWheels").length>200&&of("TyreBulgeN").length>20);
  for(const object of ["NLGWheels","TyreBulgeN"])for(const value of of(object))assert.ok(Math.abs(value-100)<12,object+" "+value);
  assert.ok([...owner.keys()].every(k=>owner[k]||!open[0][k]),"nothing is written beside a chart");
});
test("the swelling lies on both sides of every tyre, and is the same on the right as on the left",()=>{
  const tyre=(object,x,z,r)=>[-.21,.21].flatMap(side=>facing(loft(object,GREY,Array.from({length:25},(_,i)=>[.5,.8,1].map(k=>[x+Math.sin(i*Math.PI/12)*r*k,-3.4-Math.cos(i*Math.PI/12)*r*k,z+side*(1.2-k*.2)]))),()=>[0,0,side]));
  const wheels=[["MLGWheelsL",15,3.8,.5842],["MLGWheelsR",15,-3.8,.5842],["NLGWheels",3,0,.381]].flatMap(([object,x,z,r])=>[-.4,.4].flatMap(d=>tyre(object,x,z+d,r)));
  const made=bulges(wheels),of=id=>made.filter(t=>t.object===id),left=of("TyreBulgeL"),right=of("TyreBulgeR");
  assert.ok(made.every(t=>t.corners.every(c=>[...c.p,...c.n,...c.uv].every(Number.isFinite)&&Math.abs(length(c.n)-1)<1e-6)));
  assert.ok(left.length>100&&of("TyreBulgeN").length===left.length&&right.length===left.length);
  left.forEach((t,i)=>t.corners.forEach((c,k)=>{const d=right[i].corners[k];assert.ok(Math.abs(c.p[2]-d.p[2]-7.6)<1e-6&&Math.abs(c.p[1]-d.p[1])<1e-6);assert.deepEqual(c.uv,d.uv);}));
  const places=new Set(left.map(t=>Math.floor(t.corners.reduce((s,c)=>s+c.uv[0]/3,0))));assert.equal(places.size,4,"every side has a place of its own on the sheets");
});
