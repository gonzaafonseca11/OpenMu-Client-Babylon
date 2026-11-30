import { describe, expect, it } from 'vitest';
import { checkOrder, classSwap, classTarget, isCharacterName, PRODUCTS } from './shop';

const CLASSES = [
  { number: 0, isMaster: false }, { number: 2, isMaster: false }, { number: 3, isMaster: true },
  { number: 4, isMaster: false }, { number: 6, isMaster: false }, { number: 7, isMaster: true },
  { number: 12, isMaster: false }, { number: 13, isMaster: true },
];
const ch = { level: 300, classNumber: 3, isMaster: true, masterBought: 0, family: 0 };

describe('site shop', () => {
  it('sells what the owner priced, in pesos and in USDT', () => {
    expect(PRODUCTS.resets).toMatchObject({ ars: 5000, usdt: 3 });
    expect(PRODUCTS.masterPoints).toMatchObject({ ars: 5000, usdt: 3 });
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

  it('sells master points to third classes only, at most 200 per character', () => {
    expect(checkOrder('masterPoints', {}, ch)).toEqual({ param: '' });
    expect(checkOrder('masterPoints', {}, { ...ch, masterBought: 190 })).toEqual({ param: '' });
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

  it('a class change sets the new base stats and frees every point spent', () => {
    const swapped = classSwap({ strength: 1018, agility: 25, vitality: 120, energy: 10 }, { strength: 18, agility: 18, vitality: 15, energy: 30 }, { strength: 28, agility: 20, vitality: 25, energy: 10 }, 50);
    expect(swapped.stats).toEqual({ strength: 28, agility: 20, vitality: 25, energy: 10 });
    expect(swapped.points).toBe(50 + 1000 + 7 + 105 + 0);
  });
});
