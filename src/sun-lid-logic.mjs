// SPDX-License-Identifier: GPL-2.0-only
// Surfaces that only the sun can see: they close places where the model is open but the real aircraft is not, so that no
// sunlight falls through. materials.mjs draws them into the sun map and nowhere else. Pure data and calculation.

/** The model has no wall behind the rear door: a box lid, x from, x to, y from, y to, half width in z. */
const REAR = [1.42, 1.66, -.55, 1.68, 1.68];
// Between the top of the centre window post and the ceiling panel there is a seam of 5 to 10 mm. In a low sun from behind,
// a thin bright line showed there. A strip stands on the ceiling panel just behind the edge of the post; [x, y, z] of its lower edge.
const POST = [[-.436, .813, .012], [-.4442, .813, -.0095], [-.4627, .813, -.0553], [-.473, .811, -.071], [-.485, .8095, -.0785], [-.497, .807, -.084], [-.512, .805, -.091]];
const POST_HEIGHT = .06;
// The slot of the sun visor above the front window is a groove of thin sheet with nothing over it; in the afternoon light
// came through as ragged specks. A roof over the groove and a wall on each of its four sides stand on the ceiling panel: with the nose to the
// south, as on stand 88, the sun comes from the side and in front of the edge. Outer and inner end: [x of the front edge, y of the roof, y of the foot of the wall, z].
const VISOR = [[-.152, .873, .847, .606], [-.4805, .852, .825, .085]], VISOR_DEPTH = .06;

/** Corners as x, y, z triples and triangles of all of them, both sides of the aircraft. Facing does not matter. */
export function sunLid() {
  const position = [], index = [], quad = (a, b, c, d) => {
    const at = position.length / 3;
    position.push(...a, ...b, ...c, ...d); index.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
  };
  const [x0, x1, y0, y1, z] = REAR;
  quad([x1, y0, z], [x1, y1, z], [x1, y0, -z], [x1, y1, -z]);
  quad([x0, y1, z], [x1, y1, z], [x0, y1, -z], [x1, y1, -z]);
  for (const side of [1, -1]) {
    quad([x0, y0, side * z], [x0, y1, side * z], [x1, y0, side * z], [x1, y1, side * z]);
    for (const [i, [x, y, w]] of POST.slice(1).entries()) {
      const [u, v, t] = POST[i];
      quad([u, v, side * t], [u, v + POST_HEIGHT, side * t], [x, y, side * w], [x, y + POST_HEIGHT, side * w]);
    }
    const along = shift => VISOR.map(([x, roof, foot, z]) => [[x + shift, roof, side * z], [x + shift, foot, side * z]]);
    const [[outer, outerEdge], [inner, innerEdge]] = along(0), [[outerBack, outerFoot], [innerBack, innerFoot]] = along(VISOR_DEPTH);
    quad(outer, outerBack, inner, innerBack);
    quad(outerBack, outerFoot, innerBack, innerFoot);
    quad(outer, outerEdge, inner, innerEdge);
    quad(outer, outerBack, outerEdge, outerFoot);
    quad(inner, innerBack, innerEdge, innerFoot);
  }
  return {position: Float32Array.from(position), index};
}
