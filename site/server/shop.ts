/**
 * The site's shop (site/readme.md, "Shop"): what it sells, at what price, and whether an order makes
 * sense for the character before anyone pays. Applying a paid order is shopApply.ts.
 */

export type ProductId = 'resets' | 'masterPoints' | 'masterReset' | 'level' | 'rename' | 'classChange' | 'kundun';
export type Product = { title: string; ars: number; usdt: number };

export const PRODUCTS: Record<ProductId, Product> = {
  resets: { title: '10 resets', ars: 5000, usdt: 3 },
  masterPoints: { title: '10 puntos de maestría', ars: 5000, usdt: 3 },
  masterReset: { title: 'Resetear los puntos de maestría', ars: 10000, usdt: 6 },
  level: { title: 'Subir al nivel que quieras', ars: 5000, usdt: 3 },
  rename: { title: 'Cambiar el nombre del personaje', ars: 10000, usdt: 6 },
  classChange: { title: 'Cambiar la clase del personaje', ars: 15000, usdt: 9 },
  kundun: { title: 'Caja de Kundun +5', ars: 10000, usdt: 6 },
};

export const RESETS_PACK = 10;
export const MASTER_PACK = 10;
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
      if (ch.masterBought + MASTER_PACK > MASTER_CAP) return { error: `Este personaje ya compró el máximo de ${MASTER_CAP} puntos de maestría.` };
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

/** A class change: the new class's base stats, and every point spent above the old base freed. */
export function classSwap(stats: Record<string, number>, oldBase: Record<string, number>, newBase: Record<string, number>, points: number) {
  let freed = points;
  for (const [k, v] of Object.entries(stats)) freed += Math.max(0, v - (oldBase[k] ?? 0));
  return { stats: { ...newBase }, points: freed };
}
