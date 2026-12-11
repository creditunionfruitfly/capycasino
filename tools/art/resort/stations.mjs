import { Box3, Vector3 } from 'three';

const round = v => Number(v.toFixed(4));

export function startStation(model, kind, aim) {
  // Model.face supplies the same transformed vertices that go into the render mesh.
  const box = new Box3();
  model.stationBox = box;
  const target = new Vector3(...aim).applyMatrix4(model.matrix).toArray();
  const seats = [];
  return {
    kind, box, target, seats,
    seat(x, z, yaw) {
      model.stationBox = undefined; // The body, cushion and chair back have separate pick regions.
      const p = new Vector3(x, 0, z).applyMatrix4(model.matrix);
      const f = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(model.matrix);
      seats.push({ position: [p.x, p.z], yaw: Math.atan2(f.x, f.z) });
    },
  };
}

export function placeStation(station, label, id, x = 0, z = 0) {
  const { box, target, seats, kind } = station;
  const translate = ([px, py, pz]) => [px + x, py, pz + z].map(round);
  const bounds = [...translate(box.min.toArray()), ...translate(box.max.toArray())];
  // Limit table picks to the rail/felt and terminal picks to the control console.
  if (kind === 'table') bounds[1] = .84;
  if (kind === 'booth') bounds[1] = .04; // Keep the floor beneath the open bench dark.
  return { id, label, kind, bounds, target: translate(target), seats: seats.map(s => ({
    position: [s.position[0] + x, s.position[1] + z].map(round), yaw: round(s.yaw),
  })) };
}

export function setExits({ stations, colliders, bounds }) {
  // Stay in interaction range, beyond the backrest and outside inflated floor colliders.
  const margin = .38;
  const clear = (x, z) => x > bounds[0]+margin && z > bounds[1]+margin
    && x < bounds[2]-margin && z < bounds[3]-margin
    && colliders.every(([x0,z0,x1,z1]) => x < x0-margin || x > x1+margin || z < z0-margin || z > z1+margin);
  // A lobby pier meets the outer end of the Keno bench. Keep the pick/glow box
  // inside the unobstructed upholstery, including a centimetre for the pier rim.
  for (const station of stations.filter(s => s.kind === 'booth')) {
    const b = station.bounds;
    for (const [x0,z0,x1,z1] of colliders) {
      if (z0 >= b[5] || z1 <= b[2]) continue;
      if (x0 > b[0] && x0 < b[3] && x1 >= b[3]) b[3] = round(x0-.015);
      if (x1 > b[0] && x1 < b[3] && x0 <= b[0]) b[0] = round(x1+.015);
    }
  }
  for (const { id, seats, kind } of stations) for (const seat of seats) {
    const [x,z] = seat.position;
    for (const angle of [0,.3,-.3,.6,-.6,.95,-.95,1.25,-1.25]) {
      for (const distance of [.95,1.1,1.28,1.46]) {
        const a = seat.yaw + angle + (kind === 'booth' ? Math.PI : 0);
        const point = [x - distance*Math.sin(a), z - distance*Math.cos(a)].map(round);
        if (clear(...point)) { seat.exit = point; break; }
      }
      if (seat.exit) break;
    }
    if (!seat.exit) throw Error('No accessible seat exit at ' + id + ' ' + seat.position);
  }
}
