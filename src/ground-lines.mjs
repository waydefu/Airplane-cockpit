// SPDX-License-Identifier: GPL-2.0-only
// Two things that are drawn for the ground crew and have no model: cables and hoses, and the soft darkening of the
// apron below vehicles and people. Both are instanced, one draw call each, and only written when they change.
import * as THREE from "three";
import {createOutsideMaterial} from "./outside-material.mjs";
import {APRON_Y, VEHICLES, VEHICLE_IDS} from "./ground-layout.mjs";
import {CLOUDY} from "./outside-contact-logic.mjs";

const RAD = Math.PI / 180,
  SEGMENTS = 36,
  SIDES = 6;

/** Cables: curves through four control points [x, y, z] that rest on the apron where they would sink below it. */
export function createCables(count, uniforms) {
  const position = [],
    index = [];
  for (let i = 0; i <= SEGMENTS; i++) for (let k = 0; k <= SIDES; k++) position.push(i / SEGMENTS, k / SIDES, 0);
  for (let i = 0; i < SEGMENTS; i++)
    for (let k = 0; k < SIDES; k++) {
      const a = i * (SIDES + 1) + k,
        b = a + SIDES + 1;
      index.push(a, b, b + 1, a, b + 1, a + 1);
    }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(position, 3)); // replaced in the shader
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(
      position.filter((_, i) => i % 3 < 2),
      2
    )
  );
  geometry.setIndex(index);
  geometry.instanceCount = count;
  const points = ["p0", "p1", "p2", "p3"].map(name => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  });
  const colours = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  geometry.setAttribute("color", colours);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(4, APRON_Y, -4), 40);
  const vertex = {
    uniforms: {},
    pars: "attribute vec4 p0,p1,p2,p3;",
    // p0.w is the radius, 0 hides the cable.
    begin: `{float t=position.x,u=1.-t,e=.01,g=${APRON_Y.toFixed(1)}+p0.w;
      #define CURVE(t,u) (p0.xyz*(u*u*u)+p1.xyz*(3.*u*u*t)+p2.xyz*(3.*u*t*t)+p3.xyz*(t*t*t))
      // Lies on the apron instead of sinking into it, with a soft bend where it touches down.
      #define REST(y) (g+.5*(y-g+sqrt((y-g)*(y-g)+.012)))
      vec3 a=CURVE(t,u),b=CURVE((t+e),(u-e));a.y=REST(a.y);b.y=REST(b.y);
      vec3 along=normalize(b-a+vec3(1e-5,0.,0.)),x=normalize(cross(along,abs(along.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),y=cross(x,along);float w=position.y*6.2831853;
      objectNormal=x*cos(w)+y*sin(w);transformed=a+objectNormal*p0.w;}`
  };
  const material = createOutsideMaterial({roughness: 0.75, vertexColors: true, vertex}, uniforms),
    mesh = new THREE.Mesh(geometry, material);
  mesh.name = "ground:cables";
  mesh.frustumCulled = false; // the headset lead goes along with the aircraft
  mesh.matrixAutoUpdate = false;
  return {
    object: mesh,
    colour(i, r, g, b) {
      colours.setXYZ(i, r, g, b);
    },
    /** One control point (0–3) of cable i. Returns nothing; call commit() afterwards. */
    point(i, k, x, y, z) {
      const a = points[k].array,
        o = i * 4;
      if (a[o] !== Math.fround(x) || a[o + 1] !== Math.fround(y) || a[o + 2] !== Math.fround(z)) {
        a[o] = x;
        a[o + 1] = y;
        a[o + 2] = z;
        points[k].needsUpdate = true;
      }
    },
    radius(i, r) {
      const a = points[0].array,
        o = i * 4 + 3;
      if (a[o] !== Math.fround(r)) {
        a[o] = r;
        points[0].needsUpdate = true;
      }
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}

/**
 * Soft shade below every vehicle and person: where a body stands close to the apron, little sky light gets in. sizes: [length, width] of the vehicles.
 * throws(i): metres of height of a vehicle whose shadow in the sun is drawn here as well, as that of a box, because it stands beyond the shadow map; else 0.
 */
export function createShade(people, uniforms, sizes = VEHICLE_IDS.map(id => VEHICLES[id].size), throws = () => 0) {
  const count = sizes.length + people,
    geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.instanceCount = count;
  const make = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const place = make("place", 3),
    size = make("size", 4), // x, z, heading; half length, half width, softness, strength
    tall = make("tall", 1);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, APRON_Y, 0), 55);
  const material = new THREE.ShaderMaterial({
    uniforms: {haze: uniforms.haze, soft: uniforms.soft, sunDirection: uniforms.sunDirection, sunColor: uniforms.sunColor, skyColor: uniforms.skyColor},
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
    vertexShader: `attribute vec3 place;attribute vec4 size;attribute float tall;uniform float soft;uniform vec3 sunDirection;varying vec2 vAt;varying vec4 vSize;varying vec3 vWorld;varying vec2 vThrown;
      void main(){float wide=soft*${CLOUDY.wider.toFixed(3)};vSize=size+vec4(wide*.7,wide*.7,wide,step(.01,size.w)*soft*${CLOUDY.deeper.toFixed(3)});float h=cos(place.z),i=sin(place.z);
        vec2 thrown=-sunDirection.xz*step(.01,size.w)*tall/max(sunDirection.y,.12);vThrown=vec2(h*thrown.x+i*thrown.y,h*thrown.y-i*thrown.x);
        vAt=position.xz*(vSize.xy+vSize.z+abs(vThrown)*.5)+vThrown*.5;
        vWorld=vec3(place.x+h*vAt.x-i*vAt.y,${(APRON_Y + 0.012).toFixed(3)},place.y+i*vAt.x+h*vAt.y);gl_Position=projectionMatrix*viewMatrix*vec4(vWorld,1.);}`,
    fragmentShader: `uniform vec3 haze,sunDirection,sunColor,skyColor;varying vec2 vAt,vThrown;varying vec4 vSize;varying vec3 vWorld;
      // The box moved along the way of the light: how long the way back to the sun leads through it.
      float shadow(){vec2 way=vThrown+vec2(1e-4),a=(vAt-vSize.xy)/way,b=(vAt+vSize.xy)/way,from=min(a,b),to=max(a,b);
        float inside=min(min(to.x,to.y),1.)-max(max(from.x,from.y),0.),sun=sunColor.g*max(sunDirection.y,0.);
        return smoothstep(0.,.25/max(length(vThrown),.25),inside)*sun/(sun+skyColor.g+1e-4);}
      void main(){vec2 q=abs(vAt)-vSize.xy+vSize.z;float d=length(max(q,0.))+min(max(q.x,q.y),0.);
        float a=(1.-smoothstep(0.,2.*vSize.z,d))*vSize.w;if(dot(vThrown,vThrown)>1e-6)a=1.-(1.-a)*(1.-shadow());a*=exp(-distance(cameraPosition,vWorld)*haze.g);if(a<.004)discard;gl_FragColor=vec4(0.,0.,0.,a);}`
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "ground:shade";
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 1.5;
  mesh.frustumCulled = false; // the tractor leaves the stand
  sizes.forEach(([length, width], i) => {
    size.setXYZW(i, length / 2 - 0.1, width / 2 - 0.05, 0.5, 0.62);
    tall.setX(i, throws(i));
  });
  for (let i = sizes.length; i < count; i++) size.setXYZW(i, 0.12, 0.16, 0.22, 0.55);
  return {
    object: mesh,
    /** gone(i): vehicle i is not there. */
    update(vehicles, spots, gone = () => false) {
      const first = sizes.length;
      for (let i = 0; i < first; i++) {
        place.setXYZ(i, vehicles[i].x, vehicles[i].z, vehicles[i].heading * RAD);
        size.setW(i, gone(i) ? 0 : 0.62);
      }
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        place.setXYZ(first + i, s.x, s.z, s.heading * RAD);
        size.setW(first + i, s.visible && s.y < 0.1 ? 0.55 : 0);
      }
      place.needsUpdate = size.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}
