// SPDX-License-Identifier: GPL-2.0-only
// The tractor, its bar and the people of the push-back, from the first beacon to the parked tractor: joints, clearances,
// speeds, and nothing that jumps.
import test from "node:test";
import assert from "node:assert/strict";
import {NOSE_OVERHANG,SPAN,WHEELBASE,noseWheelOf,parkedAt,pointOf} from "../src/aircraft-size-logic.mjs";
import {OUR_STAND,STANDS} from "../src/airport-logic.mjs";
import {skip} from "../src/clock-logic.mjs";
import {haltTaxi,resumeTaxi,startDeparture,STAGES} from "../src/departure-logic.mjs";
import {restoreDeparture} from "../src/departure-save-logic.mjs";
import {CONES,ENGINE,VEHICLES,inDangerArea} from "../src/ground-layout.mjs";
import {isReserved,newReservation,ownReservation} from "../src/reservation-logic.mjs";
import {ourRoute,poseAt} from "../src/tow-route-logic.mjs";
import {CLEAR_OF_TAXI,TUG_CREW,newPersonPlace} from "../src/tug-crew-logic.mjs";
import {BAR_ROOM,CREEP,TUG,buildWay,tugWays,wrap} from "../src/tug-drive-logic.mjs";
import {COUPLING,UNCOUPLING,newTugPlace as newPlaceOf,tugDrives,tugPlan} from "../src/tug-logic.mjs";
import {atStage,moving,readyToLeave,stepsOf,until,wait} from "./motion-kit.mjs";
import {aircraftAt,apart,boxAt,onStand,toLine,toShape} from "./tug-kit.mjs";
import {RECORDED,RECORDED_PLAN} from "./tug-record.mjs";

/** The limits of the airports, written out here so that a wrong number in the rules is found: T2 and T3 in docs/REFERENCES.zh-TW.md. */
const TOWING_LIMIT=5/3.6,TRIAL_STOP=8;
/** Northern and southern edge of the road between the noses, measured on the layout plan of 2016 to 2 m. No other road is near. */
const NOSE_ROAD=[286,294];
const PLAN=tugPlan(OUR_STAND),{place:placeTug,placeCrew:placeTugCrew}=PLAN;
const newTugPlace=()=>newPlaceOf(PLAN.kind);
const {route,limits}=ourRoute(),{pushEnd}=route,DEGREE=Math.PI/180;
const seconds=id=>STAGES.find(stage=>stage.id===id).seconds,{coupling:COUPLE,uncoupling:UNCOUPLE}=PLAN.seconds,ASK=seconds("askTaxi");
/** Before the coupling: the stand may take any time to get clear, so this is longer than all the work of the coupling. */
const CLEARING=150,BEFORE=["parked","clearing","askPushback"];
const aircraftOf=way=>poseAt(route,way,{});
/** Every moment of the departure: {stage, t: its seconds, way, dt since the moment before}. dt 0 at the beginning of a stage. */
function* moments(step=.1){
  const timed=function*(stage,length,way){for(let i=0;i<=Math.round(length/step);i++)yield {stage,t:i*step,way,dt:i?step:0};};
  yield {stage:"parked",t:0,way:0,dt:0};
  yield* timed("clearing",CLEARING,0);
  yield* timed("askPushback",seconds("askPushback"),0);
  yield* timed("coupling",COUPLE,0);
  yield* driven("pushback",0,pushEnd,.25,step);
  yield* timed("uncoupling",UNCOUPLE,pushEnd);
  yield* timed("askTaxi",ASK,pushEnd);
  yield* driven("taxi",pushEnd,pushEnd+1100,.3,step);
}
/** The aircraft as fast as it may go. */
function* driven(stage,from,to,accelerate,step){
  let way=from,v=0,row=0;yield {stage,t:0,way,dt:0};
  while(way<to-.01){
    while(route.s[row+1]<=way)row++;
    v=Math.max(.05,Math.min(v+accelerate*step,limits[row],limits[row+1]+.05));way=Math.min(to,way+v*step);yield {stage,t:0,way,dt:step};
  }
}
const tugAt=({stage,t,way})=>placeTug(stage,t,way,newTugPlace());
const personAt=(who,{stage,t,way,v=1})=>placeTugCrew(who,stage,t,way,v,newPersonPlace());
const pinOfTractor=(tug,end=1)=>pointOf(tug,end*TUG.hitch),pinOfBar=({bar})=>pointOf(bar,TUG.bar);
const between=([a,b],[c,d])=>Math.hypot(a-c,b-d);
const tractorShape=tug=>boxAt(tug,TUG.length,TUG.width),barLine=({bar})=>[[bar.u,bar.v],pointOf(bar,TUG.bar)];
/** Tractor and bar as they stand on the ground. */
const outfit=tug=>[tractorShape(tug),boxAt({u:(barLine(tug)[0][0]+barLine(tug)[1][0])/2,v:(barLine(tug)[0][1]+barLine(tug)[1][1])/2,heading:tug.bar.heading},TUG.bar,.3)];
const enginesOf=pose=>[-1,1].map(side=>boxAt({...pose,u:pointOf(pose,4.07,side*ENGINE.z)[0],v:pointOf(pose,4.07,side*ENGINE.z)[1]},4.5,2.6));
const WAY=[...moments()];
/** The aircraft on the other stands: all may be occupied. */
const OTHERS=Object.values(STANDS).filter(({id})=>id!=="88").map(stand=>aircraftAt(parkedAt(stand)));
/**
 * Where vehicles wait beside the nose road: they move there in ground-layout.mjs together with the rebuilt airport, which has
 * that road. x, z, degrees as there. Until then the train for the forward hold stands where the tractor waits afterwards.
 */
const BESIDE_ROAD={stairs:[-3.2,21.4,0],catering:[-3.3,-33.5,0],loaderForward:[13.6,-29.4,180],tractorForward:[-6.5,-19.6,90],cartForward:[-6.5,-22.9,90],gpu:[-5.6,-4.7,200]};
/** The other vehicles of the stand where they wait, now and then. */
const VEHICLE_BOXES=[...Object.entries(VEHICLES).filter(([id])=>!["tug","tractorForward","cartForward"].includes(id)).map(([id,{path}])=>[id,path[0]]),
  ...Object.entries(BESIDE_ROAD)].map(([id,place])=>[id,boxAt(onStand(...place),...VEHICLES[id].size)]);

test("a stand has one plan; a kind without rules or a stand without a route gets none",()=>{
  assert.equal(tugPlan(OUR_STAND),PLAN);assert.deepEqual([PLAN.kind,COUPLE,UNCOUPLE],["bar",134,83]);
  assert.throws(()=>tugPlan({...OUR_STAND,boarding:"bridge"}),/cradle/);
  // Even with the road and a parking place of its own: it would get the tractor of stand 88.
  const {noseRoad,tugPark}=OUR_STAND;
  for(const stand of Object.values(STANDS).filter(({id})=>id!=="88"))assert.throws(()=>tugPlan({...stand,noseRoad,tugPark}),RegExp("no route yet .* "+stand.id+"$"));
  const {bar,...tug}=newPlaceOf("bar"),{bar:none,...other}=newPlaceOf("cradle");
  assert.equal(none,null);assert.ok(bar);assert.deepEqual({...other,kind:"bar"},tug,"the same shape for both");
});
test("on stand 88 everything is where it was when it was written down",()=>{
  for(const [stage,t,way,...numbers] of RECORDED){
    const {u,v,heading,steer,rolled,bar}=tugAt({stage,t,way}),people=TUG_CREW.map(who=>personAt(who,{stage,t,way}));
    const now=[u,v,heading,steer,rolled,bar.u,bar.v,bar.heading,bar.wheels,bar.rolled,...people.flatMap(p=>[p.u,p.v,p.heading])];
    assert.equal(now.length,numbers.length);now.forEach((x,i)=>assert.ok(Math.abs(x-numbers[i])<=1e-6,[stage,t,way,"number",i,x,numbers[i]].join(" ")));
  }
});
test("on stand 88 road, beacon, reserved ground and the parts of the other kind are what they were too",()=>{
  const {kind,ahead,road,needsRoad,beaconUntil,ground}=RECORDED_PLAN,taxi=metres=>tugAt({stage:"taxi",t:0,way:pushEnd+metres});
  assert.deepEqual([PLAN.kind,PLAN.ahead,OUR_STAND.noseRoad],[kind,ahead,road]);assert.deepEqual(road,NOSE_ROAD);
  for(const now of WAY){const {gate,lift,kind:is}=tugAt(now);assert.deepEqual([is,gate,lift],[kind,0,0]);}
  // Asked for from the beginning of the coupling, and given back twice: when the tractor has pushed itself off it, and when it is across.
  const changes=[];let last=false;
  for(const now of WAY){const {needsRoad:asks}=tugAt(now);if(asks!==last)changes.push([now.stage,now.stage==="coupling"?now.t:0]);last=asks;}
  assert.deepEqual(changes,[["coupling",0],["pushback",0],["taxi",0],["taxi",0]]);
  needsRoad.forEach((way,i)=>assert.deepEqual([-.02,.02].map(d=>tugAt({stage:i?"taxi":"pushback",t:0,way:way+d}).needsRoad),i===1?[false,true]:[true,false],"road "+way));
  assert.deepEqual([-.02,.02].map(d=>taxi(beaconUntil+d).beacon),[true,false]);
  for(const [stage,way,count,u,v,runway] of ground){
    const out=ownReservation({departure:{stage},motion:{...aircraftOf(way),way}});
    assert.deepEqual([out.count,out.runway],[count,runway],stage);assert.ok(Math.abs(out.u.at(-1)-u)+Math.abs(out.v.at(-1)-v)<1e-6,stage);
  }
});
test("the push-back crosses no road; on foot only the left watcher crosses the nose road, while its traffic is held",()=>{
  for(let way=0;way<=pushEnd;way+=.5)for(const [,v] of aircraftAt(aircraftOf(way)))assert.ok(v<NOSE_ROAD[0]-5,"aircraft at "+way);
  // On foot only the left watcher crosses it, once, while the traffic is held and the tractor stands; everybody else stays 1 m off.
  let onFoot=0;const [north,south]=NOSE_ROAD;
  for(const now of WAY)for(const who of TUG_CREW){
    const {v,walking}=personAt(who,now),where=who+" "+now.stage+" "+now.t+" "+now.way;
    if(v<north-1)continue;
    assert.ok(who==="leftWatcher"&&(BEFORE.includes(now.stage)||now.stage==="coupling"),"at the road "+where);
    if(v>south+2.5){if(!walking)continue;}else onFoot+=now.dt;
    const tug=tugAt(now),next=tugAt({...now,t:now.t+.1});
    assert.ok(walking&&tug.needsRoad&&between([tug.u,tug.v],[next.u,next.v])<1e-9,"crosses in the traffic "+where);
  }
  assert.ok(onFoot>5&&onFoot<15,"on foot over the road for "+onFoot);
});
test("between stand and nose road the tractor drives at a right angle, and turns only beyond the middle of the road",()=>{
  // The largest angle, in degrees, to the straight way over the road: while a part of it is over one edge or over the middle, or on the road.
  const most={},[north,south]=NOSE_ROAD,lines={stand:[north,north],middle:[290,290],road:[north,south]};
  for(const now of moments(.05)){
    if(BEFORE.includes(now.stage))continue;
    const tug=tugAt(now);
    outfit(tug).forEach((shape,i)=>{
      const vs=shape.map(p=>p[1]),far=Math.max(...vs),near=Math.min(...vs),name=now.stage+(i?" bar ":" tractor ");
      const angle=Math.abs(Math.abs(wrap([tug,tug.bar][i].heading))-Math.PI/2)/DEGREE;
      for(const [line,[from,to]] of Object.entries(lines))if(far>from&&near<to)most[name+line]=Math.max(most[name+line]??0,angle);
    });
  }
  const limits={"coupling tractor stand":.1,"coupling tractor middle":.1,"coupling tractor road":40,"pushback tractor stand":.1,"pushback tractor road":.1,
    "taxi tractor stand":.1,"taxi tractor middle":1.5,"taxi tractor road":46,"taxi bar stand":8.5,"taxi bar middle":8.5,"taxi bar road":43};
  assert.deepEqual(Object.keys(most).sort(),Object.keys(limits).sort());
  for(const [name,limit] of Object.entries(limits))assert.ok(most[name]<=limit,name+": "+most[name]);
});
test("the tractor connects only to a braked aircraft: without the brake it stands still before the pin, however long",()=>{
  const at=t=>[tugAt({stage:"coupling",t,way:0}),...TUG_CREW.map(who=>personAt(who,{stage:"coupling",t,way:0}))],still=at(PLAN.brakeUntil);
  assert.deepEqual(at(PLAN.brakeUntil-.5),still,"nothing is stopped in the middle of a move");assert.ok(still.slice(1).every(p=>!p.walking));
  assert.ok(PLAN.brakeUntil<COUPLING.pinIn&&Math.abs(between(pinOfTractor(still[0]),pinOfBar(still[0]))-CREEP)<.001);
  const flight=readyToLeave(),{s}=flight,now=()=>tugAt({stage:s.departure.stage,t:s.departure.seconds,way:s.motion.way});
  startDeparture(s);until(flight,atStage("coupling"),400);s.parkingBrake=false;wait(flight,300);assert.deepEqual(now(),still[0]);
  s.parkingBrake=true;wait(flight,10);assert.ok(between(pinOfTractor(now()),pinOfBar(now()))<.001,"goes on as soon as it is set");
});
test("a way fits the sizes that are handed in: with fixed rear wheels the front ones turn more",()=>{
  const most=size=>Math.max(...buildWay(size,[[0,0],[20,0,7.5,1.5],[20,20]]).steer);
  assert.ok(Math.abs(Math.tan(most(TUG))-1.08/7.5)<1e-9);assert.ok(Math.abs(Math.tan(most({pivot:3.66}))-3.66/7.5)<1e-9);
});
/** What is wrong with a tractor at this moment of the push-back; "" if nothing is. */
function wrongInPush(tug,way){
  const pose=aircraftOf(way),angle=(a,b)=>Math.abs(wrap(a-b))/DEGREE,nose=noseWheelOf(pose);
  if(between([tug.bar.u,tug.bar.v],nose)>.001)return "the bar has left the nose wheel";
  if(between(pinOfTractor(tug),pinOfBar(tug))>.001)return "the pin does not hold the tractor";
  if(angle(tug.bar.heading,pose.heading)>30)return "angle of the bar to the aircraft";
  if(angle(tug.heading+Math.PI,tug.bar.heading)>35)return "angle of the tractor to the bar";
  return apart(tractorShape(tug),aircraftAt(pose))<.5?"too close to the nose":"";
}
test("while pushing, bar and tractor hang together, stay within their angles and clear of the nose",()=>{
  let bar=0,tractor=0,nose=9;
  for(let way=0;way<=pushEnd;way+=.1){
    const tug=placeTug("pushback",0,way,newTugPlace()),pose=aircraftOf(way);
    assert.equal(wrongInPush(tug,way),"","at "+way+" m");
    bar=Math.max(bar,Math.abs(wrap(tug.bar.heading-pose.heading)));tractor=Math.max(tractor,Math.abs(wrap(tug.heading+Math.PI-tug.bar.heading)));
    nose=Math.min(nose,apart(tractorShape(tug),aircraftAt(pose)));
    for(const engine of enginesOf(pose))assert.ok(apart(tractorShape(tug),engine)>7);
    assert.ok(Math.abs(wrap(tug.bar.heading-pose.heading-pose.noseWheel))<1e-9,"the bar turns the nose wheel");
  }
  assert.ok(bar>24*DEGREE&&tractor>30*DEGREE&&nose<.6,"the turn is really tested: "+[bar/DEGREE,tractor/DEGREE,nose]);
});
test("the old rule, one stiff piece 6.5 m before the nose wheel, does not pass the same test",()=>{
  const stiff=(ahead,way)=>{
    const pose=aircraftOf(way),[u,v]=pointOf(pose,WHEELBASE+ahead),[bu,bv]=noseWheelOf(pose);
    return {u,v,heading:pose.heading+Math.PI,bar:{u:bu,v:bv,heading:pose.heading}};
  };
  assert.equal(apart(tractorShape(stiff(6.5,0)),aircraftAt(aircraftOf(0))),0,"it stands in the nose");
  for(let way=0;way<=pushEnd;way+=5)assert.notEqual(wrongInPush(stiff(6.5,way),way),"","at "+way);
  // Farther away it would do for the straight, but not for the turn.
  const ahead=TUG.bar+TUG.hitch;assert.equal(wrongInPush(stiff(ahead,0),0),"");
  assert.ok(between([stiff(ahead,60).u,stiff(ahead,60).v],[placeTug("pushback",0,60,newTugPlace()).u,placeTug("pushback",0,60,newTugPlace()).v])>1);
});
test("tractor and bar roll where their wheels point and never slip sideways",()=>{
  let before=null;
  for(const now of moments(.05)){
    const tug=tugAt(now);
    if(before&&now.dt){
      const du=tug.u-before.u,dv=tug.v-before.v,heading=(tug.heading+before.heading)/2,metres=Math.hypot(du,dv),along=du*Math.cos(heading)+dv*Math.sin(heading);
      const where=now.stage+" "+now.t+" "+now.way;
      if(metres>.005)assert.ok(Math.abs(dv*Math.cos(heading)-du*Math.sin(heading))/metres<.01,"slips "+where);
      assert.ok(Math.abs(along-(tug.rolled-before.rolled))<.002,"wheels turn as it moves, "+where);
      if(metres>.02)assert.ok(Math.abs(Math.atan((tug.heading-before.heading)/along*TUG.wheelbase/2)-(tug.steer+before.steer)/2)<4*DEGREE,"steers as it turns, "+where);
      if(tug.bar.wheels===1){
        const wheels=({bar})=>pointOf(bar,TUG.bar-TUG.barWheels),[a,b]=[wheels(before),wheels(tug)],h=(tug.bar.heading+before.bar.heading)/2,x=b[0]-a[0],y=b[1]-a[1];
        if(Math.hypot(x,y)>.005)assert.ok(Math.abs(y*Math.cos(h)-x*Math.sin(h))/Math.hypot(x,y)<.01,"the bar slips "+where);
        assert.ok(Math.abs(x*Math.cos(h)+y*Math.sin(h)-(tug.bar.rolled-before.bar.rolled))<.002,"small wheels, "+where);
      }
    }
    assert.ok(Math.abs(tug.steer)<22*DEGREE);assert.equal(tug.rearSteer,-tug.steer);before=tug;
  }
});
test("nothing jumps: within the stages and from one to the next, with the speeds that are allowed",()=>{
  let before=null,was=null,fastest=0,away=0;
  for(const now of moments(.05)){
    const tug=tugAt(now),where=now.stage+" "+now.t+" "+now.way;
    if(before){
      const speed=between([tug.u,tug.v],[before.u,before.v])/(now.dt||1),bar=between([tug.bar.u,tug.bar.v],[before.bar.u,before.bar.v])/(now.dt||1);
      if(!now.dt)assert.ok(speed<.001&&bar<.001&&Math.abs(tug.heading-before.heading)+Math.abs(tug.bar.heading-before.bar.heading)<.001&&Math.abs(tug.rolled-before.rolled)<.001&&Math.abs(tug.bar.wheels-before.bar.wheels)<.001,"jump into "+where);
      else if(now.stage==="taxi")away=Math.max(away,speed);
      else fastest=Math.max(fastest,speed);
      if(now.dt&&was?.dt)assert.ok(Math.abs(tug.steer-before.steer)/now.dt<25*DEGREE,"steering "+where);
      if(now.dt)assert.ok(Math.abs(tug.bar.wheels-before.bar.wheels)/now.dt<1);
    }
    before=tug;was=now;
  }
  assert.ok(fastest>1.3&&fastest<=TOWING_LIMIT+1e-6,"with the aircraft "+fastest);assert.ok(away>2&&away<2.8,"afterwards "+away);
});
test("on the way to the aircraft it stops 8 m before the nose and waits until the bar is on",()=>{
  const nose=pointOf(aircraftOf(0),WHEELBASE+NOSE_OVERHANG),pose=aircraftOf(0);
  const front=tug=>{const [u,v]=pointOf(tug,TUG.length/2);return (u-nose[0])*Math.cos(pose.heading)+(v-nose[1])*Math.sin(pose.heading);};
  let stands=0,last=null;
  for(const now of WAY.filter(({stage})=>stage==="coupling")){
    const tug=tugAt(now);
    if(last&&between([tug.u,tug.v],[last.u,last.v])<1e-9&&Math.abs(front(tug)-TRIAL_STOP)<.1)stands+=now.dt;
    if(front(tug)<TRIAL_STOP-.1)assert.ok(between([tug.bar.u,tug.bar.v],noseWheelOf(pose))<1e-9,"comes nearer although the bar is not on");
    last=tug;
  }
  assert.ok(stands>10,"stands for "+stands);
  assert.equal(wrongInPush(tugAt({stage:"coupling",t:COUPLE,way:0}),0),"");
});
test("tractor and bar stay clear of the aircraft, its engines, the other stands and the vehicles",()=>{
  let nearest=99,atRoad=99,after=99;const hit=new Set();
  for(const now of WAY.filter((_,i)=>i%5===0)){
    const tug=tugAt(now),shapes=outfit(tug),pose=aircraftOf(now.way),ours=aircraftAt(pose),where=now.stage+" "+now.t+" "+now.way;
    assert.ok(apart(shapes[0],ours)>=.5,"aircraft "+where);
    if(now.stage==="taxi")for(const shape of shapes)after=Math.min(after,apart(shape,ours));
    for(const engine of enginesOf(pose))assert.ok(shapes.every(shape=>apart(shape,engine)>5));
    const other=Math.min(...OTHERS.flatMap(o=>shapes.map(shape=>apart(shape,o))));
    if(BEFORE.includes(now.stage)||now.stage==="coupling"||tug.v>NOSE_ROAD[0]-10)atRoad=Math.min(atRoad,other);else nearest=Math.min(nearest,other);
    for(const [id,box] of VEHICLE_BOXES)for(const shape of shapes){const d=apart(shape,box);assert.ok(d>.8,id+" "+d+" "+where);}
    for(const [x,z] of CONES)if(shapes.some(shape=>toShape([onStand(x,z).u,onStand(x,z).v],shape)<.3))hit.add(x+","+z);
  }
  // Beside the nose road it cannot be farther from the aircraft on stand 73: it turns there onto our centre line and off it.
  assert.ok(nearest>=20&&atRoad>=17.5,"other aircraft "+[nearest,atRoad]);assert.ok(after>=5,"the wing that passes "+after);
  assert.deepEqual([...hit],["-4.6,0","36.4,0"],"cones that have to go: one before it comes, one before the push-back");
});
test("it takes the bar behind it, is in its waiting place in time, and goes back over the nose road",()=>{
  const waiting=tugAt({stage:"uncoupling",t:UNCOUPLE,way:pushEnd}),drives=tugDrives(tugWays(OUR_STAND));
  for(const list of Object.values(drives))if(Array.isArray(list))list.forEach((drive,i)=>assert.ok(!i||drive.at-list[i-1].until>=.8,"a moment to change direction: "+i));
  assert.ok(drives.uncoupling.at(-1).until<=UNCOUPLING.clear&&UNCOUPLING.wave[1]-UNCOUPLING.wave[0]>=7&&UNCOUPLING.wave[1]<=UNCOUPLE,"the aircraft waits no longer for it");
  let reverse=0,before=null,onRoad=0,free=0,notice=0;const [north,south]=NOSE_ROAD;
  for(const now of WAY){
    const tug=tugAt(now),shapes=outfit(tug),points=shapes.flat(),far=Math.max(...points.map(p=>p[1])),near=Math.min(...points.map(p=>p[1])),after=["uncoupling","askTaxi","taxi"].includes(now.stage);
    const where=now.stage+" "+now.t+" "+now.way;
    if(before&&after)reverse+=Math.max(0,before.rolled-tug.rolled);
    // Whoever works before our aircraft or drives home and is on the road has asked for it.
    if(!BEFORE.includes(now.stage)&&(shapes.some(shape=>shape.some(p=>p[1]>north&&p[1]<south))||far>south&&near<north))assert.equal(tug.needsRoad,true,"on the road "+where);
    if(now.stage==="taxi"&&far<north&&tug.needsRoad)notice+=now.dt;
    if(now.stage==="taxi"&&far>north&&near<south){
      onRoad+=now.dt;
      assert.ok(between(pointOf(aircraftOf(now.way),-20),[tug.u,tug.v])>40,"the aircraft has left");
    }
    if(after&&now.stage!=="taxi"){assert.equal(tug.needsRoad,false);assert.ok(far<north-50,"far from the road "+where);}
    if(!free&&now.stage==="uncoupling"&&Math.min(...shapes[0].map(p=>p[1]))>aircraftOf(pushEnd).v+SPAN/2+5)free=now.t;
    assert.equal(tug.beacon,!BEFORE.includes(now.stage)&&now.way<pushEnd+RECORDED_PLAN.beaconUntil,where);
    before=tug;
  }
  assert.ok(reverse<20,"backwards "+reverse);assert.ok(onRoad>5&&onRoad<25,"on the road "+onRoad);assert.ok(notice>=6,"notice for the traffic "+notice);
  assert.ok(free<=UNCOUPLING.clear,"clear of the wing at "+free);
  const parked=tugAt({stage:"holding",t:0,way:route.hold}),edge=Math.min(...outfit(parked).flat().map(p=>p[1]));
  assert.ok(edge>south+1&&edge<south+4,"stands beside the road "+edge);assert.deepEqual([parked.beacon,parked.needsRoad],[false,false]);
  assert.deepEqual(parked,tugAt({stage:"over",t:0,way:route.end}));
  // It comes from there too: before the push-back it stands ready on the same side.
  const ready=tugAt({stage:"parked",t:0,way:0});assert.ok(Math.min(...tractorShape(ready).map(p=>p[1]))>south+.8&&between([ready.u,ready.v],[parked.u,parked.v])<6);
  assert.ok(apart(tractorShape(waiting),aircraftAt(aircraftOf(pushEnd)))>5);
  // The bar folds less than the 90 degrees that its makers allow.
  assert.ok(WAY.filter(({stage})=>stage==="taxi").every(now=>Math.abs(wrap(tugAt(now).bar.heading-tugAt(now).heading))<61*DEGREE));
});
test("the people go back to the nose road and wait there, clear of the parked neighbours, the vehicles and the cones",()=>{
  const start={stage:"askTaxi",t:ASK,way:pushEnd};
  for(const who of TUG_CREW){
    let nearest=99;
    for(const now of WAY.filter(({stage},i)=>stage==="taxi"&&i%3===0)){
      const p=personAt(who,now),at=[p.u,p.v],where=who+" at "+now.way;nearest=Math.min(nearest,...OTHERS.map(o=>toShape(at,o)));
      for(const [id,box] of VEHICLE_BOXES)assert.ok(toShape(at,box)>2,id+" "+where);
      for(const [x,z] of CONES)assert.ok(between(at,[onStand(x,z).u,onStand(x,z).v])>1,"cone "+where);
    }
    const first=personAt(who,start),last=personAt(who,{stage:"taxi",t:0,way:pushEnd+1050}),there=personAt(who,{stage:"holding",t:0,way:route.hold});
    assert.ok(nearest>=8,who+" "+nearest+" m from another aircraft");assert.equal(last.walking,false,who+" is there before the aircraft holds");
    assert.deepEqual(last,there);assert.deepEqual(there,personAt(who,{stage:"over",t:0,way:route.end}));
    assert.ok(there.v<NOSE_ROAD[0]-1&&there.v>NOSE_ROAD[0]-3&&between([there.u,there.v],[first.u,first.v])>70,who+" waits beside the road at "+there.v);
  }
  const at=(who,stage)=>{const {u,v}=personAt(who,{stage,t:0,way:stage==="parked"?0:route.hold});return [u,v];};
  assert.ok(between(at("rightWatcher","parked"),at("rightWatcher","holding"))<1e-6,"the right watcher came from there");
  // The left one is the marshaller: he begins beside his place in the rebuilt ground-crew-logic.mjs, on the same side of the road.
  const {u,v}=onStand(-17.2,3.2),begins=at("leftWatcher","parked");
  assert.ok(v>NOSE_ROAD[1]&&begins[1]>NOSE_ROAD[1]+2&&between(begins,[u,v])<3,"left watcher "+begins);
});
test("the jet of the aircraft that leaves does not reach the tractor or the people",()=>{
  for(const now of WAY.filter(({stage},i)=>stage==="taxi"&&i%5===0)){
    const pose=aircraftOf(now.way),beside=([u,v])=>{const a=u-pose.u,b=v-pose.v,c=Math.cos(pose.heading),s=Math.sin(pose.heading);return [15.34-a*c-b*s,a*s-b*c];};
    const points=[...outfit(tugAt(now)).flat(),...TUG_CREW.map(who=>{const p=personAt(who,now);return [p.u,p.v];})];
    for(const point of points)for(const engine of [0,1])assert.equal(inDangerArea(engine,...beside(point),1),false,"at "+now.way);
  }
});
test("people walk, turn in place, and nobody comes near a moving tractor or an engine",()=>{
  const danger=(pose,{u,v})=>{const a=u-pose.u,b=v-pose.v,c=Math.cos(pose.heading),s=Math.sin(pose.heading);return [0,1].some(i=>inDangerArea(i,15.34-a*c-b*s,a*s-b*c));};
  for(const who of TUG_CREW){
    let before=null,tugBefore=null,fastest=0,toTug=99,toBar=99,pushTug=99;
    for(const now of WAY){
      const p=personAt(who,now),tug=tugAt(now),pose=aircraftOf(now.way),at=[p.u,p.v],where=who+" "+now.stage+" "+now.t+" "+now.way;
      const d=toShape(at,tractorShape(tug)),bar=toLine(at,...barLine(tug));
      if(before){
        const metres=between(at,[before.u,before.v]);
        if(now.dt){fastest=Math.max(fastest,metres/now.dt);assert.ok(Math.abs(wrap(p.heading-before.heading))/now.dt<360*DEGREE,"turns "+where);}
        else assert.ok(metres<.001&&Math.abs(wrap(p.heading-before.heading))<.001,"jump into "+where);
        if(between([tug.u,tug.v],[tugBefore.u,tugBefore.v])>1e-6){
          if(now.stage==="pushback"){pushTug=Math.min(pushTug,d);toBar=Math.min(toBar,bar);}
          else toTug=Math.min(toTug,d);
          // Never in the strip between the nose wheel and the tractor.
          if(between(noseWheelOf(pose),[tug.u,tug.v])<12)assert.ok(toLine(at,noseWheelOf(pose),[tug.u,tug.v])>.9,"between nose wheel and tractor "+where);
        }
      }
      if(!BEFORE.includes(now.stage)&&now.stage!=="coupling")assert.equal(danger(pose,p),false,"engine "+where);
      if(now.stage==="coupling"||now.stage==="uncoupling")for(const [id,box] of VEHICLE_BOXES)assert.ok(toShape(at,box)>.5,id+" "+where);
      assert.ok(d>.4,"touches the tractor "+where);before=p;tugBefore=tug;
    }
    assert.ok(fastest>.8&&fastest<=1.6,who+" walks "+fastest);assert.ok(toTug>=2,who+" "+toTug+" m from a moving tractor");
    assert.ok(pushTug>=4&&toBar>=3.5,who+" while pushing: "+[pushTug,toBar]);
    const end=personAt(who,{stage:"askTaxi",t:ASK,way:pushEnd}),pose=aircraftOf(pushEnd);
    assert.ok(Math.abs((end.v-pose.v)*Math.cos(pose.heading)-(end.u-pose.u)*Math.sin(pose.heading))>=CLEAR_OF_TAXI);
  }
  for(const [who,side] of [["leftWatcher",-1],["rightWatcher",1]]){
    const p=personAt(who,{stage:"pushback",t:0,way:70});assert.ok(between([p.u,p.v],pointOf(aircraftOf(70),-3.6,side*(SPAN/2+1)))<.01);
  }
});
test("nothing and nobody jumps in a real departure, stage after stage, and nobody begins before the coupling",()=>{
  const flight=readyToLeave(),{s}=flight,first=TUG_CREW.map(who=>personAt(who,{stage:"parked",t:0,way:0})),seen=new Set();let before=null;
  startDeparture(s);
  until(flight,atStage("holding"),1200,()=>{
    const {stage,seconds:t}=s.departure,now={stage,t,way:s.motion.way},tug=tugAt(now),people=TUG_CREW.map(who=>personAt(who,now));seen.add(stage);
    const places=[[tug.u,tug.v],[tug.bar.u,tug.bar.v],...people.map(p=>[p.u,p.v])],where=stage+" "+t;
    // The seconds of a stage grow every quarter of a second: nobody walks and nothing drives farther than this in it.
    if(before)places.forEach((place,i)=>assert.ok(between(place,before[i])<(i<2?2.8:1.6)*.25+.01,["tractor","bar",...TUG_CREW][i]+" jumps "+where));
    if(BEFORE.includes(stage))people.forEach((p,i)=>assert.deepEqual(p,first[i],"begins too early "+where));
    before=places;
  });
  for(const id of ["clearing","askPushback","coupling","pushback","uncoupling","askTaxi","taxi"])assert.ok(seen.has(id),id);
});
test("while the aircraft is stopped on its way, nobody walks on the spot",()=>{
  const flight=readyToLeave(),{s}=flight,walking=()=>TUG_CREW.map(who=>placeTugCrew(who,s.departure.stage,s.departure.seconds,s.motion.way,s.motion.groundSpeed,newPersonPlace()).walking);
  startDeparture(s);until(flight,atStage("pushback"),400);wait(flight,60);assert.deepEqual(walking(),[true,true,true]);
  haltTaxi(s);wait(flight,20);assert.equal(s.motion.groundSpeed,0);assert.deepEqual(walking(),[false,false,false]);
  resumeTaxi(s);wait(flight,5);assert.deepEqual(walking(),[true,true,true]);
  // The same on their way home.
  until(flight,()=>s.motion.way>pushEnd+250,1200);assert.deepEqual(walking(),[true,true,true]);
  haltTaxi(s);wait(flight,40);assert.equal(s.motion.groundSpeed,0);assert.deepEqual(walking(),[false,false,false]);
  resumeTaxi(s);wait(flight,20);assert.deepEqual(walking(),[true,true,true]);
});
/** First second from which the tractor stands still with its pin in the bar, and first second in which it moves again. */
function holdsBar(stage,way,from,to){
  const holds=t=>{const tug=tugAt({stage,t,way}),next=tugAt({stage,t:t+.05,way});return between([tug.u,tug.v],[next.u,next.v])<1e-9&&Math.min(between(pinOfTractor(tug),pinOfBar(tug)),between(pinOfTractor(tug,-1),pinOfBar(tug)))<.001;};
  let since=from;while(since<to&&!holds(since))since+=.05;
  let until=since;while(until<to&&holds(until))until+=.05;
  return [since,until];
}
test("the work has its order: bar on the aircraft, then on the tractor; off the tractor, then off the aircraft",()=>{
  const {pushOn,pinIn,wheelsUp}=COUPLING,{wheelsDown,pinOut,pullOff,hooked}=UNCOUPLING,arrived=holdsBar("coupling",0,0,COUPLE)[0];
  assert.ok(pushOn[1]<arrived&&arrived<=pinIn&&pinIn<=wheelsUp[0]&&wheelsUp[1]<=COUPLE,"coupling "+[pushOn,arrived,pinIn,wheelsUp]);
  const leaves=holdsBar("uncoupling",pushEnd,0,UNCOUPLE)[1],[back,tows]=holdsBar("uncoupling",pushEnd,leaves+1,UNCOUPLE);
  assert.ok(wheelsDown[1]<=pinOut&&pinOut<=leaves,"off the tractor "+[wheelsDown,pinOut,leaves]);
  assert.ok(leaves<pullOff[0]&&pullOff[1]<back&&back<=hooked&&hooked<=tows,"off the aircraft, then behind the tractor "+[leaves,pullOff,back,hooked,tows]);
  const at=(stage,t)=>{const now={stage,t,way:stage==="coupling"?0:pushEnd};return {tug:tugAt(now),man:personAt("headset",now)};};
  // While the bar is pulled off, the tractor is out of its way.
  for(let t=pullOff[0];t<=pullOff[1];t+=.1){const {tug}=at("uncoupling",t);assert.ok(toShape(pinOfBar(tug),tractorShape(tug))>2,"room for the bar at "+t);}
  // The headset person stands at the pin when it goes in or out, and goes with the bar when it is moved by hand.
  for(const [stage,t] of [["coupling",pinIn],["uncoupling",pinOut],["uncoupling",hooked]]){
    const {tug,man}=at(stage,t);assert.ok(!man.walking&&between([man.u,man.v],pinOfBar(tug))<1.5,"nobody at the pin, "+stage+" "+t);
  }
  for(const [stage,[from,to]] of [["coupling",pushOn],["uncoupling",pullOff]])for(let t=from;t<=to;t+=.25){
    const {tug,man}=at(stage,t);assert.ok(toLine([man.u,man.v],...barLine(tug))<1.2,"the bar moves without him, "+stage+" "+t);
    if(t>from&&t<to)assert.equal(man.walking,true);
  }
  assert.ok(BAR_ROOM>1&&between([at("uncoupling",pullOff[1]).tug.bar.u,at("uncoupling",pullOff[1]).tug.bar.v],noseWheelOf(aircraftOf(pushEnd)))>1,"really off");
});
test("the ground on which the tractor and its people work belongs to our aircraft until it taxies",()=>{
  const out=newReservation();
  for(const now of WAY.filter(({stage},i)=>stage!=="parked"&&stage!=="taxi"&&i%5===0)){
    ownReservation({departure:{stage:now.stage},motion:{...aircraftOf(now.way),way:now.way}},out);
    const tug=tugAt(now),inside=([u,v])=>assert.ok(isReserved(out,u,v),"not ours: "+[now.stage,now.t,now.way,u,v]);
    // Where it stands ready it is beyond the nose road; from there on it has asked for that road.
    for(const point of outfit(tug).flat())if(point[1]<NOSE_ROAD[0])inside(point);else assert.ok(tug.needsRoad||BEFORE.includes(now.stage)&&point[1]>NOSE_ROAD[1]+1);
    for(const who of TUG_CREW){const p=personAt(who,now);inside([p.u,p.v]);}
  }
  const waiting={departure:{stage:"afterStart"},motion:{...aircraftOf(pushEnd),way:pushEnd}},far=aircraftOf(pushEnd+100);
  for(const who of TUG_CREW){const p=personAt(who,{stage:"afterStart",t:0,way:pushEnd});assert.ok(isReserved(ownReservation(waiting,out),p.u,p.v));}
  assert.equal(isReserved(out,far.u,far.v),false,"not more than needed");
});
test("a saved flight and any speed of time show the same picture",()=>{
  const picture=s=>{const {stage,seconds:t}=s.departure,now={stage,t,way:s.motion.way};return [tugAt(now),...TUG_CREW.map(who=>{const {u,v,heading}=personAt(who,now);return {u,v,heading};})];};
  const slow=readyToLeave(),fast=readyToLeave();startDeparture(slow.s);startDeparture(fast.s);
  const later={clearing:16,askPushback:8,coupling:48,uncoupling:48,pushback:48,askTaxi:5,taxi:48};
  for(const id of ["clearing","askPushback","coupling","pushback","uncoupling","afterStart","askTaxi","taxi","holding"]){
    until(slow,atStage(id),1200);until(fast,atStage(id),1200);
    if(later[id])wait(slow,later[id]);
    for(let left=later[id]??0;left>0;left-=16)skip(fast.clock,Math.min(16,left),stepsOf(fast));
    assert.deepEqual(picture(slow.s),picture(fast.s),id);
    const raw=JSON.parse(JSON.stringify(slow.s)),{motion,departure,groundSpoilers,...rest}=structuredClone(raw),again=moving(rest);
    restoreDeparture(again.s,raw,[]);assert.equal(again.s.departure.stage,id);
    assert.deepEqual(picture(again.s),picture(slow.s),"taken up again: "+id);
  }
});
test("one place can be used for every picture: nothing is left over in it, and no list or object is made",()=>{
  const used=newTugPlace(),man=newPersonPlace();
  for(const now of WAY.filter((_,i)=>i%11===0).reverse()){
    const {stage,t,way}=now;assert.deepEqual(placeTug(stage,t,way,used),tugAt(now));
    for(const who of TUG_CREW)assert.deepEqual(placeTugCrew(who,stage,t,way,1,man),personAt(who,now));
  }
  const tug=newTugPlace(),{bar}=tug,person=newPersonPlace(),some=WAY.filter((_,i)=>i%7===0);
  const all=()=>{for(const {stage,t,way} of some){placeTug(stage,t,way,tug);for(const who of TUG_CREW)placeTugCrew(who,stage,t,way,1,person);}};
  for(let i=0;i<60;i++)all();
  // The least of several rounds: the runner itself may need memory at any time.
  const rounds=Array.from({length:20},()=>{const before=process.memoryUsage().heapUsed;for(let i=0;i<4;i++)all();return process.memoryUsage().heapUsed-before;});
  const each=Math.min(...rounds.filter(x=>x>=0))/(4*some.length*4);
  assert.equal(tug.bar,bar);assert.ok(each<300,"bytes for each call: "+each); // some numbers on their way from function to function, about 110 bytes
});
