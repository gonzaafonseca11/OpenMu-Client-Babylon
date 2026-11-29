import { describe, expect, it } from 'vitest';
import { applyMapEdit, type MapEdit } from './mapEdits';

const at = (id: number, x: number, y: number) => ({ id, pos: { x, y, z: 0 }, rot: { x: 0, y: 0, z: 0 }, scale: 1 });

describe('applyMapEdit', () => {
  it('drops the objects the edit names, adds its own and clears its tiles', () => {
    const edit: MapEdit = {
      drop: o => o.id === 105,
      add: [at(90, 100, 100)],
      clear: [{ x: 139, y: 126, w: 4, h: 4, flags: 5 }],
    };
    const cleared: unknown[] = [];
    const objects = applyMapEdit(edit, [at(105, 1, 1), at(20, 2, 2)], (...args) => void cleared.push(args));
    expect(objects.map(o => o.id)).toEqual([20, 90]);
    expect(cleared).toEqual([[139, 126, 4, 4, 5, false]]);
  });
});
