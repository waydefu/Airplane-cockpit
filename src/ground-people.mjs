// SPDX-License-Identifier: GPL-2.0-only
// Draws the ground crew with one draw call: one body, instanced, posed in the vertex shader from a table of baked poses.
import * as THREE from "three";
import {createOutsideMaterial, createShadowMaterial} from "./outside-material.mjs";
import {APRON_Y} from "./ground-layout.mjs";
import {CREW, placePerson} from "./ground-crew-logic.mjs";
import {createEase} from "./ground-ease-logic.mjs";
import {createWandStars} from "./ground-stars.mjs";
import {darkness} from "./lamp-stars-logic.mjs";
import {P as POSE, POSES} from "./person-pose-logic.mjs";

const RAD = Math.PI / 180;
const SEEN_RADIUS = 1.5; // metres around the middle of a person, with raised arms and wands
const SUIT_WIDTH = 0.25; // the four suits lie side by side on the picture sheet
// Where the hands hold a bag, metres forward and up, for the poses that carry one.
const HANDS = {grab: [0.56, 0.5], carry: [0.42, 0.86], place: [0.62, 0.84], stand: [0.62, 0.84]};

export function poseTable({bones, poses, step, matrices}) {
  if (poses !== POSES.length) throw new Error("ground.glb belongs to another version: run scripts/build-ground.mjs");
  const bytes = Uint8Array.from(atob(matrices), c => c.charCodeAt(0)),
    numbers = new Int16Array(bytes.buffer),
    texture = new THREE.DataTexture(
      Float32Array.from(numbers, v => v * step),
      bones * 3,
      poses,
      THREE.RGBAFormat,
      THREE.FloatType
    );
  texture.needsUpdate = true;
  return texture;
}

/** crew: who is drawn, as CREW; placeOne: where and how, as placePerson(). hidden(i, shown): not there now. anywhere: they leave the stand. stars: see lamp-stars.mjs. */
export function createPeople({source, map, uniforms, crew = CREW, placeOne = placePerson, hidden = null, anywhere = false, stars = null}) {
  const data = source.userData,
    count = crew.length,
    table = poseTable(data);
  const geometry = new THREE.InstancedBufferGeometry();
  for (const [name, stored] of Object.entries({
    position: "position",
    normal: "normal",
    uv: "uv",
    color: "color",
    surface: "_surface",
    joint: "_joint"
  }))
    geometry.setAttribute(name, source.attributes[stored]);
  geometry.setIndex(source.index);
  geometry.instanceCount = count;
  const instanced = name => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const place = instanced("place"),
    pose = instanced("pose"),
    look = instanced("look"); // x y z heading; pose a, b, share, arms; suit, height, wands, on the way
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, APRON_Y, 0), 55);
  const vertex = {
    uniforms: {poses: {value: table}},
    pars: `attribute vec4 joint,place,pose,look;uniform highp sampler2D poses;
      mat3x4 boneAt(int bone){ivec2 p=ivec2(bone*3,int(pose.x+.5)),q=ivec2(p.x,int(pose.y+.5));mat3x4 m;
        for(int r=0;r<3;r++)m[r]=mix(texelFetch(poses,p+ivec2(r,0),0),texelFetch(poses,q+ivec2(r,0),0),pose.z);
        // Bones 3 to 8 are the arms: they may have a pose of their own, whose number is in pose.w and in its fraction how far they are in it.
        float own=fract(pose.w);if(own>0.&&bone>2&&bone<9){ivec2 a=ivec2(p.x,int(pose.w));for(int r=0;r<3;r++)m[r]=mix(m[r],texelFetch(poses,a+ivec2(r,0),0),min(own*1.02,1.));}
        return m;}`,
    begin: `{mat3x4 m=boneAt(int(joint.x+.5));float w=joint.z/255.;if(w<.999)m=m*w+boneAt(int(joint.y+.5))*(1.-w);
      vec4 p=vec4(transformed*${data.scale.toFixed(3)},1.);transformed=p*m;objectNormal=vec4(objectNormal,0.)*m;
      transformed*=look.y*(joint.w>.5?look.z:1.);
      float h=cos(place.w),i=sin(place.w);transformed.xz=vec2(h*transformed.x-i*transformed.z,i*transformed.x+h*transformed.z);transformed+=place.xyz;
      objectNormal.xz=vec2(h*objectNormal.x-i*objectNormal.z,i*objectNormal.x+h*objectNormal.z);}`
  };
  const lamps = [0, 1, 2, 3].map(() => new THREE.Vector3()),
    material = createOutsideMaterial({map, surface: true, vertexColors: true, lamps, vertex}, uniforms),
    // The shadow map follows in steps of half a second. Whoever walks leaves it meanwhile and keeps the soft patch below
    // the feet (ground-lines.mjs): a shadow that jumps after its owner looks worse than none.
    shadowMaterial = createShadowMaterial({vertex: {...vertex, begin: vertex.begin + "if(look.w>.5)transformed=vec3(0.,-99.,0.);"}});
  // The suit of an instance shifts the picture.
  material.vertexShader = material.vertexShader.replace("vUv=uv;", `vUv=uv+vec2(look.x*${SUIT_WIDTH},0.);`);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "ground:crew";
  mesh.frustumCulled = !anywhere;
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = true;
  mesh.userData.shadowMaterial = shadowMaterial;

  const spots = crew.map(() => ({x: 0, y: 0, z: 0, heading: 0, visible: false, a: 0, b: 0, mix: 0, arms: -1, armed: 0})),
    ease = createEase(count);
  crew.forEach((member, i) => look.array.set([member.tint, member.height, member.wands ? 1 : 0, 0], i * 4));
  const bodies = crew.map((member, i) => ({place: spots[i], size: [0.24, 0.36, 1.74 * member.height], get hidden() {return !spots[i].visible;}})),
    wands = createWandStars({source, poses: table.image.data, bones: data.bones, scale: data.scale, crew});
  stars?.add(wands.stars);
  const held = [0, 0];
  let before = 0,
    walking = false,
    seen = false,
    placed = false,
    lit = -1;
  const handsAt = number => HANDS[POSES[number]] || HANDS.carry;

  return {
    object: mesh,
    spots,
    /** Everybody as a box that may stand in front of a lamp, see lamp-sight-logic.mjs. */
    bodies,
    /** True when somebody moved; `seen` tells afterwards whether that was in view of `outlook` (all of it if undefined). */
    update(shown, clock, night, outlook) {
      let changed = false;
      const dt = clock > before ? Math.min(clock - before, 1) : 0;
      before = clock;
      walking = seen = false;
      for (let i = 0; i < count; i++) {
        const spot = spots[i],
          o = i * 4,
          P = place.array,
          Q = pose.array,
          size = crew[i].height;
        placeOne(i, shown, clock, spot);
        if (hidden?.(i, shown)) spot.visible = false;
        if (!anywhere) ease(i, spot, dt * (shown.pace || 1), size);
        const arms = spot.armed > 0 ? spot.arms + Math.min(spot.armed, 0.985) : 0;
        const shownSize = spot.visible ? size : 0,
          onTheWay = placed && Math.abs(P[o] - spot.x) + Math.abs(P[o + 2] - spot.z) > 1e-3 ? 1 : 0;
        // Only a visible difference costs a picture.
        if (
          Math.abs(P[o] - spot.x) +
            Math.abs(P[o + 2] - spot.z) +
            Math.abs(P[o + 3] - spot.heading * RAD) +
            Math.abs(P[o + 1] - APRON_Y - spot.y) <
            1e-3 &&
          Q[o] === spot.a &&
          Q[o + 1] === spot.b &&
          Math.abs(Q[o + 2] - spot.mix) < 0.004 &&
          Math.abs(Q[o + 3] - arms) < 0.01 &&
          look.array[o + 1] === Math.fround(shownSize) &&
          look.array[o + 3] === onTheWay
        )
          continue;
        if (onTheWay) walking = true;
        look.array[o + 3] = onTheWay;
        P[o] = spot.x;
        P[o + 1] = APRON_Y + spot.y;
        P[o + 2] = spot.z;
        P[o + 3] = spot.heading * RAD;
        Q[o] = spot.a;
        Q[o + 1] = spot.b;
        Q[o + 2] = spot.mix;
        Q[o + 3] = arms;
        look.array[o + 1] = shownSize;
        changed = true;
        seen ||= !outlook || outlook.sees(spot.x, APRON_Y + spot.y + 1, spot.z, SEEN_RADIUS);
      }
      placed = true;
      if (changed) place.needsUpdate = pose.needsUpdate = look.needsUpdate = true;
      const dark = darkness(uniforms),
        glow = 0.12 + 1.5 * dark; // by day the wands are switched off
      lamps[3].set(2.6 * glow, 0.62 * glow, 0.06 * glow);
      if (changed || dark !== lit) wands.follow(spots, dark);
      lit = dark;
      return changed;
    },
    /** True while somebody is on the way. */
    get walking() {
      return walking;
    },
    get seen() {
      return seen;
    },
    /** Puts a bag between the hands of person `index`: writes its {x, y, z, heading}, in the scene and in radians. */
    holdBag(index, out) {
      const s = spots[index],
        carries = s.armed > 0.5 && s.arms === POSE.carry,
        a = carries ? HANDS.carry : handsAt(s.a),
        b = carries ? HANDS.carry : handsAt(s.b),
        h = s.heading * RAD;
      held[0] = a[0] + (b[0] - a[0]) * s.mix;
      held[1] = a[1] + (b[1] - a[1]) * s.mix;
      out.x = s.x + Math.cos(h) * held[0];
      out.y = APRON_Y + s.y + held[1];
      out.z = s.z + Math.sin(h) * held[0];
      out.heading = h + Math.PI / 2;
    },
    dispose() {
      stars?.remove(wands.stars);
      geometry.dispose();
      material.dispose();
      shadowMaterial.dispose();
      table.dispose();
    }
  };
}
