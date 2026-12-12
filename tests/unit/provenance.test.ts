import { describe, expect, it } from 'vitest';
import { checkSidecar } from '../../tools/provenance/sidecar.ts';

const licenses = new Set(['original', 'CC0-1.0']);

const valid = [
  'source: Original chip contact',
  'tool: tools/audio/make-station-foley.py',
  'date: 2026-10-20',
  'license: original',
  'author_role: composer',
].join('\n');

describe('checkSidecar', () => {
  it('accepts a complete sidecar', () => {
    expect(checkSidecar(valid, licenses)).toEqual([]);
  });

  it('names each missing field', () => {
    expect(checkSidecar('source: Blender', licenses)).toEqual([
      'needs "tool"',
      'needs "date"',
      'needs "license"',
      'needs "author_role"',
    ]);
  });

  it('rejects licenses outside the allowlist, bad dates and unknown roles', () => {
    const text = valid.replace('original', 'CC-BY-NC-4.0').replace('2026-10-20', '20 Oct').replace('composer', 'intern');
    expect(checkSidecar(text, licenses)).toEqual([
      '"date" must be YYYY-MM-DD',
      'license "CC-BY-NC-4.0" is not in tools/provenance/allowlist.yaml',
      'author_role must be one of owner, master, engine, artist, composer, third-party',
    ]);
  });

  it('reports broken YAML instead of throwing', () => {
    expect(checkSidecar('source: [unclosed', licenses)[0]).toMatch(/not valid YAML/);
    expect(checkSidecar('- a list', licenses)).toEqual(['must be a YAML mapping']);
  });
});
