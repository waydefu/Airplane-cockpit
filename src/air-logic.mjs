// SPDX-License-Identifier: GPL-2.0-only
// Pressure, density and airspeed near the ground: the standard atmosphere, moved to the pressure and temperature of the day.
// Pure functions. SI units.
export const KNOT = 1852 / 3600, FOOT = .3048, GRAVITY = 9.80665;
const GAS = 287.053, LAPSE = .0065, STANDARD_PRESSURE = 101325, STANDARD_DENSITY = 1.225;
const EXPONENT = GRAVITY / GAS / LAPSE, GAMMA = 1.4;

/** The wind of the scene, the same in every weather, degrees magnetic: for the clouds, the instruments and the reports. 示意 */
export const WIND = Object.freeze({from: 90, kt: 4});
/** The rest of the air of the scene, 示意. The wind counts as a pure headwind on runway 10; the 7 degrees between them are left out. */
export const REPORTED = Object.freeze({qnh: 1015, celsius: 18, headwind: WIND.kt * KNOT});

/** Air `height` metres above the runway, which lies practically at sea level. */
export function airAt({qnh, celsius}, height) {
  const ground = 273.15 + celsius, kelvin = ground - LAPSE * height;
  const pressure = qnh * 100 * (kelvin / ground) ** EXPONENT;
  return {pressureRatio: pressure / STANDARD_PRESSURE, density: pressure / GAS / kelvin, sound: Math.sqrt(GAMMA * GAS * kelvin)};
}
/** What an airspeed indicator shows, from the true airspeed, and back. Below 250 kt the compression of the air is left out. */
export const indicated = (trueSpeed, air) => trueSpeed * Math.sqrt(air.density / STANDARD_DENSITY);
export const trueAirspeed = (speed, air) => speed * Math.sqrt(STANDARD_DENSITY / air.density);
/** Speed at which a wing of `area` m² carries `mass` kg with the lift coefficient `cl`, as indicated. */
export const speedForLift = (mass, area, cl) => Math.sqrt(2 * mass * GRAVITY / (STANDARD_DENSITY * area * cl));
