// SPDX-License-Identifier: GPL-2.0-only
// The light that the lamps of the ground vehicles throw on the apron at night: before the headlights, below the work lamps and round the beacon.
// One draw call for all of it, none by day. What is lit when is in ground-lamps-logic.mjs.
import * as THREE from "three";
import {LIT_APRON} from "./ground-lamps-logic.mjs";
import {APRON_Y} from "./ground-layout.mjs";

const RAD = Math.PI / 180;
const COLOURS = {head: [.36, .34, .28], work: [.33, .29, .2], beacon: [.3, .15, .02]}; // as they are added to the picture

/** ids: the vehicles in the order of ground-vehicles.mjs. */
export function createGlow(ids, uniforms) {
  const pools = ids.flatMap((id, vehicle) => (LIT_APRON[id] || []).map(pool => ({vehicle, ...pool}))), geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = pools.length;
  const make = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(pools.length * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const place = make("place", 4), size = make("size", 3), colour = make("glow", 3); // x, z, heading, how bright; half length, half width, 1 for a beam
  pools.forEach(({kind, long, wide}, i) => {
    size.setXYZ(i, long, wide, kind === "head" ? 1 : 0);
    colour.setXYZ(i, ...COLOURS[kind]);
  });
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, APRON_Y, 0), 60);
  const material = new THREE.ShaderMaterial({
    uniforms: {haze: uniforms.haze}, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    vertexShader: `attribute vec4 place;attribute vec3 size,glow;varying vec2 vAt;varying vec3 vGlow;varying float vBeam;varying vec3 vWorld;
      void main(){vAt=position.xz;vBeam=size.z;vGlow=glow*place.w;vec2 at=position.xz*size.xy;float h=cos(place.z),i=sin(place.z);
        vWorld=vec3(place.x+h*at.x-i*at.y,${(APRON_Y + 0.016).toFixed(3)},place.y+i*at.x+h*at.y);
        gl_Position=place.w>0.?projectionMatrix*viewMatrix*vec4(vWorld,1.):vec4(2.,2.,2.,1.);}`,
    fragmentShader: `uniform vec3 haze;varying vec2 vAt;varying vec3 vGlow;varying float vBeam;varying vec3 vWorld;
      void main(){float r=min(1.,length(vAt)),spot=(1.-r*r)*(1.-r*r),d=vAt.x*.5+.5,side=vAt.y/mix(.35,1.,d);
        float beam=smoothstep(0.,.12,d)*pow(1.-d,1.4)*1.5*max(0.,1.-side*side);
        float a=mix(spot,beam,vBeam)*exp(-distance(cameraPosition,vWorld)*haze.g);if(a<.004)discard;gl_FragColor=vec4(vGlow*a,0.);}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "ground:glow";
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 1;
  mesh.visible = false;
  return {
    object: mesh,
    /** spots: where the vehicles are; lights: what lampsOf() says of each; blink: how bright a beacon is now; dark: 0 by day, 1 at night. */
    update(spots, lights, blink, dark) {
      const a = place.array;
      let any = false, changed = false;
      pools.forEach(({vehicle, kind, ahead, side}, i) => {
        const {x, z, heading} = spots[vehicle], h = heading * RAD, c = Math.cos(h), s = Math.sin(h), o = i * 4;
        const level = lights[vehicle][kind] * dark * (kind === "beacon" ? blink : 1), values = [x + ahead * c - side * s, z + ahead * s + side * c, h, level];
        any ||= level > .01;
        for (let k = 0; k < 4; k++) if (Math.abs(a[o + k] - values[k]) > 1e-3) {
          a[o + k] = values[k];
          changed = true;
        }
      });
      if (changed) place.needsUpdate = true;
      mesh.visible = any;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}
