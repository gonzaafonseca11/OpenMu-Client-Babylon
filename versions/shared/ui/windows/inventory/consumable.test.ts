import { describe, expect, it } from 'vitest';
import { isConsumable } from './consumable';

const at = (group: number, num: number) => ({ group, num }) as Parameters<typeof isConsumable>[0];

describe('what a right click in the bag uses', () => {
  it('drinks the potions, apples, antidotes, scrolls and the stat potions', () => {
    for (const [g, n] of [[14, 0], [14, 3], [14, 10], [14, 35], [14, 40]]) expect(isConsumable(at(g, n)), `${g}/${n}`).toBe(true);
  });

  it('uses the Invitation to Santa Village, which takes the player to the village', () => {
    expect(isConsumable(at(13, 66))).toBe(true);
  });

  it('leaves the rest to equip or to its own window', () => {
    for (const [g, n] of [[14, 13], [14, 11], [13, 37], [13, 65], [12, 30], [0, 0]]) expect(isConsumable(at(g, n)), `${g}/${n}`).toBe(false);
  });
});
