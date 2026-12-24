// SPDX-License-Identifier: GPL-2.0-only
// What an aircraft under way adds to the sound of the parked one: the jets above idle, the tyres, the air along the skin.
// Pure functions of what the aircraft really does, {level: 0-1, rate}. Parked with its engines at idle all of them are silent.
// The levels are fitted to tests/real-levels.mjs; how they grow is from published laws, see REFERENCES, section 5.
import {IDLE_N1} from "./engine-logic.mjs";
import {thrustShare} from "./engine-power-logic.mjs";

const SILENT=Object.freeze({level:0,rate:1}),IDLE=thrustShare(IDLE_N1);
const LIFT_OFF=75;            // m/s: about the speed at which the levels below reach 1
const LEAST=.02;              // of a level: nobody hears less beside the engines at idle
const grown=(level,rate)=>level>LEAST?{level:Math.min(1.2,level),rate}:SILENT;

/** One burning engine: its power as sound follows the thrust above idle, and the roar gets brighter with the speed of the jet. */
export const thrustRoar=n1=>grown(Math.sqrt(Math.max(0,thrustShare(n1)-IDLE)/(1-IDLE)),.7+.3*Math.min(1.1,n1/84));
/** Rolling noise: 34 dB for ten times the speed on dry pavement. Nothing once the wheels have left the ground. */
export const tyreNoise=({motion:m})=>m&&!(m.height>0)?grown((Math.abs(m.groundSpeed)/LIFT_OFF)**1.7,.6+.5*Math.min(1.2,Math.abs(m.groundSpeed)/LIFT_OFF)):SILENT;
/** Air along the skin: with the fifth power of the speed. */
export const windNoise=({motion:m})=>m?grown((Math.max(0,m.airspeed)/LIFT_OFF)**2.5,.8+.25*Math.min(1.5,Math.max(0,m.airspeed)/LIFT_OFF)):SILENT;
