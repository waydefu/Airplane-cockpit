// SPDX-License-Identifier: GPL-2.0-only
// System display pages DOOR, WHEEL and F/CTL.
import {DOOR_IDS} from "./doors-logic.mjs";
import {SPOILERS, spoilerPowered} from "./flight-controls-logic.mjs";
import {usablePressure} from "./hydraulic-logic.mjs";
import {COLORS as C, LINES} from "./displays-pen-logic.mjs";

const CENTRE = 256;
// Where each door is drawn on the fuselage, and what the label says when it is not closed.
const DOOR_MARKS = Object.freeze({
  L1: {x: 214, y: 112, label: "CABIN"}, R1: {x: 298, y: 112, label: "CABIN"},
  L4: {x: 214, y: 372, label: "CABIN"}, R4: {x: 298, y: 372, label: "CABIN"},
  cargoFwd: {x: 298, y: 170, label: "CARGO"}, cargoAft: {x: 298, y: 288, label: "CARGO"}, cargoBulk: {x: 298, y: 330, label: "BULK"}
});

function paintDoor(p, m) {
  const {line, text, box, zh, c} = p;
  c.strokeStyle = C.scale;
  c.lineWidth = LINES.symbol;
  c.beginPath();
  c.moveTo(204, 404);
  c.lineTo(204, 118);
  c.quadraticCurveTo(208, 62, CENTRE, 52);
  c.quadraticCurveTo(304, 62, 308, 118);
  c.lineTo(308, 404);
  c.stroke();
  let open = 0;
  for (const id of DOOR_IDS) {
    const {x, y, label} = DOOR_MARKS[id], closed = m[id] === 0, side = x < CENTRE ? -1 : 1, color = closed ? C.green : C.amber;
    box(x - 8, y - 12, 16, 24, color, 2.6, closed ? null : C.amber);
    if (closed) continue;
    open++;
    c.setLineDash([7, 6]);
    line(C.amber, 2.2, x + side * 14, y, x + side * 54, y);
    c.setLineDash([]);
    text(label, x + side * 60, y, 14, C.amber, side < 0 ? 1 : 0);
  }
  // Exits over the wing cannot be opened here.
  for (const x of [214, 298]) for (const y of [222, 244]) box(x - 6, y - 8, 12, 16, C.green, 2);
  text("OXY", 420, 60, 13, C.white, .5);
  text("XX", 414, 84, 14, C.amber, 1);
  text("PSI", 422, 84, 11, C.cyan);
  zh(open ? "有 " + open + " 個門未關" : "所有艙門已關閉", 100, 250, 16, open ? C.amber : C.green, "center");
  zh("逃生滑梯未模擬", 100, 276, 13, C.dim, "center");
}
/** Closed, moving or open, the same for the gear: the pages need no more. */
const doorState = value => value === 0 ? 0 : value === 1 ? 1 : .5;
export const DOOR_PAGE = Object.freeze({fields: DOOR_IDS.map(id => [id, s => doorState(s.doors[id])]), paint: paintDoor});

/** Five spoilers on each wing: an arrow when raised, a dash when flat; amber without pressure in its own system. */
function spoilerRow(p, m, y) {
  const {line, poly} = p;
  for (const side of [-1, 1]) for (let i = 0; i < SPOILERS.length; i++) {
    const color = m["spoilerPowered" + i] ? C.green : C.amber, x = CENTRE + side * (58 + i * 38), rise = y - i * 3;
    line(color, 3, x - 9, rise, x + 9, rise);
    if (m["spoilerUp" + i]) {
      line(color, 3, x, rise - 3, x, rise - 14);
      poly([x, rise - 26, x - 7, rise - 14, x + 7, rise - 14], null, color, 2.4);
    }
  }
}
const SPOILER_FIELDS = SPOILERS.flatMap((_, i) => [
  ["spoilerUp" + i, s => s.spoilers[i] > 1], ["spoilerPowered" + i, s => spoilerPowered(s, i)]
]);

function paintWheel(p, m) {
  const {line, text, poly, box, zh} = p;
  spoilerRow(p, m, 84);
  text("SPD BRK", CENTRE, 106, 11, C.white, .5);
  const gear = (x, y) => {
    const doors = m.gear === .5 ? C.amber : C.green;
    line(doors, 2.6, x - 30, y, x - 8, y); // closed, or open while the gear moves
    line(doors, 2.6, x + 8, y, x + 30, y);
    if (m.gear) poly([x - 13, y + 14, x + 13, y + 14, x, y + 36], m.gear === 1 ? C.green : C.red); // green: down and locked, red: moving
  };
  gear(CENTRE, 128);
  gear(130, 200);
  gear(382, 200);
  // Four main wheels; brake temperature and pressure are not simulated.
  for (const [x, first] of [[130, 1], [382, 3]]) for (const [i, dx] of [[0, -34], [1, 34]]) {
    line(C.scale, LINES.scale, x + dx - 18, 268, x + dx + 18, 268);
    text("XX", x + dx, 288, 14, C.amber, .5);
    text(first + i, x + dx, 312, 13, C.white, .5);
    line(C.scale, LINES.scale, x + dx - 18, 328, x + dx + 18, 328);
  }
  text("°C", CENTRE, 288, 12, C.cyan, .5);
  text("REL", CENTRE, 312, 12, C.white, .5);
  if (m.parkingBrake) {
    box(CENTRE - 62, 348, 124, 26, C.green, 2.2);
    text("PARK BRK", CENTRE, 361, 14, C.green, .5);
  } else zh(m.chocks ? "停留煞車已放開（有輪擋）" : "停留煞車已放開", CENTRE, 361, 15, m.chocks ? C.amber : C.green, "center");
  zh("煞車溫度 XX 未模擬", CENTRE, 408, 13, C.dim, "center");
}
export const WHEEL_PAGE = Object.freeze({fields: [...SPOILER_FIELDS, ["parkingBrake", s => !!s.parkingBrake], ["chocks", s => !!s.departure.chocks],
  ["gear", s => doorState(s.motion.gear)]], paint: paintWheel});

const FULL_UP = 30, FULL_DOWN = 17; // degrees of the elevator, the ends of its scale
function paintFlightControls(p, m) {
  const {line, text, poly, box, zh} = p;
  const flag = (x, y, colours) => [...colours].forEach((letter, i) => {
    box(x + i * 19 - 8, y - 9, 16, 18, null, 0, C.plate);
    text(letter, x + i * 19, y, 12, m[letter] ? C.green : C.amber, .5);
  });
  spoilerRow(p, m, 98);
  flag(CENTRE - 19, 118, "GBY");
  text("SPD BRK", CENTRE, 138, 10.5, C.white, .5);
  // A scale with a marker: 0 is level, 1 fully drooped.
  const surface = (x, y, side, name, droop, powered, colours) => {
    const color = powered ? C.green : C.amber, at = y + Math.max(-1, Math.min(1, droop)) * 44;
    line(C.scale, LINES.scale, x, y - 44, x, y + 44);
    for (const dy of [-44, 0, 44]) line(C.scale, LINES.scale, x, y + dy, x + side * 8, y + dy);
    poly([x + side * 4, at, x + side * 18, at - 8, x + side * 18, at + 8], null, color, 2.6);
    text(name, x - side * 40, y - 40, 11, C.white, .5);
    flag(x - side * 40 - 9, y - 18, colours);
  };
  const raised = m.elevatorUp / (m.elevatorUp > 0 ? FULL_UP : FULL_DOWN);
  surface(66, 200, -1, "L AIL", m.aileron, m.G || m.B, "BG");
  surface(446, 200, 1, "R AIL", m.aileron, m.G || m.B, "GB");
  surface(146, 330, -1, "L ELEV", m.elevator - raised, m.G || m.B || m.Y, "BG");
  surface(366, 330, 1, "R ELEV", m.elevator - raised, m.G || m.B || m.Y, "YB");
  text("RUD", CENTRE, 262, 12, C.white, .5);
  flag(CENTRE - 19, 282, "GBY");
  line(C.scale, LINES.scale, CENTRE - 46, 370, CENTRE + 46, 370);
  const rudder = m.G || m.B || m.Y ? C.green : C.amber;
  const {c} = p;
  c.save(); c.translate(CENTRE, 306); c.rotate(-m.rudder * Math.PI / 180);
  poly([-8, 0, 8, 0, 5, 56, -5, 56], null, rudder, 2.6);
  c.restore();
  zh("操縱桿未實作：舵面隨液壓，起飛時由示範程式帶動", CENTRE, 412, 13, C.dim, "center");
}
export const FLIGHT_CONTROL_PAGE = Object.freeze({
  fields: [
    ...SPOILER_FIELDS, ["G", s => usablePressure(s, "green")], ["B", s => usablePressure(s, "blue")], ["Y", s => usablePressure(s, "yellow")],
    ["aileron", s => Math.round(s.aileronDroop * 20) / 20], ["elevator", s => Math.round(s.elevatorDroop * 20) / 20],
    ["elevatorUp", s => Math.round(s.airframe.elevator[0])], ["rudder", s => Math.round(s.airframe.rudder)]
  ],
  paint: paintFlightControls
});
