// SPDX-License-Identifier: GPL-2.0-only
// The model of the flight deck has narrow gaps around the door, with nothing behind them. This dark shell behind the rear
// wall closes them, so that they look the same whether or not the world outside is drawn (outlook-logic.mjs).
import {BufferAttribute,BufferGeometry,DoubleSide,Mesh,MeshBasicMaterial} from "three";
const COLOURS={day:0x232323,night:0x0a0c10}; // like the apron in shadow
/** Metres in the aircraft's own frame: just outside the model, and nowhere in front of what a window shows. */
const FRONT=1,REAR=1.66,TOP=1.66,BOTTOM=-.55,SIDE=1.5;
/** Rear wall, roof and floor, two triangles each. */
export function shell(){
  const quad=(a,b,c,d)=>[a,b,c,a,c,d];
  const wall=quad([REAR,BOTTOM,-SIDE],[REAR,BOTTOM,SIDE],[REAR,TOP,SIDE],[REAR,TOP,-SIDE]);
  const flat=y=>quad([FRONT,y,-SIDE],[FRONT,y,SIDE],[REAR,y,SIDE],[REAR,y,-SIDE]);
  return new Float32Array([...wall,...flat(TOP),...flat(BOTTOM)].flat());
}
export function createBackdrop(scene){
  const geometry=new BufferGeometry().setAttribute("position",new BufferAttribute(shell(),3));
  const material=new MeshBasicMaterial({color:COLOURS.day,side:DoubleSide,toneMapped:false});
  scene.add(new Mesh(geometry,material)); // the viewer disposes of everything in its scene
  return {
    setNight(night){material.color.set(night?COLOURS.night:COLOURS.day);},
    /** For the other cracks between two panels, when the outside is not drawn. */
    get colour(){return material.color;}
  };
}
