export type Rect = [number, number, number, number];
export interface Layout {
  spawn: [number, number];
  bounds: Rect;
  colliders: Rect[];
  lights: { position: [number, number, number]; color: number; intensity: number; range: number }[];
  zones: { name: string; x: number; z: number }[];
}
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
const turn = (a: number, b: number) => Math.atan2(Math.sin(b-a), Math.cos(b-a));

export class Walker {
  x: number;
  z: number;
  yaw = 0;
  pitch = 0.18;
  facing = Math.PI;
  speed = 0;
  target: [number, number] | undefined;
  canEnter?: (x:number,z:number)=>boolean;
  readonly layout: Layout;
  constructor(layout: Layout) { this.layout = layout; [this.x, this.z] = layout.spawn; }

  look(yaw: number, pitch: number) {
    this.yaw += yaw;
    this.pitch = clamp(this.pitch + pitch, -0.19, 0.8);
  }

  step(right: number, forward: number, trot: boolean, dt: number, autoTrot=false) {
    let dx = right * Math.cos(this.yaw) - forward * Math.sin(this.yaw);
    let dz = -forward * Math.cos(this.yaw) - right * Math.sin(this.yaw);
    if (right || forward) this.target = undefined;
    if (this.target) { dx = this.target[0] - this.x; dz = this.target[1] - this.z; }
    const length = Math.hypot(dx, dz);
    let pace=trot ? 3.6 : 1.6;
    if (autoTrot && this.target && !trot) {
      // Ease back to a walk before each bend or chair, then accelerate over
      // a quarter second in the next aisle. Manual input already cleared target.
      const t=clamp((length-.7)/1.8,0,1);
      pace=Math.min(1.6+2*t*t*(3-2*t),Math.max(1.6,this.speed)+8*dt);
    }
    this.speed = 0;
    if (length < 0.01) { this.target = undefined; return; }
    const stride = Math.min(pace * dt, this.target ? length : Infinity);
    const scale = stride / (this.target ? length : Math.max(1, length));
    const clear = (x: number, z: number) => this.canEnter?.(x,z)!==false && !this.layout.colliders.some(([l,b,r,t]) =>
      x > l - 0.32 && x < r + 0.32 && z > b - 0.32 && z < t + 0.32);
    const [left, bottom, rightEdge, top] = this.layout.bounds;
    const nextX = clamp(this.x + dx * scale, left + 0.32, rightEdge - 0.32);
    const nextZ = clamp(this.z + dz * scale, bottom + 0.32, top - 0.32);
    const fromX = this.x, fromZ = this.z;
    if (clear(nextX, this.z)) this.x = nextX;
    if (clear(this.x, nextZ)) this.z = nextZ;
    this.speed = Math.hypot(this.x - fromX, this.z - fromZ) / dt;
    if (this.speed < 0.001) { this.target = undefined; return; }
    if (autoTrot && this.target && Math.hypot(this.target[0]-this.x,this.target[1]-this.z)<.01) this.target=undefined;
    this.facing += turn(this.facing, Math.atan2(dx, dz)) * (1 - Math.exp(-14 * dt));
  }

  /** Clip the entire shoulder-to-lens segment. The margin covers the near plane. */
  armFraction(dx: number, dz: number) {
    const [l,b,r,t] = this.layout.bounds;
    let nearest = 1;
    if (dx) nearest = Math.min(nearest, ((dx > 0 ? r - 0.14 : l + 0.14) - this.x) / dx);
    if (dz) nearest = Math.min(nearest, ((dz > 0 ? t - 0.14 : b + 0.14) - this.z) / dz);
    for (const [l,b,r,t] of this.layout.colliders) {
      const nearX = dx ? (l - 0.14 - this.x) / dx : -Infinity, farX = dx ? (r + 0.14 - this.x) / dx : Infinity;
      const nearZ = dz ? (b - 0.14 - this.z) / dz : -Infinity, farZ = dz ? (t + 0.14 - this.z) / dz : Infinity;
      if ((!dx && (this.x < l - 0.14 || this.x > r + 0.14)) || (!dz && (this.z < b - 0.14 || this.z > t + 0.14))) continue;
      const enter = Math.max(0, Math.min(nearX, farX), Math.min(nearZ, farZ));
      if (enter <= Math.min(Math.max(nearX, farX), Math.max(nearZ, farZ))) nearest = Math.min(nearest, enter);
    }
    return clamp(nearest, 0, 1);
  }
}
