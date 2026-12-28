// SPDX-License-Identifier: GPL-2.0-only
// Draws the buses of the passengers: one draw call for all that is solid, one for the panes, however many there are. The model is bus.glb
// (scripts/build-bus.mjs) with the picture sheet of ground.glb; where a bus is and what it does comes from bus-logic.mjs.
import * as THREE from "three";
import {APRON_Y} from "./ground-layout.mjs";
import {BUS, DOOR_SECONDS, LAMP_COUNT, busLamps} from "./bus-logic.mjs";
import {createOutsideMaterial} from "./outside-material.mjs";
import {darkness} from "./lamp-stars-logic.mjs";

const RAD = Math.PI / 180;
const HIDES = .5;                              // share of what is behind a pane that its tint takes away
const f = v => v.toFixed(4);
/** Another line in a shader of outside-material.mjs. */
function change(material, shader, line, other) {
  if (!material[shader].includes(line)) throw new Error("outside-material.mjs has no longer: " + line);
  material[shader] = material[shader].replace(line, other);
}

/** solid, panes: geometries of bus.glb, userData of the first as the script has stored it; map: the picture sheet; places: {x, z, heading} of each bus. */
export function createBuses({solid, panes, map, uniforms, places = [BUS]}) {
  const {scale, shape: {doors, half, width}, axles} = solid.userData, count = places.length;
  const instanced = () => new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const place = instanced(), state = instanced(); // x, y, z, heading; metres rolled, steering angle, doors on the left and on the right, 0 to 1
  const number = new THREE.InstancedBufferAttribute(Float32Array.from({length: count}, (_, i) => i), 1);
  const vertex = {
    uniforms: {},
    // Parts by number: 0 the body, 1 and 2 the axles, then the leaves: left before right, door by door, the rear one first. See leafAt() in bus-logic.mjs.
    pars: `attribute vec4 part,place,state;attribute float bus;const float DOORS[${doors.length}]=float[](${doors.map(f)});
      void turn(inout vec2 v,float a){float c=cos(a),s=sin(a);v=vec2(c*v.x-s*v.y,s*v.x+c*v.y);}`,
    begin: `{int k=int(part.x+.5);transformed*=${f(scale)};
      if(k==1||k==2){
        float a=-state.x/(k==1?${f(axles[0][1])}:${f(axles[1][1])});turn(transformed.xy,a);turn(objectNormal.xy,a);
        if(k==1){float pin=sign(transformed.z)*${f(width / 2 - .25)};transformed.z-=pin;turn(transformed.xz,state.y);turn(objectNormal.xz,state.y);transformed.z+=pin;}
        transformed+=k==1?vec3(${axles[0].map(f)}):vec3(${axles[1].map(f)});
      }else if(k>2){
        int leaf=k-3;float side=leaf<${doors.length * 2}?-1.:1.,open=side<0.?state.z:state.w;leaf=leaf%${doors.length * 2};
        float way=leaf%2==0?1.:-1.,edge=DOORS[leaf/2]-way*${f(half)},a=open*1.5707963;
        vec2 at=vec2(way*(transformed.x-edge),side*transformed.z-${f(width / 2)}),n=vec2(way*objectNormal.x,side*objectNormal.z);
        turn(at,a);turn(n,a);at.y-=${f(half)}*sin(a);
        transformed.x=edge+way*at.x;transformed.z=side*(at.y+${f(width / 2)});objectNormal.x=way*n.x;objectNormal.z=side*n.y;
      }
      turn(transformed.xz,place.w);turn(objectNormal.xz,place.w);transformed+=place.xyz;}`
  };
  const lamps = Array.from({length: LAMP_COUNT * count}, () => new THREE.Vector3()), values = new Float32Array(LAMP_COUNT * 3);
  const object = new THREE.Group();
  const around = new THREE.Sphere(); // all of them: what is out of the picture costs nothing
  object.name = "ground:buses";
  object.matrixAutoUpdate = false;
  function build(source, name, material) {
    const geometry = new THREE.InstancedBufferGeometry(), from = source.attributes;
    for (const [to, stored] of Object.entries({position: "position", normal: "normal", uv: "uv", color: "color", surface: "_surface", part: "_joint"})) geometry.setAttribute(to, from[stored]);
    geometry.setAttribute("place", place); geometry.setAttribute("state", state); geometry.setAttribute("bus", number);
    geometry.setIndex(source.index);
    geometry.instanceCount = count;
    geometry.boundingSphere = around;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    object.add(mesh);
    return mesh;
  }
  const body = createOutsideMaterial({map, surface: true, vertexColors: true, lamps, vertex}, uniforms);
  // Each bus has lamps of its own. The sun does not shine through the roof on what is inside: the shadow map does not reach as far as the bus stands.
  change(body, "vertexShader", "vLamp=int(surface.z*255.+.5);", `vLamp=int(surface.z*255.+.5);if(vLamp>0)vLamp+=int(bus+.5)*${LAMP_COUNT};`);
  change(body, "fragmentShader", "float shade=lightReaches()", `int kind=(vLamp-1)%${LAMP_COUNT};float shade=kind==4||kind==5?0.:lightReaches()`);
  const glass = createOutsideMaterial({surface: true, vertexColors: true, glass: HIDES, vertex}, uniforms);
  // Glass this dark is all reflection: neither shadows nor the lamps of the aircraft are worked out for its own colour.
  change(glass, "fragmentShader", "float shade=lightReaches()", "float shade=1.");
  change(glass, "fragmentShader", "vec3 c=base.rgb*(1.-metal)*lit,around_;", "vec3 c=base.rgb*skyColor*.4,around_;");
  const meshes = [build(solid, "ground:bus", body), build(panes, "ground:bus-panes", glass)];
  const buses = places.map(({x, z, heading}) => ({x, z, heading, raise: 0, open: 0, rolled: 0, steer: 0}));
  const spot = new THREE.Vector3();
  let shown = false, dark = -1;
  return {
    object, places: buses,
    /** What a camera must stay out of. */
    boxes: buses.map(one => ({place: one, size: BUS.size, raisedBy: 0})),
    /** open: whether the doors are to be open. lasts: seconds that have gone by, 0: at once. True when a new picture is needed. */
    update(open, lasts) {
      let changed = !shown;
      buses.forEach((bus, i) => {
        const target = open ? 1 : 0, next = !shown || !lasts ? target : bus.open + Math.sign(target - bus.open) * Math.min(Math.abs(target - bus.open), lasts / DOOR_SECONDS);
        if (next === bus.open && shown) return;
        bus.open = next;
        changed = true;
        place.setXYZW(i, bus.x, APRON_Y, bus.z, bus.heading * RAD);
        state.setXYZW(i, bus.rolled, bus.steer, next * next * (3 - 2 * next), 0);
      });
      if (changed) {
        place.needsUpdate = state.needsUpdate = true;
        around.center.set(0, APRON_Y + BUS.size[2] / 2, 0);
        for (const {x, z} of buses) around.center.add(spot.set(x / count, 0, z / count));
        around.radius = BUS.size[0] / 2 + 1 + Math.max(...buses.map(({x, z}) => Math.hypot(x - around.center.x, z - around.center.z)));
      }
      const now = darkness(uniforms);
      if (now !== dark) {
        busLamps({dark: dark = now}, values);
        lamps.forEach((lamp, i) => lamp.fromArray(values, i % LAMP_COUNT * 3));
        changed = true;
      }
      shown = true;
      return changed;
    },
    dispose() {
      for (const {geometry, material} of meshes) {
        geometry.dispose();
        material.dispose();
      }
    }
  };
}
