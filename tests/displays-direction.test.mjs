// SPDX-License-Identifier: GPL-2.0-only
// Which way the displays move: a horizon, needle, scale or arrow that is drawn the wrong way round looks perfectly fine.
// Read from what was drawn, on the grid of 512 x 512. Screen y grows downwards.
import test from "node:test";
import assert from "node:assert/strict";
import {COLORS as C,createPen} from "../src/displays-pen-logic.mjs";
import {displayModel,paintDisplay} from "../src/displays-logic.mjs";
import {FLIGHT_CONTROL_PAGE} from "../src/displays-sd-aircraft-logic.mjs";
import {readFields} from "../src/displays-pen-logic.mjs";
import {ISIS} from "../src/screen-isis-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {unitsAt} from "./aircraft-kit.mjs";
import {drawingCanvas} from "./canvas-kit.mjs";

const DEG=Math.PI/180,ALIGNED=()=>({...initialState(),batteries:[true,true],externalPower:true,ir:[1,1,1],inertial:unitsAt([1,1,1])});
/** An aircraft with this motion, as flight-data-logic.mjs reads it. */
const moving=(motion,rest={})=>{const s=Object.assign(ALIGNED(),rest);Object.assign(s.motion,motion);return s;};
const draw=(kind,s)=>{const c=drawingCanvas();paintDisplay(c,displayModel(kind,s));return c.drawn;};
const isis=s=>{
  const c=drawingCanvas(),model={...readFields(ISIS.fields,s),ready:true};ISIS.paint(createPen(c),model);return c.drawn;
};
const mean=(points,axis)=>points.reduce((sum,p)=>sum+p[axis],0)/points.length;
/** The edge between sky and earth: its height in the middle, and how much higher (up is positive) its right end is. */
function horizon(drawn){
  const [left,right]=drawn.find(d=>d.fill===C.ground).points,sky=drawn.find(d=>d.fill===C.sky).points;
  assert.ok(mean(sky,1)<mean(drawn.find(d=>d.fill===C.ground).points,1)||Math.abs(right[1]-left[1])>1,"the sky is above the earth");
  return {y:(left[1]+right[1])/2,right:left[1]-right[1],level:left[1]};
}
test("the horizon of PFD and standby instrument sinks when the nose rises, and leans against the roll",()=>{
  for(const [name,picture,k] of [["PFD",s=>draw("PFD",s),4.6],["ISIS",isis,4.2]]){
    const level=horizon(picture(moving({})));
    assert.ok(Math.abs(level.right)<1e-9,name);
    const up=horizon(picture(moving({pitch:10*DEG}))),down=horizon(picture(moving({pitch:-10*DEG})));
    assert.ok(Math.abs(up.y-level.y-10*k)<1e-6&&Math.abs(level.y-down.y-10*k)<1e-6,name+": "+[up.y,level.y,down.y]);
    // Right wing down: seen from the cockpit the right end of the horizon is higher.
    assert.ok(horizon(picture(moving({roll:20*DEG}))).right>50,name);assert.ok(horizon(picture(moving({roll:-20*DEG}))).right<-50,name);
  }
});
test("the needle of the vertical speed points up in a climb, and farther up the faster it is",()=>{
  // The only green stroke of this width on the PFD.
  const tip=feet=>draw("PFD",moving({verticalSpeed:feet*.3048/60,height:300})).find(d=>d.color===C.green&&d.width===3.5).points[0][1];
  const [down,level,up,fast]=[-1000,0,1000,2000].map(tip);assert.ok(fast<up&&up<level&&level<down,[down,level,up,fast].join());
});
test("on the scales more is above, and the target is on its own side",()=>{
  const height=300,feet=Math.round((13+height/.3048)/10)*10,bug=(rest,width)=>{
    const {drawn}={drawn:draw("PFD",moving({height,airspeed:80,groundSpeed:80,phase:"standing"},rest))};
    return drawn.filter(d=>d.color===C.cyan&&d.points.length===width).map(d=>mean(d.points,1));
  };
  // The altitude target is the only cyan shape of seven corners, the speed target one of three with the heading bug.
  const [high]=bug({altitude:feet+400},7),[low]=bug({altitude:feet-400},7);assert.ok(high<252-60&&low>252+60,high+" "+low);
  const speeds=target=>bug({speed:target,altitude:49000,heading:0},3).filter(y=>y<400)[0];
  const ias=displayModel("PFD",moving({height,airspeed:80,groundSpeed:80,phase:"standing"})).airspeed;
  assert.ok(speeds(Math.round(ias)+20)<252-40&&speeds(Math.round(ias)-20)>252+40);
});
test("the heading bug lies to the right when the target is to the right",()=>{
  const at=turn=>{
    const s=ALIGNED(),{heading}=displayModel("PFD",s);s.heading=Math.round(heading+turn);
    const [pfd]=draw("PFD",s).filter(d=>d.color===C.cyan&&d.points.length===3&&mean(d.points,1)>400),[nd]=draw("ND",s).filter(d=>d.color===C.cyan&&d.points.length===3);
    return [mean(pfd.points,0)-228,mean(nd.points,0)-256];
  };
  assert.ok(at(15).every(x=>x>30)&&at(-15).every(x=>x<-30));
});
test("the wind arrow of the ND points where the wind goes",()=>{
  // The wind is 4 knots from the direction of runway 10; the aircraft flies in each of the four directions of the runway frame.
  const tip=heading=>{
    const s=moving({height:300,airspeed:80,groundSpeed:80,heading,phase:"standing"}),m=displayModel("ND",s);assert.ok(m.wind);
    const head=draw("ND",s).filter(d=>d.color===C.green&&d.width===2.4&&d.points.length===3)[0];
    return [m.wind.from-m.heading,head.points[1][0]-104,head.points[1][1]-56];
  };
  for(const heading of [0,.5*Math.PI,Math.PI,1.5*Math.PI,.3]){
    const [from,x,y]=tip(heading);
    assert.ok(Math.abs(x+13*Math.sin(from*DEG))<1e-6&&Math.abs(y-13*Math.cos(from*DEG))<1e-6,"wind from "+from+" degrees relative: "+[x,y]);
  }
  const [from,x,y]=tip(2*Math.PI);assert.ok(Math.abs(from%360)<90===y>0,"a headwind comes down the screen");assert.ok(Number.isFinite(x));
});
test("F/CTL: a raised elevator is above its middle, a rudder to the right turns right",()=>{
  const picture=(elevator,rudder)=>{
    const s=ALIGNED();Object.assign(s.hydraulics.psi,{green:3000,yellow:3000,blue:3000});s.elevatorDroop=s.aileronDroop=0;
    s.airframe.elevator=[elevator,elevator];s.airframe.rudder=rudder;const c=drawingCanvas();
    FLIGHT_CONTROL_PAGE.paint(createPen(c),readFields(FLIGHT_CONTROL_PAGE.fields,s));return c.drawn.filter(d=>d.color===C.green);
  };
  const elevators=drawn=>drawn.filter(d=>d.points.length===3&&mean(d.points,1)>270).map(d=>mean(d.points,1)-330);
  assert.deepEqual(elevators(picture(0,0)),[0,0]);assert.ok(elevators(picture(15,0)).every(y=>y<-15));assert.ok(elevators(picture(-10,0)).every(y=>y>15));
  const rudder=degrees=>mean(picture(0,degrees).find(d=>d.points.length===4&&d.points[0][1]>=300).points.slice(2),0)-256;
  assert.ok(Math.abs(rudder(0))<1e-9&&rudder(10)>8&&rudder(-10)<-8,[rudder(0),rudder(10),rudder(-10)].join());
});
