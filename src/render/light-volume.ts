/** Only the secondary rays see this representation. The camera sees the actual
 * triangle meshes, including animation, at full resolution. All units are m. */
export interface LightMesh {
  vertices: Float32Array;
  indices: Uint16Array | Uint32Array;
  colors: Uint8Array;
  transforms: Float32Array;
  finish: string;
}

export interface Fixture {
  position: [number, number, number];
  color: number;
  range: number;
  intensity: number;
}

export interface LightScene {
  meshes: LightMesh[];
  lights: Fixture[];
  bounds: [number, number, number, number];
}

export function traceGrid([x, z, right, back]: LightScene['bounds']) {
  const scale = 5; // 20 cm cells, one metre of clearance around the shell
  const width = right - x + 2, depth = back - z + 2;
  return { origin: [x - 1, -1, z - 1] as const, scale, width, depth,
    nx: width * scale, ny: 10 * scale, nz: depth * scale };
}

type Grid = ReturnType<typeof traceGrid>;

// Store linear reflectance and an emission class. Vertex colors already
// contain the baked pool, but the carpet weave lives in a separate atlas.
function voxelize(grid: Grid, cells: Uint8Array, mesh: LightMesh) {
  const { vertices, colors, indices, transforms, finish } = mesh;
  const { origin, scale, nx, ny, nz } = grid;
  const emission = finish === 'neon' ? 255 : finish === 'screen' ? 92 : 1;
  const carpet = finish === 'carpet';
  const xyz = new Float32Array(vertices.length);
  function write(x: number, y: number, z: number, c: number) {
    if (x < 0 || x >= nx || y < 0 || y >= ny || z < 0 || z >= nz) return;
    const p = 4 * (Math.floor(x) + nx * (Math.floor(y) + ny * Math.floor(z)));
    if (cells[p+3]! > emission) return;
    cells[p]   = carpet ? 42 : colors[c]!;
    cells[p+1] = carpet ? 10 : colors[c+1]!;
    cells[p+2] = carpet ? 12 : colors[c+2]!;
    cells[p+3] = emission;
  }
  for (let offset = 0; offset < transforms.length; offset += 16) {
    const m = transforms.subarray(offset,offset+16);
    for (let i=0; i<vertices.length; i+=3) {
      const x=vertices[i]!, y=vertices[i+1]!, z=vertices[i+2]!;
      for (let k=0; k<3; k++) xyz[i+k] = scale*(x*m[k]! + y*m[4+k]! + z*m[8+k]! + m[12+k]! - origin[k]!);
    }
    // Rasterize along each triangle's dominant axis. Projected area bounds
    // the work even on the 52 m long, very thin ceiling and gallery strips.
    for (let i=0; i<indices.length; i+=3) {
      const a=3*indices[i]!, b=3*indices[i+1]!, c=3*indices[i+2]!;
      const ux=xyz[b]!-xyz[a]!, uy=xyz[b+1]!-xyz[a+1]!, uz=xyz[b+2]!-xyz[a+2]!;
      const vx=xyz[c]!-xyz[a]!, vy=xyz[c+1]!-xyz[a+1]!, vz=xyz[c+2]!-xyz[a+2]!;
      const dx=Math.abs(uy*vz-uz*vy), dy=Math.abs(uz*vx-ux*vz), dz=Math.abs(ux*vy-uy*vx);
      const k=dx>dy && dx>dz ? 0 : dy>dz ? 1 : 2, s=(k+1)%3, t=(k+2)%3;
      const x0=xyz[a+s]!, y0=xyz[a+t]!, x1=xyz[b+s]!, y1=xyz[b+t]!, x2=xyz[c+s]!, y2=xyz[c+t]!;
      const det=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);
      if (Math.abs(det)<1e-7) continue;
      const endX=Math.max(x0,x1,x2), endY=Math.max(y0,y1,y2);
      let written=false;
      for(let x=Math.floor(Math.min(x0,x1,x2))+.5; x<=endX; x++) {
        for(let y=Math.floor(Math.min(y0,y1,y2))+.5; y<=endY; y++) {
          const u=((x-x0)*(y2-y0)-(y-y0)*(x2-x0))/det;
          const v=((y-y0)*(x1-x0)-(x-x0)*(y1-y0))/det;
          if (u<0 || v<0 || u+v>1.000001) continue;
          write(xyz[a]!+ux*u+vx*v, xyz[a+1]!+uy*u+vy*v, xyz[a+2]!+uz*u+vz*v,a);
          written=true;
        }
      }
      // Keep thin luminous tubes visible to indirect rays.
      if (!written && emission > 1) write(xyz[a]!+(ux+vx)/3,xyz[a+1]!+(uy+vy)/3,xyz[a+2]!+(uz+vz)/3,a);
    }
  }
}

export function lightVolume(scene: LightScene) {
  const g = traceGrid(scene.bounds);
  const cells = new Uint8Array(4*g.nx*g.ny*g.nz);
  for (const batch of scene.meshes) voxelize(g,cells,batch);
  // A light list per square metre keeps the shader's work independent of the
  // fixture count. Zero is the black sentinel beyond the reach of any lamp.
  const lamps = new Float32Array((scene.lights.length+1)*8);
  const near = new Uint8Array(g.width*g.depth*4);
  if (scene.lights.length>255) throw Error('Too many fixtures for the light list');
  scene.lights.forEach(({position,color,intensity,range},i)=>{
    const linear = (v:number) => Math.pow((v&255)/255,2.2);
    lamps.set([...position,range,linear(color>>16),linear(color>>8),linear(color),intensity],8*(i+1));
  });
  for(let z=0; z<g.depth; z++) for(let x=0; x<g.width; x++) {
    const scores=[0,0,0,0], base=4*(x+g.width*z);
    scene.lights.forEach(({position:[lx,ly,lz],intensity,range},i)=>{
      const d2=(x+.5+g.origin[0]-lx)**2+(z+.5+g.origin[2]-lz)**2+(1-ly)**2;
      if(d2>range*range) return;
      const score=intensity/(1+d2);
      for(let k=0;k<4;k++) if(score>scores[k]!){
        for(let t=3;t>k;t--){scores[t]=scores[t-1]!;near[base+t]=near[base+t-1]!;}
        scores[k]=score; near[base+k]=i+1; break;
      }
    });
  }
  return {cells,lamps,near};
}
