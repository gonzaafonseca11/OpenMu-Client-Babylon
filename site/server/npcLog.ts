import type { Sql } from 'postgres';

/**
 * The NPC log the GM panel shows (openmu/plugins/GameLogic/NpcLog): who bought what from the logged
 * merchants, and who found the hidden ones in Atlans and Lost Tower.
 */

export type NpcPurchase = { at: string; character: string; account: string; npc: string; item: string; level: number; price: number };
export type NpcEncounter = { at: string; character: string; account: string; npc: string };

/** The logged merchants by OpenMU number, as players know them. */
export function npcName(number: number): string {
  if (number === 600) return 'Mercader del Mar (Atlans)';
  if (number === 601) return 'Caballero Oscuro (Lost Tower)';
  if (number === 465) return 'Santa Claus (Devias)';
  if (number >= 467 && number <= 475) return 'Santa Village';
  return `NPC ${number}`;
}

/** The last 200 purchases and every first encounter, newest first. */
export async function npcLog(sql: Sql): Promise<{ purchases: NpcPurchase[]; encounters: NpcEncounter[] }> {
  const purchases = await sql`
    SELECT at, character_name, account, npc_number, item, item_level, price FROM mu_plugins.npc_purchase ORDER BY at DESC LIMIT 200`;
  const encounters = await sql`
    SELECT at, character_name, account, npc_number FROM mu_plugins.npc_encounter ORDER BY at DESC`;
  return {
    purchases: purchases.map(r => ({
      at: (r.at as Date).toISOString(), character: String(r.character_name), account: String(r.account), npc: npcName(Number(r.npc_number)),
      item: String(r.item), level: Number(r.item_level), price: Number(r.price),
    })),
    encounters: encounters.map(r => ({ at: (r.at as Date).toISOString(), character: String(r.character_name), account: String(r.account), npc: npcName(Number(r.npc_number)) })),
  };
}
