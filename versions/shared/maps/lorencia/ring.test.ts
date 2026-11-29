import { afterEach, describe, expect, it, vi } from 'vitest';
import * as manifest from '@/modules/servers/serverManifest';
import { editTerrain } from '@/controllers/terrain/mapEdits';
import { lorenciaRing, RING, RING_DISC } from './ring';

const at = (id: number, x: number, y: number) => ({ id, pos: { x: x * 100, y: y * 100, z: 0 }, rot: { x: 0, y: 0, z: 0 }, scale: 1 });
const SAFE = 0x0001;
const NO_MOVE = 0x0004;

/** The town's tiles after the edit, from a town that is all safe zone with the fountain blocked. */
function tiles() {
  const attributes = new Uint16Array(256 * 256).fill(SAFE);
  for (let y = 126; y < 130; y++) for (let x = 139; x < 143; x++) attributes[y * 256 + x] = SAFE | NO_MOVE;
  editTerrain(lorenciaRing()!, { attributes, layer1: new Uint8Array(256 * 256), layer2: new Uint8Array(256 * 256), alpha: new Uint8Array(256 * 256) });
  return (x: number, y: number) => attributes[y * 256 + x];
}

describe('the Lorencia ring', () => {
  afterEach(() => vi.restoreAllMocks());
  const on = () => vi.spyOn(manifest, 'serverSetting').mockImplementation(key => key === 'lorenciaRing');

  it('is not there unless the world asks for it', () => {
    expect(lorenciaRing()).toBeNull();
  });

  it('takes the fountain and the grass in it out, nothing around it', () => {
    on();
    const { drop } = lorenciaRing()!;
    expect([at(105, 141, 128), at(127, 139.5, 126.5), at(83, 143, 128), at(23, 141.5, 128)].every(drop)).toBe(true);
    expect([at(83, 147, 124), at(84, 137, 122.5), at(82, 136.5, 123.5)].some(drop)).toBe(false);
  });

  it('lays Elbeland\'s round floor in four quarters on the fountain, without its crystal tower', () => {
    on();
    const { add } = lorenciaRing()!;
    expect(add.map(o => [o.id, o.pos.x / 100, o.pos.y / 100, o.rot.z])).toEqual([0, 90, 180, 270].map(r => [RING_DISC, RING.x, RING.y, r]));
  });

  it('frees the round floor of the safe zone and the fountain\'s block, and leaves the town around it safe', () => {
    on();
    const flag = tiles();
    // The middle, the fountain's old tiles and a tile at the edge of the circle are open ground.
    expect([flag(141, 128), flag(139, 126), flag(137, 128), flag(141, 131)]).toEqual([0, 0, 0, 0]);
    // Past the radius (a corner of the square around it) the town is still safe.
    expect([flag(137, 124), flag(144, 131), flag(141, 133)]).toEqual([SAFE, SAFE, SAFE]);
  });
});
