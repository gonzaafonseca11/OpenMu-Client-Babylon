/**
 * The site's shop (site/readme.md, "Shop"): what it sells, at what price, and whether an order makes
 * sense for the character before anyone pays. Applying a paid order is shopApply.ts.
 */

import { findFreeSlot, type Footprint } from '../../src/modules/inventory/inventoryFit';

export type ProductId = 'resets' | 'resets30' | 'resets60' | 'resets120' | 'masterPoints' | 'masterReset' | 'level' | 'rename' | 'classChange'
  | 'kundun' | 'kundun5' | 'kundun10' | 'kundun20' | 'jewels30' | 'jewels60' | 'jewels120' | 'fenrirGold';
export type Product = { title: string; ars: number; usdt: number };

export const PRODUCTS: Record<ProductId, Product> = {
  resets: { title: '10 resets', ars: 5000, usdt: 3 },
  resets30: { title: '30 resets', ars: 15000, usdt: 9 },
  resets60: { title: '60 resets', ars: 30000, usdt: 18 },
  resets120: { title: '120 resets', ars: 60000, usdt: 36 },
  masterPoints: { title: '200 puntos de maestría (máximo)', ars: 80000, usdt: 50 },
  masterReset: { title: 'Resetear los puntos de maestría (para distribuirlos de nuevo)', ars: 10000, usdt: 6 },
  level: { title: 'Subir al nivel que quieras', ars: 5000, usdt: 3 },
  rename: { title: 'Cambiar el nombre del personaje', ars: 10000, usdt: 6 },
  classChange: { title: 'Cambiar la clase del personaje', ars: 15000, usdt: 9 },
  kundun: { title: 'Caja de Kundun +5', ars: 10000, usdt: 6 },
  kundun5: { title: '5 Cajas de Kundun +5', ars: 50000, usdt: 30 },
  kundun10: { title: '10 Cajas de Kundun +5', ars: 100000, usdt: 60 },
  kundun20: { title: '20 Cajas de Kundun +5', ars: 200000, usdt: 120 },
  jewels30: { title: 'Combo de joyas x30', ars: 50000, usdt: 30 },
  jewels60: { title: 'Combo de joyas x60', ars: 100000, usdt: 60 },
  jewels120: { title: 'Combo de joyas x120', ars: 200000, usdt: 120 },
  fenrirGold: { title: 'Fenrir Dorado', ars: 1_000_000, usdt: 630 },
};

/** The gold Fenrir: the Horn of Fenrir (13, 37), 2x2, with every Gold Fenrir Option (number 4), as the GM panel makes it. */
export const FENRIR_GOLD = { group: 13, number: 37, option: 4, width: 2, height: 2 };

export type ItemPack = { group: number; number: number; level: number; count: number };
/** Box of Kundun +5: the Box of Luck (14, 11) at level 12. */
const KUNDUN = (count: number): ItemPack[] => [{ group: 14, number: 11, level: 12, count }];
/** Packed Bless, Soul, Chaos, Life and Creation at +2: 30 jewels each, opened at Lahap. */
const JEWELS = (packsEach: number): ItemPack[] => [30, 31, 141, 136, 137].map(number => ({ group: 12, number, level: 2, count: packsEach }));
/** What each item product puts in the bag; every one of these items is 1x1. */
export const ITEM_PACKS: Partial<Record<ProductId, ItemPack[]>> = {
  kundun: KUNDUN(1), kundun5: KUNDUN(5), kundun10: KUNDUN(10), kundun20: KUNDUN(20),
  jewels30: JEWELS(1), jewels60: JEWELS(2), jewels120: JEWELS(4),
};
/** How many bag squares an item product needs (0: it puts nothing in the bag). */
export const itemCount = (product: ProductId) => (ITEM_PACKS[product] ?? []).reduce((n, p) => n + p.count, 0);
/** What the product puts in the bag, as footprints to plan room for (empty: nothing). */
export const bagNeeds = (product: ProductId) =>
  product === 'fenrirGold' ? [{ slot: 0, width: FENRIR_GOLD.width, height: FENRIR_GOLD.height }] : boxes(itemCount(product));
/** `n` boxes as bag footprints (a box is 1x1) to plan where they go. */
export const boxes = (n: number) => Array.from({ length: n }, () => ({ slot: 0, width: 1, height: 1 }));

/** How many resets each reset pack adds. */
export const RESET_PACKS: Partial<Record<ProductId, number>> = { resets: 10, resets30: 30, resets60: 60, resets120: 120 };
/** The master points pack is the whole cap, so a character buys it once. */
export const MASTER_PACK = 200;
export const MASTER_CAP = 200;
export const MAX_LEVEL = 400;
/** Class families by class number / 4: Dark Wizard, Dark Knight, Elf, Magic Gladiator, Dark Lord, Summoner, Rage Fighter. */
export const FAMILIES = [0, 1, 2, 3, 4, 5, 6] as const;

export const isProduct = (p: unknown): p is ProductId => typeof p === 'string' && Object.hasOwn(PRODUCTS, p);
/** OpenMU's character names: 3 to 10 letters or digits. */
export const isCharacterName = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9]{3,10}$/.test(s);

export type OrderInput = { level?: unknown; name?: unknown; family?: unknown };
export type CharacterState = { level: number; classNumber: number; isMaster: boolean; masterBought: number; family: number };

/** Whether the order fits the character; its one parameter as text when it does. */
export function checkOrder(product: ProductId, input: OrderInput, ch: CharacterState): { param: string } | { error: string } {
  switch (product) {
    case 'level': {
      const level = Number(input.level);
      if (!Number.isInteger(level) || level <= ch.level || level > MAX_LEVEL) return { error: `Elegí un nivel entre ${ch.level + 1} y ${MAX_LEVEL}.` };
      return { param: String(level) };
    }
    case 'masterPoints':
      if (!ch.isMaster) return { error: 'Los puntos de maestría son para personajes de 3ra clase.' };
      if (ch.masterBought + MASTER_PACK > MASTER_CAP) return { error: `Este personaje ya compró los ${MASTER_CAP} puntos de maestría.` };
      return { param: '' };
    case 'masterReset':
      return ch.isMaster ? { param: '' } : { error: 'Solo los personajes de 3ra clase tienen árbol de maestría.' };
    case 'rename':
      return isCharacterName(input.name) ? { param: input.name } : { error: 'El nombre va de 3 a 10 letras o números, sin espacios ni símbolos.' };
    case 'classChange': {
      const family = Number(input.family);
      if (!(FAMILIES as readonly number[]).includes(family)) return { error: 'Elegí una clase.' };
      if (family === ch.family) return { error: 'El personaje ya es de esa clase.' };
      return { param: String(family) };
    }
    default:
      return { param: '' };
  }
}

/** The class at the same stage in another family: first, second or master (MG, DL and RF have no second). */
export function classTarget(classes: { number: number; isMaster: boolean }[], current: number, family: number): number | null {
  const chain = (f: number) => classes.filter(c => Math.floor(c.number / 4) === f).sort((a, b) => a.number - b.number);
  const from = chain(Math.floor(current / 4));
  const to = chain(family);
  const me = from.find(c => c.number === current);
  if (!me || !to.length) return null;
  if (me.isMaster) return to.find(c => c.isMaster)?.number ?? null;
  const plain = to.filter(c => !c.isMaster);
  return (from.indexOf(me) === 0 ? plain[0] : plain[plain.length - 1])?.number ?? null;
}

/** Where each worn item goes in the bag (`rows` rows), in order; null when one does not fit. */
export function planUnequip(bag: readonly Footprint[], worn: readonly Footprint[], rows: number): number[] | null {
  const occupied = [...bag];
  const slots: number[] = [];
  for (const item of worn) {
    const slot = findFreeSlot(occupied, rows, item.width, item.height);
    if (slot < 0) return null;
    occupied.push({ slot, width: item.width, height: item.height });
    slots.push(slot);
  }
  return slots;
}

/** A class change: the new class's base stats, and every point spent above the old base freed. */
export function classSwap(stats: Record<string, number>, oldBase: Record<string, number>, newBase: Record<string, number>, points: number) {
  let freed = points;
  for (const [k, v] of Object.entries(stats)) freed += Math.max(0, v - (oldBase[k] ?? 0));
  return { stats: { ...newBase }, points: freed };
}
