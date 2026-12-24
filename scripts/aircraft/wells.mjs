// SPDX-License-Identifier: GPL-2.0-only
// What hangs on the front and rear walls of the main wheel wells: frames, accumulators, valve blocks, filters, pipes and
// wires. The upstream model has bare walls there. All of it is by eye (示意) and stays clear of the retracted wheels, which
// need x 14.31 to 15.63; tests/aircraft-shapes.test.mjs checks that.
import {RED,STEEL} from "./cowls.mjs";
import {paintOf,pipe,rod,solid} from "./shapes.mjs";

const PRIMER=paintOf([143,146,118],[.62,0],"primer"),CAST=paintOf([150,152,152],[.48,.85],"cast"),DARK=paintOf([44,46,49],[.6,0],"unit"),WIRE=paintOf([60,58,54],[.78,0],"harness"),BLUE=paintOf([50,84,140],[.5,0],"blue"),
  GREEN=paintOf([54,112,70],[.5,0],"green"),YELLOW=paintOf([196,164,52],[.5,0],"yellow");
/** Space between the walls that the fittings may fill, metres aft: at the front and at the rear wall. */
export const FREE=Object.freeze({front:[13.85,14.27],rear:[15.67,16.03]});
const OBJECT="WellFittings",FRONT=FREE.front[0],REAR=FREE.rear[1];

export function wellFittings(){
  const out=[];
  for(const side of [1,-1]){
    // side 1 left, -1 right: green and blue on the left, yellow on the right.
    const paint=side>0?GREEN:YELLOW,at=(x,y,z)=>[x,y,side*z],put=list=>out.push(...list);
    const block=(p,[x0,x1],[y0,y1],[z0,z1])=>put(solid(OBJECT,p,[z0,z1].map(z=>[at(x0,y0,z),at(x1,y0,z),at(x1,y1,z),at(x0,y1,z)])));
    const bar=(p,a,b,radii,sides=14)=>put(rod(OBJECT,p,at(...a),at(...b),radii,sides)),run=(p,size,points)=>put(pipe(OBJECT,p,points.map(q=>at(...q)),size,6,.10));
    for(const z of [.30,.62,.94,1.26,1.56]){
      block(PRIMER,[FRONT,FRONT+.045],[-1.94,-1.12],[z-.012,z+.012]);block(PRIMER,[FRONT+.040,FRONT+.046],[-1.94,-1.12],[z-.03,z+.03]);
      block(PRIMER,[REAR-.045,REAR],[-1.88,-1.12],[z-.012,z+.012]);block(PRIMER,[REAR-.046,REAR-.040],[-1.88,-1.12],[z-.03,z+.03]);
    }
    for(const x of [14.02,15.86])block(PRIMER,[x-.012,x+.012],[-1.15,-1.10],[.16,1.62]);
    // Accumulator with its gauge, and the brake accumulator.
    bar(paint,[13.985,-1.40,.50],[13.985,-1.40,.98],[[0,.03],[.05,.068],[.95,.068],[1,.03]],18);
    bar(DARK,[13.98,-1.62,.40],[13.98,-1.62,.70],[[0,.02],[.08,.050],[.92,.050],[1,.02]],16);
    for(const [y,r,zs] of [[-1.40,.070,[.60,.88]],[-1.62,.052,[.47,.63]]])for(const z of zs)bar(STEEL,[13.985,y,z-.012],[13.985,y,z+.012],[[0,r],[1,r]],18);
    // Valve blocks with solenoids.
    for(const [x,y,z,w] of [[FRONT+.10,-1.66,1.05,.16],[FRONT+.09,-1.32,1.36,.13],[REAR-.10,-1.42,.72,.20],[REAR-.09,-1.66,1.16,.14]]){
      block(CAST,[x-.045,x+.045],[y-.05,y+.05],[z-w/2,z+w/2]);
      for(const k of [-1,1]){bar(DARK,[x,y+.05,z+k*w*.27],[x,y+.115,z+k*w*.27],[[0,.022],[.9,.022],[1,.016]],12);bar(STEEL,[x-.02,y-.05,z+k*w*.3],[x-.02,y-.075,z+k*w*.3],[[0,.014],[1,.014]],8);}
    }
    for(const z of [.36,.47,.58])bar(z===.47&&side>0?BLUE:CAST,[REAR-.09,-1.30,z],[REAR-.09,-1.52,z],[[0,.034],[.25,.034],[.27,.027],[.95,.027],[1,.015]],14);  // filters
    bar(RED,[REAR-.075,-1.70,.42],[REAR-.075,-1.70,.50],[[0,.02],[1,.02]],10);
    // Pipes from wall to wall run along the ceiling corner, on the inner side of the wheel.
    for(const [k,y] of [-1.135,-1.165,-1.195].entries())run(STEEL,.0085,[[FRONT+.07,-1.80,.20+k*.03],[FRONT+.07,-1.45,.20+k*.03],[FRONT+.09,y,.20+k*.03],[14.6,y,.19+k*.03],[15.3,y,.19+k*.03],[REAR-.08,y,.20+k*.03],
      [REAR-.07,-1.45,.20+k*.03],[REAR-.07,-1.82,.20+k*.03]]);
    for(const [k,y] of [-1.76,-1.79,-1.82].entries())run(STEEL,.0075,[[FRONT+.075,y,.20],[FRONT+.075,y,.8],[FRONT+.075,y,1.4],[FRONT+.08,y+.08+k*.02,1.60],[FRONT+.10,-1.40+k*.03,1.63]]);
    for(const y of [-1.76,-1.80])run(STEEL,.0075,[[REAR-.07,y,.22],[REAR-.07,y,.8],[REAR-.07,y,1.35],[REAR-.08,y+.12,1.55]]);
    run(STEEL,.007,[[13.985,-1.40,.99],[13.99,-1.44,1.03],[FRONT+.09,-1.58,1.04]]);run(STEEL,.007,[[13.98,-1.62,.71],[13.97,-1.66,.80],[FRONT+.09,-1.67,.96]]);
    run(STEEL,.007,[[REAR-.09,-1.28,.36],[REAR-.09,-1.24,.42],[REAR-.09,-1.28,.47]]);run(STEEL,.007,[[REAR-.09,-1.28,.58],[REAR-.09,-1.25,.64],[REAR-.10,-1.36,.68]]);
    run(WIRE,.012,[[FRONT+.055,-1.22,.18],[FRONT+.055,-1.20,.7],[FRONT+.055,-1.21,1.2],[FRONT+.06,-1.24,1.60]]);run(WIRE,.010,[[REAR-.055,-1.22,.18],[REAR-.055,-1.21,.7],[REAR-.055,-1.22,1.5]]);
    run(WIRE,.006,[[FRONT+.055,-1.21,1.30],[FRONT+.10,-1.19,1.33],[FRONT+.09,-1.21,1.36]]);run(WIRE,.006,[[REAR-.055,-1.22,.76],[REAR-.11,-1.24,.77],[REAR-.10,-1.30,.77]]);
  }
  return out;
}
