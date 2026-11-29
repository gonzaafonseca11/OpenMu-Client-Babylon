import { afterEach, describe, expect, it, vi } from 'vitest';
import * as manifest from '@/modules/servers/serverManifest';
import { editTerrain } from '@/controllers/terrain/mapEdits';
import { lorenciaRing, lorenciaTiles, RING, RING_GUARD, RING_PROPS, RING_TILES } from './ring';

const at = (id: number, x: number, y: number) => ({ id, pos: { x: x * 100, y: y * 100, z: 0 }, rot: { x: 0, y: 0, z: 0 }, scale: 1 });
const SAFE = 0x0001;
const NO_MOVE = 0x0004;

/** The ring's tiles after the edit, from a town that is all safe zone and the fountain blocked. */
function ringTiles() {
  const attributes = new Uint16Array(256 * 256).fill(SAFE);
  for (let y = 126; y < 130; y++) for (let x = 139; x < 143; x++) attributes[y * 256 + x] = SAFE | NO_MOVE;
  const layer1 = new Uint8Array(256 * 256).fill(3);
  editTerrain(lorenciaRing()!, { attributes, layer1, layer2: new Uint8Array(256 * 256), alpha: new Uint8Array(256 * 256) });
  return { flag: (x: number, y: number) => attributes[y * 256 + x], tile: (x: number, y: number) => layer1[y * 256 + x] };
}

describe('the Lorencia ring', () => {
  afterEach(() => vi.restoreAllMocks());
  const on = () => vi.spyOn(manifest, 'serverSetting').mockImplementation(key => key === 'lorenciaRing');

  it('is not there unless the world asks for it', () => {
    expect(lorenciaRing()).toBeNull();
  });

  it('takes the fountain out, only the fountain', () => {
    on();
    const { drop } = lorenciaRing()!;
    expect([at(105, 141, 128), at(127, 139.5, 126.5), at(83, 143, 128), at(23, 141.5, 128)].every(drop)).toBe(true);
    expect([at(83, 147, 124), at(84, 137, 122.5)].some(drop)).toBe(false);
  });

  it('is a 6x6 Lost Tower floor with no safe zone, walled but for the two middle tiles of each side', () => {
    on();
    const { flag, tile } = ringTiles();
    const { x, y, size } = RING;
    expect(size).toBe(6);
    expect([flag(x + 2, y + 2), flag(x + 3, y + 3)]).toEqual([0, 0]);
    // The railing blocks; the openings and the floor do not, and none is safe.
    expect([flag(x, y), flag(x + 1, y), flag(x + 4, y + size - 1), flag(x + size - 1, y + 1)]).toEqual([NO_MOVE, NO_MOVE, NO_MOVE, NO_MOVE]);
    expect([flag(x + 2, y), flag(x + 3, y + size - 1), flag(x, y + 2), flag(x + size - 1, y + 3)]).toEqual([0, 0, 0, 0]);
    expect([tile(x, y), tile(x + size - 1, y + size - 1), tile(x - 1, y), tile(x + 2, y + size)]).toEqual([9, 9, 3, 3]);
    // Outside, the town stays safe.
    expect(flag(x + 2, y - 2)).toBe(SAFE);
  });

  it('stands a Devias guard on each corner, blocking its tile', () => {
    on();
    const edit = lorenciaRing()!;
    const guards = edit.add.filter(o => o.id === RING_GUARD);
    expect(guards).toHaveLength(4);
    const { flag } = ringTiles();
    for (const g of guards) expect(flag(Math.floor(g.pos.x / 100), Math.floor(g.pos.y / 100)) & NO_MOVE).toBe(NO_MOVE);
  });

  it('puts a Lost Tower brazier on each corner of the railing, a guard beside it, and skulls by a body inside', () => {
    on();
    const { add } = lorenciaRing()!;
    const tile = (o: { pos: { x: number; y: number } }) => [Math.floor(o.pos.x / 100), Math.floor(o.pos.y / 100)];
    const { x, y, size } = RING;
    expect(add.filter(o => o.id === RING_PROPS.brazier).map(tile)).toEqual([[x, y], [x + size - 1, y], [x + size - 1, y + size - 1], [x, y + size - 1]]);
    expect(add.filter(o => o.id === RING_PROPS.body)).toHaveLength(1);
    expect(add.filter(o => o.id === RING_PROPS.skulls || o.id === RING_PROPS.skullPile).length).toBeGreaterThanOrEqual(4);
  });

  it('lays Lost Tower 7 stone, and lists its tiles only while the ring is on', () => {
    expect(lorenciaTiles(['a'])).toEqual(['a']);
    on();
    expect(lorenciaTiles(['a'])).toEqual(['a', ...RING_TILES]);
    expect(RING_TILES[0]).toBe('World5/TileGrass01');
  });
});
