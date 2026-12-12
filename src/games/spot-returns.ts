import type {Piece,SpotStake} from './station-types.ts';

/** Price each spot against the result the table has already drawn. */
export function spotReturns(pieces:Piece[],bet:string,stake:number,spots:SpotStake[]|undefined,
  gross:(name:string,amount:number)=>number) {
  if(!spots)return {pieces,grossCents:gross(bet,stake)};
  let grossCents=0;
  for(const spot of spots){
    const award=gross(spot.bet,spot.stakeCents);
    grossCents+=award;
    pieces.push({kind:'chips',label:spot.bet+' gross',value:String(award)});
  }
  return {pieces,grossCents};
}
