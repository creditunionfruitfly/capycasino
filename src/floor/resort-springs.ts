import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import type { Rect } from './navigation.ts';
import type { Station } from './resort-seating.ts';
import type { Point } from './seat-path.ts';

type WorldPoint = [number, number, number];
export interface Spring {
  id: string;
  label: string;
  zone: string;
  center: WorldPoint;
  radii: Point;
  seat: Point;
  yaw: number;
  exit: Point;
}

export interface SpringLayout {
  springs?: Spring[];
  ashtrays?: WorldPoint[];
  castColliders?: Rect[];
}

export function springStation(spring: Spring): Station {
  const [x,y,z] = spring.center, [rx,rz] = spring.radii;
  return {
    id:spring.id, label:spring.label, kind:'spring', zone:spring.zone,
    bounds:[x-rx, .025, z-rz, x+rx, y+.12, z+rz],
    target:spring.center, seats:[{position:spring.seat, yaw:spring.yaw, exit:spring.exit}],
  };
}

// Tilt about the head joint, lifting the nostrils above the water while the jaw stays submerged.
export function soakClip() {
  const rotation = new Quaternion().setFromAxisAngle(new Vector3(1,0,0),-.30);
  return new AnimationClip('capy.player.onsen.soak',.6,[
    new QuaternionKeyframeTrack('head.quaternion',[0,.6],[0,0,0,1,...rotation.toArray()]),
    ...['l','r'].map(s => new VectorKeyframeTrack('eye_'+s+'.scale',[0,.6],[1,1,1,1,.68,1])),
  ]);
}
