import { afterEach, describe, expect, it, vi } from 'vitest';
import * as manifest from '@/modules/servers/serverManifest';
import { lorenciaRing, RING } from './ring';

const at = (id: number, x: number, y: number) => ({ id, pos: { x: x * 100, y: y * 100, z: 0 }, rot: { x: 0, y: 0, z: 0 }, scale: 1 });

describe('the Lorencia ring', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is not there unless the world asks for it', () => {
    expect(lorenciaRing()).toBeNull();
  });

  it('takes the fountain out, only the fountain, and frees its tiles', () => {
    vi.spyOn(manifest, 'serverSetting').mockImplementation(key => key === 'lorenciaRing');
    const edit = lorenciaRing()!;
    // The spout, a corner block and a side wall of the fountain; a fence and grass elsewhere.
    expect([at(105, 141, 128), at(127, 139.5, 126.5), at(83, 143, 128)].every(edit.drop)).toBe(true);
    expect([at(83, 147, 124), at(20, 142.2, 125.4)].some(edit.drop)).toBe(false);
    expect(edit.clear).toEqual([{ x: RING.x, y: RING.y, w: RING.size, h: RING.size, flags: 0x0001 | 0x0004 }]);
  });

  it('rings the square with fences and a street light on each corner, no bigger than the fountain', () => {
    vi.spyOn(manifest, 'serverSetting').mockImplementation(key => key === 'lorenciaRing');
    const { add } = lorenciaRing()!;
    const lights = add.filter(o => o.id === 90);
    expect(lights).toHaveLength(4);
    for (const o of add) {
      expect(o.pos.x / 100).toBeGreaterThanOrEqual(RING.x);
      expect(o.pos.x / 100).toBeLessThanOrEqual(RING.x + RING.size);
      expect(o.pos.y / 100).toBeGreaterThanOrEqual(RING.y);
      expect(o.pos.y / 100).toBeLessThanOrEqual(RING.y + RING.size);
    }
  });
});
