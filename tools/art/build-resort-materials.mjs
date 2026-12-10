import tiles from '../../src/render/shaders/resort-tiles.json' with { type: 'json' };
import { png, writeAsset } from './resort/assets.mjs';
import './resort/player.mjs';

const TAU = 2 * Math.PI;
const sin = v => Math.sin(v * TAU);
const cos = v => Math.cos(v * TAU);
const fract = v => v - Math.floor(v);
const wrap = v => fract(v + .5) - .5;
const oval = (x, y, a, b) => (x / a) ** 2 + (y / b) ** 2 < 1;
const gray = (value, height) => [value, value, value, height];
const noise = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
const carpetColors = [[76,30,40], [106,49,55], [164,114,74], [222,166,91], [92,125,93], [44,61,53]];
function carpet(u, v) {
  const diagonal = Math.abs(wrap(u + v)) + Math.abs(wrap(u - v));
  let ink = diagonal < .47 ? 1 : 0;
  if (Math.abs(diagonal - .48) < .012 || Math.abs(diagonal - .54) < .006) ink = 2;
  const x = wrap(u), y = wrap(v);
  // Lily pad and a yuzu with its leaf at the lattice intersections.
  if (oval(x,y,.116,.082) && !(x > .015 && Math.abs(y + x * .3) < x * .27)) ink = 4;
  const a = wrap(u - .5), b = wrap(v - .5);
  if (oval(a,b,.075,.064)) ink = 3;
  if (oval(a - .041,b + .069,.04,.017)) ink = 4;
  // Blunt-nosed seated capy cameo in alternating diamond medallions.
  const h = wrap(u - .5), k = wrap(v);
  if (oval(h + .017,k + .005,.087,.053) || oval(h - .056,k + .033,.051,.031)
    || oval(h - .037,k + .06,.014,.015) || oval(h - .071,k + .023,.051,.02)
    || oval(h + .052,k - .041,.032,.014) || oval(h - .05,k - .039,.018,.017)) ink = 3;
  if (oval(h - .075,k + .041,.006,.005)) ink = 5;
  const woven = sin(u*80)*cos(v*64);
  return [...carpetColors[ink].map(c => c + woven*3), 116 + 28*woven + 8*ink];
}
function sample(name, u, v) {
  const n = noise(Math.floor(u*96), Math.floor(v*96)) - .5;
  const fiber = sin(24*u + .18*sin(12*v))*cos(31*v);
  const r = Math.hypot(u-.5, v-.5);
  switch (name) {
    case 'felt': return gray(239 + 9*fiber + 6*n, 128+74*fiber+32*n);
    case 'brass': case 'gold': case 'chrome': {
      const brush = sin(54*v + .07*sin(3*u))*.7 + sin(19*v)*.3;
      return gray(236+8*brush+4*n, 128+62*brush);
    }
    case 'neon': return gray(252+2*cos(2*u), 128+12*cos(2*u)+8*cos(v));
    case 'glass': return gray(247+4*sin(u+v), 128+22*sin(u+v+.08*cos(v)));
    case 'crystal': { const cut = Math.abs(wrap(3*u+2*v)) + Math.abs(wrap(3*u-2*v)); return gray(222+31*cut, 57+154*cut); }
    case 'marble': {
      const vein = Math.abs(wrap(u+2*v+.14*sin(u-v)+.035*sin(4*v+u)+.017*sin(8*v)));
      const line = Math.exp(-vein*52), cloud = Math.cos(vein*18);
      return [246-64*line+5*cloud,239-72*line+7*cloud,225-68*line+8*cloud,143-33*line+4*cloud];
    }
    case 'carpet': return carpet(u,v);
    case 'chips': {
      const angle = Math.atan2(v-.5,u-.5)/TAU;
      if (r > .36 && cos(8*angle) > .42 || Math.abs(r-.32)<.011) return [243,222,164,171];
      if (r < .29) return oval(u-.49,v-.51,.15,.086)||oval(u-.61,v-.47,.077,.052) ? [81,53,37,162] : [221,177,104,117];
      return [146,47,61,131+7*fiber];
    }
    case 'cards': {
      // Neutral ivory card stock; suit/rank geometry owns the four-color deck.
      const border = Math.min(u,1-u,v,1-v);
      return gray(border>.045 && border<.053 ? 201 : 251+2*n, 132+20*fiber);
    }
    case 'water': { const wave = sin(3*u+2*v+.24*sin(3*v))+ .5*cos(4*v-u); return gray(235+10*wave,128+77*wave); }
    case 'steam': { const w = sin(u+2*v+.28*cos(2*u))*.5 + cos(2*u-v)*.5; return gray(237+17*w,128+98*w); }
    case 'wood': { const grain = sin(9*v+.6*sin(u+.3*cos(2*v))+.08*sin(5*u)); return gray(218+20*grain+7*n,130+61*grain+9*n); }
    case 'enamel': return gray(248+2*fiber,128+11*fiber+5*n);
    case 'plaster': return gray(238+5*n+3*sin(3*u+2*v),128+76*n+12*fiber);
    case 'foliage': { const vein = Math.exp(-Math.abs(wrap(8*u-Math.abs(wrap(v))*8))*28); return gray(225+24*vein,110+93*vein); }
    case 'stone': { const speck = 17*n+7*cos(3*u-v); return gray(230+speck,128+speck*4); }
    case 'leather': { const pore = Math.abs(sin(23*u+.13*sin(29*v))*sin(19*v+.16*cos(17*u))); return gray(226+17*pore,96+95*pore); }
    case 'screen': {
      const col = Math.floor(u*3), x = fract(3*u)-.5, y = v-.5;
      if (v<.115 || v>.885) {
        const fan = Math.abs(wrap(u*8)) + 2*Math.min(v,1-v);
        return Math.abs(fan-.31)<.026 ? [236,174,69,147] : [57,33,51,115];
      }
      if (Math.abs(x)>.45 || v<.137 || v>.863) return [219,161,73,153];
      const fruit = (col === 1 ? oval(x,y,.33,.19) : oval(x,y,.36,.17)) && !(col===2 && x>0 && Math.abs(y)<x*.22);
      if (fruit) return col===0 ? [255,184,62,151] : col===1 ? [248,100,106,145] : [129,222,147,145];
      if (oval(x-.12,y+.18,.17,.045)) return [132,194,114,141];
      return [31 + 13*cos(v-.5),68+14*cos(v-.5),74+15*cos(v-.5),114+4*cos(45*v)];
    }
  }
}
function probe(face, u, v) {
  // Rays from the center of an original Deco room meet its ceiling, sconces,
  // paneled walls, lit clerestory and carpet. Cube order is +X,-X,+Y,-Y,+Z,-Z.
  const a = 2*u-1, b = 1-2*v;
  const [x,y,z] = [[1,b,-a],[-1,b,a],[a,1,-b],[a,-1,b],[a,b,1],[-a,b,-1]][face];
  const t = Math.min(8/Math.abs(x), (y>0?3:2)/Math.abs(y),11/Math.abs(z));
  const X = x*t, Y = y*t, Z = z*t;
  if (Y>2.99) {
    const lamp = Math.hypot(wrap(X/4)*4,wrap(Z/4)*4);
    return lamp<.52 ? [250,220,161,255] : lamp<.68 ? [152,117,62,255] : [113,83,69,255];
  }
  if (Y < -1.99) return [82,39,47,255];
  const panel = Math.abs(wrap((Math.abs(X)>7.99 ? Z:X)/3));
  if (Y>1.25 && Y<2.4 && panel<.32) return [224,179,118,255];
  if (panel>.465 || Math.abs(Y-.15)<.07) return [171,124,71,255];
  return Y>.18 ? [144,96,75,255] : [75,45,43,255];
}

for (const [tier, size] of [['desktop',256],['phone',128]]) {
  const gutter = size/32;
  const tileUv = x => fract(((x % size)+.5-gutter)/(size-2*gutter));
  const atlas = png(size*4, size*5, (x,y) => sample(tiles[Math.floor(y/size)*4+Math.floor(x/size)],tileUv(x),tileUv(y)));
  const cube = png(size*6, size, (x,y) => probe(Math.floor(x/size),((x%size)+.5)/size,(y+.5)/size));
  for (const [id, bytes] of [['surfaces',atlas],['reflections',cube]]) {
    writeAsset(`${id}-${tier}.png`,bytes,'Original resort material studies and Deco light probe','tools/art/build-resort-materials.mjs');
  }
}
