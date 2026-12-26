// SPDX-License-Identifier: GPL-2.0-only
// What an aircraft under way adds to the sound of the parked one: the jets above idle, the tyres, the air along the skin.
// Pure functions of what the aircraft really does, {level: 0-1, rate}. Parked with its engines at idle all of them are silent.
// The levels are fitted to tests/real-levels.mjs; how they grow is from published laws, see REFERENCES, section 5.
import {BUZZ_HZ,LEAP,WHINE_HZ} from "./audio-beds.mjs";
import {IDLE_N1} from "./engine-logic.mjs";
import {TAKEOFF_N1} from "./engine-power-logic.mjs";
import {interpolate} from "./rates-logic.mjs";

const SILENT=Object.freeze({level:0,rate:1});
const LIFT_OFF=75;            // m/s: about the speed at which the levels below reach 1
const LEAST=.02;              // of a level: nobody hears less beside the engines at idle
const grown=(level,rate)=>level>LEAST?{level:Math.min(1.2,level),rate}:SILENT;

const SWELL=6;                // dB that both engines get louder from idle to the full take-off thrust, the same for every percent of N1 (示意)
const grownBy=n1=>10**(SWELL/10*Math.max(0,n1-IDLE_N1)/(TAKEOFF_N1-IDLE_N1))-1; // power that is added to that of idle
// What of it is the deep hum of the body: nearly all below 35 % N1, then the roar of the jet takes over (示意).
const HUM=[[30,.95],[45,.8],[60,.6],[TAKEOFF_N1,.5]];
const part=(n1,share)=>grown(Math.sqrt(grownBy(n1)*share(n1)/grownBy(TAKEOFF_N1)/share(TAKEOFF_N1)),1);
/** One burning engine, by its real N1. The two together swell evenly in dB, so nothing jumps; what they are made of changes on the way. */
export const thrustRoar=n1=>({...part(n1,v=>1-interpolate(HUM,v)),rate:.7+.3*Math.min(1.1,n1/TAKEOFF_N1)}); // brighter with the speed of the jet
export const thrustHum=n1=>({...part(n1,v=>interpolate(HUM,v)),rate:.6+.4*Math.min(1.1,n1/TAKEOFF_N1)}); // the push of the thrust, felt in the structure

/**
 * The blades of the fan, by its real N1, from the first turns of a start on: 1 at idle, and louder and higher from there (示意). In a start the
 * fan turns slowly for long, so it is heard early.
 */
export const bladeNoise=n1=>n1>1?{level:Math.min(1,n1/IDLE_N1)**.6*Math.max(1,n1/IDLE_N1)**.15,rate:Math.max(.05,n1/IDLE_N1)}:SILENT;
const WHINE=[[25,0],[40,.3],[55,.62],[70,.9],[TAKEOFF_N1,1]];
/** The whistle of the fan under power, by its real N1: it climbs with the thrust, and that climb is what one knows of a jet that spools up. */
export const fanWhine=n1=>n1>25?{level:interpolate(WHINE,n1),rate:n1/100*LEAP.n1Hz*LEAP.blades/WHINE_HZ}:SILENT;
const PIPE=[[IDLE_N1,1],[35,1.25],[50,1.55],[65,1.85],[TAKEOFF_N1,2.15]];
/** The air out of the tail pipe: 1 at idle, thicker and faster with N1 (示意). lit: 0-1, how far the engine has come since light-off. */
export const tailPipe=(n1,lit=1)=>({level:Math.min(1,.35+.65*lit)*interpolate(PIPE,n1)*Math.min(1,lit*6),rate:.8+.2*lit+.45*Math.max(0,n1-IDLE_N1)/(TAKEOFF_N1-IDLE_N1)});

const SOUND=340,AXIAL=2.5;    // m/s; m/s of air through the fan per percent of N1, 示意: it makes about Mach .55 at the inlet at take-off
/** Mach number of the air as the tips of the fan blades meet it: how fast they turn, and how fast the air comes in. */
export const fanTipMach=n1=>Math.hypot(Math.PI*LEAP.fanMetres*LEAP.n1Hz*n1/100,AXIAL*n1)/SOUND;
const FIRST_SHOCK=.92,ALL_SHOCKS=1.1;
/**
 * The buzz-saw: shocks at the blade tips, once they are about as fast as sound. No two blades are alike, so all multiples of the turning
 * of the fan are heard, not only that of the blades. rate: turns of the fan against those of the sample.
 */
export const buzzSaw=n1=>{
  const share=Math.min(1,Math.max(0,(fanTipMach(n1)-FIRST_SHOCK)/(ALL_SHOCKS-FIRST_SHOCK)));
  return share?{level:Math.sin(share*Math.PI/2),rate:n1/100*LEAP.n1Hz/BUZZ_HZ}:SILENT;
};
/** Rolling noise: 34 dB for ten times the speed on dry pavement. Nothing once the wheels have left the ground. */
export const tyreNoise=({motion:m})=>m&&!(m.height>0)?grown((Math.abs(m.groundSpeed)/LIFT_OFF)**1.7,.6+.5*Math.min(1.2,Math.abs(m.groundSpeed)/LIFT_OFF)):SILENT;
/** Air along the skin: with the fifth power of the speed. */
export const windNoise=({motion:m})=>m?grown((Math.max(0,m.airspeed)/LIFT_OFF)**2.5,.8+.25*Math.min(1.5,Math.max(0,m.airspeed)/LIFT_OFF)):SILENT;
