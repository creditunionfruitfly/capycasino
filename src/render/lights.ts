import { Color, Vector3 } from 'three';
export interface RankedLight { id: number; position: Vector3; color: Color; intensity: number; range: number }
export const tiers = {
  desktop: { lights: 8, scale: 1, frameMs: 16.7 },
  phone: { lights: 4, scale: 0.8, frameMs: 16.7 },
  low: { lights: 4, scale: 0.65, frameMs: 33.3 },
} as const;
/** Stable slots let outgoing lights fade for 0.25s without exceeding the tier's N uniforms. */
export class LightRanker {
  readonly slots: { light: RankedLight | undefined; weight: number }[];
  constructor(count: number) {
    this.slots = Array.from({ length: count }, () => ({ light: undefined, weight: 0 }));
  }
  update(lights: readonly RankedLight[], at: Vector3, dt: number): void {
    const wanted = [...lights].sort((a, b) =>
      b.intensity / Math.max(0.01, b.position.distanceToSquared(at))
      - a.intensity / Math.max(0.01, a.position.distanceToSquared(at)) || a.id - b.id
    ).slice(0, this.slots.length);
    for (const slot of this.slots) {
      if (slot.light && !wanted.includes(slot.light)) {
        slot.weight = Math.max(0, slot.weight - Math.max(0, dt) / 0.25);
        if (slot.weight === 0) slot.light = undefined;
      }
    }
    for (const slot of this.slots) {
      if (!slot.light) slot.light = wanted.find(light => !this.slots.some(other => other.light === light));
      if (slot.light && wanted.includes(slot.light)) slot.weight = Math.min(1, slot.weight + Math.max(0, dt) / 0.25);
    }
  }
}
