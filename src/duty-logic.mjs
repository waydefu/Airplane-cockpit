// SPDX-License-Identifier: GPL-2.0-only
// What somebody does one thing after the other: a duty. It is written as a list of steps, read from the top like an instruction, and
// becomes a row of pieces in seconds; placeOnDuty() says where he is and what his body does at one moment. Pure rules, no three.js.
//
//   ["ride", until]                 sits in his vehicle until that second of the phase
//   ["off", [x, z, heading]]        gets off, and stands there
//   ["go", [x, z], ..., heading]    walks through these places and then looks that way
//   ["do", pose, seconds]           stands and does that; [pose, pose, seconds of each] goes to and fro between two
//   ["till", second, pose]          the same until that second
//   ["mark", name]                  this moment is needed elsewhere: duty.marks[name]
//   ["hands", pose]                 from here on the arms are those of this pose while he walks; null: his own
//                                   marks.off and marks.on: when he begins to get off, and when he sits again
//   ["hide", hidden]                nobody sees him from here on, or everybody does again
//   ["on", hidden]                  gets on his vehicle and stays there
//   ["at", [x, z, heading], y]      is seen again there, that far above the apron; only while he is hidden
//   ["climb", metres, ahead]        goes up (or down, less than 0) that far, and ahead (or back) meanwhile, facing the steps
import {makePath, travelled} from "./ground-path-logic.mjs";
import {P, between, climbPose, easeInto, hold, walkPose} from "./person-pose-logic.mjs";

const RAD = Math.PI / 180, PACE = 1.25;      // m/s
const SETTLES = .5, TURNS = 1.1;              // s: to change from one pose to the next, and to turn round
const MOUNTS = 1.8;                          // s: on or off a vehicle
const TAKES_UP = .4;                         // s: until the arms hold what they carry
const RUNG = .28, CLIMBS = .42;              // metres and seconds of one step of a ladder
export const wrap = degrees => ((degrees % 360) + 540) % 360 - 180;

/** The way through places [x, z]: at each it looks to the middle between where it came from and where it goes on to. */
function wayThrough(places) {
  const heading = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD;
  return makePath(places.map((place, i) => {
    const into = i ? heading(places[i - 1], place) : heading(place, places[1]), out = i < places.length - 1 ? heading(place, places[i + 1]) : into;
    return [place[0], place[1], into + wrap(out - into) / 2];
  }));
}

/** steps: see above; start: [x, z, heading, metres above the apron] of whoever stands there at first, or null when he rides. */
export function duty(start, ...steps) {
  const pieces = [], marks = {};
  let at = start, t = 0, pose = P.stand, arms = -1, hidden = false, y = start?.[3] || 0;
  const add = (seconds, piece) => {
    pieces.push({from: t, to: t + seconds, arms, armed: pieces.at(-1)?.arms === arms, hidden, y, before: pose, ...piece});
    t += seconds;
  };
  for (const [what, ...rest] of steps) {
    if (what === "ride") add(rest[0] - t, {kind: "ride"});
    else if (what === "off") {
      at = rest[0];
      marks.off = t;
      add(MOUNTS, {kind: "off", place: at});
      pose = P.stand;
    } else if (what === "on") {
      add(MOUNTS, {kind: "on", place: at});
      marks.on = t;
      hidden = !!rest[0];
      add(Infinity, {kind: "ride"});
    } else if (what === "at") {
      if (!hidden) throw new Error("somebody would leap");
      [at, y = 0] = rest;
    } else if (what === "go") {
      const heading = rest.at(-1), path = wayThrough([at, ...rest.slice(0, -1)]);
      add(path.total / PACE + .7, {kind: "go", path, looked: at[2], looks: heading, first: path.at(0, [])[2], last: path.at(path.total, [])[2]});
      const [x, z] = rest.at(-2);
      at = [x, z, heading];
      pose = P.stand;
    } else if (what === "do" || what === "till") {
      const [named, seconds] = what === "do" ? rest : [rest[1] ?? "stand", rest[0] - t], [a, b = a, each = 1] = [named].flat();
      if (seconds < 0) throw new Error("a duty is late by " + -seconds + " s before " + named);
      add(seconds, {kind: "do", place: at, a: P[a], b: P[b], each});
      pose = P[a];
    } else if (what === "climb") {
      const [rises, ahead = 0] = rest, h = at[2] * RAD;
      add(Math.abs(rises) / RUNG * CLIMBS, {kind: "climb", place: at, rises, ahead});
      at = [at[0] + Math.cos(h) * ahead, at[1] + Math.sin(h) * ahead, at[2]];
      y += rises;
      pose = P.stand;
    } else if (what === "mark") marks[rest[0]] = t;
    else if (what === "hands") arms = rest[0] ? P[rest[0]] : -1;
    else if (what === "hide") hidden = rest[0];
    else throw new Error("unknown step " + what);
  }
  pieces.forEach((piece, i) => {piece.keeps = !pieces[i + 1] || pieces[i + 1].arms === piece.arms;});
  return Object.freeze({pieces, marks: Object.freeze(marks), start: start || pieces.find(piece => piece.place)?.place, end: at, busy: pieces.findLast(piece => piece.to < Infinity)?.to ?? 0});
}

const spot = [0, 0, 0];
function stand(out, [x, z, heading], y) {
  out.x = x;
  out.z = z;
  out.y = y;
  out.heading = heading;
}
/**
 * Writes into out = {x, y, z, heading, visible, a, b, mix, arms, armed: how far they are taken up, 0-1} what he does at that second of the phase; after the last piece he goes on with it.
 * seat(out): writes the place in his vehicle, as it stands now, and sits down.
 */
export function placeOnDuty({pieces}, seconds, height, seat, out) {
  let i = 0;
  while (i < pieces.length - 1 && seconds >= pieces[i].to) i++;
  const piece = pieces[i], t = Math.max(0, seconds - piece.from), length = piece.to - piece.from;
  out.visible = !piece.hidden;
  out.arms = piece.arms;
  out.armed = piece.arms < 0 ? 0 : Math.min(piece.armed ? 1 : t / TAKES_UP, piece.keeps ? 1 : Math.max(0, piece.to - seconds) / TAKES_UP, 1);
  if (piece.kind === "ride") seat(out);
  else if (piece.kind === "on" || piece.kind === "off") {
    seat(out);
    const share = travelled(Math.min(1, t / length)), down = piece.kind === "off" ? share : 1 - share, {x, z, y, heading} = out;
    stand(out, piece.place, 0);
    out.x = x + (out.x - x) * down;
    out.z = z + (out.z - z) * down;
    out.y = y * (1 - down);
    out.heading = heading + wrap(out.heading - heading) * down;
    between(out, P.sit, P.stand, down);
  } else if (piece.kind === "go") {
    const {path, looked, looks, first, last} = piece, done = path.total * travelled(t / length), left = path.total - done;
    path.at(done, spot);
    stand(out, spot, piece.y);
    const turned = travelled(Math.min(1, t / TURNS)), turns = travelled(Math.min(1, Math.max(0, seconds - piece.to + TURNS) / TURNS));
    // By way of the ends of the path: straight from one to the other he would now and then change his mind about the side he turns to.
    const into = wrap(first - looked), along = wrap(spot[2] - first), whole = into + wrap(last - first) + wrap(looks - last);
    out.heading = looked + (into + along) * turned;
    out.heading += (whole - (into + along) * turned) * turns;
    walkPose(out, done, height);
    easeInto(out, P.stand, Math.min(done, left) / .3);
  } else if (piece.kind === "climb") {
    const share = travelled(t / length), up = piece.rises * share, h = piece.place[2] * RAD;
    stand(out, piece.place, piece.y + up);
    out.x += Math.cos(h) * piece.ahead * share;
    out.z += Math.sin(h) * piece.ahead * share;
    climbPose(out, up / RUNG);
    easeInto(out, P.stand, Math.min(Math.abs(up), Math.abs(piece.rises - up)) / .15);
  } else {
    stand(out, piece.place, piece.y);
    const {a, b, each, before} = piece;
    if (t < SETTLES && before !== a) between(out, before, a, travelled(t / SETTLES));
    else if (a === b) hold(out, a);
    else {
      // To and fro; it ends with the first one, in which the next step begins.
      const part = t % (each * 2) / each, share = part < 1 ? part : 2 - part;
      between(out, a, b, travelled(Math.min(share, Math.max(0, piece.to - seconds) / each)));
    }
  }
  return out;
}
