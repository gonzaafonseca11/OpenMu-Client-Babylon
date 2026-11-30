import { describe, expect, it } from 'vitest';
import { ITEM_ICON_SCALE, SMALL_WING_ICON_SCALE } from './index';

// The small wings draw a bigger wing's model in fewer squares: their own, smaller icon scale.
describe('the small wings\' icon scale', () => {
  it('is set for 12/130-135 and smaller than the wing whose model they draw', () => {
    for (const [small, first] of [[131, 41], [132, 0], [133, 1], [134, 2], [130, 30]]) {
      const big = ITEM_ICON_SCALE[first === 30 ? '13_30' : `12_${first}`];
      expect(SMALL_WING_ICON_SCALE[`12_${small}`]).toBeLessThanOrEqual(big);
    }
    expect(SMALL_WING_ICON_SCALE['12_135']).toBeGreaterThan(0);
  });
});
