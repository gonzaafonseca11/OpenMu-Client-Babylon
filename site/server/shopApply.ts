import type { Sql, TransactionSql } from 'postgres';
import { durabilityFor, experienceForLevel } from './gm';
import { InventoryConstants } from '../../src/core/inventoryConstants';
import { boxes, classSwap, classTarget, KUNDUN_PACKS, MASTER_PACK, planUnequip, RESET_PACKS, type CharacterState, type ProductId } from './shop';

/**
 * Puts a paid shop order on its character (site/readme.md, "Shop"). The caller has checked the
 * character is offline: OpenMU would overwrite these rows on its next save.
 */

const BASE_STATS = ['Base Strength', 'Base Agility', 'Base Vitality', 'Base Energy', 'Base Leadership'];
/** Box of Kundun +5: the Box of Luck (14, 11) at level 12. */
const KUNDUN = { group: 14, number: 11, level: 12 };

/** What the shop needs to check an order for a character of this account, or null when it is not theirs. */
export async function shopCharacter(sql: Sql, accountId: string, name: string) {
  const [ch] = await sql`
    SELECT c."Id" AS id, c."Name" AS name, cc."Number" AS cnum, cc."IsMasterClass" AS master,
      (SELECT sa."Value" FROM data."StatAttribute" sa JOIN config."AttributeDefinition" ad ON ad."Id" = sa."DefinitionId"
       WHERE sa."CharacterId" = c."Id" AND ad."Designation" = 'Level') AS level
    FROM data."Character" c JOIN config."CharacterClass" cc ON cc."Id" = c."CharacterClassId"
    WHERE c."AccountId" = ${accountId} AND lower(c."Name") = lower(${name})`;
  if (!ch) return null;
  const cnum = Number(ch.cnum);
  return { id: String(ch.id), name: String(ch.name), state: { level: Math.round(Number(ch.level)), classNumber: cnum, isMaster: Boolean(ch.master), family: Math.floor(cnum / 4), masterBought: 0 } satisfies CharacterState };
}

/** Whether another character already has this name (case-insensitive, as players read it). */
export async function nameTaken(sql: Sql, name: string): Promise<boolean> {
  const [row] = await sql`SELECT 1 FROM data."Character" WHERE lower("Name") = lower(${name})`;
  return Boolean(row);
}

/** The character's items in the bag and the ones it wears, as footprints (the personal store is left out). */
async function bagItems(q: Sql | TransactionSql, inventoryId: string) {
  const rows = await q`
    SELECT i."Id" AS id, i."ItemSlot" AS slot, d."Width" AS w, d."Height" AS h FROM data."Item" i
    JOIN config."ItemDefinition" d ON d."Id" = i."DefinitionId"
    WHERE i."ItemStorageId" = ${inventoryId} AND i."ItemSlot" < ${InventoryConstants.FirstStoreItemSlotIndex}`;
  const items = rows.map(r => ({ id: String(r.id), slot: Number(r.slot), width: Number(r.w), height: Number(r.h) }));
  return { bag: items.filter(i => i.slot > InventoryConstants.LastEquippableItemSlotIndex), worn: items.filter(i => i.slot <= InventoryConstants.LastEquippableItemSlotIndex) };
}

const ROOM_FOR_WORN = (n: number) => `Vaciá el inventario: no entra lo que tiene puesto (${n} items). Hacé lugar y volvé a comprar.`;
const ROOM_FOR_BOXES = (n: number) => `Vaciá el inventario: necesita ${n} ${n === 1 ? 'lugar libre' : 'lugares libres'} para ${n === 1 ? 'la caja' : 'las cajas'}.`;

/** Before paying: whether what the order puts in the bag fits there now; the reason when it does not. */
export async function shopRoom(sql: Sql, characterId: string, product: ProductId): Promise<string | null> {
  const boxCount = KUNDUN_PACKS[product];
  if (product !== 'classChange' && !boxCount) return null;
  const [ch] = await sql`SELECT "InventoryId" AS inv FROM data."Character" WHERE "Id" = ${characterId}`;
  if (!ch?.inv) return 'No se encontró el inventario del personaje.';
  const { bag, worn } = await bagItems(sql, String(ch.inv));
  if (boxCount) return planUnequip(bag, boxes(boxCount), InventoryConstants.InventoryRows) ? null : ROOM_FOR_BOXES(boxCount);
  return planUnequip(bag, worn, InventoryConstants.InventoryRows) ? null : ROOM_FOR_WORN(worn.length);
}

/** Applies the order; an error text when it cannot (it is kept and tried again later). */
export async function applyOrder(sql: Sql, characterId: string, product: ProductId, param: string, pointsPerReset: number): Promise<{ error: string } | { ok: true }> {
  const boxCount = KUNDUN_PACKS[product];
  if (boxCount) {
    return sql.begin('read write', async tx => {
      const [def] = await tx`SELECT "Id" AS id, "Durability" AS dur FROM config."ItemDefinition" WHERE "Group" = ${KUNDUN.group} AND "Number" = ${KUNDUN.number}`;
      const [ch] = await tx`SELECT "InventoryId" AS inv FROM data."Character" WHERE "Id" = ${characterId} FOR UPDATE`;
      if (!def || !ch?.inv) return { error: 'No se encontró el personaje o la caja.' };
      // All the boxes or none: a pack never arrives in part.
      const slots = planUnequip((await bagItems(tx, String(ch.inv))).bag, boxes(boxCount), InventoryConstants.InventoryRows);
      if (!slots) return { error: ROOM_FOR_BOXES(boxCount) };
      for (const slot of slots) await tx`
        INSERT INTO data."Item" ("Id", "ItemStorageId", "DefinitionId", "ItemSlot", "Durability", "Level", "HasSkill", "SocketCount", "StorePrice", "PetExperience")
        VALUES (${crypto.randomUUID()}, ${ch.inv}, ${def.id}, ${slot}, ${durabilityFor(Number(def.dur), KUNDUN.level, false)}, ${KUNDUN.level}, false, 0, NULL, 0)`;
      return { ok: true };
    });
  }
  return sql.begin('read write', async tx => {
    const [ch] = await tx`
      SELECT c."Id" AS id, c."CharacterClassId" AS cls, cc."Number" AS cnum, c."LevelUpPoints" AS points, c."MasterLevelUpPoints" AS mpoints, c."InventoryId" AS inv
      FROM data."Character" c JOIN config."CharacterClass" cc ON cc."Id" = c."CharacterClassId" WHERE c."Id" = ${characterId} FOR UPDATE OF c`;
    if (!ch) return { error: 'El personaje ya no existe.' };
    const stat = async (designation: string) => {
      const [r] = await tx`SELECT sa."Value" AS v FROM data."StatAttribute" sa JOIN config."AttributeDefinition" ad ON ad."Id" = sa."DefinitionId" WHERE sa."CharacterId" = ${characterId} AND ad."Designation" = ${designation}`;
      return r ? Math.round(Number(r.v)) : 0;
    };
    const setStat = (designation: string, value: number) => tx`
      UPDATE data."StatAttribute" sa SET "Value" = ${value} FROM config."AttributeDefinition" ad
      WHERE ad."Id" = sa."DefinitionId" AND sa."CharacterId" = ${characterId} AND ad."Designation" = ${designation}`;
    const classBase = async (classId: string) => new Map((await tx`
      SELECT ad."Designation" AS d, s."BaseValue" AS v, ad."Id" AS def FROM config."StatAttributeDefinition" s JOIN config."AttributeDefinition" ad ON ad."Id" = s."AttributeId"
      WHERE s."CharacterClassId" = ${classId}`).map(r => [String(r.d), { value: Math.round(Number(r.v)), def: String(r.def) }]));
    /** Drops the master tree and gives its points back; returns how many. */
    const dropMasterTree = async () => {
      const rows = await tx`
        DELETE FROM data."SkillEntry" e USING config."Skill" s
        WHERE e."CharacterId" = ${characterId} AND s."Id" = e."SkillId" AND s."MasterDefinitionId" IS NOT NULL
        RETURNING e."Level" AS level`;
      return rows.reduce((n, r) => n + Number(r.level), 0);
    };

    const resets = RESET_PACKS[product];
    if (resets) {
      await setStat('Resets', (await stat('Resets')) + resets);
      await tx`UPDATE data."Character" SET "LevelUpPoints" = "LevelUpPoints" + ${resets * pointsPerReset} WHERE "Id" = ${characterId}`;
      return { ok: true };
    }
    switch (product) {
      case 'masterPoints':
        await tx`UPDATE data."Character" SET "MasterLevelUpPoints" = "MasterLevelUpPoints" + ${MASTER_PACK} WHERE "Id" = ${characterId}`;
        return { ok: true };
      case 'masterReset': {
        const back = await dropMasterTree();
        await tx`UPDATE data."Character" SET "MasterLevelUpPoints" = "MasterLevelUpPoints" + ${back} WHERE "Id" = ${characterId}`;
        return { ok: true };
      }
      case 'level': {
        const to = Number(param);
        const from = await stat('Level');
        if (to <= from) return { ok: true }; // reached it by playing meanwhile
        const perLevel = (await classBase(String(ch.cls))).get('Points per Level up')?.value ?? 5;
        await setStat('Level', to);
        await tx`UPDATE data."Character" SET "Experience" = ${experienceForLevel(to)}, "LevelUpPoints" = "LevelUpPoints" + ${(to - from) * perLevel} WHERE "Id" = ${characterId}`;
        return { ok: true };
      }
      case 'rename': {
        const [taken] = await tx`SELECT 1 FROM data."Character" WHERE lower("Name") = lower(${param}) AND "Id" <> ${characterId}`;
        if (taken) return { error: `El nombre "${param}" ya lo usa otro personaje.` };
        await tx`UPDATE data."Character" SET "Name" = ${param} WHERE "Id" = ${characterId}`;
        return { ok: true };
      }
      case 'classChange': {
        const classes = (await tx`SELECT "Id" AS id, "Number" AS number, "IsMasterClass" AS m FROM config."CharacterClass"`).map(r => ({ id: String(r.id), number: Number(r.number), isMaster: Boolean(r.m) }));
        const targetNumber = classTarget(classes, Number(ch.cnum), Number(param));
        const target = classes.find(c => c.number === targetNumber);
        if (!target) return { error: 'No se encontró la clase nueva.' };
        // What the old class wore goes into the bag first; without room nothing changes and it waits.
        const { bag, worn } = await bagItems(tx, String(ch.inv));
        const plan = planUnequip(bag, worn, InventoryConstants.InventoryRows);
        if (!plan) return { error: ROOM_FOR_WORN(worn.length) };
        for (const [i, r] of worn.entries()) await tx`UPDATE data."Item" SET "ItemSlot" = ${plan[i]} WHERE "Id" = ${r.id}`;
        const oldBase = await classBase(String(ch.cls));
        const newBase = await classBase(target.id);
        const stats: Record<string, number> = {};
        for (const d of BASE_STATS) if (oldBase.has(d)) stats[d] = await stat(d);
        const pick = (m: typeof oldBase) => Object.fromEntries(BASE_STATS.filter(d => m.has(d)).map(d => [d, m.get(d)!.value]));
        const swapped = classSwap(stats, pick(oldBase), pick(newBase), Number(ch.points));
        for (const d of BASE_STATS) {
          const def = newBase.get(d)?.def ?? oldBase.get(d)?.def;
          if (!def) continue;
          if (!newBase.has(d)) await tx`DELETE FROM data."StatAttribute" WHERE "CharacterId" = ${characterId} AND "DefinitionId" = ${def}`;
          else if (oldBase.has(d)) await setStat(d, swapped.stats[d]);
          else await tx`INSERT INTO data."StatAttribute" ("Id", "DefinitionId", "CharacterId", "Value") VALUES (${crypto.randomUUID()}, ${def}, ${characterId}, ${swapped.stats[d]})`;
        }
        // The old class's skills go; its master tree's points come back to spend in the new one.
        const back = await dropMasterTree();
        await tx`DELETE FROM data."SkillEntry" WHERE "CharacterId" = ${characterId}`;
        await tx`UPDATE data."Character" SET "CharacterClassId" = ${target.id}, "LevelUpPoints" = ${swapped.points}, "MasterLevelUpPoints" = "MasterLevelUpPoints" + ${back} WHERE "Id" = ${characterId}`;
        return { ok: true };
      }
    }
    return { error: 'Producto desconocido.' };
  });
}
