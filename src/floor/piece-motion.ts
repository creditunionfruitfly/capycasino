import { Euler, Quaternion, Vector3 } from 'three';

export const turn = Math.PI * 2;
export const clamp01 = (v:number) => Math.max(0, Math.min(1,v));
export const easeOut = (v:number) => 1-(1-clamp01(v))**3;

// Height is continuous at the first impact and each short rebound ends on the felt.
export function dieHeight(t:number) {
  if (t < .55) return .18*(1-t/.55) + .32*Math.sin(Math.PI*t/.55);
  if (t < .81) return .105*Math.sin(Math.PI*(t-.55)/.26);
  return .038*Math.sin(Math.PI*clamp01((t-.81)/.19));
}

export const dieFaces = [3,4,1,6,2,5];
const normals = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
export function dieOrientation(value:number,t:number,seed:number) {
  const axis = normals[dieFaces.indexOf(value)] ?? normals[2]!;
  const landing = new Quaternion().setFromUnitVectors(new Vector3().fromArray(axis),new Vector3(0,1,0));
  const spin = (1-easeOut(t))*turn;
  return new Quaternion().setFromEuler(new Euler(spin*2,seed*.73+spin,spin*3,'YXZ')).multiply(landing);
}

// Move toward the winning stop while always continuing in the reel's forward direction.
export function reelAt(start:number,stop:number,length:number,t:number) {
  const travel=((stop-start)%length+length)%length+length;
  return start+travel*easeOut(t);
}

export const euroPockets='0 32 15 19 4 21 2 25 17 34 6 27 13 36 11 30 8 23 10 5 24 16 33 1 20 14 31 9 22 18 29 7 28 12 35 3 26'.split(' ');
export const usPockets='0 28 9 26 30 11 7 20 32 17 5 22 34 15 3 24 36 13 1 00 27 10 25 29 12 8 19 31 18 6 21 33 16 4 23 35 14 2'.split(' ');
export const redPockets = new Set('1 3 5 7 9 12 14 16 18 19 21 23 25 27 30 32 34 36'.split(' '));

export const chipPalette=['#cca25e','#8f5492','#586c99','#8d5374','#4b575a','#5c9e68','#bd5d52','#e8ddc0','#74a5a3','#b39082','#dca774'];
export const chipDenominations=[2500000,500000,100000,50000,10000,2500,500,100,25,5,1];
export function chipCounts(cents:number) {
  if(!Number.isSafeInteger(cents)||cents<=0)return [];
  return chipDenominations.flatMap((denom,i)=>{
    const count=Math.floor(cents/denom); cents%=denom;
    return count ? [{denom,count,index:i}] : [];
  });
}
