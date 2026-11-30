import { describe, expect, it } from 'vitest';
import { bagNeeds, boxes, checkOrder, classSwap, classTarget, isCharacterName, ITEM_PACKS, itemCount, MASTER_PACK, planUnequip, PRODUCTS, RESET_PACKS } from './shop';

const CLASSES = [
  { number: 0, isMaster: false }, { number: 2, isMaster: false }, { number: 3, isMaster: true },
  { number: 4, isMaster: false }, { number: 6, isMaster: false }, { number: 7, isMaster: true },
  { number: 12, isMaster: false }, { number: 13, isMaster: true },
];
const ch = { level: 300, classNumber: 3, isMaster: true, masterBought: 0, family: 0 };

describe('site shop', () => {
  it('sells what the owner priced, in pesos and in USDT', () => {
    expect(PRODUCTS.resets).toMatchObject({ ars: 5000, usdt: 3 });
    expect(PRODUCTS.resets30).toMatchObject({ ars: 15000, usdt: 9 });
    expect(PRODUCTS.resets60).toMatchObject({ ars: 30000, usdt: 18 });
    expect(PRODUCTS.resets120).toMatchObject({ ars: 60000, usdt: 36 });
    expect([RESET_PACKS.resets, RESET_PACKS.resets30, RESET_PACKS.resets60, RESET_PACKS.resets120]).toEqual([10, 30, 60, 120]);
    expect(PRODUCTS.masterPoints).toMatchObject({ ars: 80000, usdt: 50 });
    expect(PRODUCTS.kundun5).toMatchObject({ ars: 50000, usdt: 30 });
    expect(PRODUCTS.kundun10).toMatchObject({ ars: 100000, usdt: 60 });
    expect(PRODUCTS.kundun20).toMatchObject({ ars: 200000, usdt: 120 });
    expect(['kundun', 'kundun5', 'kundun10', 'kundun20'].map(p => itemCount(p as never))).toEqual([1, 5, 10, 20]);
    expect(ITEM_PACKS.kundun5).toEqual([{ group: 14, number: 11, level: 12, count: 5 }]);
  });

  it('sells the jewel combos packed: 30 of each of the five jewels is one +2 pack each', () => {
    expect(PRODUCTS.jewels30).toMatchObject({ ars: 50000, usdt: 30 });
    expect(PRODUCTS.jewels60).toMatchObject({ ars: 100000, usdt: 60 });
    expect(PRODUCTS.jewels120).toMatchObject({ ars: 200000, usdt: 120 });
    // Packed Bless, Soul, Chaos, Life and Creation at +2 (30 jewels each).
    expect(ITEM_PACKS.jewels30).toEqual([
      { group: 12, number: 30, level: 2, count: 1 }, { group: 12, number: 31, level: 2, count: 1 }, { group: 12, number: 141, level: 2, count: 1 },
      { group: 12, number: 136, level: 2, count: 1 }, { group: 12, number: 137, level: 2, count: 1 },
    ]);
    expect([itemCount('jewels30'), itemCount('jewels60'), itemCount('jewels120')]).toEqual([5, 10, 20]);
    expect(itemCount('resets')).toBe(0);
    expect(MASTER_PACK).toBe(200);
    expect(PRODUCTS.masterReset).toMatchObject({ ars: 10000, usdt: 6 });
    expect(PRODUCTS.level).toMatchObject({ ars: 5000, usdt: 3 });
    expect(PRODUCTS.rename).toMatchObject({ ars: 10000, usdt: 6 });
    expect(PRODUCTS.classChange).toMatchObject({ ars: 15000, usdt: 9 });
    expect(PRODUCTS.kundun).toMatchObject({ ars: 10000, usdt: 6 });
  });

  it('accepts a level above the current one, up to 400', () => {
    expect(checkOrder('level', { level: 400 }, ch)).toEqual({ param: '400' });
    expect(checkOrder('level', { level: 300 }, ch)).toHaveProperty('error');
    expect(checkOrder('level', { level: 401 }, ch)).toHaveProperty('error');
    expect(checkOrder('level', { level: 350.5 }, ch)).toHaveProperty('error');
  });

  it('sells the 200 master points to third classes only, once per character', () => {
    expect(checkOrder('masterPoints', {}, ch)).toEqual({ param: '' });
    expect(checkOrder('masterPoints', {}, { ...ch, masterBought: 200 })).toHaveProperty('error');
    expect(checkOrder('masterPoints', {}, { ...ch, isMaster: false })).toHaveProperty('error');
    expect(checkOrder('masterReset', {}, { ...ch, isMaster: false })).toHaveProperty('error');
  });

  it('takes a new name of 3 to 10 letters or digits', () => {
    expect(isCharacterName('ZeRo2')).toBe(true);
    expect(isCharacterName('ab')).toBe(false);
    expect(isCharacterName('con espacio')).toBe(false);
    expect(isCharacterName('Ñandu')).toBe(false);
    expect(checkOrder('rename', { name: 'NuevoPj' }, ch)).toEqual({ param: 'NuevoPj' });
    expect(checkOrder('rename', { name: '<b>' }, ch)).toHaveProperty('error');
  });

  it('changes class to another family only', () => {
    expect(checkOrder('classChange', { family: 1 }, ch)).toEqual({ param: '1' });
    expect(checkOrder('classChange', { family: 0 }, ch)).toHaveProperty('error');
    expect(checkOrder('classChange', { family: 9 }, ch)).toHaveProperty('error');
  });

  it('keeps the stage: a third class becomes the new family\'s third class', () => {
    expect(classTarget(CLASSES, 3, 1)).toBe(7);
    expect(classTarget(CLASSES, 0, 1)).toBe(4);
    expect(classTarget(CLASSES, 2, 1)).toBe(6);
    // Magic Gladiator has two stages: a second class becomes its first, a third its master.
    expect(classTarget(CLASSES, 2, 3)).toBe(12);
    expect(classTarget(CLASSES, 7, 3)).toBe(13);
    expect(classTarget(CLASSES, 13, 0)).toBe(3);
    expect(classTarget(CLASSES, 12, 0)).toBe(0);
  });

  it('a class change takes the worn items off into free bag squares, or says there is no room', () => {
    // The bag starts at slot 12, 8 squares a row; a 2x3 armor and a 1x1 ring are worn, a 2x2 item sits in the corner.
    const bag = [{ slot: 12, width: 2, height: 2 }];
    expect(planUnequip(bag, [{ slot: 3, width: 2, height: 3 }, { slot: 10, width: 1, height: 1 }], 8)).toEqual([14, 16]);
    const full = Array.from({ length: 64 }, (_, i) => ({ slot: 12 + i, width: 1, height: 1 }));
    expect(planUnequip(full, [{ slot: 10, width: 1, height: 1 }], 8)).toBeNull();
    expect(planUnequip(bag, [], 8)).toEqual([]);
  });

  it('sells the gold Fenrir as a premium collaboration, and it needs a free 2x2 in the bag', () => {
    expect(PRODUCTS.fenrirGold).toMatchObject({ ars: 1_000_000, usdt: 630 });
    expect(bagNeeds('fenrirGold')).toEqual([{ slot: 0, width: 2, height: 2 }]);
    expect(bagNeeds('jewels30')).toHaveLength(5);
    expect(bagNeeds('resets')).toEqual([]);
    // A bag with only single free squares scattered has no room for it.
    const checkered = Array.from({ length: 32 }, (_, i) => ({ slot: 12 + i * 2, width: 1, height: 1 }));
    expect(planUnequip(checkered, bagNeeds('fenrirGold'), 8)).toBeNull();
    expect(planUnequip([], bagNeeds('fenrirGold'), 8)).toEqual([12]);
  });

  it('a box pack needs a free square for every box', () => {
    const almost = Array.from({ length: 60 }, (_, i) => ({ slot: 12 + i, width: 1, height: 1 }));
    expect(planUnequip(almost, boxes(4), 8)).toEqual([72, 73, 74, 75]);
    expect(planUnequip(almost, boxes(5), 8)).toBeNull();
  });

  it('a class change sets the new base stats and frees every point spent', () => {
    const swapped = classSwap({ strength: 1018, agility: 25, vitality: 120, energy: 10 }, { strength: 18, agility: 18, vitality: 15, energy: 30 }, { strength: 28, agility: 20, vitality: 25, energy: 10 }, 50);
    expect(swapped.stats).toEqual({ strength: 28, agility: 20, vitality: 25, energy: 10 });
    expect(swapped.points).toBe(50 + 1000 + 7 + 105 + 0);
  });
});
