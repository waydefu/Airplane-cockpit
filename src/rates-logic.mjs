// SPDX-License-Identifier: GPL-2.0-only
// How values change over time, shared by all systems and animations. Pure functions, no allocation.

/** Moves at a constant rate: at most `step` towards `target`, never past it. */
export function moveTowards(value, target, step) {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

/** Exponential approach with time constant `tau` seconds, independent of the step size. Ends exactly within `snap`. */
export function approach(current, target, dt, tau, snap) {
  const next = target + (current - target) * Math.exp(-dt / tau);
  return Math.abs(next - target) <= snap ? target : next;
}

/** Straight lines between the points of `table`, [[x, y], …] with rising x; constant outside it. */
export function interpolate(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i];
    if (x > x1) continue;
    const [x0, y0] = table[i - 1];
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return table[table.length - 1][1];
}
