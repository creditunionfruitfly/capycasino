import type {Station} from './resort-seating.ts';
export const standingStations:Station[]=[
  {id:'craps-rail',kind:'rail',label:'Craps',bounds:[7.65,.8,8.65,11.75,1.35,10.36],target:[9.7,1.05,9.5],
    seats:[{position:[9.7,11.51],exit:[9.7,11.65],yaw:Math.PI},{position:[8.55,11.51],exit:[8.55,11.65],yaw:Math.PI}]},
  {id:'big-six',kind:'rail',label:'The Money Wheel',bounds:[-6.16,.15,16.15,-3.32,2.97,17.52],target:[-4.75,1.52,16.88],
    seats:[{position:[-4.75,18.01],exit:[-4.75,18.2],yaw:Math.PI}]},
];
