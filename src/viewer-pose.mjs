// SPDX-License-Identifier: GPL-2.0-only
// Where the aircraft is in the scene, for the pictures. The cameras of viewer-camera.mjs stay in the frame of the aircraft,
// and so do the cockpit, fingers and markers. Only the scenery is drawn with a camera of its own, the "world camera": the
// far camera, carried along by the aircraft. What can be seen through the windows is answered here as well.
//
// Without a runner nothing moves: the world camera is the far camera itself, and nothing is computed.
import * as THREE from "three";
import {writeAirframe} from "./airframe-logic.mjs";
import {inMotion} from "./displays-logic.mjs";
import {exteriorLighting} from "./exterior-lights-logic.mjs";
import {createOutlook} from "./outlook-logic.mjs";
import {poseBetween, poseMatrix, poseOf, poseQuaternion} from "./pose-logic.mjs";
import {createSunTurn} from "./sun-turn-logic.mjs";

const FIELDS = ["u", "v", "height", "heading", "pitch", "roll"];

/** far: the camera of the outside world in the frame of the aircraft. runner: see runner.mjs, or null. */
export function createViewerPose({far, canvas, getState, runner = null}) {
  const outlook = createOutlook(), toPicture = new THREE.Matrix4();
  const world = runner ? new THREE.PerspectiveCamera() : far;
  const now = {}, shown = {}, after = {}, turn = new THREE.Quaternion(), four = [0, 0, 0, 1];
  // For what belongs to the aircraft but is drawn with the scenery: rain on the glass, and the ground in its own lights.
  // nose: where it is on the ground and where it points, [x, z, x, z]; beams: how bright its nose, landing and turn-off lights are.
  const lamps = {}, ship = runner && {nose: new THREE.Vector4(), beams: new THREE.Vector3(), toScene: new THREE.Matrix4(), toShip: new THREE.Matrix4(), turn: new THREE.Matrix3(), view: far.matrixWorldInverse, eye: far.position};
  const sun = createSunTurn(), sunlight = {sunDirection: [0, 1, 0]};
  let jumps = -1, at = 0, last = 0, state = null, rate = 0;

  /** The turn since the last picture, rad: around all three axes, the most it can be. */
  const turned = () => Math.abs(now.heading - shown.heading) + Math.abs(now.pitch - shown.pitch) + Math.abs(now.roll - shown.roll);
  function place() {
    poseMatrix(now, ship.toScene.elements);
    ship.toShip.copy(ship.toScene).invert();
    ship.turn.setFromMatrix4(ship.toScene);
    turn.fromArray(poseQuaternion(now, four));
    const m = ship.toScene.elements, level = Math.hypot(m[0], m[2]);
    ship.nose.set(m[12], m[14], -m[0] / level, -m[2] / level);
  }
  if (ship) {poseOf(getState().motion, now); place();}
  return {
    /** The camera that draws the scenery. */
    camera: world, outlook, ship,
    /** The displays change with every picture then. */
    get moving() {return !!runner && inMotion(getState());},
    /**
     * First thing in every picture: lets time pass, and finds out where the aircraft is now. stamp: ms of the animation
     * frame. True if it is not where the last picture had it.
     */
    step(stamp) {
      if (!runner) return false;
      if (state !== getState()) {
        if (state) runner.jumped(); // another flight: nothing is mixed with the old one
        state = getState();
      }
      runner.frame(stamp);
      const jumped = runner.jumps !== jumps, seconds = jumped ? Infinity : runner.seconds - at;
      jumps = runner.jumps; at = runner.seconds;
      if (seconds > 0) writeAirframe(state.airframe, state, seconds);
      poseBetween(runner.before, poseOf(state.motion, after), runner.share, now);
      const real = Math.max(.001, (stamp - last) / 1000), moved = !FIELDS.every(key => now[key] === shown[key]);
      last = stamp;
      rate = moved && !jumped ? turned() / real : 0;
      if (jumped) sun.reset();
      exteriorLighting(state, lamps);
      ship.beams.set([0, .5, 1][lamps.nose], (lamps.landingLeft + lamps.landingRight) / 2, lamps.turnoff ? .4 : 0);
      if (moved) {place(); Object.assign(shown, now);}
      return moved;
    },
    /** Before anything asks what can be seen, and before the picture. inside: from the flight deck, through its windows. */
    look(inside) {
      const slope = Math.tan(far.fov * Math.PI / 360), across = slope * far.aspect;
      far.updateMatrixWorld();
      if (ship) {
        world.position.copy(far.position).applyMatrix4(ship.toScene);
        world.quaternion.multiplyQuaternions(turn, far.quaternion);
        world.fov = far.fov;
        world.projectionMatrix.copy(far.projectionMatrix);
        world.projectionMatrixInverse.copy(far.projectionMatrixInverse);
        world.updateMatrixWorld();
      }
      toPicture.multiplyMatrices(far.projectionMatrix, far.matrixWorldInverse);
      return outlook.look(toPicture.elements, far.position, canvas.height / 2 / slope * (1 + across * across), inside, ship && ship.toShip.elements); // most at the edge
    },
    /** For every picture: whether the sun on the flight deck looks different because of the turn. */
    sunMoves(seconds, moved) {return !!ship && (sun.step(seconds, rate) || moved && rate > 0);},
    /** How long the map of the sun has to rest, see sun-turn-logic.mjs. */
    sunGap: uploaded => sun.gap(uploaded),
    /** The light of the scenery as it falls into the aircraft; one reused object. */
    lightInside(light) {
      if (!ship || !light?.sunDirection) return light;
      const [x, y, z] = light.sunDirection, m = ship.toShip.elements, to = sunlight.sunDirection;
      Object.assign(sunlight, light, {sunDirection: to, sunIntensity: light.sunIntensity * sun.share});
      for (let i = 0; i < 3; i++) to[i] = m[i] * x + m[i + 4] * y + m[i + 8] * z;
      return sunlight;
    }
  };
}
