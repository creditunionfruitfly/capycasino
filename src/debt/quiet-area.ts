// Public entrances at the security bench and Ledger office stay clear.
// These are room footprints, independent of a guest's nearest zone label.
export const quietRooms=[
  [-16,13,-7.8,18.72],
  // The staff partition ends at z=-8.12. Only the lockers continue up
  // to the western post. Keep the public VIP queue and pit exit playable.
  [-16,-8.12,-8.15,-2],
  [-16,-9.9,-13.28,-8.12],
] as const;

export function quietArea(x:number,z:number):boolean{
  return quietRooms.some(([left,back,right,front])=>x>=left&&x<=right&&z>=back&&z<=front);
}
