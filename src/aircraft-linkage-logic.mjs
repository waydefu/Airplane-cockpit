// SPDX-License-Identifier: GPL-2.0-only
// Geometry of the rods, stays and actuators on the aircraft: where a part has to be when its two ends are known, and
// the matrices that put every part in its place. Pure, no three.js. Points and directions are [x,y,z] in metres.

export const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const length=a=>Math.hypot(a[0],a[1],a[2]);
export const unit=a=>{const l=length(a);return [a[0]/l,a[1]/l,a[2]/l];};
/** The part of v that is at right angles to the unit vector n, as a unit vector. */
const beside=(v,n)=>unit(add(v,n,-dot(v,n)));
/** A direction turned by degrees about a unit axis, right-hand rule. */
export function turned(v,axis,degrees){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a),w=cross(axis,v),k=dot(axis,v)*(1-c);
  return [v[0]*c+w[0]*s+axis[0]*k,v[1]*c+w[1]*s+axis[1]*k,v[2]*c+w[2]*s+axis[2]*k];
}
export const turnedAbout=(p,pivot,axis,degrees)=>add(pivot,turned(sub(p,pivot),axis,degrees));

/**
 * A straight part that lay along d0 with its pin along n0 now lies along d1 with the pin along n1 (all unit, d at right
 * angles to n). Returns {angle in degrees, axis}.
 */
export function turnBetween(d0,n0,d1,n1){
  const s0=cross(d0,n0),s1=cross(d1,n1),m=(i,j)=>d1[i]*d0[j]+n1[i]*n0[j]+s1[i]*s0[j];
  const q=[1+m(0,0)+m(1,1)+m(2,2),1+m(0,0)-m(1,1)-m(2,2),1-m(0,0)+m(1,1)-m(2,2),1-m(0,0)-m(1,1)+m(2,2)],k=q.indexOf(Math.max(...q)); // squares of a quaternion, times four
  const u=m(2,1)-m(1,2),v=m(0,2)-m(2,0),w=m(1,0)-m(0,1),e=m(1,0)+m(0,1),f=m(0,2)+m(2,0),g=m(2,1)+m(1,2);
  const r=[[q[0],u,v,w],[u,q[1],e,f],[v,e,q[2],g],[w,f,g,q[3]]][k],sign=r[0]<0?-1:1,l=Math.hypot(r[1],r[2],r[3]);
  if(l<1e-9)return {angle:0,axis:n0};
  return {angle:2*Math.atan2(l,Math.abs(r[0]))*180/Math.PI,axis:[r[1]/l*sign,r[2]/l*sign,r[3]/l*sign]};
}

/**
 * Two links with a pin between them, like a knee. base, elbow and end are where the model has them, normal is the
 * direction of the pin there; the knee bends to the side of normal × (end − base) if side is 1, else to the other.
 * The returned function takes the ends as they are now, and the pin (default: as in the model), and gives the poses
 * {angle, axis, shift} of both links, for hinges at base and elbow, and the new elbow. A bend from 1 to -1 takes links that
 * are nearly straight through their middle to the other side; on the way they are a few millimetres too long.
 */
export function knee({base,elbow,end,normal,side}){
  const a=length(sub(elbow,base)),b=length(sub(end,elbow)),upper=unit(sub(elbow,base)),lower=unit(sub(end,elbow));
  return (from,to,pin=normal,bend=1)=>{
    const way=sub(to,from),d=length(way),ahead=unit(way),n=beside(pin,ahead);
    if(d>a+b+.004||d<Math.abs(a-b)-.004)throw new RangeError("The links cannot reach: "+d.toFixed(3)+" m");
    const f=(a*a-b*b+d*d)/(2*d),h=side*bend*Math.sqrt(Math.max(0,a*a-f*f)),at=add(add(from,ahead,f),cross(n,ahead),h);
    const pose=(d0,p,q,hinge)=>({...turnBetween(d0,beside(normal,d0),unit(sub(q,p)),beside(pin,unit(sub(q,p)))),shift:sub(p,hinge)});
    return {upper:pose(upper,from,at,base),lower:pose(lower,at,to,elbow),elbow:at,normal:n};
  };
}
/**
 * The pin of a stay that hangs in a universal joint: it turns about the joint's axis in the structure until it is at
 * right angles to the line between the ends.
 */
export function pinFor(normal,axis,way){
  const other=cross(axis,normal),t=Math.atan(-dot(normal,way)/dot(other,way));
  return add([normal[0]*Math.cos(t),normal[1]*Math.cos(t),normal[2]*Math.cos(t)],other,Math.sin(t));
}
/**
 * An actuator between two pins, as the model has it. The returned function takes the pins as they are now and gives the
 * poses {angle, axis, shift} of its body, which hangs on the first pin, and of its rod, which stays on the second, both
 * for a hinge at `base`, and how much longer it is than in the model.
 */
export function actuator({base,end,normal}){
  const rest=sub(end,base),d0=unit(rest),long=length(rest),n0=beside(normal,d0);
  return (from,to,pin=normal)=>{
    const way=sub(to,from),ahead=unit(way),longer=length(way)-long,turn=turnBetween(d0,n0,ahead,beside(pin,ahead)),shift=sub(from,base);
    return {body:{...turn,shift},rod:{...turn,shift:add(shift,ahead,longer)},longer};
  };
}

// ---- matrices, twelve numbers each: three rows of four

/** The motion of a pose {angle, x, y, z, ax, ay, az} about a pivot. */
export function poseMatrix(pose,pivot,out){
  const a=pose.angle*Math.PI/180,x=pose.ax,y=pose.ay,z=pose.az,c=Math.cos(a),s=Math.sin(a),t=1-c,[p,q,r]=pivot;
  out[0]=t*x*x+c;out[1]=t*x*y-s*z;out[2]=t*x*z+s*y;out[4]=t*x*y+s*z;out[5]=t*y*y+c;out[6]=t*y*z-s*x;out[8]=t*x*z-s*y;out[9]=t*y*z+s*x;out[10]=t*z*z+c;
  out[3]=p+pose.x-out[0]*p-out[1]*q-out[2]*r;out[7]=q+pose.y-out[4]*p-out[5]*q-out[6]*r;out[11]=r+pose.z-out[8]*p-out[9]*q-out[10]*r;
  return out;
}
/** out = a after b; out must be another array. */
export function chain(a,b,out){
  for(let i=0;i<12;i+=4)for(let k=0;k<4;k++)out[i+k]=a[i]*b[k]+a[i+1]*b[4+k]+a[i+2]*b[8+k]+(k===3?a[i+3]:0);
  return out;
}
/** A point (w=1) or direction (w=0) moved by a matrix. */
export const moved=(m,p,w=1)=>[0,4,8].map(i=>m[i]*p[0]+m[i+1]*p[1]+m[i+2]*p[2]+m[i+3]*w);
