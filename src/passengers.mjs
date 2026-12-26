// SPDX-License-Identifier: GPL-2.0-only
// Draws the passengers with one draw call, whatever their number, and the bus with another one. One body, instanced: the poses come from the
// table of the ground crew, clothes, height and baggage from passenger-logic.mjs. The people do not go into the shadow map, which only
// follows in steps: below their feet lies the soft shade of ground-lines.mjs.
import * as THREE from "three";
import {createOutsideMaterial, createShadowMaterial} from "./outside-material.mjs";
import {APRON_Y} from "./ground-layout.mjs";
import {darkness} from "./lamp-stars-logic.mjs";
import {busBody, passengerBody} from "./passenger-body.mjs";
import {BUS, PALETTE, PASSENGERS_SHOWN, busOpen, placePassenger} from "./passenger-logic.mjs";
import {P as POSE} from "./person-pose-logic.mjs";

const RAD = Math.PI / 180, SEEN_RADIUS = 1.2;
const linear = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
const PARTS = Object.values(PALETTE), FIRST = PARTS.map((_, i) => PARTS.slice(0, i).reduce((sum, colours) => sum + colours.length, 0));
const SHOES = PARTS.flat().length; // one colour for all

function bus(uniforms) {
  const {position, normal, color, surface, index, doors} = busBody(BUS), geometry = new THREE.BufferGeometry();
  const put = (name, values, size) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  put("position", position, 3); put("normal", normal, 3); put("color", color.map(linear), 3); put("surface", surface, 4);
  put("uv", new Array(position.length / 3 * 2).fill(0), 2);
  geometry.setIndex(index);
  const inside = new THREE.Vector3(), mesh = new THREE.Mesh(geometry, createOutsideMaterial({surface: true, vertexColors: true, lamps: [inside]}, uniforms));
  mesh.name = "ground:bus";
  mesh.position.set(BUS.x, APRON_Y, BUS.z);
  mesh.rotation.y = -BUS.heading * RAD;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = true;
  mesh.userData.shadowMaterial = createShadowMaterial();
  mesh.userData.open = open => geometry.setDrawRange(0, open ? doors : index.length); // the shut leaves come last
  mesh.userData.open(false);
  // The glass itself is nearly black, so what shines through it is many times brighter.
  mesh.userData.light = dark => inside.set(80, 52, 27).multiplyScalar(dark);
  return mesh;
}

/** table: the texture with the poses, see ground-people.mjs. */
export function createPassengers({table, uniforms}) {
  const body = passengerBody(), geometry = new THREE.InstancedBufferGeometry(), count = PASSENGERS_SHOWN, points = body.position.length / 3;
  const put = (name, values, size) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  put("position", body.position, 3); put("normal", body.normal, 3); put("joint", body.joint, 3); put("tag", body.tag, 2);
  put("color", body.shade.flatMap(v => [v, v, v]), 3);
  put("uv", new Array(points * 2).fill(0), 2);
  put("surface", body.tag.flatMap((part, i) => i % 2 ? [] : [part === 0 ? .55 : .85, 0, 0, body.shade[i / 2]]), 4);
  geometry.setIndex(body.index);
  geometry.instanceCount = 0;
  const instanced = name => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const place = instanced("place"), pose = instanced("pose"), wear = instanced("wear"); // x y z heading; pose a, b, share, lift; colours of skin and hair, top, legs, 10 * bag + its colour
  const colours = [...PARTS.flat(), [.08, .07, .07]].map(c => new THREE.Vector3(...c.map(linear))), sizes = new Float32Array(count);
  const size = new THREE.InstancedBufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("tall", size);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(1.5, APRON_Y + 1.5, 15), 18);
  const vertex = {
    uniforms: {poses: {value: table}, wears: {value: colours}},
    pars: `attribute vec3 joint;attribute vec2 tag;attribute vec4 place,pose,wear;attribute float tall;uniform highp sampler2D poses;uniform vec3 wears[${colours.length}];
      mat3x4 boneAt(int bone){ivec2 p=ivec2(bone*3,int(pose.x+.5)),q=ivec2(p.x,int(pose.y+.5));mat3x4 m;
        // Whoever has a trolley case has the right hand on it, bones 6 to 8: it rolls behind, or is carried.
        if(bone>5&&bone<9&&floor(wear.w/10.)==1.)for(int r=0;r<3;r++)m[r]=mix(texelFetch(poses,ivec2(p.x+r,${POSE.pull}),0),texelFetch(poses,ivec2(p.x+r,${POSE.case}),0),pose.w);
        else for(int r=0;r<3;r++)m[r]=mix(texelFetch(poses,p+ivec2(r,0),0),texelFetch(poses,q+ivec2(r,0),0),pose.z);return m;}
      vec3 worn(){int part=int(tag.x+.5);float skin=floor(wear.x/10.);
        return wears[part==0?int(skin+.5):part==1?${FIRST[1]}+int(wear.x-skin*10.+.5):part==2?${FIRST[2]}+int(wear.y+.5):part==3?${FIRST[3]}+int(wear.z+.5):part==4?${FIRST[4]}+int(mod(wear.w,10.)+.5):${SHOES}];}`,
    begin: `{float bag=floor(wear.w/10.);int kind=int(tag.y+.5);
      if(kind==1){
        // Rolls behind on its wheels, tilted; on the stairs it hangs beside the leg.
        float a=mix(.62,0.,pose.w),c=cos(a),s=sin(a);
        transformed.xy=vec2(c*transformed.x+s*transformed.y,c*transformed.y-s*transformed.x);objectNormal.xy=vec2(c*objectNormal.x+s*objectNormal.y,c*objectNormal.y-s*objectNormal.x);
        if(pose.w>.5)transformed.y=min(transformed.y,.72);
        transformed+=mix(vec3(-.62,.03,.24),vec3(.02,.18,.42),pose.w);
      }else{mat3x4 m=boneAt(int(joint.x+.5));if(joint.z<.999)m=m*joint.z+boneAt(int(joint.y+.5))*(1.-joint.z);
        transformed=vec4(transformed,1.)*m;objectNormal=vec4(objectNormal,0.)*m;}
      transformed*=tall*(kind==0||kind==int(bag+.5)?1.:0.);
      float h=cos(place.w),i=sin(place.w);transformed.xz=vec2(h*transformed.x-i*transformed.z,i*transformed.x+h*transformed.z);transformed+=place.xyz;
      objectNormal.xz=vec2(h*objectNormal.x-i*objectNormal.z,i*objectNormal.x+h*objectNormal.z);}`
  };
  const material = createOutsideMaterial({surface: true, vertexColors: true, vertex}, uniforms);
  material.vertexShader = material.vertexShader.replace("vUv=uv;", "vUv=uv;vColor.rgb*=worn();");
  const mesh = new THREE.Mesh(geometry, material), vehicle = bus(uniforms), object = new THREE.Group();
  mesh.name = "ground:passengers";
  mesh.matrixAutoUpdate = object.matrixAutoUpdate = false;
  mesh.visible = false;
  object.name = "ground:boarding";
  object.add(mesh, vehicle);
  const spots = Array.from({length: count}, () => ({x: 0, y: 0, z: 0, heading: 0, visible: false, a: 0, b: 0, mix: 0, lift: 0, person: -1, looks: {colours: []}}));
  let seen = false, open = false, dark = 0;
  const differs = (a, at, value, by) => {const other = Math.abs(a[at] - value) > by; if (other) a[at] = value; return other;};
  return {
    object, spots,
    /** What a camera must stay out of. */
    box: {place: BUS, size: BUS.size, raisedBy: 0},
    /** True when somebody moved; `seen` tells afterwards whether that was in view of `outlook`. */
    update(shown, outlook) {
      let changed = false, any = false;
      seen = false;
      if (open !== busOpen(shown.ground.services.boarding)) {
        vehicle.userData.open(open = !open);
        changed = seen = true;
      }
      if (dark !== darkness(uniforms)) {
        vehicle.userData.light(dark = darkness(uniforms));
        changed = seen = true;
      }
      for (let i = 0; i < count; i++) {
        const spot = placePassenger(i, shown, spots[i]), o = i * 4, {looks} = spot, tall = spot.visible ? looks.height : 0;
        any ||= spot.visible;
        let moved = differs(sizes, i, tall, 1e-4);
        if (spot.visible) {
          const [skin, hair, top, legs, bag] = looks.colours, P = place.array, Q = pose.array, W = wear.array;
          const put = (array, k, value, by) => {if (differs(array, o + k, value, by)) moved = true;};
          put(P, 0, spot.x, 1e-3); put(P, 1, APRON_Y + spot.y, 1e-3); put(P, 2, spot.z, 1e-3); put(P, 3, spot.heading * RAD, 1e-3);
          put(Q, 0, spot.a, 0); put(Q, 1, spot.b, 0); put(Q, 2, spot.mix, .004); put(Q, 3, spot.lift, 1e-3);
          put(W, 0, skin * 10 + hair, 0); put(W, 1, top, 0); put(W, 2, legs, 0); put(W, 3, looks.bag * 10 + bag, 0);
        }
        if (!moved) continue;
        changed = true;
        seen ||= !outlook || outlook.sees(spot.x, APRON_Y + spot.y + 1, spot.z, SEEN_RADIUS);
      }
      mesh.visible = any;
      geometry.instanceCount = any ? count : 0;
      if (changed) place.needsUpdate = pose.needsUpdate = wear.needsUpdate = size.needsUpdate = true;
      return changed;
    },
    get seen() {return seen;},
    dispose() {
      for (const one of [mesh, vehicle]) {
        one.geometry.dispose();
        one.material.dispose();
        one.userData.shadowMaterial?.dispose();
      }
    }
  };
}
