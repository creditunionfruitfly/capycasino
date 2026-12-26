import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

export function writeAsset(name, data, source, tool, date = '2026-12-10') {
  const dir = 'public/assets/art/resort';
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + '/' + name, data);
  writeFileSync(dir + '/' + name + '.prov.yaml',
    `source: ${source}\ntool: ${tool}\ndate: '${date}'\nlicense: original\nauthor_role: artist\n`);
}

// RGBA PNG with a horizontal predictor for the linework and height fields.
export function png(width, height, pixel) {
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const start = (width * 4 + 1) * y;
    rows[start] = 1;
    const last = [0, 0, 0, 0];
    for (let x = 0; x < width; x++) {
      const rgba = pixel(x, y);
      for (let c = 0; c < 4; c++) {
        const value = Math.round(Math.max(0, Math.min(255, rgba[c])));
        rows[start + 1 + x * 4 + c] = value - last[c];
        last[c] = value;
      }
    }
  }
  const uint = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
  function chunk(name, payload) {
    const bytes = Buffer.concat([Buffer.from(name), payload]);
    return Buffer.concat([uint(payload.length), bytes, uint(crc32(bytes))]);
  }
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR', Buffer.concat([uint(width), uint(height), Buffer.from([8,6,0,0,0])])),
    chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
