import type { Layout, Rect } from './navigation.ts';

export type Point = [number, number];
const margin = 0.32; // The Walker has a 0.32 m radius.

export function pathLength(path: Point[]) {
  let metres=0;
  for (let i=1;i<path.length;i++) {
    const [x,z]=path[i-1]!, [u,v]=path[i]!;
    metres+=Math.hypot(x-u,z-v);
  }
  return metres;
}

function crosses([x,z]: Point, [u,v]: Point, [l,b,r,t]: Rect) {
  const dx = u-x, dz = v-z;
  if (Math.max(x,u) < l-margin || Math.min(x,u) > r+margin ||
      Math.max(z,v) < b-margin || Math.min(z,v) > t+margin) return false;
  const a = dx ? (l-margin-x)/dx : -Infinity, c = dx ? (r+margin-x)/dx : Infinity;
  const e = dz ? (b-margin-z)/dz : -Infinity, f = dz ? (t+margin-z)/dz : Infinity;
  return Math.max(0,Math.min(a,c),Math.min(e,f)) <= Math.min(1,Math.max(a,c),Math.max(e,f));
}

/** Direct approaches are common. Build the aisle grid lazily when a fixture blocks one. */
export function seatPaths(layout: Layout) {
  const [left,bottom,right,top] = layout.bounds, spacing = 0.5;
  const width = Math.ceil((right-left)/spacing), height = Math.ceil((top-bottom)/spacing);
  const clear = (from: Point, to: Point) => !layout.colliders.some(rect=>crosses(from,to,rect));
  const point = (id: number): Point => [left+(id%width+.5)*spacing,bottom+(Math.floor(id/width)+.5)*spacing];
  let open: Uint8Array | undefined;
  function nearby(p: Point) {
    const cx = Math.floor((p[0]-left)/spacing), cz = Math.floor((p[1]-bottom)/spacing);
    const result: number[] = [];
    for (let z=cz-1;z<=cz+1;z++) for (let x=cx-1;x<=cx+1;x++) {
      const id = z*width+x;
      if (x>=0 && x<width && z>=0 && z<height && open![id] && clear(p,point(id))) result.push(id);
    }
    return result;
  }
  function aisleGrid() {
    const cells=new Uint8Array(width*height).fill(1);
    function block(l: number,b: number,r: number,t: number) {
      const x0=Math.max(0,Math.ceil((l-left)/spacing-.5)), x1=Math.min(width-1,Math.floor((r-left)/spacing-.5));
      const z0=Math.max(0,Math.ceil((b-bottom)/spacing-.5)), z1=Math.min(height-1,Math.floor((t-bottom)/spacing-.5));
      if (x1>=x0) for (let z=z0;z<=z1;z++) cells.fill(0,z*width+x0,z*width+x1+1);
    }
    block(left,bottom,left+margin,top); block(right-margin,bottom,right,top);
    block(left,bottom,right,bottom+margin); block(left,top-margin,right,top);
    for (const [l,b,r,t] of layout.colliders) block(l-margin,b-margin,r+margin,t+margin);
    return cells;
  }
  return {clear, route(from: Point,to: Point): Point[] | undefined {
    if (clear(from,to)) return [to];
    open ??= aisleGrid();
    const previous = new Int32Array(open.length).fill(-1), queue = nearby(from), ends = new Set(nearby(to));
    if (!ends.size) return;
    for (const id of queue) previous[id] = id;
    for (let head=0;head<queue.length;head++) {
      const id=queue[head]!;
      if (ends.has(id)) {
        const path: Point[] = [to];
        let child=point(id);
        for (let at=id;;at=previous[at]!) {
          const next=point(at);
          if (!clear(next,path[path.length-1]!)) path.push(child);
          child=next;
          if (previous[at]===at) {
            if (!clear(from,path[path.length-1]!)) path.push(next);
            return path.reverse();
          }
        }
      }
      // A fixture expanded by the player's diameter is wider than one grid step,
      // so adjacent clear cells along either axis share a clear segment.
      for (const next of [id-1,id+1,id-width,id+width]) {
        if (open[next] && previous[next]===-1) { previous[next]=id; queue.push(next); }
      }
    }
  }};
}
