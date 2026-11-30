import type { Item } from '@/ecs/world';

const POTION_GROUP = 14;
const HELPER_GROUP = 13;
/** ITEM_HELPER+66, the Invitation to Santa Village: used, it takes the player to the village (OpenMU's consume handler). */
const SANTA_VILLAGE_INVITATION = 66;

/** What a right click in the bag uses instead of equipping: the potions and scrolls, and the Santa Village invitation. */
export function isConsumable(item: Pick<Item, 'group' | 'num'>): boolean {
  if (item.group === HELPER_GROUP) return item.num === SANTA_VILLAGE_INVITATION;
  if (item.group !== POTION_GROUP) return false;
  const n = item.num;
  return (n >= 0 && n <= 10) || (n >= 35 && n <= 40);
}
