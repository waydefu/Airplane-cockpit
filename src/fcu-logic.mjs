// SPDX-License-Identifier: GPL-2.0-only
// Flight control unit: selected speed, heading and altitude, and the flight director switches.
// These are targets chosen by the user, never the aircraft's own speed, heading or altitude.
import {hasAc} from "./electrical-logic.mjs";

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const SPEED = {min: 100, max: 399}, ALTITUDE = {min: 100, max: 49000}; // knots, feet: the limits of the FCU windows

/** How many steps of the knob are left [down, up]. The heading goes round for ever. */
export function fcuRoom(s, key) {
  if (key === "speed") return [s.speed - SPEED.min, SPEED.max - s.speed];
  if (key === "altitude") return [Math.ceil((s.altitude - ALTITUDE.min) / 1000), Math.ceil((ALTITUDE.max - s.altitude) / 1000)];
  return [Infinity, Infinity];
}
/** The selected value with as many digits as the FCU shows. */
export const fcuText = (s, key) => String(s[key]).padStart(key === "altitude" ? 5 : 3, "0");

export function adjustFcu(s, key, delta) {
  if (!Number.isSafeInteger(delta)) return "無效 FCU 增量";
  if (!hasAc(s)) return "無 AC 電源：無法調整 FCU";
  if (key === "speed") s.speed = clamp(s.speed + delta, SPEED.min, SPEED.max);
  else if (key === "heading") s.heading = ((s.heading + delta % 360) % 360 + 360) % 360;
  else if (key === "altitude") {
    // 千呎級調整落在整千，從 100 往上先到 1000。
    const base = Math.abs(delta) < 1000 ? s.altitude : (delta > 0 ? Math.floor(s.altitude / 1000) : Math.ceil(s.altitude / 1000)) * 1000;
    s.altitude = clamp(base + delta, ALTITUDE.min, ALTITUDE.max);
  } else return "不支援的 FCU 參數";
  return key.toUpperCase() + " → " + (key === "heading" ? fcuText(s, key) : s[key]);
}

export function toggleFlightDirector(s, index) {
  if (!hasAc(s)) return "FD 需先供電";
  s.fd[index] = !s.fd[index];
  return "FD " + (index + 1) + " → " + (s.fd[index] ? "ON" : "OFF") + "（未接入飛行物理）";
}

/** After any control or supply change: the flight directors drop out without AC. */
export function settleFcu(s) {
  if (!hasAc(s)) s.fd.fill(false);
}
