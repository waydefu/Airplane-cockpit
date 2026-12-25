// SPDX-License-Identifier: GPL-2.0-only
// The lamps of the aircraft as a lens sees them: where each one is, where it shines and how much it dazzles. Pure, no three.js.
//
// Places and directions come from Models/A320-common.xml and Models/Lights of the upstream model (GPL-2.0), those of the
// logo lights from the upper side of the tailplane. How strong they look is set by eye (示意).
import {ORIGIN} from "./aircraft-parts.mjs";
import {fit} from "./aircraft-fit.mjs";
import {BEAMS} from "./ship-light-logic.mjs";

export const RED=[1,.06,.03],GREEN=[.05,1,.35],WHITE=[1,.95,.88];
/** A place of the upstream model in the frame of the aircraft; it moves with the object that carries it. */
export const lampAt=(x,y,z,object="Fuselage")=>fit(object,[x+ORIGIN[0],z+ORIGIN[1],-y+ORIGIN[2]]);

/** Where landing, take-off and taxi lights shine: ahead and a little down, the same way as their light. */
const ahead=name=>{const a=BEAMS.find(b=>b.name===name).down*Math.PI/180;return [-Math.cos(a),-Math.sin(a),0];};
/**
 * at: metres in the frame of the aircraft. to: the direction it shines in, null all round. glow: how bright core and halo are, 1 is
 * dazzling; size: of both, 1 as on a landing light; rays: brightness of the fine rays and of the streak across, 0 none; lens: radius in metres;
 * rays 0 also keeps the core in the colour of the lamp instead of white, see lamp-stars.mjs: red and green must be told apart, near and far.
 * blinds: how much more of all that there is for whom it shines straight at, see starLook().
 */
const star=(lamp,at,colour,to,glow,size,rays,lens,blinds=0)=>Object.freeze({lamp,at:Object.freeze(at),colour,to:to&&Object.freeze(to),glow,size,rays,lens,blinds});
/** Two of a kind, left and right. */
const pair=(make,...more)=>[1,-1].map(side=>make(side,...more));

export const AIRCRAFT_STARS=Object.freeze([
  star("navRed",lampAt(1.50,-16.42,.33,"Wings"),RED,[-.7,0,.7],1,.8,0,.05),
  star("navGreen",lampAt(1.50,16.42,.33,"Wings"),GREEN,[-.7,0,-.7],.9,.8,0,.05),
  star("navWhite",lampAt(18.86,.05,.67),WHITE,[1,0,0],.5,.3,.04,.05),
  star("strobe",lampAt(2.25,-17.2,.72,"SharkletL"),WHITE,null,1,.75,.6,.05),star("strobe",lampAt(2.25,17.2,.72,"SharkletR"),WHITE,null,1,.75,.6,.05),
  star("strobe",lampAt(18.86,-.05,.67),WHITE,[1,0,0],1,.7,.55,.05),
  star("beaconTop",lampAt(-3.586,0,2.09),RED,null,.8,.5,.1,.1),star("beaconBottom",lampAt(-3.97,0,-2.66),RED,null,.8,.5,.1,.1),
  star("landingLeft",lampAt(-2.20,-2.22,-1.72,"LightWing"),WHITE,ahead("landing"),1,1,1,.13,1),star("landingRight",lampAt(-2.20,2.22,-1.72,"LightWing"),WHITE,ahead("landing"),1,1,1,.13,1),
  star("takeoff",lampAt(-13.62,-.185,-2.31,"NLGFitting"),WHITE,ahead("takeoff"),1,.95,.9,.09,1),star("taxi",lampAt(-13.57,.204,-2.29,"NLGFitting"),WHITE,ahead("taxi"),.9,.7,.5,.07,.3),
  star("turnoff",lampAt(-13.60,-.21,-2.84,"NLGFitting"),WHITE,[-.80,-.1,.6],.8,.55,.3,.07),star("turnoff",lampAt(-13.60,.21,-2.84,"NLGFitting"),WHITE,[-.80,-.1,-.6],.8,.55,.3,.07),
  star("wingScan",lampAt(-10.0,-2.02,-.2),WHITE,[.6,0,.8],.45,.3,0,.06),star("wingScan",lampAt(-10.0,2.02,-.2),WHITE,[.6,0,-.8],.45,.3,0,.06),
  ...pair(side=>star("logo",[32.4,1.40,4.3*side],WHITE,null,.45,.26,0,.06))
]);
/** Where a lamp is, the first of its name. */
export const placeOfLamp=name=>AIRCRAFT_STARS.find(s=>s.lamp===name).at;
