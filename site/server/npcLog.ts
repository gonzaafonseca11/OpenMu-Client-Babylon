import type { Sql } from 'postgres';

/**
 * The NPC log the GM panel shows (openmu/plugins/GameLogic/NpcLog): who found the hidden merchants in
 * Atlans and Lost Tower. The plugin also logs purchases (mu_plugins.npc_purchase); the panel leaves them out.
 */

export type NpcEncounter = { at: string; character: string; account: string; npc: string };

/** The logged merchants by OpenMU number, as players know them. */
export function npcName(number: number): string {
  if (number === 600) return 'Mercader del Mar (Atlans)';
  if (number === 601) return 'Caballero Oscuro (Lost Tower)';
  if (number === 465) return 'Santa Claus (Devias)';
  if (number >= 467 && number <= 475) return 'Santa Village';
  return `NPC ${number}`;
}

/** Every first encounter, newest first. */
export async function npcLog(sql: Sql): Promise<{ encounters: NpcEncounter[] }> {
  const encounters = await sql`
    SELECT at, character_name, account, npc_number FROM mu_plugins.npc_encounter ORDER BY at DESC`;
  return {
    encounters: encounters.map(r => ({ at: (r.at as Date).toISOString(), character: String(r.character_name), account: String(r.account), npc: npcName(Number(r.npc_number)) })),
  };
}
