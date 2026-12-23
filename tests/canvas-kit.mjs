// SPDX-License-Identifier: GPL-2.0-only
// A canvas context that remembers where everything was drawn, in the pixels of the canvas, so that a test can see which way
// a horizon leans or an arrow points. Clips are not applied.

/** `drawn` collects {color, width, points: [[x, y]]} for strokes, and {fill, points} for filled shapes and rectangles. */
export function drawingCanvas(){
  let m=[1,0,0,1,0,0],path=[];const open=[],drawn=[];
  const at=(x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
  const multiply=(a,b,c,d,e,f)=>{const [x,y]=at(e,f);m=[m[0]*a+m[2]*b,m[1]*a+m[3]*b,m[0]*c+m[2]*d,m[1]*c+m[3]*d,x,y];};
  const own={
    drawn,save(){open.push(m);},restore(){m=open.pop()??m;},setTransform(...now){m=now;},
    translate(x,y){multiply(1,0,0,1,x,y);},rotate(a){multiply(Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0);},
    beginPath(){path=[];},moveTo(x,y){path.push(at(x,y));},lineTo(x,y){path.push(at(x,y));},
    stroke(){if(path.length)drawn.push({color:own.strokeStyle,width:own.lineWidth,points:path});},
    fill(){if(path.length)drawn.push({fill:own.fillStyle,points:path});},
    fillRect(x,y,w,h){drawn.push({fill:own.fillStyle,points:[at(x,y),at(x+w,y),at(x+w,y+h),at(x,y+h)]});}
  };
  return new Proxy(own,{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
}
