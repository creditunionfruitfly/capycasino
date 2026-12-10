import { describe, expect, it } from 'vitest';
import { makeAssetUrl } from '../../src/core/asset-url.ts';

const manifest = { 'art/capy/clover_lod0.glb': '3f9c1a2b7d0e' };

describe('makeAssetUrl', () => {
  it('prefixes the base path and appends the content hash', () => {
    expect(makeAssetUrl('/capycasino/', manifest, 'art/capy/clover_lod0.glb')).toBe(
      '/capycasino/assets/art/capy/clover_lod0.glb?v=3f9c1a2b7d0e',
    );
  });

  it('works under a snapshot or decoy base', () => {
    expect(makeAssetUrl('/capycasino/m3/', manifest, 'art/capy/clover_lod0.glb')).toMatch(/^\/capycasino\/m3\/assets\//);
    expect(makeAssetUrl('/capycasino/base-check', manifest, 'art/capy/clover_lod0.glb')).toMatch(
      /^\/capycasino\/base-check\/assets\//,
    );
  });

  it('ignores a leading slash or ./ in the asset path', () => {
    expect(makeAssetUrl('/', manifest, '/art/capy/clover_lod0.glb')).toBe(makeAssetUrl('/', manifest, './art/capy/clover_lod0.glb'));
  });

  it('throws on a file that is not in public/assets/', () => {
    expect(() => makeAssetUrl('/capycasino/', manifest, 'art/missing.glb')).toThrow(/Unknown asset/);
  });
});
