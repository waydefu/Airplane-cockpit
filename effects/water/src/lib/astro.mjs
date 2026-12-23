// SPDX-License-Identifier: GPL-2.0-only
// Sun, moon and star directions for a date, time and place. Low-precision series as printed in the Astronomical Almanac:
// sun about 0.01 degree, moon about 0.3 degree. World axes: x east, y up, z south.
const R=Math.PI/180,sin=d=>Math.sin(d*R),cos=d=>Math.cos(d*R);
/** Days since 2000-01-01 12:00 UTC. */
export const daysAt=(year,month,day,hoursUTC)=>(Date.UTC(year,month-1,day)/86400000+hoursUTC/24)-10957.5;
export const siderealDegrees=(days,lon)=>(((18.697374558+24.06570982441908*days)*15+lon)%360+360)%360;
const obliquity=d=>23.439-.0000004*d;
/** Ecliptic longitude and latitude to right ascension and declination, degrees. */
function equatorial(l,b,eps){const x=cos(b)*cos(l),y=cos(eps)*cos(b)*sin(l)-sin(eps)*sin(b),z=sin(eps)*cos(b)*sin(l)+cos(eps)*sin(b);return {ra:Math.atan2(y,x)/R,dec:Math.asin(z)/R};}
export function sunEquatorial(d){const L=280.46+.9856474*d,g=357.528+.9856003*d,l=L+1.915*sin(g)+.02*sin(2*g);return {...equatorial(l,0,obliquity(d)),longitude:((l%360)+360)%360};}
export function moonEquatorial(d){
  const T=d/36525,l=218.32+481267.881*T+6.29*sin(135+477198.87*T)-1.27*sin(259.3-413335.36*T)+.66*sin(235.7+890534.22*T)+.21*sin(269.9+954397.74*T)-.19*sin(357.5+35999.05*T)-.11*sin(186.5+966404.03*T);
  const b=5.13*sin(93.3+483202.02*T)+.28*sin(228.2+960400.89*T)-.28*sin(318.3+6003.15*T)-.17*sin(217.6-407332.21*T);
  return {...equatorial(l,b,obliquity(d)),longitude:((l%360)+360)%360,latitude:b,parallax:.95};
}
/** Rows of the turn from equatorial axes (x to RA 0, z to the pole) to the world. */
export function skyMatrix(lst,lat){
  const sl=sin(lst),cl=cos(lst),sp=sin(lat),cp=cos(lat);
  return [[-sl,cl,0],[cp*cl,cp*sl,sp],[sp*cl,sp*sl,-cp]]; // east, up, south
}
export function direction({ra,dec},matrix,parallax=0){
  const v=[cos(dec)*cos(ra),cos(dec)*sin(ra),sin(dec)],w=matrix.map(r=>r[0]*v[0]+r[1]*v[1]+r[2]*v[2]);
  if(parallax){w[1]-=parallax*R;const n=Math.hypot(...w);return w.map(x=>x/n);}
  return w;
}
export const elevationOf=d=>Math.asin(Math.max(-1,Math.min(1,d[1])))/R;
export const bearingOf=d=>(Math.atan2(d[0],-d[2])/R+360)%360;
/** Everything above the horizon and below it. `hours` is Taiwan time (UTC+8) and may run past 24. */
export function heavens({year,month,day,hours,lat,lon}){
  const d=daysAt(year,month,day,hours-8),m=skyMatrix(siderealDegrees(d,lon),lat),s=sunEquatorial(d),q=moonEquatorial(d);
  const sun=direction(s,m),moon=direction(q,m,q.parallax),apart=Math.acos(Math.max(-1,Math.min(1,sun[0]*moon[0]+sun[1]*moon[1]+sun[2]*moon[2])));
  return {matrix:m,sun,moon,sunElevation:elevationOf(sun),moonElevation:elevationOf(moon),moonLit:(1-Math.cos(apart))/2};
}
