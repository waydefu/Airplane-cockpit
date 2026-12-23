// SPDX-License-Identifier: GPL-2.0-only
// Electrical supply: batteries, ground power, APU generator, engine generators and the bus tie.
// Pure rules, no three.js and no DOM. A rule changes the state it is given and returns the sentence shown to the user.

// The engine generators come on line at this N2 (percent). 示意: no published value was found.
const GENERATOR_ON_N2 = 60;

/** Engine generator `i` delivers power: button in AUTO and the engine fast enough. */
export const generatorOnline = (s, i) => s.generators[i] && s.engines[i].n2 >= GENERATOR_ON_N2;
const apuGeneratorOnline = s => s.apuAvailable && s.apuGenerator;

/**
 * What feeds AC bus 1 (side 0) or 2 (side 1): "GEN1", "GEN2", "EXT", "APU" or "".
 * Order: own engine, ground power, APU, the other engine. All but the own engine come through the bus tie.
 */
export function busSource(s, side) {
  if (generatorOnline(s, side)) return side ? "GEN2" : "GEN1";
  if (!s.busTie) return "";
  if (s.externalPower) return "EXT";
  if (apuGeneratorOnline(s)) return "APU";
  return generatorOnline(s, 1 - side) ? (side ? "GEN1" : "GEN2") : "";
}
export const busSources = s => ({ac1: busSource(s, 0), ac2: busSource(s, 1)});

/** The aircraft feeds itself, so the ground may take its cable away. */
export const ownPower = s => generatorOnline(s, 0) || generatorOnline(s, 1) || s.busTie && apuGeneratorOnline(s);

export function hasAc(s) {
  return busSource(s, 0) !== "" || busSource(s, 1) !== "";
}

// Simplified: one battery or any AC source feeds every DC bus.
export function hasDc(s) {
  return s.batteries.some(Boolean) || hasAc(s);
}

/**
 * Volts at the terminals of battery `i`, whatever its button says. 示意: 28 while a transformer charges it, less when it
 * has to feed the aircraft on its own. The normal range of the real windows is 25 to 31 V, see REFERENCES.
 */
export const batteryVolts = (s, i) => !s.batteries[i] ? 25.9 : hasAc(s) ? 28 : 25.4;

export function toggleBattery(s, index) {
  s.batteries[index] = !s.batteries[index];
  return "BAT " + (index + 1) + " → " + (s.batteries[index] ? "AUTO" : "OFF");
}

export function toggleExternalPower(s) {
  if (!s.externalConnected) return "外部電源未連接";
  s.externalPower = !s.externalPower;
  return "EXT PWR → " + (s.externalPower ? "ON" : "OFF");
}

export function toggleApuGenerator(s) {
  s.apuGenerator = !s.apuGenerator;
  return "APU GEN → " + (s.apuGenerator ? "ON" : "OFF");
}

export function toggleGenerator(s, index) {
  s.generators[index] = !s.generators[index];
  const waiting = s.generators[index] && !generatorOnline(s, index);
  return "GEN " + (index + 1) + " → " + (s.generators[index] ? "ON" : "OFF") + (waiting ? "（引擎沒有運轉，尚未供電）" : "");
}

export function toggleBusTie(s) {
  s.busTie = !s.busTie;
  return "BUS TIE → " + (s.busTie ? "AUTO" : "OFF（外部電源與 APU 無法送電到匯流排）");
}

/** After any change: the button cannot stay ON once the ground crew has taken the cable away. */
export function settleElectrical(s) {
  if (s.externalConnected || !s.externalPower) return "";
  s.externalPower = false;
  return "外部電源線已拔除，EXT PWR 自動跳開";
}
