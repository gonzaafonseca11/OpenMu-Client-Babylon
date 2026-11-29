import { describe, expect, it } from 'vitest';
import { editObjects, editTerrain, type MapEdit } from './mapEdits';

const at = (id: number, x: number, y: number) => ({ id, pos: { x, y, z: 0 }, rot: { x: 0, y: 0, z: 0 }, scale: 1 });

const edit: MapEdit = {
  drop: o => o.id === 105,
  add: [at(90, 100, 100)],
  flags: [
    { x: 1, y: 1, w: 2, h: 1, flags: 5, set: false },
    { x: 2, y: 1, w: 1, h: 1, flags: 4, set: true },
  ],
  floor: [{ x: 1, y: 1, w: 1, h: 1, tile: 4 }],
};

describe('a map edit', () => {
  it('drops the objects it names and adds its own', () => {
    expect(editObjects(edit, [at(105, 1, 1), at(20, 2, 2)]).map(o => o.id)).toEqual([20, 90]);
  });

  it('sets and clears tile flags in order and lays its floor with no blend', () => {
    const i = (x: number, y: number) => y * 256 + x;
    const attributes = new Uint16Array(256 * 256).fill(5);
    const layer1 = new Uint8Array(256 * 256).fill(3);
    const layer2 = new Uint8Array(256 * 256).fill(2);
    const alpha = new Uint8Array(256 * 256).fill(200);
    editTerrain(edit, { attributes, layer1, layer2, alpha });
    expect([attributes[i(1, 1)], attributes[i(2, 1)], attributes[i(3, 1)]]).toEqual([0, 4, 5]);
    expect([layer1[i(1, 1)], layer2[i(1, 1)], alpha[i(1, 1)]]).toEqual([4, 255, 0]);
    expect([layer1[i(2, 1)], layer2[i(2, 1)], alpha[i(2, 1)]]).toEqual([3, 2, 200]);
  });
});
