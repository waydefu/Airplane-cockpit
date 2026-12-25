// SPDX-License-Identifier: GPL-2.0-only
// How loud it really is at each place, dB(A), and how loud the program is to be there. Most rows are calculated or estimated, none was
// measured in an A320neo: REFERENCES, section 5, says which. The volume controls are those of a new visitor, the weather is clear, 17:30.
export const PLACES=Object.freeze(["inside","outFrontLeft","outFront","outEngine","outWing","outTail","outTerminal"]);
export const REAL=Object.freeze({
  cold:[45,65,66,66,60,57,64],     // outside: the ground power unit
  power:[62,65,66,66,60,57,64],    // external power, the fans of the avionics
  apu:[62.5,76,75,80,86,86,78],
  packs:[71,76,75,80,86,86,78],    // the APU gives air
  engines:[72.5,90,89,99,91,87,90], // both at idle, the packs on
  roll:[80,106,104,112,110,108,106], // take-off thrust, just before the wheels leave the ground; the camera goes with the aircraft
  climb:[78.5,106,104,112,110,108,106]
});
/** The states with take-off thrust. */
export const THRUST=Object.freeze(["roll","climb"]);
/**
 * LUFS for a real level; the steps are our own choice (示意). A phone cannot play 54 dB of difference: 10 dB of reality are 4 here, and next
 * to nothing above 87 dB(A), where the engines idle. Take-off thrust has a scale of its own, so that it is at least 5 LU louder than idle at
 * every place: with one scale for all it was 2, and nobody noticed. It cannot go higher: a voice has to be understood beside the engine, and
 * the limiter has to stay out of it. In each state the order of the places stays about that of reality.
 */
export function target(real,thrust=false,inside=false){
  if(thrust)return inside?-14+.4*(real-80):-10.6+.15*(real-104);
  return real<=87?-22+.4*(real-72.5):-16.2+.06*(real-87);
}
export const LOUDER=5; // LU, the least that take-off thrust adds
