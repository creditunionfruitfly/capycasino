// Public entrances at the security bench and Ledger office stay clear.
// These are room footprints, independent of a guest's nearest zone label.
export const quietRooms=[
  [-16,13,-7.8,18.72],
  [-16,-9.9,-8.15,-2],
] as const;

export function quietArea(x:number,z:number):boolean{
  return quietRooms.some(([left,back,right,front])=>x>=left&&x<=right&&z>=back&&z<=front);
}
