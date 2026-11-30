import type { Sql } from 'postgres';

/**
 * The site's reads from OpenMU's database. Read only: the site connects as a role that may only
 * SELECT these tables (install/cli/siteRole.ts). OpenMU's `AccountState`: Normal 0, Spectator 1,
 * GameMaster 2, GameMasterInvisible 3, Banned 4, TemporarilyBanned 5. A character's `CharacterStatus`:
 * Normal 0, Banned 1, GameMaster 32.
 */

/** All-time rankings list this many, players and guilds alike; the month's ones `MONTH_RANKING_SIZE`. */
export const RANKING_SIZE = 15;
export const MONTH_RANKING_SIZE = 7;

/** OpenMU's `HeroState.PlayerKillWarning` (the orange name): a victim this bad or worse makes the kill a hero's. */
const OUTLAW_STATE = 4;

/** Whether killing a character in `victimState` (OpenMU `HeroState`) counts for the heroes' ranking. */
export const isHeroKill = (victimState: number): boolean => victimState >= OUTLAW_STATE;

export type RankedCharacter = { name: string; class: string; level: number; resets: number; kills: number };

export type OwnCharacter = RankedCharacter & {
  map: string;
  strength: number;
  agility: number;
  vitality: number;
  energy: number;
  leadership: number;
};

export type LoginRow = { id: string; hash: string; state: number };

/** A character's value of one stat attribute by its designation, 0 when it has none. */
const stat = (sql: Sql, designation: string) => sql`
  COALESCE((
    SELECT sa."Value" FROM data."StatAttribute" sa
    JOIN config."AttributeDefinition" ad ON ad."Id" = sa."DefinitionId"
    WHERE sa."CharacterId" = c."Id" AND ad."Designation" = ${designation}
    LIMIT 1
  ), 0)
`;

const toRanked = (r: Record<string, unknown>): RankedCharacter => ({
  name: String(r.name),
  class: String(r.class),
  level: Math.round(Number(r.level)),
  resets: Math.round(Number(r.resets)),
  kills: Number(r.kills),
});

/** Kills and resets at the PK rankings' floor: OpenMU's PvpKillLogPlugIn logs only kills between characters this strong. */
export const PK_MIN_RESETS = 50;

/**
 * Players only: no Game Masters, spectators, banned accounts or characters, bots or templates.
 * Kills are the logged ones (mu_plugins.pvp_kill) since `since`, so a PK ranking lists 50+ resets only.
 */
async function ranking(
  sql: Sql,
  by: 'kills' | 'heroes' | 'resets',
  since = new Date(0),
  until = new Date('9999-01-01'),
  size = RANKING_SIZE
): Promise<RankedCharacter[]> {
  // A hero's kills are the logged ones of an outlaw (`victim_state`, written by PvpKillLogPlugIn).
  const outlaws = by === 'heroes' ? sql`AND k.victim_state >= ${OUTLAW_STATE}` : sql``;
  const rows = await sql`
    SELECT * FROM (
      SELECT c."Id" AS id, c."Name" AS name, cc."Name" AS class,
             (SELECT COUNT(*) FROM mu_plugins.pvp_kill k WHERE k.killer_id = c."Id" AND k.at >= ${since} AND k.at < ${until} ${outlaws}) AS kills,
             ${stat(sql, 'Level')} AS level, ${stat(sql, 'Resets')} AS resets
      FROM data."Character" c
      JOIN data."Account" a ON a."Id" = c."AccountId"
      JOIN config."CharacterClass" cc ON cc."Id" = c."CharacterClassId"
      WHERE a."State" = 0 AND c."CharacterStatus" = 0 AND NOT a."IsBot" AND NOT a."IsTemplate"
    ) ranked
    WHERE ${by === 'resets' ? sql`true` : sql`kills > 0 AND resets >= ${PK_MIN_RESETS}`}
    ORDER BY ${by === 'resets' ? sql`resets DESC, level DESC` : sql`kills DESC, resets DESC`}, name
    LIMIT ${size}
  `;
  return rows.map(toRanked);
}

export const pkRanking = (sql: Sql, since?: Date, until?: Date, size?: number) => ranking(sql, 'kills', since, until, size);
/** Kills of outlaws (PK 1st stage and up): the heroes. */
export const heroRanking = (sql: Sql, since?: Date, until?: Date, size?: number) => ranking(sql, 'heroes', since, until, size);
export const resetRanking = (sql: Sql) => ranking(sql, 'resets');

/** OpenMU's `GuildPosition` as stored in `GuildMember.Status`: NormalMember 1, GuildMaster 2, BattleMaster 3. */
const GUILD_MASTER = 2;

export type RankedGuild ={ name: string; master: string; members: number; wins: number; resets: number };

/**
 * The guilds by guild wars won since `since` (mu_plugins.guild_war, OpenMU's GuildWarLogPlugIn), then by
 * their players' resets. The month's ranking (`since` its start) lists only guilds that won a war in it.
 */
export async function guildRanking(sql: Sql, since = new Date(0), size = RANKING_SIZE): Promise<RankedGuild[]> {
  const rows = await sql`
    SELECT g."Name" AS name,
           COALESCE((SELECT c."Name" FROM guild."GuildMember" gm JOIN data."Character" c ON c."Id" = gm."Id"
                     WHERE gm."GuildId" = g."Id" AND gm."Status" = ${GUILD_MASTER} LIMIT 1), '') AS master,
           (SELECT COUNT(*) FROM guild."GuildMember" gm WHERE gm."GuildId" = g."Id") AS members,
           (SELECT COUNT(*) FROM mu_plugins.guild_war w WHERE w.winner_id = g."Id" AND w.at >= ${since}) AS wins,
           (SELECT COALESCE(SUM(${stat(sql, 'Resets')}), 0) FROM guild."GuildMember" gm
              JOIN data."Character" c ON c."Id" = gm."Id"
              JOIN data."Account" a ON a."Id" = c."AccountId"
             WHERE gm."GuildId" = g."Id" AND a."State" = 0 AND c."CharacterStatus" = 0) AS resets
    FROM guild."Guild" g
    ORDER BY wins DESC, resets DESC, name
    LIMIT ${size}
  `;
  return rows
    .map(r => ({ name: String(r.name), master: String(r.master), members: Number(r.members), wins: Number(r.wins), resets: Math.round(Number(r.resets)) }))
    .filter(g => since.getTime() === 0 || g.wins > 0);
}

export type ResetsNow ={ id: string; name: string; class: string; level: number; resets: number };

/** Every ranked player's resets now: the month's resets ranking subtracts the month-start snapshot. */
export async function resetsNow(sql: Sql): Promise<ResetsNow[]> {
  const rows = await sql`
    SELECT c."Id" AS id, c."Name" AS name, cc."Name" AS class, ${stat(sql, 'Level')} AS level, ${stat(sql, 'Resets')} AS resets
    FROM data."Character" c
    JOIN data."Account" a ON a."Id" = c."AccountId"
    JOIN config."CharacterClass" cc ON cc."Id" = c."CharacterClassId"
    WHERE a."State" = 0 AND c."CharacterStatus" = 0 AND NOT a."IsBot" AND NOT a."IsTemplate"
  `;
  return rows.map(r => ({ id: String(r.id), name: String(r.name), class: String(r.class), level: Math.round(Number(r.level)), resets: Math.round(Number(r.resets)) }));
}

/** The account a login names, case-insensitive like OpenMU's own lookup, or null. */
export async function findAccount(sql: Sql, login: string): Promise<LoginRow | null> {
  const [row] = await sql`
    SELECT "Id" AS id, "PasswordHash" AS hash, "State" AS state FROM data."Account"
    WHERE lower("LoginName") = lower(${login}) AND NOT "IsBot" AND NOT "IsTemplate"
    LIMIT 1
  `;
  return row ? { id: String(row.id), hash: String(row.hash), state: Number(row.state) } : null;
}

export type SessionRow = { login: string; hash: string; state: number; chatBanUntil: Date | null };

/** The account behind a session: its password hash (the session must still match it), state and chat ban. */
export async function accountHash(sql: Sql, id: string): Promise<SessionRow | null> {
  const [row] = await sql`
    SELECT "LoginName" AS login, "PasswordHash" AS hash, "State" AS state, "ChatBanUntil" AS ban
    FROM data."Account" WHERE "Id" = ${id}
  `;
  return row ? { login: String(row.login), hash: String(row.hash), state: Number(row.state), chatBanUntil: (row.ban as Date | null) ?? null } : null;
}

/** The account's own e-mail, shown only to its owner on "Mi cuenta". */
export async function accountEmail(sql: Sql, id: string): Promise<string> {
  const [row] = await sql`SELECT "EMail" AS email FROM data."Account" WHERE "Id" = ${id}`;
  return String(row?.email ?? '');
}

/** The account's character names, for "talk as" in the chat. */
export async function characterNames(sql: Sql, accountId: string): Promise<string[]> {
  const rows = await sql`SELECT "Name" AS name FROM data."Character" WHERE "AccountId" = ${accountId} ORDER BY "CharacterSlot"`;
  return rows.map(r => String(r.name));
}

export async function accountCharacters(sql: Sql, accountId: string): Promise<OwnCharacter[]> {
  const rows = await sql`
    SELECT c."Name" AS name, cc."Name" AS class, c."PlayerKillCount" AS kills,
           COALESCE(m."Name", '') AS map,
           ${stat(sql, 'Level')} AS level, ${stat(sql, 'Resets')} AS resets,
           ${stat(sql, 'Base Strength')} AS strength, ${stat(sql, 'Base Agility')} AS agility,
           ${stat(sql, 'Base Vitality')} AS vitality, ${stat(sql, 'Base Energy')} AS energy,
           ${stat(sql, 'Base Leadership')} AS leadership
    FROM data."Character" c
    JOIN config."CharacterClass" cc ON cc."Id" = c."CharacterClassId"
    LEFT JOIN config."GameMapDefinition" m ON m."Id" = c."CurrentMapId"
    WHERE c."AccountId" = ${accountId}
    ORDER BY c."CharacterSlot"
  `;
  return rows.map(r => ({
    ...toRanked(r),
    map: String(r.map),
    strength: Math.round(Number(r.strength)),
    agility: Math.round(Number(r.agility)),
    vitality: Math.round(Number(r.vitality)),
    energy: Math.round(Number(r.energy)),
    leadership: Math.round(Number(r.leadership)),
  }));
}
