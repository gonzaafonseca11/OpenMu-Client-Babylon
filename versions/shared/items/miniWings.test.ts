import { describe, expect, it } from 'vitest';
import { ItemsDatabase } from './itemsDatabase';

// OpenMU's small wings (12/130-135): the bag and the shops need their size and model to draw them.
describe('the small wings', () => {
  it.each([
    [130, 'Small Cape of Lord', 2, 2, 'DL'],
    [131, 'Small Wing of Curse', 3, 2, 'SUM'],
    [132, 'Small Wings of Elf', 3, 2, 'Elf/ME'],
    [133, 'Small Wings of Heaven', 3, 2, 'DW/SM'],
    [134, 'Small Wings of Satan', 3, 2, 'DK/BK'],
    [135, "Little Warrior's Cloak", 2, 2, 'RF'],
  ] as const)('12/%i is %s, %ix%i, for its class', (index, name, x, y, cls) => {
    const item = ItemsDatabase.getItem(12, index);
    expect(item).toMatchObject({ ItemName: name, X: x, Y: y, ItemSlot: 7, [cls]: 1 });
    expect(item?.szModelName.endsWith('.glb')).toBe(true);
  });
});
