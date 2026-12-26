import { lightVolume, type LightScene } from './light-volume.ts';

self.onmessage = ({data}: MessageEvent<LightScene>) => {
  const result = lightVolume(data);
  self.postMessage(result, {transfer:[result.cells.buffer,result.lamps.buffer,result.near.buffer]});
};
